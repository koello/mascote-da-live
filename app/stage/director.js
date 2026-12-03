/* ==================================================================
   stage/director.js — DIRETOR DE ANIMAÇÕES
   Recebe uma "performance" do motor e a transforma em poses ao longo
   do tempo (quadro a quadro). Sem performance: comportamento ocioso
   guiado pelo humor (calmo / animado / sono) e pelo cansaço.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {}, Mascote = M;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function arc(k, h) { return -Math.round(Math.sin(clamp(k, 0, 1) * Math.PI) * h); }      // salto seco (susto: sem preparar)
  /* pulo com peso: agacha antes, estica na subida, segura no alto e amassa na queda (core/dinamica.js).
     Devolve true enquanto o pulo está acontecendo. */
  function pulo(q, tt, T, h) {
    var j = Mascote.dinamica.pulo(tt, T, h);
    if (!j) return false;
    q.y = j.y;
    if (j.fase === "agacha") q.sy = 1 - 0.08 * j.agacha;
    else if (j.fase === "amassa") q.sy = 1 - 0.11 * j.agacha;
    else if (j.estica) q.sy = 1.05;
    return true;
  }

  M.createDirector = function (o) {
    /* o: { R, species, cfg, petName, say(text), setSign(content|null),
            signWidth(title, sub) -> px lógicos, edges() -> {left,right} px,
            reward(kind, level) } */
    var fx = o.R.fx;
    var D = {
      mood: "calmo", fatigue: "ok", accessory: null,
      cur: null, t0: 0,
      idle: { blinkAt: 2200, look: 0, lookAt: 1600, zAt: 0, hopAt: 4000,
              x: 0, walkTo: null, phase: 0, roamAt: 0, bit: null, bitAt: 0, lastT: 0, init: false, perkAt: -1e9, perkLook: 0, lastBit: "" },
      last: {}
    };
    var PAS = (o.cfg && o.cfg.passeio) || {};
    var anima = M.createAnima({ rnd: Math.random });
    var CU = (o.cfg && o.cfg.cuidados) || {};
    var cenas = null;                                        // cenas dos cuidados (criadas depois de base/pulo existirem)
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function sfx(name) { if (o.sfx) o.sfx(name); }
    function side() { return o.side ? o.side() : -1; }        // para que lado fica "a tela" (-1 = esquerda)
    function head() { return (o.head && o.head()) || { x: 56, top: 44 }; }   // onde está a cabeça (para "?" e "!")
    function glyph(g, life) { var h = head(); fx.spawn("glyph", 1, h.x + 9, h.top - 3, { glyph: g, life: life }); }

    /* ---------- falas ---------- */
    function displayName(n) {
      if (!n) return "alguém";
      if (/^ananonymousgifter$/i.test(n)) return "Anônimo";
      return String(n);
    }
    function formSpec() { return (o.species.forms && o.species.forms[o.form ? o.form() : "neutro"]) || {}; }
    function line(key, data) {
      var fl = formSpec().lines || {};
      var arr = fl[key] || o.species.lines[key];
      if (!arr || !arr.length) return "";
      var i = Math.floor(Math.random() * arr.length);
      if (arr.length > 1 && i === D.last[key]) i = (i + 1) % arr.length;
      D.last[key] = i;
      data = data || {};
      return arr[i].replace(/\{(\w+)\}/g, function (_, k) {
        if (k === "nome") return o.petName;
        if (k === "user") return displayName(data.user);
        return data[k] != null ? data[k] : "";
      });
    }
    function say(key, data) { var s = line(key, data); if (s) o.say(s); }

    /* ---------- texto da placa ---------- */
    function namesText(users, extra) {
      var max = (o.cfg.engine && o.cfg.engine.maxNamesOnSign) || 3;
      var names = (users || []).map(function (u) { return displayName(u.name); });
      extra = extra || 0;
      if (!names.length) return extra ? "+" + extra : "";
      if (!extra && names.length <= max) {
        return names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " e " + names[names.length - 1];
      }
      var shown = names.slice(0, max - 1);
      return shown.join(", ") + " +" + (names.length + extra - shown.length);
    }
    function signFor(p) {
      var d = p.data || {};
      if (p.kind === "cheer") return { title: namesText(d.users, d.extra), sub: d.bits + " bits!" };
      if (p.kind === "sub") {
        if (d.gifter && d.gifterCount >= 2 && d.gifterCount >= d.count * 0.6)
          return { title: displayName(d.gifter), sub: "presenteou " + d.count + " subs!" };
        if (d.count === 1) {
          if (d.kinds && d.kinds.resub && d.months) return { title: namesText(d.users, d.extra), sub: d.months + " meses de sub!" };
          if (d.kinds && d.kinds.gift) return { title: namesText(d.users, d.extra), sub: "presenteou 1 sub!" };
          return { title: namesText(d.users, d.extra), sub: "sub novo!" };
        }
        return { title: namesText(d.users, d.extra), sub: d.count + " subs!" };
      }
      if (p.kind === "raid_in") return { title: "RAID de " + displayName(d.user) + "!", sub: d.viewers ? d.viewers + " pessoas chegando" : "bem-vindos!" };
      if (p.kind === "raid_out") return { title: "partiu pro canal", sub: d.target + " →" };
      if (p.kind === "follow") return { title: namesText(d.users, d.extra), sub: d.count > 1 ? d.count + " novos seguidores!" : "seguiu o canal!" };
      if (p.kind === "adbreak") return { title: "INTERVALO", sub: (d.seconds ? d.seconds + "s · " : "") + "já volto" };
      if (p.kind === "aviso") return avisoSign(d);
      return null;
    }

    /* placas dos eventos oficiais */
    function cut(t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1) + "…" : t; }
    var GOAL = { follower: "seguidores", follow: "seguidores", subscription: "subs", subscription_count: "subs",
                 new_subscription: "subs novos", new_subscription_count: "subs novos", new_bit: "bits", new_cheerer: "apoiadores" };
    function avisoSign(d) {
      var u = displayName(d.user);
      switch (d.kind) {
        case "redeem":      return { title: u, sub: cut(d.title, 26) };
        case "customPower": return { title: u, sub: cut(d.title, 20) + " · " + d.bits + " bits" };
        case "celebration": return { title: u, sub: "soltou uma comemoração!" };
        case "gigantify":   return { title: u, sub: "emote GIGANTE!" };
        case "msgEffect":   return { title: u, sub: "mandou mensagem com efeito" };
        case "bitsBadge":   return { title: u, sub: "insígnia de " + d.tier + " bits!" };
        case "watchStreak": return { title: u, sub: d.count + " lives seguidas!" };
        case "vip":         return { title: u, sub: "virou VIP!" };
        case "mod":         return { title: u, sub: "virou moderador!" };
        case "hypeBegin":   return { title: d.golden ? "TREM DOURADO!" : "HYPE TRAIN!", sub: "nível " + d.level + (d.shared ? " · juntos" : "") };
        case "hypeLevel":   return { title: "HYPE TRAIN", sub: "nível " + d.level + "!" };
        case "hypeEnd":     return { title: "HYPE TRAIN", sub: "chegou no nível " + d.level + "!" };
        case "pollBegin":   return { title: "ENQUETE!", sub: cut(d.title, 26) };
        case "pollEnd":     return { title: "deu " + cut(d.winner, 18), sub: d.total ? d.pct + "% dos votos" : cut(d.title, 26) };
        case "predBegin":   return { title: "PALPITES!", sub: cut(d.title, 26) };
        case "predLock":    return { title: "palpites", sub: "fechados!" };
        case "predCancel":  return { title: "palpite", sub: "cancelado" };
        case "predEnd":     return { title: "deu " + cut(d.winner, 18) + "!", sub: d.users ? d.users + " acertaram" : cut(d.title, 26) };
        case "goalBegin":   return { title: "NOVA META!", sub: d.target + " " + (GOAL[d.goalType] || "") };
        case "goalDone":    return { title: "META BATIDA!", sub: d.target + " " + (GOAL[d.goalType] || "") };
        case "charity":     return { title: u, sub: "doou " + d.amount + " p/ caridade" };
        case "online":      return { title: "COMEÇOU!", sub: "bora, bora" };
        case "offline":     return { title: "fim de live", sub: "tchau, gente!" };
        case "shoutoutOut": return { title: "conheçam:", sub: d.channel };
        case "shoutoutIn":  return { title: "valeu pelo salve,", sub: d.channel + "!" };
        case "sharedBegin": return { title: "chat junto com", sub: cut((d.channels || []).join(", "), 26) };
        case "sharedEnd":   return { title: "chat compartilhado", sub: "acabou" };
        case "viewers":     return { title: d.count + " pessoas", sub: "assistindo agora!" };
        case "adback":      return { title: "VOLTAMOS!", sub: "cadê vocês?" };
        case "livre":       return { title: cut(d.title, 28), sub: cut(d.sub, 34) };
      }
      return { title: u, sub: "" };
    }
    var AVISO_LINE = { hypeBegin: "hypeStart", hypeEnd: "hypeEnd", goalDone: "goalDone", charity: "charity", online: "online",
                       offline: "offline", adback: "adback", celebration: "celebration", customPower: "customPower" };

    /* ---------- pose base ---------- */
    function base() {
      return {
        x: 0, y: 0, sx: 1, sy: 1, eyes: "open", look: D.idle.look, mouth: "smile", cheeks: false,
        arms: "down", sign: null, accessory: D.accessory, sweat: D.fatigue !== "ok",
        stars: false, armJitter: 0, screenX: 0, shakeY: 0, roamX: D.idle.x
      };
    }

    /* ================= roteiros ================= */
    function signScript(p) {
      var s = signFor(p);
      var w = o.signWidth(s.title, s.sub);
      var lvl = p.level || (p.kind === "aviso" ? (p.data.top ? "big" : "small") : "mega");
      if (p.kind === "aviso" && p.data.kind === "hypeEnd" && p.data.level >= 3) lvl = "mega";
      var ex = p.fatigueState === "exausto", ti = p.fatigueState === "cansado";
      var dur = p.duration;
      var tUp = 170, tPop = 260;
      var tDown = dur - (p.kind === "raid_out" ? 1500 : 320);
      var alerta = p.kind === "aviso" && p.data.sfx === "alerta";
      var big = (lvl === "big" || lvl === "mega" || p.kind === "raid_in") && !alerta;
      var mega = lvl === "mega" || p.kind === "raid_in";
      var cues = [
        { at: tPop, fn: function () {
          o.setSign(s); fx.spawn("sparkle", 3, 56, 40, { spread: 50 });
          sfx(p.data && p.data.sfx ? p.data.sfx : mega ? "fanfarra" : big ? "festa" : "placa");
        } },
        { at: tDown, fn: function () { o.setSign(null); } },
        { at: dur - 40, fn: function () { o.reward(p.kind, p.level); } }
      ];
      if (big) cues.push({ at: tPop + 40, fn: function () { fx.spawn("confetti", mega ? 30 : 16, 56, 44, { spread: 30, power: mega ? 110 : 80 }); } });
      if (p.data && p.data.fx === "party") for (var pf = 0; pf < 4; pf++) (function (pf) {
        cues.push({ at: tPop + pf * 650, fn: function () { fx.spawn("confetti", 12, 56, 42, { spread: 40 }); } });
      })(pf);
      if (p.kind === "aviso" && /^(online|vip|mod|watchStreak)$/.test(p.data.kind)) cues.push({ at: tPop + 60, fn: function () { fx.spawn("sparkle", 6, 56, 50, { spread: 46 }); } });
      if (p.kind === "aviso" && p.data.kind === "charity") cues.push({ at: tPop + 60, fn: function () { fx.spawn("heart", 6, 56, 60, { spread: 40 }); } });
      if (mega) for (var k = 1; k < 6; k++) (function (k) {
        cues.push({ at: tPop + k * 1100, fn: function () { if (k * 1100 + tPop < tDown) fx.spawn("confetti", 14, 56, 40, { spread: 40 }); } });
      })(k);
      // falas: só nos momentos grandes ou quando o cansaço muda (a placa já diz o resto).
      // Se acontecerem os dois, o momento grande fala primeiro e o cansaço depois.
      var bigLine = null;
      if (p.kind === "aviso" && p.data.say) bigLine = function () { o.say(p.data.say); };
      else if (p.kind === "raid_in") bigLine = function () { say("raid_in", p.data); };
      else if (p.kind === "aviso" && AVISO_LINE[p.data.kind]) bigLine = function () { say(AVISO_LINE[p.data.kind], p.data); };
      else if (p.kind === "follow" && p.level !== "small") bigLine = function () { say("followMany", p.data); };
      else if (p.kind === "cheer" && mega) bigLine = function () { say("cheerMega", { user: (p.data.users[0] || {}).name, bits: p.data.bits }); };
      else if (p.kind === "sub" && mega) bigLine = function () {
        if (p.data.gifter && p.data.gifterCount >= p.data.count * 0.6) say("subMega", { user: p.data.gifter, count: p.data.count });
        else say("subMegaGroup", { count: p.data.count });
      };
      var tiredLine = p.fatigueChanged === "exausto" ? function () { say("exhausted"); }
                    : p.fatigueChanged === "cansado" ? function () { say("tired"); } : null;
      if (bigLine) cues.push({ at: 400, fn: bigLine });
      if (tiredLine) cues.push({ at: bigLine ? Math.min(tDown - 200, 4300) : 500, fn: tiredLine });
      if (p.kind === "raid_out") cues.push({ at: tDown + 100, fn: function () { say("raid_out", p.data); } });

      return {
        cues: cues,
        pose: function (t) {
          var q = base();
          if (t < tUp) { q.sx = 1.12; q.sy = 0.88; q.eyes = "happy"; q.mouth = "open"; return q; }
          if (t < tDown) {
            if (t < tPop) q.arms = "flex";
            else { q.arms = "sign"; q.sign = { w: w, lower: ex ? 3 : 0, pop: t < tPop + 70 }; }
            var hop = ex ? 0 : (ti ? 3 : 6);
            if (!(hop && pulo(q, t - tUp, tPop + 330 - tUp, hop))) q.y = (Math.floor(t / 333) % 2) ? -1 : 0;
            if (big && !ex && t > 950) pulo(q, (t - 950) % 1000, 320, 4);
            // vida segurando a placa: de vez em quando ele confere o que está escrito lá em cima
            var gl = (t - tPop) % 2600;
            if (!ex && !alerta && t > tPop + 900 && gl < 520) { q.nod = -1; q.brows = "ergue"; q.eyesUp = true; }
            q.eyes = ex ? "tired" : (Math.floor(t / 650) % 3 === 2 || q.eyesUp ? "open" : "happy");
            q.mouth = ex ? (Math.floor(t / 300) % 2 ? "pant" : "wavy") : (lvl === "small" ? "smile" : "open");
            q.cheeks = !ex;
            if (alerta) { q.eyes = "wide"; q.mouth = "o"; q.cheeks = false; q.armJitter = Math.floor(t / 110) % 2 + 1; }
            if (ex) { q.sx = 1.08; q.sy = 0.9; q.armJitter = Math.floor(t / 90) % 2 + 1; }
            q.sweat = ex || ti;
            return q;
          }
          if (p.kind === "raid_out" && t < dur - 200) {
            q.arms = "wave"; q.eyes = "happy"; q.mouth = "open"; q.look = 1; q.cheeks = true;
            q.y = (Math.floor(t / 220) % 2) ? -1 : 0;
            return q;
          }
          q.sx = 1.06; q.sy = 0.94; q.eyes = "happy";
          return q;
        }
      };
    }

    function sustoScript(p) {
      var dur = p.duration, f = dur / 4800;
      var E = o.edges();
      var dir = Math.abs(E.right) >= Math.abs(E.left) ? 1 : -1;
      var target = dir > 0 ? E.right : E.left;
      var T1 = 180 * f, T2 = 820 * f, T3 = 1550 * f, T4 = 2450 * f, T5 = 4500 * f;
      return {
        cues: [
          { at: 0, fn: function () {
            say("susto"); sfx("susto"); glyph("e");
            if (o.cinema && o.cinema()) fx.spawn("shell", 12, 74, 72, { spread: 8, power: 70 });   // pipoca voando
          } },
          { at: T2, fn: function () { fx.spawn("sparkle", 4, dir > 0 ? 92 : 20, 80, { spread: 10 }); sfx("bonk"); } },
          { at: T3 + 250, fn: function () { say("sustoAfter"); } }
        ],
        pose: function (t) {
          var q = base();
          q.sweat = false;
          if (t < T1) {
            q.y = arc(t / T1, 7); q.eyes = "wide"; q.mouth = "o"; q.arms = "out"; q.sx = 0.9; q.sy = 1.1;
          } else if (t < T2) {
            var k = (t - T1) / (T2 - T1);
            q.screenX = target * k * k;
            q.sx = 1.14; q.sy = 0.88; q.y = (Math.floor(t / 90) % 2) ? -2 : 0;
            q.eyes = "wide"; q.mouth = "o"; q.arms = "out"; q.look = dir;
          } else if (t < T3) {
            q.screenX = target; q.x = dir * 4; q.sx = 0.7; q.sy = 1.18;
            q.eyes = "dizzy"; q.mouth = "wavy"; q.stars = true; q.look = 0;
            if (t < T2 + 140) q.shakeY = (Math.floor(t / 35) % 2) ? 1 : -1;
          } else if (t < T4) {
            var k2 = (t - T3) / (T4 - T3);
            q.screenX = target; q.x = Math.round(dir * 4 * (1 - k2));
            q.sx = 0.7 + 0.3 * k2; q.sy = 1.18 - 0.18 * k2;
            q.eyes = k2 < 0.55 ? "dizzy" : "open"; q.stars = k2 < 0.7;
            q.look = (Math.floor(t / 140) % 2) ? 1 : -1; q.mouth = "wavy";
          } else if (t < T5) {
            var k3 = (t - T4) / (T5 - T4);
            q.screenX = target * (1 - k3);
            pulo(q, (t - T4) % 380, 380, 4);
            q.eyes = "open"; q.mouth = "flat"; q.cheeks = true; q.look = -dir;
          } else {
            q.eyes = "happy"; q.cheeks = true;
          }
          return q;
        }
      };
    }

    function simpleScript(p, kind) {
      var dur = p.duration, d = p.data || {};
      var cues = [];
      var spoken = {
        wave: "wave", happy: "happy", dance: "dance", love: "love", hat: "hat",
        party: "party", cheerup: "cheerup", wake: "wake", firstmsg: "firstmsg",
        ambient: "ambient", notice: "notice", rest: "rest", eat: "feed", ban: "ban", clear: "clear"
      };
      if (spoken[kind]) cues.push({ at: 120, fn: function () { say(spoken[kind], d); } });
      var SOM = { wave: "oi", firstmsg: "oi", happy: "coracao", love: "coracao", kw_love: "coracao", hat: "placa", party: "festa", cheerup: "sobe",
                  wake: "ui", eat: "nhac", ban: "ui", clear: "varre", rest: "gole", laugh: "riso", hype: "sobe", notice: "ui" };
      if (SOM[kind]) cues.push({ at: kind === "rest" ? 500 : 40, fn: function () { sfx(SOM[kind]); } });
      if (kind === "love") cues.push({ at: 150, fn: function () { fx.spawn("heart", 6, 56, 70, { spread: 28 }); } });
      if (kind === "happy") cues.push({ at: 300, fn: function () { fx.spawn("heart", 2, 56, 70, { spread: 20 }); } });
      if (kind === "kw_love") cues.push({ at: 60, fn: function () { fx.spawn("heart", 3, 56, 72, { spread: 22 }); } });
      if (kind === "hat") cues.push({ at: 300, fn: function () { o.reward("hat"); } });
      if (kind === "party") for (var i = 0; i < 6; i++) (function (i) { cues.push({ at: 100 + i * 700, fn: function () { fx.spawn("confetti", 14, 56, 46, { spread: 40 }); } }); })(i);
      if (kind === "dance") for (var j = 0; j < 8; j++) (function (j) { cues.push({ at: 200 + j * 450, fn: function () { fx.spawn("note", 1, 40 + Math.random() * 30, 66); sfx("nota" + (j % 4)); } }); })(j);
      if (kind === "cheerup") cues.push({ at: 200, fn: function () { fx.spawn("sparkle", 5, 56, 62, { spread: 40 }); } });
      if (kind === "rest") cues.push({ at: dur - 700, fn: function () { say("restDone"); } });
      if (kind === "eat") {
        cues.push({ at: 500, fn: function () { fx.spawn("shell", 4, 60, 70, { spread: 6, power: 30 }); } });
        cues.push({ at: dur - 500, fn: function () { fx.spawn("heart", 3, 56, 66, { spread: 20 }); } });
      }
      if (kind === "clear") cues.push({ at: 300, fn: function () { fx.spawn("sparkle", 6, 56, 70, { spread: 50 }); } });
      var dir = Math.random() < 0.5 ? -1 : 1;

      return {
        cues: cues,
        pose: function (t) {
          var q = base();
          switch (kind) {
            case "wave": case "firstmsg":
              q.arms = "wave"; q.eyes = "happy"; q.mouth = "open"; q.cheeks = true;
              pulo(q, t, 350, 4); break;
            case "ambient":
              q.look = dir; q.arms = t > 500 ? "wave" : "down"; q.eyes = t > 500 ? "happy" : "open"; q.mouth = "smile"; break;
            case "notice":
              q.look = dir; q.arms = "wave"; q.eyes = "wide"; q.mouth = "o";
              if (t > 350) { q.eyes = "happy"; q.mouth = "open"; } break;
            case "happy":
              q.eyes = "happy"; q.cheeks = true; q.mouth = "cat";
              if (!pulo(q, t, 380, 5)) pulo(q, t - 520, 360, 4); break;
            case "dance":
              var side = Math.floor(t / 260) % 2;
              q.arms = side ? "danceR" : "danceL"; q.x = side ? 2 : -2; q.look = side ? 1 : -1;
              q.mouth = "open"; q.eyes = "happy"; q.y = (Math.floor(t / 130) % 2) ? -1 : 0; break;
            case "love": case "kw_love":
              q.arms = "cheek"; q.eyes = "happy"; q.cheeks = true; q.mouth = "cat";
              q.y = (Math.floor(t / 300) % 2) ? -1 : 0; break;
            case "hat":
              q.eyes = "happy"; q.mouth = "open"; q.cheeks = true; pulo(q, t, 400, 6); break;
            case "party":
              q.arms = "out"; q.eyes = "happy"; q.mouth = "open"; q.cheeks = true;
              pulo(q, t % 460, 460, 5); break;
            case "cheerup":
              q.arms = "flex"; q.eyes = "open"; q.mouth = "grin"; q.cheeks = true;
              pulo(q, t, 400, 5); break;
            case "wake":
              q.eyes = t < 400 ? "wide" : "open"; q.mouth = t < 400 ? "o" : "smile";
              pulo(q, t - 400, 360, 5); break;
            case "rest":
              if (t > 250 && t < dur - 450) q.sit = true; else { q.sx = 1.08; q.sy = 0.9; }      // senta para beber água
              q.arms = t > 350 && t < dur - 600 ? "cup" : "down";
              q.eyes = t > 350 && t < dur - 600 ? "happy" : "open"; q.mouth = "flat";
              q.sweat = t < dur * 0.5; break;
            case "laugh":
              q.x = (Math.floor(t / 70) % 2) ? 1 : -1; q.eyes = "happy"; q.mouth = "open"; break;
            case "hype":
              q.arms = "flex"; q.mouth = "open"; q.eyes = "happy"; pulo(q, t % 520, 520, 5); break;
            case "eat":
              q.arms = t > 250 && t < dur - 350 ? "eat" : "down";
              q.eyes = "happy"; q.cheeks = true; q.mouth = (Math.floor(t / 180) % 2) ? "cat" : "open";
              pulo(q, t - (dur - 350), 350, 4); break;
            case "ban":
              q.arms = t < 700 ? "cover" : "down"; q.eyes = t < 700 ? "open" : "wide"; q.mouth = "o";
              q.look = t >= 700 ? dir : 0; break;
            case "clear":
              q.arms = (Math.floor(t / 200) % 2) ? "danceL" : "danceR"; q.x = (Math.floor(t / 200) % 2) ? -2 : 2;
              q.eyes = "happy"; q.mouth = "smile"; break;
            default:
              q.eyes = "happy"; pulo(q, t, Math.min(dur, 500), 5);
          }
          return q;
        }
      };
    }

    /* evolução: treme, pisca em clarões cada vez mais rápidos, troca de forma, placa */
    function evolveScript(p) {
      var dur = p.duration, to = p.data.to, spec = (o.species.forms || {})[to] || {};
      var tFlash = 1300, tSwap = 3900, tSign = 4400;
      var title = "EVOLUIU!", sub = "→ " + (spec.nome || to);
      var w = o.signWidth(title, sub);
      return {
        cues: [
          { at: 0, fn: function () { say("evolveStart"); } },
          { at: tFlash, fn: function () { sfx("evolui"); } },
          { at: tSwap, fn: function () {
            o.setForm(to);
            fx.spawn("confetti", 36, 56, 52, { spread: 40, power: 120 });
            fx.spawn("sparkle", 6, 56, 74, { spread: 60 });
            sfx("fanfarra");
          } },
          { at: tSign, fn: function () { o.setSign({ title: title, sub: sub }); } },
          { at: tSign + 450, fn: function () { var a = spec.lines && spec.lines.evolve; if (a && a.length) o.say(a[0]); } },
          { at: dur - 320, fn: function () { o.setSign(null); } }
        ],
        pose: function (t) {
          var q = base();
          q.sweat = false;
          if (t < tFlash) {
            q.x = (Math.floor(t / 60) % 2) ? 1 : -1; q.eyes = "wide"; q.mouth = "o";
          } else if (t < tSwap) {
            var k = (t - tFlash) / (tSwap - tFlash);
            var period = 340 - 270 * k;
            q.flash = Math.floor((t - tFlash) / period) % 2 === 0;
            q.sx = 1 - 0.06 * Math.sin(t / 60); q.sy = 1 + 0.08 * Math.sin(t / 60);
            q.y = -Math.round(k * 5); q.eyes = "sleep"; q.mouth = "o";
          } else if (t < tSwap + 260) {
            q.flash = true; q.sx = 1.16; q.sy = 0.84;
          } else if (t < tSign) {
            q.eyes = "open"; pulo(q, t - tSwap - 260, tSign - tSwap - 260, 7);
          } else if (t < dur - 320) {
            q.arms = "sign"; q.sign = { w: w, pop: t < tSign + 70 };
            q.eyes = (Math.floor(t / 700) % 3 === 2) ? "open" : "happy"; q.mouth = "open"; q.cheeks = true;
            q.y = (Math.floor(t / 280) % 2) ? -1 : 0;
          }
          return q;
        }
      };
    }

    /* FÊNIX: o fantasma é sugado para as cinzas, elas pegam fogo, e ele sai de dentro, vivo, com asas de fogo e placa */
    function renascerScript(p) {
      var dur = p.duration, d = p.data || {}, quem = d.user ? displayName(d.user) : "";
      var tSuga = 950, tSai = 2700, tAsas = 4200, tSign = 3500;
      var title = "RENASCEU!", sub = quem ? "graças a " + quem : "das cinzas", w = o.signWidth(title, sub);
      var cues = [
        { at: 0, fn: function () { sfx("evolui"); } },
        { at: tSai, fn: function () {
          sfx("fanfarra"); fx.spawn("confetti", 34, 56, 60, { spread: 40, power: 130 }); fx.spawn("sparkle", 8, 56, 70, { spread: 60 });
        } },
        { at: tSign, fn: function () { o.setSign({ title: title, sub: sub }); sfx("tada"); } },
        { at: tSign + 500, fn: function () { if (d.say) o.say(d.say); else say("renasceu", { user: d.user }); } },
        { at: dur - 330, fn: function () { o.setSign(null); } }
      ];
      for (var i = 0; i < 26; i++) (function (i) {
        cues.push({ at: 250 + i * 95, fn: function () {
          var forte = 250 + i * 95 > tSuga ? 4 : 1;
          for (var k = 0; k < forte; k++) fx.spawn("chama", 1, 56 + (Math.random() - 0.5) * 18, 98 - Math.random() * 6, { vx: (Math.random() - 0.5) * 16, vy: -40 - Math.random() * 60, life: 0.5 + Math.random() * 0.3 });
        } });
      })(i);
      return {
        cues: cues, semFantasma: true,
        pose: function (t) {
          var q = base(); q.sweat = false; q.noBlink = true; q.dirt = 0; q.bellyAdd = 0;
          if (t < tSuga) {                                   // o fantasma desce e some dentro das cinzas
            var k = t / tSuga;
            q.ghost = true; q.ghostAlpha = 0.62 * (1 - k * 0.7); q.y = -4 + Math.round(k * k * 16); q.eyes = "wide"; q.mouth = "o"; q.arms = "out"; q.noBreath = true;
            q.cinzas = { brasa: 1, fogo: k * 0.5, fumaca: false };
          } else if (t < tSai) {                             // só fogo, cada vez mais alto
            var k2 = (t - tSuga) / (tSai - tSuga);
            q.hidden = true; q.cinzas = { brasa: 1, fogo: 0.5 + k2 * 0.5, fumaca: false };
            if (k2 > 0.6) q.shakeY = (Math.floor(t / 45) % 2) ? 1 : -1;
            q.flash = k2 > 0.93;
          } else {                                           // sai de dentro, vivo
            var ts = t - tSai;
            if (ts < 110) q.flash = true;
            if (t < tAsas) {                                 // asas de fogo batendo
              var l = o.layout ? o.layout() : null, bate = Math.floor(t / 125) % 2;
              if (l && l.head) q.objs = [{ s: "asaFogo", back: true, x: Math.round(l.cx - 15), y: Math.round(l.top + 12 + bate * 2) },
                                         { s: "asaFogo", back: true, flip: true, x: Math.round(l.cx + 15), y: Math.round(l.top + 12 + bate * 2) }];
            }
            if (t < tSign) { pulo(q, ts, 760, 15); q.arms = "up"; q.eyes = "happy"; q.mouth = "open"; q.cheeks = true; }
            else if (t < dur - 330) {
              q.arms = "sign"; q.sign = { w: w, pop: t < tSign + 70 };
              q.eyes = (Math.floor(t / 700) % 3 === 2) ? "open" : "happy"; q.mouth = "open"; q.cheeks = true;
              q.y = (Math.floor(t / 333) % 2) ? -1 : 0;
            } else q.eyes = "happy";
          }
          return q;
        }
      };
    }

    /* intervalo comercial: avisa com a placa e vai beber água até voltar */
    function adbreakScript(p) {
      var dur = p.duration, s = signFor(p), w = o.signWidth(s.title, s.sub);
      var tSign = 220, tDown = Math.min(dur - 1400, 2800);
      return {
        cues: [
          { at: tSign, fn: function () { o.setSign(s); } },
          { at: tSign + 300, fn: function () { say("adbreak", p.data); } },
          { at: tDown, fn: function () { o.setSign(null); } }
        ],
        pose: function (t) {
          var q = base();
          if (t >= tSign && t < tDown) { q.arms = "sign"; q.sign = { w: w, pop: t < tSign + 70 }; q.eyes = "open"; q.mouth = "smile"; return q; }
          if (t >= tDown) { q.sx = 1.08; q.sy = 0.9; q.arms = t < dur - 300 ? "cup" : "down"; q.eyes = "happy"; q.mouth = "flat"; }
          return q;
        }
      };
    }

    /* ================= conversa: fala com gesto ================= */
    /* Cada gesto recebe a pose base e o tempo desde o começo da frase (tt),
       quanto dura a "digitação" (ty) e o total do trecho (dur). */
    var GESTO = {
      talk: function (q, tt, ty) { q.arms = tt < ty + 250 ? "talk" : "down"; q.y = (Math.floor(tt / 300) % 2) ? -1 : 0; },
      wave: function (q, tt) {
        q.arms = tt < 1500 ? "wave" : "down"; q.eyes = tt < 1500 ? "happy" : "open"; q.cheeks = true;
        pulo(q, tt, 340, 4);
      },
      think: function (q, tt) { q.arms = "think"; q.tilt = 1; q.look = -side(); q.mouth = "flat"; q.brows = "ergue"; },
      shrug: function (q, tt) {
        var up = tt < 1300; q.arms = up ? "shrug" : "down"; q.tilt = up ? -1 : 0; q.mouth = "flat"; q.brows = "ergue";
        q.y = up && tt < 200 ? -1 : 0;
      },
      nod: function (q, tt) { q.nod = tt < 900 ? (Math.floor(tt / 150) % 2) : 0; q.eyes = tt < 900 ? "happy" : "open"; },
      shake: function (q, tt) { q.tilt = tt < 900 ? ((Math.floor(tt / 130) % 2) ? 1 : -1) : 0; q.eyes = tt < 900 ? "closed" : "open"; q.mouth = "flat"; },
      laugh: function (q, tt) {
        q.x = (Math.floor(tt / 70) % 2) ? 1 : -1; q.eyes = "happy"; q.mouth = "open"; q.arms = "belly"; q.cheeks = true;
        q.y = (Math.floor(tt / 140) % 2) ? -1 : 0; q.noTalk = true;
      },
      love: function (q, tt) { q.arms = "cheek"; q.eyes = "happy"; q.cheeks = true; q.mouth = "cat"; q.y = (Math.floor(tt / 300) % 2) ? -1 : 0; },
      shy: function (q, tt) { q.arms = "scratch"; q.look = -side(); q.cheeks = true; q.tilt = -1; q.eyes = (Math.floor(tt / 500) % 2) ? "happy" : "open"; },
      smug: function (q, tt) { q.arms = "hips"; q.tilt = 1; q.eyes = "smug"; q.brows = "ergue"; q.mouth = "smirk"; q.lean = 1; },
      angry: function (q, tt) {
        q.arms = "hips"; q.eyes = "angry"; q.brows = "bravo"; q.mouth = "flat";
        var st = Math.floor(tt / 180) % 2; q.feet = tt < 1100 ? [st ? 1.6 : 0, st ? 0 : 1.6] : null;
      },
      sad: function (q, tt) { q.nod = 1; q.eyes = "tired"; q.mouth = "sad"; },
      hug: function (q, tt) { q.arms = tt < 420 ? "out" : "hug"; q.eyes = "happy"; q.cheeks = true; q.mouth = "cat"; q.sx = tt >= 420 && tt < 700 ? 1.05 : 1; q.sy = tt >= 420 && tt < 700 ? 0.96 : 1; },
      salute: function (q, tt) { q.arms = tt < 1400 ? "salute" : "down"; q.mouth = "flat"; q.y = tt < 160 ? -1 : 0; },
      tada: function (q, tt) { q.arms = "up"; q.eyes = "happy"; q.mouth = "open"; q.cheeks = true; if (!pulo(q, tt, 400, 6)) q.y = Math.floor(tt / 333) % 2 ? -1 : 0; },
      point: function (q, tt) { q.arms = side() < 0 ? "pointL" : "pointR"; q.look = side(); q.lean = side(); q.brows = "ergue"; },
      facepalm: function (q, tt) { q.arms = "facepalm"; q.eyes = "closed"; q.nod = 1; q.mouth = "flat"; },
      shock: function (q, tt) {
        q.eyes = "wide"; q.mouth = "o"; q.brows = "ergue";
        if (tt < 260) { q.y = arc(tt / 260, 5); q.arms = "out"; q.sx = 0.94; q.sy = 1.06; }
      },
      yawn: function (q, tt) { q.arms = tt < 1500 ? "yawn" : "down"; q.eyes = tt < 1700 ? "closed" : "open"; q.mouth = tt < 1500 ? "big" : "flat"; q.noTalk = tt < 1500; },
      bow: function (q, tt) { if (tt < 800) { q.sy = 0.86; q.nod = 2; q.eyes = "closed"; } else { q.eyes = "happy"; } },
      clap: function (q, tt) { q.arms = "clap"; q.eyes = "happy"; q.mouth = "open"; q.cheeks = true; q.y = (Math.floor(tt / 220) % 2) ? -1 : 0; },
      dance: function (q, tt) {
        var sd = Math.floor(tt / 260) % 2;
        q.arms = sd ? "danceR" : "danceL"; q.x = sd ? 2 : -2; q.look = sd ? 1 : -1; q.eyes = "happy"; q.y = (Math.floor(tt / 130) % 2) ? -1 : 0;
        q.feet = [sd ? 1.5 : 0, sd ? 0 : 1.5];
      },
      toss: function (q, tt) {                             // joga a moeda e acompanha com o olho
        var k = clamp(tt / 1100, 0, 1);
        q.arms = k < 0.92 ? "toss" : "catch"; q.eyes = "wide"; q.mouth = "o"; q.nod = k < 0.9 ? -1 : 0;
        if (k < 0.96) q.prop = { type: "coin", y: Math.sin(k * Math.PI) * 26 };
      },
      dice: function (q, tt) {
        if (tt < 600) { q.arms = "mash"; q.x = (Math.floor(tt / 60) % 2) ? 1 : -1; q.eyes = "focus"; }
        else { q.arms = "pointR"; q.eyes = "wide"; var k = clamp((tt - 600) / 700, 0, 1); if (k < 1) q.prop = { type: "dice", x: k * 10, y: Math.sin(k * Math.PI) * 8 - k * 14 }; }
      },
      watch: function (q, tt) { q.arms = "watch"; q.nod = 1; q.look = -1; q.mouth = "flat"; },
      peek: function (q, tt) { var sd = Math.floor(tt / 700) % 2 ? 1 : -1; q.look = sd; q.tilt = sd; q.lean = sd; q.brows = "ergue"; }
    };
    var GESTO_SOM = { wave: "oi", tada: "tada", toss: "moeda", dice: "dado", shock: "ui", facepalm: "bonk", laugh: "riso",
                      love: "coracao", hug: "coracao", salute: "placa", think: "hmm", clap: "palmas" };
    function gestureCue(g) {
      if (GESTO_SOM[g]) sfx(GESTO_SOM[g]);
      if (g === "tada") fx.spawn("confetti", 12, 56, 46, { spread: 36, power: 70 });
      if (g === "love" || g === "hug") fx.spawn("heart", 4, 56, 66, { spread: 26 });
      if (g === "think") glyph("q", 1.2);
      if (g === "shock") glyph("e");
      if (g === "angry") glyph("anger");
      if (g === "dance") for (var i = 0; i < 3; i++) fx.spawn("note", 1, 40 + Math.random() * 30, 66);
    }

    function falaScript(p) {
      var d = p.data, segs = d.segs || [], T = M.falaTiming(segs), cues = [];
      segs.forEach(function (s, i) {
        var tm = T.segs[i];
        cues.push({ at: tm.at, fn: function () { o.say(s.text, { hold: tm.hold + (i === segs.length - 1 ? 500 : 0), thought: !!d.thought, cinema: !!d.cinema }); gestureCue(s.gesture); } });
      });
      if (d.fx === "heart") cues.push({ at: 200, fn: function () { fx.spawn("heart", 5, 56, 68, { spread: 30 }); } });
      if (d.fx === "party") for (var k = 0; k < 4; k++) (function (k) {
        cues.push({ at: 150 + k * 600, fn: function () { fx.spawn("confetti", 14, 56, 44, { spread: 40 }); } });
      })(k);
      if (d.sfx === "piada" && T.segs[1]) cues.push({ at: T.segs[1].at + T.segs[1].type + 120, fn: function () { sfx("rimshot"); } });
      else if (d.sfx && d.sfx !== "piada" && d.sfx !== "moeda" && d.sfx !== "dado") cues.push({ at: 60, fn: function () { sfx(d.sfx); } });
      return {
        cues: cues,
        pose: function (t) {
          var i = 0;
          while (i < segs.length - 1 && t >= T.segs[i + 1].at) i++;
          var q = base(), tm = T.segs[i] || { at: 0, type: 0, hold: 0 };
          var g = GESTO[segs[i] && segs[i].gesture] || GESTO.talk;
          g(q, Math.max(0, t - tm.at), tm.type, tm.type + tm.hold);
          if (D.fatigue === "exausto") { q.sx = 1.08; q.sy = 0.9; q.y = 0; }
          return q;
        }
      };
    }

    cenas = M.cenasCuidado ? M.cenasCuidado({
      base: base, pulo: pulo, fx: fx, sfx: sfx, say: function (txt) { if (txt) o.say(txt); }, side: side, glyph: glyph,
      form: function () { return o.form ? o.form() : "neutro"; }, edges: o.edges, scale: o.scale,
      layout: function () { return o.layout ? o.layout() : null; }
    }) : null;
    function buildScript(p) {
      if (p.kind === "cuidar" && cenas) { if (p.data.acao === "banho" && p.data.ok) D.brilhoAte = 1; return cenas.cuidar(p); }
      if (p.kind === "renascer") { D.fenixAte = 1; return renascerScript(p); }
      if (p.kind === "fala") return falaScript(p);
      if (p.kind === "evolve") return evolveScript(p);
      if (p.kind === "adbreak") return adbreakScript(p);
      if (p.kind === "mascotReward") return simpleScript(p, { alimentar: "eat", carinho: "love", danca: "dance" }[p.data.action] || "happy");
      if (p.sign) return signScript(p);
      if (p.kind === "susto") return sustoScript(p);
      if (p.kind === "command") return simpleScript(p, p.data.action);
      if (p.kind === "keyword") return simpleScript(p, p.data.action === "love" ? "kw_love" : p.data.action);
      return simpleScript(p, p.kind);
    }

    /* ---------- trejeitos: pequenas coisas que ele faz sozinho ---------- */
    var BITS = {
      // de todo mundo
      olhar:    { dur: 2400, pose: function (q, tt, dur) { var sd = tt < dur * 0.45 ? -1 : tt < dur * 0.9 ? 1 : 0; q.look = sd; q.tilt = sd; q.brows = "ergue"; } },
      espreguica: { dur: 1900, pose: function (q, tt, dur) { q.arms = "stretch"; q.sy = 1.05; q.eyes = "closed"; q.mouth = tt < dur * 0.7 ? "big" : "flat"; } },
      coca:     { dur: 1700, pose: function (q, tt) { q.arms = "scratch"; q.tilt = 1; q.look = -1; q.mouth = "flat"; } },
      bocejo:   { dur: 2000, sfx: "bocejo", pose: function (q, tt, dur) { q.arms = "yawn"; q.eyes = "closed"; q.mouth = tt < dur * 0.75 ? "big" : "flat"; q.sy = 1.02; } },
      batePe:   { dur: 2300, pose: function (q, tt) { q.arms = "hips"; q.look = -side(); q.feet = [0, (Math.floor(tt / 190) % 2) ? 1.6 : 0]; q.mouth = "flat"; } },
      relogio:  { dur: 1900, pose: function (q, tt) { q.arms = "watch"; q.nod = 1; q.look = -1; q.mouth = "flat"; } },
      aceno:    { dur: 1500, sfx: "oi", pose: function (q, tt) { q.arms = "wave"; q.eyes = "happy"; q.cheeks = true; q.look = side(); } },
      pulinho:  { dur: 950, pose: function (q, tt) { pulo(q, tt % 475, 475, 4); q.eyes = "happy"; } },
      // zoeiro
      arminha:  { dur: 2000, pose: function (q, tt) { q.arms = (Math.floor(tt / 500) % 2) ? "pointL" : "pointR"; q.look = (Math.floor(tt / 500) % 2) ? -1 : 1; q.eyes = "smug"; q.mouth = "grin"; q.lean = q.look; } },
      moonwalk: { dur: 2200, pose: function (q, tt, dur) { q.walk = tt / 90; q.walkDir = 1; q.x = Math.round(Math.sin(tt / dur * Math.PI * 2) * -4); q.lean = 1.5; q.eyes = "smug"; q.arms = "hips"; } },
      risadinha:{ dur: 1300, sfx: "riso", pose: function (q, tt) { q.x = (Math.floor(tt / 70) % 2) ? 1 : -1; q.eyes = "happy"; q.mouth = "open"; q.arms = "belly"; } },
      // carinhoso
      beijo:    { dur: 1700, sfx: "coracao", start: function () { fx.spawn("heart", 3, 56, 66, { spread: 24 }); }, pose: function (q, tt) { q.arms = "cheek"; q.eyes = "happy"; q.cheeks = true; q.mouth = "cat"; q.y = (Math.floor(tt / 280) % 2) ? -1 : 0; } },
      giro:     { dur: 1200, pose: function (q, tt, dur) { pulo(q, tt, dur, 6); q.arms = "out"; q.eyes = "happy"; q.cheeks = true; q.look = [-1, 0, 1, 0][Math.floor(tt / 167) % 4]; } },
      autoAbraco: { dur: 1700, pose: function (q, tt) { q.arms = "hug"; q.eyes = "closed"; q.cheeks = true; q.tilt = (Math.floor(tt / 420) % 2) ? 1 : -1; } },
      // gamer
      apertar:  { dur: 2300, pose: function (q, tt) { q.arms = "mash"; q.eyes = "focus"; q.brows = "focado"; q.mouth = "flat"; q.x = (Math.floor(tt / 80) % 2) ? 1 : 0; q.nod = 1; } },
      ggzinho:  { dur: 1300, sfx: "sobe", pose: function (q, tt, dur) { q.arms = "flex"; q.mouth = "grin"; q.eyes = "happy"; pulo(q, tt, 520, 4); } },
      // magnata
      moedas:   { dur: 2500, sfx: "moeda", start: function () { fx.spawn("sparkle", 3, 60, 70, { spread: 16 }); }, pose: function (q, tt) { q.arms = "count"; q.nod = 1; q.eyes = "smug"; q.mouth = "smirk"; q.prop = { type: "coin", x: -4, y: 3 + (Math.floor(tt / 300) % 2) * 3 }; } },
      cartola:  { dur: 1500, pose: function (q, tt) { q.arms = "tip"; q.eyes = "happy"; q.nod = tt < 700 ? 1 : 0; q.mouth = "smirk"; } },
      // ranzinza
      cafe:     { dur: 2800, sfx: "gole", pose: function (q, tt) { q.arms = "coffee"; q.eyes = tt < 2000 ? "sleep" : "open"; q.mouth = "flat"; } },
      resmunga: { dur: 2100, start: function () { glyph("anger"); }, pose: function (q, tt) { q.arms = "hips"; q.tilt = (Math.floor(tt / 160) % 2) ? 1 : -1; q.brows = "bravo"; q.eyes = "closed"; q.mouth = "sad"; } },
      lombar:   { dur: 2000, pose: function (q, tt) { q.arms = "hips"; q.sy = 1.03; q.lean = -1.5; q.eyes = "closed"; q.mouth = "wavy"; } },
      // nojento
      barriga:  { dur: 1900, pose: function (q, tt) { q.arms = "belly"; q.armJitter = 1; q.eyes = "happy"; q.mouth = "tongue"; q.x = (Math.floor(tt / 150) % 2) ? 1 : 0; } },
      arroto:   { dur: 1400, sfx: "arroto", start: function () { fx.spawn("drip", 3, 60, 66, { spread: 8 }); }, pose: function (q, tt) { q.mouth = tt < 800 ? "big" : "tongue"; q.eyes = tt < 800 ? "wide" : "happy"; q.sx = tt < 300 ? 1.06 : 1; q.sy = tt < 300 ? 0.95 : 1; q.noTalk = true; } },
      nariz:    { dur: 2300, pose: function (q, tt) { if (tt < 1500) { q.arms = "nose"; q.eyes = "closed"; q.tilt = 1; } else { q.arms = side() < 0 ? "pointL" : "pointR"; q.eyes = "happy"; } } },
      // baixinho
      boxe:     { dur: 2200, pose: function (q, tt) { var sd = Math.floor(tt / 220) % 2; q.arms = sd ? "punchL" : "punchR"; q.eyes = "focus"; q.brows = "bravo"; q.mouth = "flat"; q.feet = [sd ? 1 : 0, sd ? 0 : 1]; q.x = sd ? -1 : 1; } },
      muque:    { dur: 1700, pose: function (q, tt) { q.arms = "flex"; q.mouth = "grin"; q.eyes = "happy"; q.brows = "bravo"; q.sy = 1.03; } },
      pulaAlto: { dur: 1500, pose: function (q, tt) { pulo(q, tt % 750, 750, 9); q.arms = "up"; q.eyes = "focus"; q.mouth = "flat"; } },
      // alto
      bateCabeca: { dur: 2200, sfx: "bonk", pose: function (q, tt) { if (tt < 500) { q.y = arc(tt / 500, 3); q.eyes = "wide"; } else if (tt < 1700) { q.stars = true; q.eyes = "dizzy"; q.mouth = "wavy"; q.arms = "scratch"; } } }
    };
    if (cenas) for (var cb in cenas.bits) BITS[cb] = cenas.bits[cb];
    var COMUNS = ["olhar", "olhar", "coca", "espreguica", "pulinho", "aceno", "relogio"];
    var BITS_FORMA = {
      neutro: ["olhar", "coca", "espreguica", "batePe", "relogio", "aceno", "pulinho", "bocejo"],
      zoeiro: ["arminha", "arminha", "moonwalk", "moonwalk", "risadinha", "risadinha"],
      carinhoso: ["beijo", "beijo", "giro", "giro", "autoAbraco", "aceno"],
      gamer: ["apertar", "apertar", "apertar", "ggzinho", "ggzinho"],
      magnata: ["moedas", "moedas", "cartola", "cartola", "relogio"],
      ranzinza: ["cafe", "cafe", "resmunga", "resmunga", "lombar", "bocejo"],
      nojento: ["barriga", "barriga", "arroto", "nariz", "nariz"],
      baixinho: ["boxe", "boxe", "muque", "pulaAlto", "pulaAlto", "batePe"],
      alto: ["espreguica", "espreguica", "bocejo", "bocejo", "bateCabeca"]
    };
    // jeito de andar de cada um: [velocidade em px lógicos/s, ritmo do passo, vontade de passear]
    var ANDAR = { neutro: [15, 11, 1], zoeiro: [21, 14, 1.6], carinhoso: [16, 13, 1.2], gamer: [13, 11, 0.5], magnata: [9, 8, 0.7],
                  ranzinza: [8, 8, 0.4], nojento: [10, 9, 0.8], baixinho: [18, 17, 1.1], alto: [12, 7, 0.8] };
    function formKey() { return o.form ? o.form() : "neutro"; }
    function pickBit() {
      var pedido = cenas && cenas.pede(D.care, o.mudo ? o.mudo() : false);      // falta alguma coisa? às vezes ele pede sem falar (mudo: é o único jeito, então pede mais)
      if (pedido && pedido !== D.idle.lastBit) { D.idle.lastBit = pedido; return pedido; }
      var list = (BITS_FORMA[formKey()] || BITS_FORMA.neutro).concat(formKey() === "neutro" ? [] : COMUNS);
      if (D.fatigue === "cansado") list = list.concat(["bocejo", "bocejo", "espreguica"]);
      if (D.mood === "animado") list = list.concat(["pulinho", "pulinho", "aceno"]);
      var name = list[Math.floor(Math.random() * list.length)];
      if (name === D.idle.lastBit) name = list[Math.floor(Math.random() * list.length)];
      D.idle.lastBit = name;
      return name;
    }

    /* ---------- ocioso ---------- */
    function idlePose(t) {
      var q = base(), I = D.idle;
      var dt = Math.min(120, Math.max(0, t - I.lastT)); I.lastT = t;
      if (!I.init) { I.init = true; I.bitAt = t + rnd(5000, 9000); I.roamAt = t + rnd(14000, 24000); }
      var quirk = formSpec().idle || {};
      var slow = D.fatigue === "exausto" ? 1.6 : D.fatigue === "cansado" ? 1.3 : 1;
      if (quirk.bobFaster) slow *= 0.7;
      if (D.mood === "sono") {
        q.eyes = "sleep"; q.mouth = "o"; q.sweat = false; q.nod = 1;
        q.sit = true; q.dormindo = true;                    // dorme sentado; a respiração funda vem da camada de vida
        if (t >= I.zAt) { I.zAt = t + 1500; fx.spawn("zzz", 1, 66, 72); }
        I.bit = null; I.walkTo = null;
        return q;
      }
      if (o.cinema && o.cinema()) {         // assistindo o filme: quieto, de vez em quando come pipoca
        I.bit = null; I.walkTo = null;
        if (!I.popAt) I.popAt = t + 4000;
        if (t >= I.popAt && t < I.popAt + 1500) q.arms = (Math.floor((t - I.popAt) / 250) % 3 === 2) ? "down" : "popcorn";
        else if (t >= I.popAt + 1500) I.popAt = t + 7000 + Math.random() * 6000;
        if (t >= I.lookAt) { I.look = [-1, 0, 0, 1][Math.floor(Math.random() * 4)]; I.lookAt = t + 5000 + Math.random() * 5000; }
        q.look = I.look;
        return q;
      }

      if (D.care && D.care.morto) { I.walkTo = null; I.x = 0; I.roamAt = t + 8000; }      // fantasma não sai de cima das cinzas

      /* passeio: anda até um ponto, para, olha em volta, uma hora volta */
      var AN = ANDAR[formKey()] || ANDAR.neutro;
      if (I.walkTo != null) {
        var dir = I.walkTo > I.x ? 1 : -1, sp = AN[0] / slow;
        if (I.walkT0 == null) I.walkT0 = t;
        // sai devagar (primeiro passo curto) e freia nos últimos pixels, em vez de ligar e desligar
        var ease = Math.min(1, 0.25 + (t - I.walkT0) / 320) * Math.min(1, 0.3 + Math.abs(I.walkTo - I.x) / 7);
        I.x += dir * sp * ease * dt / 1000; I.phase += AN[1] * (0.45 + 0.55 * ease) * dt / 1000;
        if ((dir > 0 && I.x >= I.walkTo) || (dir < 0 && I.x <= I.walkTo)) {
          I.x = I.walkTo; I.walkTo = null; I.walkT0 = null;
          I.roamAt = t + rnd(PAS.pausaMin || 22000, PAS.pausaMax || 55000) / AN[2];
          I.bitAt = Math.min(I.bitAt, t + rnd(900, 2500)); I.look = 0;
        }
        q.roamX = I.x; q.walk = I.phase; q.walkDir = dir; q.look = dir; q.lean = dir * 1.2 * ease; q.andando = true;
        q.y = Math.abs(Math.sin(I.phase)) > 0.75 ? -1 : 0;                  // sobe 1 px na passagem do passo (o pé de apoio não sai do chão)
        if (formKey() === "carinhoso") q.y = -Math.round(Math.abs(Math.sin(I.phase)) * 2.4);      // saltitando
        if (formKey() === "nojento" && Math.random() < 0.06) fx.spawn("drip", 1, 56 - dir * 6, 98);
        if (formKey() === "zoeiro") q.arms = "hips";
        if (formKey() === "gamer" || formKey() === "ranzinza") q.noSwing = true;        // mãos ocupadas (controle, caneca)
        return q;
      }

      /* trejeito em andamento */
      if (I.bit) {
        var b = BITS[I.bit.name], tt = t - I.bit.t0;
        if (tt >= I.bit.dur) { I.bit = null; I.bitAt = t + rnd(7000, 15000) * slow; }
        else { q.y = 0; b.pose(q, tt, I.bit.dur, t); return q; }
      }

      q.parado = true;                               // nada de quicar: quem dá vida aqui é a respiração (stage/anima.js)
      if (t >= I.lookAt) {
        I.look = [-1, 0, 0, 1][Math.floor(Math.random() * 4)];
        I.lookAt = t + (quirk.lookEvery || 1800) + Math.random() * (quirk.lookEvery ? 900 : 2600);
      }
      q.look = I.look;
      if (t - I.perkAt < 650) {                 // alguém falou no chat: ele dá uma olhadinha
        q.look = I.perkLook; q.brows = "ergue";
        if (t - I.perkAt < 170) q.nod = -1;                 // levanta a cabeça
      }
      if (D.mood === "animado") {
        if (Math.floor(t / 1500) % 3 === 0) q.mouth = "open";
        if (t >= I.hopAt && t < I.hopAt + 340) pulo(q, t - I.hopAt, 340, 3);
        else if (t >= I.hopAt + 340) I.hopAt = t + 2200 + Math.random() * 2000;
      }
      if (D.fatigue === "cansado") { q.eyes = (Math.floor(t / 2200) % 3 === 0) ? "open" : "tired"; }
      if (D.fatigue === "exausto") { q.sx = 1.1; q.sy = 0.87; q.y = 0; q.eyes = "tired"; q.mouth = (Math.floor(t / 380) % 2) ? "pant" : "wavy"; }

      /* hora de fazer alguma coisa? */
      if (D.fatigue !== "exausto" && !(o.talking && o.talking())) {
        if (t >= I.roamAt && PAS.ativo !== false && o.roamRange) {
          var rg = o.roamRange();
          if (rg && rg.max - rg.min >= 16) {
            var target = (Math.abs(I.x) > 6 && Math.random() < 0.45) ? 0 : rnd(rg.min, rg.max);
            target = Math.round(clamp(target, rg.min, rg.max));
            if (Math.abs(target - I.x) >= 12) { I.walkTo = target; I.phase = 0; }
            else I.roamAt = t + 4000;
          } else I.roamAt = t + 30000;
        } else if (t >= I.bitAt) {
          var name = pickBit(), bit = BITS[name];
          I.bit = { name: name, t0: t, dur: bit.dur * (D.fatigue === "cansado" ? 1.2 : 1) };
          if (bit.sfx) sfx(bit.sfx);
          if (bit.start) bit.start();
        }
      }
      return q;
    }

    /* ---------- API ---------- */
    return {
      perform: function (p, now) {
        if (D.cur) o.setSign(null);
        D.cur = { p: p, s: buildScript(p) };
        D.t0 = now;
        D.idle.bit = null;
      },
      frame: function (now) {
        var q;
        if (D.cur) {
          var t = now - D.t0;
          D.cur.s.cues.forEach(function (c) { if (!c.done && t >= c.at) { c.done = true; c.fn(); } });
          if (t >= D.cur.p.duration) {
            o.setSign(null); D.cur = null;
            var I = D.idle; I.lastT = now;                 // acabou de se apresentar: respira antes de inventar moda
            I.bitAt = Math.max(I.bitAt, now + rnd(2500, 5000)); I.roamAt = Math.max(I.roamAt, now + rnd(4000, 8000));
            q = idlePose(now);
          }
          else q = D.cur.s.pose(t);
        } else q = idlePose(now);
        if (q.roamX == null) q.roamX = D.idle.x;
        // biotipo (muda devagar com o cuidado) e morte (fantasma flutuando em cima das cinzas até renascer)
        if (D.care && D.care.bio && !q.bio) q.bio = D.care.bio;
        if (D.care && D.care.morto && !(D.cur && D.cur.s.semFantasma)) {
          q.ghost = true; q.noBreath = true; q.sit = false; q.walk = null; q.andando = false; q.dirt = 0; q.bellyAdd = 0;
          q.y = (q.y || 0) - 4 - (Math.floor(now / 520) % 2);                       // flutua
          q.cinzas = { brasa: D.care.brasa / (D.care.bitsParaRenascer || 100), x: -(q.screenX || 0) / (o.scale || 4) };
          if (q.parado && (q.mouth == null || q.mouth === "smile")) q.mouth = "flat";
        }
        if (D.fenixAte === 1 && !D.cur) D.fenixAte = now + 90000;                   // recém-renascido: solta faísca por um tempo
        if (D.fenixAte > 1 && now < D.fenixAte && !D.cur && now >= (D.fenixEm || 0)) {
          D.fenixEm = now + 700 + Math.random() * 900; var hf = head();
          fx.spawn("chama", 1, hf.x + (Math.random() - 0.5) * 14, hf.top + 2, { vx: (Math.random() - 0.5) * 8, vy: -22, life: 0.5 });
        }
        if (D.care && D.care.bio && D.care.bio.afeto < -0.6 && q.parado && !D.cur && (q.mouth == null || q.mouth === "smile")) q.mouth = "sad";
        // como ele está sendo cuidado aparece no corpo: sujo (manchas, fedor, moscas), estufado (barrigão), limpinho (brilho)
        var cf = D.care && D.care.flags;
        if (cf) {
          if (!q.hud && (o.barras ? o.barras() : CU.painel === "sempre") && !(o.cinema && o.cinema()) && !q.sign && !q.screenX && !q.hidden) q.hud = D.care.morto ? { brasa: D.care.brasa / (D.care.bitsParaRenascer || 100) } : { v: D.care.v };     // medidores fixos ao lado dele
          // sem banho ele vai ficando nojento aos poucos: 1 = umas manchas (<50) · 2 = manchado e fedendo (<25) · 3 = com moscas (<10)
          if (q.dirt == null) { var lv = D.care.v.limpeza; q.dirt = lv < 10 ? 3 : lv < 25 ? 2 : lv < 50 ? 1 : 0; }
          // e a cara acompanha o que falta (só parado, sem cena): fome fecha a cara, tédio pesa o olho, carência entristece
          if (!D.cur && !D.idle.bit && q.parado) {
            if (cf.faminto && !cf.drama && (q.mouth == null || q.mouth === "smile")) q.mouth = "flat";
            if (cf.entediado && (q.eyes == null || q.eyes === "open")) q.eyes = "tired";
            if (cf.carente && (q.mouth == null || q.mouth === "smile")) { q.mouth = "sad"; if (q.brows == null) q.brows = "ergue"; }
          }
          if (q.bellyAdd == null && cf.empanturrado) q.bellyAdd = 3;
          if (cf.drama && !D.cur && !D.idle.bit && q.parado && (q.mouth == null || q.mouth === "smile")) q.mouth = "sad";
          if (D.brilhoAte === 1 && !D.cur) D.brilhoAte = now + 45000;
          if (D.brilhoAte > 1 && now < D.brilhoAte && cf.limpinho && now >= (D.brilhoEm || 0)) {
            D.brilhoEm = now + 1300 + Math.random() * 1200; var hb = head();
            fx.spawn("sparkle", 1, hb.x + (Math.random() - 0.5) * 30, hb.top + 6 + Math.random() * 30);
          }
        }
        // camada de vida: respira, pisca, olha antes de virar, troca o peso de perna, boca pela letra
        var falando = o.talking && o.talking();
        return anima.apply(q, now, {
          mood: D.mood, fatigue: D.fatigue, parado: !!q.parado && !D.cur && !D.idle.bit, andando: !!q.andando, dormindo: !!q.dormindo,
          rapido: !!(formSpec().idle || {}).bobFaster, boca: falando ? (o.boca ? o.boca() : (Math.floor(now / 166) % 2 ? "a" : "i")) : undefined
        });
      },
      setMood: function (m) {
        var wasSleep = D.mood === "sono";
        D.mood = m.mood; D.fatigue = m.fatigue;
        if (m.mood === "sono" && !wasSleep && !D.cur) { say("sleep"); sfx("bocejo"); }
      },
      /* o chat se mexeu: ele dá uma olhadinha (não mais que uma vez a cada 2,5 s) */
      nudge: function (now) {
        var I = D.idle;
        if (now - I.perkAt < 2500) return;
        I.perkAt = now; I.perkLook = Math.random() < 0.75 ? side() : -side();
      },
      roam: function () { return D.idle.x; },
      goHome: function () { D.idle.x = 0; D.idle.walkTo = null; },
      bit: function (name, now) { if (BITS[name] && !D.cur) { D.idle.walkTo = null; D.idle.bit = { name: name, t0: now, dur: BITS[name].dur }; if (BITS[name].start) BITS[name].start(); if (BITS[name].sfx) sfx(BITS[name].sfx); } },
      walkTo: function (x) { if (!D.cur) { D.idle.walkTo = x; D.idle.bit = null; } },
      bits: function () { return Object.keys(BITS); },
      setAccessory: function (a) { D.accessory = a; },
      accessory: function () { return D.accessory; },
      busy: function () { return !!D.cur; },
      anima: anima,
      setCare: function (e) { D.care = e; },
      /* pedido sem palavras, na hora (uma necessidade piorou e ele está mudo): careta + balão de pensamento. true se fez. */
      pedeMudo: function (need, est, now) {
        if (!cenas || D.cur || D.idle.bit || D.mood === "sono" || (o.cinema && o.cinema()) || (D.care && D.care.morto)) return false;
        var nome = cenas.pedidoDe(need, est); if (!BITS[nome]) return false;
        this.bit(nome, now); D.idle.lastBit = nome; return true;
      },
      say: say
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
