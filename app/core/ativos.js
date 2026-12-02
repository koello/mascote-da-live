/* ==================================================================
   core/ativos.js — QUEM ESTÁ NO CHAT AGORA
   Memória curta, só desta sessão (nada vai para o disco):
   - quem falou nos últimos minutos, e quanto (para ele só falar de
     quem está presente, e para o "mais ativos");
   - quem falava muito e ficou quieto;
   - frases recentes que servem para o jogo "quem disse isso?".

   Também recebe as mensagens que vieram do histórico recente (o que
   foi dito antes de a fonte do OBS abrir): entram com a hora em que
   foram escritas, então coisa velha não conta como "agora".
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var MIN = 60000;

  M.createAtivos = function (o) {
    o = o || {};
    var now = o.now || function () { return Date.now(); };
    var limpo = o.limpo || function (w) { return !M.nameCheck || M.nameCheck(w) == null; };
    var podeCitar = o.podeCitar || function () { return true; };
    var U = {}, frases = [], MAXF = o.maxFrases || 1500;

    /* serve para o jogo? curta, sem link, sem menção, sem comando, sem palavrão, com cara de frase */
    function citavel(txt) {
      var s = String(txt || "").trim();
      if (s.length < 14 || s.length > 90) return false;
      if (s.charAt(0) === "!" || /@|https?:|www\.|\.(com|net|tv|gg|br|io)\b/i.test(s)) return false;
      var w = s.split(/\s+/);
      if (w.length < 3) return false;
      var dif = {}; w.forEach(function (x) { dif[x.toLowerCase()] = 1; });
      if (Object.keys(dif).length < Math.ceil(w.length * 0.6)) return false;          // "KEKW KEKW KEKW KEKW"
      if (!/[a-zà-ÿ]{3,}/i.test(s)) return false;
      for (var i = 0; i < w.length; i++) { var t = w[i].toLowerCase().replace(/[^a-zà-ÿ0-9]/g, ""); if (t.length >= 3 && !limpo(t)) return false; }
      return true;
    }

    /* m: { id, nick, text, ts (ms; padrão agora), rank, seguro, bot } */
    function msg(m) {
      if (!m || !m.id || m.bot) return;
      var t = m.ts || now(), u = U[m.id] || (U[m.id] = { id: m.id, nick: m.nick || m.id, ts: [], seguro: m.seguro !== false, rank: 0 });
      u.nick = m.nick || u.nick; u.seguro = m.seguro !== false; u.rank = m.rank || 0;
      if (u.ts.length && t < u.ts[u.ts.length - 1]) {      // chegou fora de ordem (histórico depois do ao vivo): entra no lugar certo
        var i = u.ts.length; while (i > 0 && u.ts[i - 1] > t) i--;
        u.ts.splice(i, 0, t);
      } else u.ts.push(t);
      if (u.ts.length > 400) u.ts.shift();
      if (u.seguro && (m.rank || 0) < 4 && citavel(m.text)) {
        var txt = String(m.text).trim();
        if (!frases.some(function (f) { return f.id === m.id && f.text === txt; })) { frases.push({ id: m.id, nick: u.nick, text: txt, ts: t }); if (frases.length > MAXF) frases.shift(); }
      }
    }
    function conta(u, de, ate) { var n = 0; for (var i = u.ts.length - 1; i >= 0 && u.ts[i] >= de; i--) if (u.ts[i] <= ate) n++; return n; }

    /* quem falou nos últimos N minutos, do que mais falou para o que menos */
    function ativos(min, k) {
      var t = now(), de = t - (min || 20) * MIN, out = [];
      for (var id in U) { var u = U[id]; if (!u.seguro) continue; var n = conta(u, de, t); if (n) out.push({ id: id, nick: u.nick, n: n, ult: u.ts[u.ts.length - 1] }); }
      out.sort(function (a, b) { return (b.n - a.n) || (b.ult - a.ult); });
      return k ? out.slice(0, k) : out;
    }
    function achar(quem) {
      if (!quem) return null;
      if (U[quem]) return U[quem];
      var q = String(quem).toLowerCase();
      for (var id in U) if (U[id].nick.toLowerCase() === q) return U[id];
      return null;
    }
    function ativo(quem, min) { var u = achar(quem); return !!u && u.ts.length > 0 && now() - u.ts[u.ts.length - 1] <= (min || 20) * MIN; }

    /* alguém que falava bastante e ficou quieto: { nick, n, haMin } ou null */
    function sumiu(quietoMin, minMsgs) {
      var t = now(), q = (quietoMin || 20) * MIN, best = null;
      for (var id in U) {
        var u = U[id], ult = u.ts[u.ts.length - 1];
        if (!u.seguro || t - ult < q || t - ult > 3 * q) continue;
        var n = conta(u, ult - 40 * MIN, ult);
        if (n >= (minMsgs || 12) && (!best || n > best.n)) best = { id: id, nick: u.nick, n: n, haMin: Math.round((t - ult) / MIN) };
      }
      return best;
    }

    /* uma frase para o "quem disse isso?": de alguém que está ativo, dita há pouco (mas não agora há pouco),
       com mais dois nomes de gente ativa como opção. Devolve { id, nick, texto, opcoes } ou null. */
    function citacao(rng, opt) {
      opt = opt || {}; rng = rng || Math.random;
      var t = now(), jan = opt.ativosMin || 45, lista = ativos(jan).filter(function (a) { return podeCitar(a.id); });
      if (lista.length < 3) return null;
      var ok = {}; lista.forEach(function (a) { ok[a.id] = a; });
      var c = frases.filter(function (f) {
        return ok[f.id] && t - f.ts >= (opt.minIdadeMs != null ? opt.minIdadeMs : 2 * MIN) && t - f.ts <= (opt.maxIdadeMs || 60 * MIN) && !f.usada;
      });
      // frase que mais de uma pessoa disse igual (bordão, meme do momento) não tem um autor só: fica de fora
      var donos = {}; frases.forEach(function (x) { var k = x.text.toLowerCase(); (donos[k] = donos[k] || {})[x.id] = 1; });
      c = c.filter(function (x) { return Object.keys(donos[x.text.toLowerCase()]).length === 1; });
      if (!c.length) return null;
      var f = c[Math.floor(rng() * c.length)]; f.usada = true;
      // as outras opções: de preferência gente que também tem frase (um nome que nunca fala seria descartado na hora)
      var temFrase = {}; frases.forEach(function (x) { temFrase[x.id] = 1; });
      var outros = lista.filter(function (a) { return a.id !== f.id && temFrase[a.id]; }), ops = [ok[f.id].nick];
      if (outros.length < 2) outros = lista.filter(function (a) { return a.id !== f.id; });
      while (ops.length < 3 && outros.length) ops.push(outros.splice(Math.floor(rng() * outros.length), 1)[0].nick);
      for (var i = ops.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), x = ops[i]; ops[i] = ops[j]; ops[j] = x; }
      return { id: f.id, nick: ok[f.id].nick, texto: f.text, opcoes: ops };
    }

    return { msg: msg, ativos: ativos, ativo: ativo, sumiu: sumiu, citacao: citacao, citavel: citavel,
             pessoas: function () { return Object.keys(U).length; }, frases: function () { return frases.length; } };
  };

  /* ---------- histórico recente: o que foi dito antes de a fonte do OBS abrir ----------
     Não existe API oficial da Twitch para mensagens passadas. Os programas de chat (Chatterino e outros) usam um
     serviço público que guarda as últimas mensagens de cada canal para mostrar quando alguém entra: é o que usamos.
     Devolve uma Promise com [{ user, text, ts, rank, firstMsg }], da mais antiga para a mais nova. Falhou? Lista vazia. */
  M.buscarRecentes = function (canal, o) {
    o = o || {};
    var f = o.fetch || (typeof fetch !== "undefined" ? fetch : null);
    if (!f || !canal || !M.ircToEvent) return Promise.resolve([]);
    var url = (o.url || "https://recent-messages.robotty.de/api/v2/recent-messages/{canal}?limit=800&hideModeratedMessages=true")
      .replace("{canal}", encodeURIComponent(String(canal).toLowerCase()));
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, o.esperaMs || 12000) : null;
    return f(url, ctl ? { signal: ctl.signal } : undefined).then(function (r) { return r.json(); }).then(function (j) {
      if (timer) clearTimeout(timer);
      var out = [];
      ((j && j.messages) || []).forEach(function (linha) {
        var ts = /(?:^@|;)tmi-sent-ts=(\d+)/.exec(linha) || /(?:^@|;)rm-received-ts=(\d+)/.exec(linha);
        var e = M.ircToEvent(linha);
        if (e && e.type === "chat" && ts) { e.ts = +ts[1]; out.push(e); }
      });
      out.sort(function (a, b) { return a.ts - b.ts; });
      return out;
    }).catch(function () { if (timer) clearTimeout(timer); return []; });
  };
  /* ---------- lives passadas: os arquivos públicos de chat (justlog / rustlog) ----------
     É o método dos jogos de "quem disse isso?" (ex.: whodunchat): serviços de terceiros guardam o chat de milhões de
     canais, dia a dia, e respondem sem login. Pedimos só os últimos dias com chat, e só o fim de cada dia (limite).
     o: { hosts, dias (janela), maxDias, porDia, fetch, agora }
     Devolve Promise { fonte, eventos } — eventos em ordem (chat, cheer, sub, raid_in), cada um com .ts. Falhou? eventos vazio. */
  M.buscarHistorico = function (canal, o) {
    o = o || {};
    var f = o.fetch || (typeof fetch !== "undefined" ? fetch : null);
    var hosts = o.hosts || ["https://logs.zonian.dev", "https://logxx.dev", "https://logs.twitchmetrics.xyz"];
    var agora = o.agora || Date.now(), janela = (o.dias || 30) * 86400000, maxDias = o.maxDias || 6, porDia = o.porDia || 1200;
    var vazio = { fonte: null, eventos: [] };
    if (!f || !canal || !M.ircToEvent) return Promise.resolve(vazio);
    canal = encodeURIComponent(String(canal).toLowerCase());
    function pega(url) {
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, o.esperaMs || 15000) : null;
      return f(url, ctl ? { signal: ctl.signal } : undefined).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
        .then(function (j) { if (timer) clearTimeout(timer); return j; }, function (e) { if (timer) clearTimeout(timer); throw e; });
    }
    function tenta(i) {
      if (i >= hosts.length) return Promise.resolve(vazio);
      var h = hosts[i];
      return pega(h + "/list?channel=" + canal).then(function (l) {
        var dias = ((l && l.availableLogs) || []).filter(function (d) { return d.day && agora - new Date(+d.year, +d.month - 1, +d.day).getTime() < janela; }).slice(0, maxDias);
        if (!dias.length) return tenta(i + 1);
        var evs = [];
        return dias.reduce(function (p, d) {
          return p.then(function () { return pega(h + "/channel/" + canal + "/" + d.year + "/" + d.month + "/" + d.day + "?json=1&reverse=1&limit=" + porDia); })
            .then(function (j) {
              ((j && j.messages) || []).forEach(function (m) {
                var e = m.raw ? M.ircToEvent(m.raw) : null, ts = Date.parse(m.timestamp);
                if (e && ts && (e.type === "chat" || e.type === "cheer" || e.type === "sub" || e.type === "raid_in")) { e.ts = ts; evs.push(e); }
              });
            }, function () { /* um dia falhou: segue com os outros */ });
        }, Promise.resolve()).then(function () {
          evs.sort(function (a, b) { return a.ts - b.ts; });
          return { fonte: h.replace(/^https?:\/\//, ""), eventos: evs, dias: dias.length };
        });
      }, function () { return tenta(i + 1); });
    }
    return tenta(0);
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createAtivos: M.createAtivos, buscarRecentes: M.buscarRecentes, buscarHistorico: M.buscarHistorico };
})(typeof window !== "undefined" ? window : globalThis);
