/* ==================================================================
   core/engine.js — MOTOR DE REAÇÕES (lógica pura, sem DOM)

   Entrada: eventos normalizados
     { type:"chat",    user, text, rank, firstMsg }
     { type:"cheer",   user, bits }
     { type:"sub",     user, kind:"sub"|"resub"|"gift"|"giftbomb", count, months }
     { type:"raid_in", user, viewers }
   + eventos da conexão oficial (ver core/twitch-map.js): follow, redeem,
     powerup, raid_out, adbreak, stream, ban, clear, aviso
   Saída: "performances" via api.onPerform(perf) e humor via api.onMood(m)

   Regras:
   1. Agrupa por janela (cheer/sub): várias doações viram UMA reação.
   2. Prioridade, não ordem de chegada: TOP interrompe; o resto espera.
   3. Fila curta com fusão: cheers que chegam durante uma placa somam
      na mesma placa da fila. Se lotar, sobra vira "+N".
   4. Cooldown no que é barulho (palavras, ambiente, comandos).
   5. Fadiga: cada placa cansa; cansado fica mais lento; descansa sozinho.
   6. Bomba de presentes: 1 aviso "presenteou 200" + 200 avisos
      individuais -> conta só uma vez.

   Roda no navegador e no Node (testes com relógio falso).
   ================================================================== */
(function (root) {
  "use strict";

  var P = { AMBIENT: 0, COMMAND: 1, NORMAL: 2, TOP: 3 };
  var SIGN_KINDS = { cheer: 1, sub: 1, raid_in: 1, raid_out: 1, follow: 1, aviso: 1, adbreak: 1 };
  var RANK = { all: 0, sub: 1, vip: 2, mod: 3, broadcaster: 4 };

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function compileKeywords(list, petName) {
    var out = [];
    (list || []).forEach(function (k) {
      var re = null;
      if (k.pattern) {
        re = new RegExp(k.pattern, "iu");
      } else {
        var parts = [];
        (k.match || []).forEach(function (w) {
          w = String(w).replace("{nome}", petName || "");
          if (!w) return;
          var e = escapeRe(w);
          // palavra inteira (não casa "gg" dentro de "egg"); emoji casa solto
          parts.push(/[\p{L}\p{N}]/u.test(w) ? "(?<![\\p{L}\\p{N}])" + e + "(?![\\p{L}\\p{N}])" : e);
        });
        if (parts.length) re = new RegExp(parts.join("|"), "iu");
      }
      if (re) out.push({ re: re, action: k.action });
    });
    return out;
  }

  function levelFor(table, v) {
    for (var i = 0; i < table.length; i++) if (v >= table[i].min) return table[i].level;
    return null;
  }

  function addUser(list, name, amount) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].name === name) { list[i].amount += amount; return; }
    }
    list.push({ name: name, amount: amount });
  }
  function sortUsers(list) {
    return list.slice().sort(function (a, b) { return b.amount - a.amount; });
  }
  function mergeUsers(into, from) {
    (from || []).forEach(function (u) { addUser(into, u.name, u.amount); });
    into.sort(function (a, b) { return b.amount - a.amount; });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* tempo de uma fala: ele "digita" letra por letra e deixa o balão um pouco para ler.
     Usado pelo motor (duração), pelo diretor (gestos) e pelo palco (balão).
     Tempo de leitura (17/11, teste no OBS do Gabriel: "fala, macacotaco." ficava 1,9 s e ninguém lia):
     regra de legenda, com folga para quem olha a live pelo celular: 1,5 s + 60 ms por letra, entre 2,4 e 6,5 s
     (frase curta fica uns 3 s na tela contando a digitação; frase de 60 letras, uns 7 s). */
  var TYPE_MS = 30, LEITURA_MIN = 2400, LEITURA_MAX = 6500, LEITURA_BASE = 1500, LEITURA_LETRA = 60;
  function leitura(n) { return Math.max(LEITURA_MIN, Math.min(LEITURA_MAX, LEITURA_BASE + n * LEITURA_LETRA)); }
  function falaTiming(segs) {
    var t = 60, list = [];
    (segs || []).forEach(function (s, i, all) {
      var n = Array.from(String(s.text || "")).length;
      var type = n * TYPE_MS;
      var hold = s.hold != null ? s.hold : leitura(n);
      if (i < all.length - 1 && s.hold == null) hold = Math.round(hold * 0.85);
      list.push({ at: t, type: type, hold: hold });
      t += type + hold;
    });
    return { segs: list, total: t + 200, typeMs: TYPE_MS };
  }

  function createEngine(config, opts) {
    config = config || {};
    opts = opts || {};
    var E = config.engine || {};
    var cmds = config.commands || {};
    var keywords = compileKeywords(config.keywords, opts.petName);
    var screamRe = (E.autoSusto && E.autoSusto.enabled) ? new RegExp(E.autoSusto.pattern, "iu") : null;
    var rand = opts.random || Math.random;
    var levels = E.levels || {};
    var expire = E.expireMs || { command: 6000, normal: 60000 };

    var S = {
      now: opts.now || 0,
      fatigue: 0,
      cur: null, startedAt: 0, busyUntil: 0,
      queue: [],
      buckets: {},
      giftSuppress: {},
      cd: {},
      chatTimes: [], screams: [], recent: [],
      lastChatAt: -Infinity,
      lastActivityAt: opts.now || 0,   // qualquer performance (inclui as espontâneas)
      lastEventAt: opts.now || 0,      // só o que veio de fora (doação, comando, raid...)
      sleeping: false, napUntil: 0,
      overflow: 0,
      seq: 0,
      moodKey: "",
      dedup: {}, hypeLevel: 0, adBackAt: 0, goSleepAt: 0
    };

    var api = { onPerform: null, onMood: null, onDone: null, onSignal: null, P: P };

    /* sinais de convivência: o que o chat faz, para o sistema de evolução */
    function signal(name, amount) { if (api.onSignal) api.onSignal(name, amount == null ? 1 : amount); }
    var KW_SIGNAL = { laugh: "risada", love: "carinho", hype: "hype" };
    var CMD_SIGNAL = { happy: "cmdCarinho", love: "cmdCarinho", dance: "cmdHype" };
    S.animadoMs = 0; S.minuteMs = 0;

    /* ---------- utilidades ---------- */
    function cdOk(key) { return !(S.cd[key] > S.now); }
    function cdSet(key, ms) { S.cd[key] = S.now + ms; }
    function C(name, dflt) {
      var v = E.cooldownMs && E.cooldownMs[name];
      return v == null ? dflt : v;
    }
    function F() { return E.fatigue || {}; }
    function fatigueStage() {
      var f = F();
      if (S.fatigue >= (f.exhausted || 75)) return "exausto";
      if (S.fatigue >= (f.tired || 40)) return "cansado";
      return "ok";
    }
    function isBusy() { return !!S.cur && S.now < S.busyUntil; }

    function mk(kind, priority, data, level) {
      return {
        kind: kind, priority: priority, data: data || {}, level: level || null,
        sign: !!SIGN_KINDS[kind], createdAt: S.now
      };
    }

    function baseDuration(it) {
      var d = E.durations || {};
      if ((it.kind === "cheer" || it.kind === "sub") && it.level) return d[it.level] || 3600;
      if (it.kind === "fala") return it.data.dur || 2600;
      if (it.kind === "renascer") return 7400;
      if (it.kind === "cuidar") {
        var dc = (E.durations && E.durations.cuidar) || {};
        var key = !it.data.ok ? "recusa" : it.data.acao === "brincar" && it.data.modo === "pega" ? "pega" : it.data.acao;
        return dc[key] || { alimentar: 5200, banho: 6200, brincar: 5600, pega: 5200, carinho: 3600, ninar: 3800, painel: 5200, recusa: 3000 }[key] || 3600;
      }
      if (it.kind === "aviso" && it.data.dur) return it.data.dur;
      if (it.kind === "aviso" || it.kind === "adbreak") return (it.data.top || it.kind === "adbreak") ? (d.avisoTop || 5600) : (d.aviso || 4200);
      if (it.kind === "follow") return (d.follow || 3200) + (it.level === "big" ? 1400 : it.level === "medium" ? 700 : 0);
      return d[it.kind] || d.command || 2400;
    }

    function fatigueCost(it) {
      var cost = F().cost || {};
      var key = (it.kind === "cheer" || it.kind === "sub") ? it.level : it.kind;
      if (it.kind === "aviso") key = it.data.top ? "avisoTop" : "aviso";
      return cost[key] || 0;
    }

    function addFatigue(it) {
      var c = fatigueCost(it);
      if (!c) return;
      var before = fatigueStage();
      S.fatigue = Math.min(F().max || 100, S.fatigue + c);
      var after = fatigueStage();
      if (after !== before) {
        it.fatigueChanged = after;
        if (after === "exausto") signal("exausto");
      }
    }

    function finalizeSub(it) {
      var g = it.data.gifters && it.data.gifters[0];
      it.data.gifter = g ? g.name : null;
      it.data.gifterCount = g ? g.amount : 0;
    }

    /* ---------- começar uma performance ---------- */
    function start(it, interrupt) {
      it.id = ++S.seq;
      addFatigue(it);
      if (S.overflow > 0 && (it.kind === "cheer" || it.kind === "sub")) {
        it.data.extra = (it.data.extra || 0) + S.overflow;
        S.overflow = 0;
      }
      it.fatigueState = fatigueStage();
      var speed = (E.fatigueSpeed && E.fatigueSpeed[it.fatigueState]) || 1;
      it.duration = Math.round(baseDuration(it) * (it.kind === "rest" || it.kind === "fala" || it.kind === "cuidar" || it.kind === "renascer" ? 1 : speed));
      it.interrupt = !!interrupt;
      it.fatigue = Math.round(S.fatigue);
      S.cur = it;
      S.startedAt = S.now;
      S.busyUntil = S.now + it.duration;
      S.lastActivityAt = S.now;
      if (it.kind !== "ambient" && it.kind !== "rest" && !(it.data && it.data.spont)) S.lastEventAt = S.now;
      S.sleeping = false;
      if (it.kind === "susto") signal("susto");
      if (it.kind === "rest") signal("descanso");
      if (api.onPerform) api.onPerform(it);
      emitMood();
    }

    function mergeInto(a, b) {
      if (a.kind === "cheer") {
        a.data.bits += b.data.bits;
        mergeUsers(a.data.users, b.data.users);
        a.level = levelFor(levels.bits, a.data.bits);
      } else if (a.kind === "sub") {
        a.data.count += b.data.count;
        mergeUsers(a.data.users, b.data.users);
        mergeUsers(a.data.gifters, b.data.gifters);
        a.data.kinds = a.data.kinds || {};
        for (var k in (b.data.kinds || {})) a.data.kinds[k] = (a.data.kinds[k] || 0) + b.data.kinds[k];
        a.level = levelFor(levels.subs, a.data.count);
        finalizeSub(a);
      } else if (a.kind === "follow") {
        a.data.count += b.data.count;
        mergeUsers(a.data.users, b.data.users);
        a.level = followLevel(a.data.count);
      }
      a.priority = a.level === "mega" ? P.TOP : P.NORMAL;
    }

    function sortQueue() {
      S.queue.sort(function (a, b) { return (b.priority - a.priority) || (a.createdAt - b.createdAt); });
    }

    function enqueue(it) {
      if (it.priority === P.AMBIENT) return false;           // barulho: não espera
      if (it.kind === "cheer" || it.kind === "sub" || it.kind === "follow") {   // funde com a placa já na fila
        for (var i = 0; i < S.queue.length; i++) {
          if (S.queue[i].kind === it.kind) { mergeInto(S.queue[i], it); sortQueue(); return true; }
        }
      }
      it.expireAt = S.now + (it.priority === P.COMMAND ? expire.command : expire.normal);
      S.queue.push(it);
      sortQueue();
      while (S.queue.length > (E.queueMax || 3)) {
        var dropped = S.queue.pop();
        if (dropped.data && dropped.data.users) S.overflow += dropped.data.users.length;
      }
      return true;
    }

    /* Um item ficou pronto: toca já, interrompe, ou espera. */
    function ready(it) {
      if (!isBusy()) { start(it, false); return; }
      if (it.priority > S.cur.priority) {
        var prev = S.cur;
        var progress = (S.now - S.startedAt) / Math.max(1, prev.duration);
        if (prev.sign && !prev.requeued && !prev.data.noRequeue && progress < 0.6) {
          // ninguém fica sem placa: volta para a frente da fila
          var again = clone(prev);
          delete again.id; delete again.interrupt; delete again.fatigueChanged;
          again.requeued = true;
          again.createdAt = S.now;
          again.expireAt = S.now + expire.normal;
          S.fatigue = Math.max(0, S.fatigue - fatigueCost(prev)); // não cobra o cansaço duas vezes
          S.queue.unshift(again);
          sortQueue();
        }
        start(it, true);
        return;
      }
      enqueue(it);
    }

    /* ---------- agrupamento por janela ---------- */
    function bucketAdd(kind, name, amount, extra) {
      var b = S.buckets[kind];
      if (!b) {
        b = S.buckets[kind] = {
          closesAt: S.now + (E.windowMs || 2500),
          total: 0, users: [], gifters: [], months: null, kinds: {}
        };
      }
      b.total += amount;
      addUser(b.users, name, amount);
      if (extra && extra.gifter) addUser(b.gifters, name, amount);
      if (extra && extra.months) b.months = extra.months;
      if (extra && extra.subKind) b.kinds[extra.subKind] = (b.kinds[extra.subKind] || 0) + 1;
    }

    function followLevel(n) { return n >= 20 ? "big" : n >= 5 ? "medium" : "small"; }
    function flushBuckets() {
      ["cheer", "sub", "follow"].forEach(function (k) {
        var b = S.buckets[k];
        if (!b || S.now < b.closesAt) return;
        delete S.buckets[k];
        var it, lvl;
        if (k === "follow") {
          it = mk("follow", P.NORMAL, { count: b.total, users: sortUsers(b.users) }, followLevel(b.total));
        } else if (k === "cheer") {
          lvl = levelFor(levels.bits, b.total);
          it = mk("cheer", lvl === "mega" ? P.TOP : P.NORMAL,
                  { bits: b.total, users: sortUsers(b.users) }, lvl);
        } else {
          lvl = levelFor(levels.subs, b.total);
          it = mk("sub", lvl === "mega" ? P.TOP : P.NORMAL,
                  { count: b.total, users: sortUsers(b.users), gifters: sortUsers(b.gifters),
                    months: b.months, kinds: b.kinds }, lvl);
          finalizeSub(it);
        }
        ready(it);
      });
    }

    /* ---------- humor contínuo ---------- */
    function mood() {
      if (S.sleeping) return "sono";
      var hp = E.hypePace || { windowMs: 20000, msgs: 12 };
      var n = 0;
      for (var i = S.chatTimes.length - 1; i >= 0; i--) {
        if (S.now - S.chatTimes[i] <= hp.windowMs) n++; else break;
      }
      return n >= hp.msgs ? "animado" : "calmo";
    }
    function emitMood() {
      var m = mood(), fs = fatigueStage();
      var key = m + "|" + fs;
      if (key !== S.moodKey) {
        S.moodKey = key;
        if (api.onMood) api.onMood({ mood: m, fatigue: fs });
      }
    }

    /* ---------- quando não está fazendo nada ---------- */
    function idle() {
      var f = F();
      if (S.sleeping && S.napUntil && S.now >= S.napUntil) {      // fim da soneca: acorda sozinho se o chat está vivo
        S.napUntil = 0;
        if (S.now - S.lastChatAt < 60000) { S.sleeping = false; start(mk("wake", P.AMBIENT, {}), false); return; }
      }
      // tem doação sendo agrupada? não começa pausa nem conversa: a placa vem aí
      if (Object.keys(S.buckets).length) return;
      if (!S.sleeping && S.fatigue >= (f.restAt || 50) && cdOk("rest")) {
        cdSet("rest", C("rest", 30000));
        start(mk("rest", P.AMBIENT), false);
        return;
      }
      var sleepAfter = E.sleepAfterMs || 50000;
      if (!S.sleeping && S.now - S.lastChatAt >= sleepAfter && S.now - S.lastEventAt >= sleepAfter) {
        S.sleeping = true;
        signal("sono");
        return;
      }
      if (S.cinema) return;                        // filme passando: nada de puxar conversa
      if (!S.sleeping && S.recent.length && S.now - S.lastChatAt < 30000 &&
          S.now - S.lastActivityAt >= (E.ambientAfterIdleMs || 20000) && cdOk("ambient")) {
        cdSet("ambient", C("ambient", 25000));
        var who = S.recent[Math.floor(rand() * S.recent.length)];
        if (api.onAmbient) {                                         // com o "cérebro": ele decide se tem algo a dizer (ou fica quieto)
          var ev = api.onAmbient(who);
          if (ev && ev.segs && ev.segs.length) start(mk("fala", P.AMBIENT, falaData(ev, true)), false);
          return;
        }
        start(mk("ambient", P.AMBIENT, { user: who }), false);
        return;
      }
      // chat parado (canal pequeno, madrugada...): de vez em quando ele pensa alto, até pegar no sono
      if (!S.sleeping && api.onAmbient && S.now - S.lastActivityAt >= (E.soloAfterIdleMs || 75000) && cdOk("solo")) {
        cdSet("solo", C("solo", 150000));
        var solo = api.onAmbient(null);
        if (solo && solo.segs && solo.segs.length) start(mk("fala", P.AMBIENT, falaData(solo, true)), false);
      }
    }

    /* ---------- entradas ---------- */
    function onChat(e) {
      S.lastChatAt = S.now;
      S.chatTimes.push(S.now);
      while (S.chatTimes.length && S.now - S.chatTimes[0] > 60000) S.chatTimes.shift();
      if (e.user) {
        var i = S.recent.indexOf(e.user);
        if (i >= 0) S.recent.splice(i, 1);
        S.recent.push(e.user);
        if (S.recent.length > 15) S.recent.shift();
      }
      var text = String(e.text || "").trim();

      if (S.sleeping && text.charAt(0) !== "!") {
        if (S.now < S.napUntil) return;                        // soneca pedida pelo chat: conversa não acorda (evento acorda)
        S.sleeping = false;
        ready(mk("wake", P.COMMAND, { user: e.user }));
      }
      if (text.charAt(0) === "!") { if (!e.semCmd) onCommand(e, text); return; }      // semCmd: comando sem o nome do mascote na frente (config.cerebro.soPeloNome)

      // convivência: toda mensagem conta, e o "tom" dela soma na afinidade
      signal("mensagem");
      var kwHit = null;
      for (var kk = 0; kk < keywords.length; kk++) {
        if (keywords[kk].re.test(text)) { kwHit = keywords[kk]; break; }
      }
      if (kwHit && KW_SIGNAL[kwHit.action]) signal(KW_SIGNAL[kwHit.action]);

      // e.quiet: o "cérebro" já respondeu a esta mensagem; conta para o humor, mas não reage de novo
      if (e.firstMsg && !e.quiet && cdOk("firstmsg")) {
        cdSet("firstmsg", C("firstmsg", 8000));
        ready(mk("firstmsg", P.COMMAND, { user: e.user }));
        return;
      }

      if (screamRe && screamRe.test(text)) {
        var A = E.autoSusto;
        S.screams.push({ t: S.now, user: e.user });
        S.screams = S.screams.filter(function (s) { return S.now - s.t <= A.windowMs; });
        var users = {};
        S.screams.forEach(function (s) { users[s.user] = 1; });
        if (Object.keys(users).length >= A.minUsers && cdOk("autoSusto")) {
          cdSet("autoSusto", C("autoSusto", 60000));
          S.screams = [];
          ready(mk("susto", P.TOP, { source: "auto" }));
          return;
        }
      }

      if (kwHit && !e.quiet && !isBusy() && cdOk("keyword")) {
        cdSet("keyword", C("keyword", 8000));
        start(mk("keyword", P.AMBIENT, { action: kwHit.action, user: e.user }), false);
      }
    }

    function onCommand(e, text) {
      var parts = text.split(/\s+/);
      var name = parts[0].toLowerCase();
      var args = parts.slice(1);
      var def = cmds[name];
      if (!def) return;
      var rank = e.rank || 0;
      if (rank < (RANK[def.who] || 0)) return;
      if (rank < RANK.mod) {                       // mods/streamer não têm cooldown
        if (!cdOk("cmd:" + name) || !cdOk("cmduser:" + e.user)) return;
        cdSet("cmd:" + name, C("commandGlobal", 3000));
        cdSet("cmduser:" + e.user, C("commandUser", 15000));
      }
      var a = def.action;
      if (CMD_SIGNAL[a]) signal(CMD_SIGNAL[a]);
      if (a === "evolve") { signal("evoluirAgora"); return; }
      if (a === "susto") return ready(mk("susto", P.TOP, { source: "cmd", user: e.user }));
      if (a === "raid_out") {
        var tg = (args[0] || "").replace(/^[@#]/, "");
        if (!tg) return;
        return ready(mk("raid_out", P.TOP, { target: tg, user: e.user }));
      }
      if (a === "sleep") { S.sleeping = true; emitMood(); return; }
      if (a === "cinema") {                        // !cinema liga/desliga; !cinema on / !cinema off
        var arg = (args[0] || "").toLowerCase();
        var on = /^(on|ligar|liga|1|sim)$/.test(arg) ? true : /^(off|desligar|desliga|0|nao|não|sair)$/.test(arg) ? false : !S.cinema;
        api.setCinema(on);
        return;
      }
      if (a === "wake") { S.sleeping = false; return ready(mk("wake", P.COMMAND, { user: e.user })); }
      if (a === "party") return ready(mk("party", P.NORMAL, { user: e.user }));
      if (a === "cheerup") {
        S.fatigue = Math.max(0, S.fatigue - (F().cheerUp || 15));
        return ready(mk("cheerup", P.COMMAND, { user: e.user }));
      }
      return ready(mk("command", P.COMMAND, { action: a, user: e.user }));
    }

    function onSub(e) {
      var k = e.kind || "sub";
      if (k === "gift") {
        var s = S.giftSuppress[e.user];
        if (s && s.remaining > 0) { s.remaining--; return; }  // parte de uma bomba já contada
        signal("sub", 1);
        bucketAdd("sub", e.user, 1, { gifter: true, subKind: "gift" });
        return;
      }
      if (k === "giftbomb") {
        var n = (e.count | 0) || 1;
        S.giftSuppress[e.user] = { remaining: n, until: S.now + 30000 };
        signal("sub", n);
        bucketAdd("sub", e.user, n, { gifter: true, subKind: "giftbomb" });
        return;
      }
      signal("sub", 1);
      bucketAdd("sub", e.user, 1, { months: e.months, subKind: k });
    }

    /* ---------- API pública ---------- */
    api.push = function (e, now) {
      if (now != null) S.now = now;
      switch (e.type) {
        case "chat": onChat(e); break;
        case "cheer":
          S.lastChatAt = S.now;
          signal("bits100", (e.bits | 0) / 100);
          bucketAdd("cheer", e.user, e.bits | 0);
          break;
        case "sub": S.lastChatAt = S.now; onSub(e); break;
        case "raid_in": ready(mk("raid_in", P.TOP, { user: e.user, viewers: e.viewers || 0 })); break;
        case "fala": onFala(e); break;
        case "cuidar": onCuidar(e); break;
        case "renascer":                                  // fênix: passa na frente de tudo, acorda e volta descansado
          S.sleeping = false; S.napUntil = 0; S.fatigue = 0; S.lastEventAt = S.now;
          ready(mk("renascer", P.TOP, { user: e.user || "", say: e.say || "", via: e.via || "bits" }));
          break;
        case "cmd":
          if (CMD_SIGNAL[e.action]) signal(CMD_SIGNAL[e.action]);
          ready(mk("command", P.COMMAND, { action: e.action, user: e.user }));
          break;
        default: onOfficial(e);
      }
    };

    /* ---------- falas do "cérebro" (conversa com o chat) ---------- */
    function falaData(e, spont) {
      var segs = (e.segs || []).filter(function (s) { return s && s.text; });
      return { segs: segs, user: e.user || null, fx: e.fx || null, sfx: e.sfx || null, spont: !!(spont || e.spont), thought: !!e.thought, cinema: !!e.cinema, key: e.key || "",
               dur: falaTiming(segs).total };
    }
    function onFala(e) {
      var d = falaData(e);
      if (!d.segs.length) return;
      var pr = e.prio === "top" ? P.TOP : e.prio === "normal" ? P.NORMAL : e.prio === "low" ? P.AMBIENT : P.COMMAND;
      if (pr === P.AMBIENT && isBusy()) return;              // comentário à toa não espera na fila
      if (S.sleeping && d.spont) return;
      ready(mk("fala", pr, d));
    }

    /* ---------- cuidados do chat (comer, banho, brincar, carinho, soneca) ---------- */
    function onCuidar(e) {
      var d = {}; for (var k in e) if (k !== "type") d[k] = e[k];
      if (e.ok && e.folego) S.fatigue = Math.max(0, S.fatigue - e.folego);          // água e café devolvem fôlego
      var it = mk("cuidar", P.NORMAL, d);
      if (e.acao === "ninar" && e.ok) it.data.dormeDepois = true;
      ready(it);
    }

    /* ---------- eventos da conexão oficial ---------- */
    var REWARD_SIGNAL = { alimentar: "cmdCarinho", carinho: "cmdCarinho", chapeu: "cmdCarinho", danca: "cmdHype" };
    function onOfficial(e) {
      var PT = config.pontos || {};
      switch (e.type) {
        case "follow":
          S.lastChatAt = S.now;
          signal("seguidor");
          bucketAdd("follow", e.user, 1);
          return;
        case "redeem":
          if (e.action) {
            if (REWARD_SIGNAL[e.action]) signal(REWARD_SIGNAL[e.action]);
            signal("pontos");
            if (e.action === "susto") return ready(mk("susto", P.TOP, { source: "pontos", user: e.user }));
            if (e.action === "chapeu") return ready(mk("command", P.NORMAL, { action: "hat", user: e.user, via: "pontos" }));
            return ready(mk("mascotReward", P.NORMAL, { action: e.action, user: e.user, title: e.title }));
          }
          if (PT.reagirAOutrosResgates === false || !cdOk("redeem")) return;
          cdSet("redeem", C("redeem", 6000));
          return ready(mk("aviso", P.COMMAND, { kind: "redeem", user: e.user, title: e.title, cost: e.cost }));
        case "powerup":
          signal("bits100", (e.bits | 0) / 100);
          if (e.kind === "custom") return ready(mk("aviso", P.NORMAL, { kind: "customPower", user: e.user, title: e.title, bits: e.bits }));
          if (e.kind === "celebration") return ready(mk("aviso", P.NORMAL, { kind: "celebration", user: e.user, bits: e.bits, fx: "party" }));
          var key = e.kind === "gigantify_an_emote" ? "gigantify" : "msgEffect";
          if (!cdOk(key)) return;
          cdSet(key, key === "gigantify" ? 8000 : 10000);
          return ready(mk("aviso", P.COMMAND, { kind: key, user: e.user, bits: e.bits }));
        case "raid_out":
          return ready(mk("raid_out", P.TOP, { target: e.target, viewers: e.viewers || 0 }));
        case "adbreak":
          S.adBackAt = S.now + Math.max(5, e.seconds | 0) * 1000 + 1500;
          return ready(mk("adbreak", P.TOP, { seconds: e.seconds | 0, automatic: !!e.automatic }));
        case "stream":
          if (e.phase === "online") { S.sleeping = false; S.goSleepAt = 0; return ready(mk("aviso", P.TOP, { kind: "online", top: true })); }
          S.goSleepAt = S.now + 7000;
          return ready(mk("aviso", P.NORMAL, { kind: "offline" }));
        case "ban":
          if (!e.permanent || !cdOk("ban")) return;
          cdSet("ban", C("ban", 20000));
          return ready(mk("ban", P.COMMAND, { user: e.user }));
        case "clear":
          if (!cdOk("clear")) return;
          cdSet("clear", C("clear", 10000));
          return ready(mk("clear", P.COMMAND, {}));
        case "aviso":
          if (e.dedup) {
            if (S.dedup[e.dedup]) return;
            S.dedup[e.dedup] = S.now;
          }
          if (e.kind === "hypeBegin") S.hypeLevel = e.hypeLevel || 1;
          if (e.kind === "hypeLevel") { if ((e.hypeLevel || 0) <= S.hypeLevel) return; S.hypeLevel = e.hypeLevel; }
          if (e.kind === "hypeEnd") S.hypeLevel = 0;
          if (e.cd) { if (!cdOk("aviso:" + e.cd)) return; cdSet("aviso:" + e.cd, C("aviso", 15000)); }
          if (e.signal) signal(e.signal, e.signalAmount || 3);
          var d = {}; for (var k in e) if (k !== "type") d[k] = e[k];
          return ready(mk("aviso", e.top ? P.TOP : e.low ? P.COMMAND : P.NORMAL, d));
      }
    }

    api.tick = function (now) {
      var dt = Math.max(0, now - S.now);
      S.now = now;
      var f = F();
      var signBusy = isBusy() && S.cur.sign;
      if (!signBusy && S.fatigue > 0) {
        var resting = isBusy() && S.cur.kind === "rest";
        var rate = resting ? (f.restDecayPerSec || 4) : (f.decayPerSec || 1);
        S.fatigue = Math.max(0, S.fatigue - rate * dt / 1000);
      }
      for (var g in S.giftSuppress) if (S.giftSuppress[g].until < now) delete S.giftSuppress[g];
      for (var dk in S.dedup) if (now - S.dedup[dk] > 3600000) delete S.dedup[dk];
      if (S.adBackAt && now >= S.adBackAt) {             // voltou do intervalo (e descansou)
        S.adBackAt = 0;
        S.fatigue = Math.max(0, S.fatigue - 30);
        ready(mk("aviso", P.NORMAL, { kind: "adback" }));
      }
      if (S.goSleepAt && now >= S.goSleepAt && !isBusy()) { S.goSleepAt = 0; S.sleeping = true; signal("sono"); }
      // tempo de convivência: só conta minuto com chat vivo (últimos 2 min)
      if (now - S.lastChatAt < 120000) {
        S.minuteMs += dt;
        if (S.minuteMs >= 60000) { S.minuteMs -= 60000; signal("minuto"); }
        if (mood() === "animado") {
          S.animadoMs += dt;
          if (S.animadoMs >= 60000) { S.animadoMs -= 60000; signal("animado"); }
        }
      }
      if (S.cur && now >= S.busyUntil) {
        var done = S.cur;
        S.cur = null;
        if (done.kind === "cuidar" && done.data.dormeDepois) {      // ninaram: soneca curta, e acorda descansado
          S.sleeping = true; S.napUntil = S.now + (E.sonecaMs || 45000); S.fatigue = Math.max(0, S.fatigue - 30); signal("sono");
        }
        if (done.kind === "cuidar" && done.data.ok && done.data.acao === "brincar") S.fatigue = Math.min(F().max || 100, S.fatigue + (F().cost && F().cost.brincar != null ? F().cost.brincar : 8));
        if (api.onDone) api.onDone(done);
      }
      flushBuckets();
      S.queue = S.queue.filter(function (q) { return !(q.expireAt && q.expireAt < now); });
      if (!isBusy() && S.queue.length) start(S.queue.shift(), false);
      if (!isBusy()) idle();
      emitMood();
    };

    api.state = function () {
      return {
        fatigue: Math.round(S.fatigue), fatigueStage: fatigueStage(), mood: mood(),
        sleeping: S.sleeping, busy: isBusy(), cur: S.cur ? S.cur.kind : null, cinema: !!S.cinema,
        curPriority: isBusy() ? S.cur.priority : -1,
        queue: S.queue.map(function (q) { return q.kind + (q.level ? ":" + q.level : ""); }),
        buckets: Object.keys(S.buckets), overflow: S.overflow
      };
    };

    /* modo cinema: ele senta e assiste junto, discreto */
    api.setCinema = function (on) {
      on = !!on;
      if (on === !!S.cinema) return;
      S.cinema = on;
      if (api.onCinema) api.onCinema(on);
    };

    api.setFatigue = function (v) { S.fatigue = Math.max(0, Math.min(F().max || 100, v)); emitMood(); };

    /* dispara uma performance especial (ex.: evolução) pelo mesmo agendador */
    api.trigger = function (kind, data, priority) {
      ready(mk(kind, priority == null ? P.TOP : priority, data || {}));
    };

    return api;
  }

  var M = root.Mascote = root.Mascote || {};
  M.createEngine = createEngine;
  M.falaTiming = falaTiming;
  M.tempoLeitura = leitura;
  M.PRIORITY = P;
  M.RANK = RANK;
  if (typeof module !== "undefined" && module.exports) module.exports = { createEngine: createEngine, P: P, RANK: RANK, falaTiming: falaTiming };
})(typeof window !== "undefined" ? window : globalThis);
