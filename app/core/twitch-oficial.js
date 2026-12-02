/* ==================================================================
   core/twitch-oficial.js — A CONEXÃO OFICIAL INTEIRA
   Junta: login (twitch-auth) + eventos (eventsub) + tradução (twitch-map)
   + ações pela API:
     - cria as recompensas de pontos do mascote (se o canal tiver pontos)
     - consulta o público ao vivo e avisa quando bate um marco (recorde da live)
     - marcador no VOD e mensagem no chat (só se o streamer liberou)
   Tudo opcional: sem Client ID ou sem login, o mascote segue no chat anônimo.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  var EXTRA_SCOPES = { falarNoChat: "user:write:chat", marcadores: "channel:manage:broadcast", moderacao: "channel:moderate" };

  M.scopesFromConfig = function (tc) {
    var list = (tc.escopos || []).slice();
    var ex = tc.escoposExtras || {};
    for (var k in EXTRA_SCOPES) if (ex[k] && list.indexOf(EXTRA_SCOPES[k]) < 0) list.push(EXTRA_SCOPES[k]);
    return list;
  };

  M.createOficial = function (o) {
    var tc = o.cfg || {}, pc = o.pontos || {};
    var fetchFn = o.fetch || (root.fetch && root.fetch.bind(root));
    var setI = o.setInterval || root.setInterval.bind(root);
    var helix = (o.helix || "https://api.twitch.tv/helix").replace(/\/$/, "");
    var storage = o.storage === undefined ? (function () { try { return root.localStorage; } catch (e) { return null; } })() : o.storage;
    var auth = M.createTwitchAuth({
      clientId: o.clientId, channel: o.channel, scopes: M.scopesFromConfig(tc), storage: storage,
      idBase: o.idBase, proxy: o.proxy, fetch: fetchFn, setTimeout: o.setTimeout, clearTimeout: o.clearTimeout
    });
    var S = { es: null, bid: null, ctx: { broadcasterId: null, rewardActions: {}, rewardTitles: {} },
              rewards: "—", viewers: null, live: null, bestMark: 0, esStatus: "—", lastEvents: [] };

    function status(t) { if (o.onStatus) o.onStatus(api.status(), t); }
    auth.onChange(function () { status("auth"); });

    function hasScope(s) { return (auth.status().scopes || []).indexOf(s) >= 0; }

    function api_(method, path, body) {
      return auth.token().then(function (tok) {
        if (!tok) throw new Error("sem acesso");
        var h = { "Authorization": "Bearer " + tok, "Client-Id": o.clientId };
        if (body) h["Content-Type"] = "application/json";
        return fetchFn(helix + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined });
      }).then(function (r) {
        if (r.status === 401) return auth.refresh().then(function (ok) { if (!ok) throw new Error("401"); return api_(method, path, body); });
        return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { j = null; } return { status: r.status, body: j }; });
      });
    }

    /* ---------- eventos ---------- */
    function onEvent(type, ev) {
      S.lastEvents.unshift(type); if (S.lastEvents.length > 6) S.lastEvents.pop();
      if (type === "stream.online") { S.live = true; S.bestMark = 0; S.polled = true; }
      if (type === "stream.offline") S.live = false;
      var list = M.eventSubToEvents(type, ev, S.ctx);
      list.forEach(function (e) { if (o.push) o.push(e); });
      status("evento");
    }

    function startEventSub() {
      var bid = S.bid;
      S.es = M.createEventSub({
        clientId: o.clientId, token: auth.token, refresh: auth.refresh,
        wsUrl: o.wsUrl, helix: helix, fetch: fetchFn, WebSocket: o.WebSocket,
        setTimeout: o.setTimeout, clearTimeout: o.clearTimeout,
        subscriptions: function () { return M.planForScopes(M.eventSubPlan(bid, bid), auth.status().scopes); },
        onEvent: onEvent,
        onStatus: function (st, info) { S.esStatus = st; S.esInfo = info; status("eventsub"); }
      });
      S.es.start();
    }

    /* ---------- recompensas de pontos do mascote ---------- */
    function ensureRewards() {
      var wanted = (pc.recompensas || []);
      wanted.forEach(function (r) { S.ctx.rewardTitles[r.titulo.toLowerCase()] = r.acao; });   // também casa recompensas criadas à mão com o mesmo nome
      if (!pc.criarRecompensas || !hasScope("channel:manage:redemptions") || !wanted.length) { S.rewards = "não criar"; return Promise.resolve(); }
      return api_("GET", "/channel_points/custom_rewards?broadcaster_id=" + S.bid + "&only_manageable_rewards=true").then(function (r) {
        if (r.status === 403) { S.rewards = "canal sem pontos (precisa ser Afiliado ou Parceiro)"; return; }
        if (r.status !== 200) { S.rewards = "erro " + r.status; return; }
        var have = {};
        (r.body.data || []).forEach(function (x) { have[x.title.toLowerCase()] = x; });
        var chain = Promise.resolve(), made = 0;
        wanted.forEach(function (w) {
          var ex = have[w.titulo.toLowerCase()];
          if (ex) { S.ctx.rewardActions[ex.id] = w.acao; return; }
          chain = chain.then(function () {
            return api_("POST", "/channel_points/custom_rewards?broadcaster_id=" + S.bid, {
              title: w.titulo, cost: w.custo, background_color: w.cor, is_enabled: true,
              prompt: "O mascote reage na hora.", should_redemptions_skip_request_queue: true
            }).then(function (c) {
              if (c.status === 200 && c.body && c.body.data && c.body.data[0]) { S.ctx.rewardActions[c.body.data[0].id] = w.acao; made++; }
            });
          });
        });
        return chain.then(function () { S.rewards = Object.keys(S.ctx.rewardActions).length + " recompensas do mascote" + (made ? " (" + made + " criadas agora)" : ""); status("pontos"); });
      }, function () { S.rewards = "erro de rede"; });
    }

    /* ---------- público ao vivo: marcos da live ---------- */
    function pollViewers() {
      return api_("GET", "/streams?user_id=" + S.bid).then(function (r) {
        var d = r.body && r.body.data && r.body.data[0];
        if (!d) { S.viewers = null; if (S.live) S.live = false; return; }
        S.live = true; S.viewers = d.viewer_count | 0;
        var marks = tc.marcosDePublico || [], best = 0;
        marks.forEach(function (m) { if (S.viewers >= m) best = m; });
        if (!S.polled) { S.polled = true; S.bestMark = best; }     // 1ª consulta: só marca a base (conectou no meio da live)
        else if (best > S.bestMark) {
          S.bestMark = best;
          if (o.push) o.push({ type: "aviso", kind: "viewers", count: best, dedup: "viewers:" + best + ":" + (d.started_at || "") });
        }
        status("publico");
      }, function () { /* tenta de novo no próximo ciclo */ });
    }

    /* ---------- depois de conectado ---------- */
    function go(v) {
      S.bid = v.userId; S.ctx.broadcasterId = v.userId;
      startEventSub();
      ensureRewards();
      pollViewers();
      S.viewTimer = setI(pollViewers, Math.max(30000, tc.publicoACada || 60000));
      status("conectado");
    }

    var api = {
      /* abre: usa o acesso guardado; com autoLogin, pede código se não tiver */
      start: function (autoLogin) {
        return auth.resume().then(function (v) {
          if (v) { go(v); return v; }
          if (autoLogin) return api.login();
          return null;
        });
      },
      login: function () {
        var unsub = false;
        auth.onChange(function (st) {
          if (!unsub && st.state === "conectado" && st.info) { unsub = true; go(st.info); }
        });
        return auth.start();
      },
      logout: function () { if (S.es) S.es.stop(); auth.forget(); status("saiu"); },
      /* ações */
      marker: function (desc) {
        if (!S.bid || !hasScope("channel:manage:broadcast") || S.live === false) return Promise.resolve(false);
        return api_("POST", "/streams/markers", { user_id: S.bid, description: String(desc).slice(0, 140) }).then(function (r) { return r.status === 200; });
      },
      say: function (text) {
        if (!S.bid || !hasScope("user:write:chat")) return Promise.resolve(false);
        return api_("POST", "/chat/messages", { broadcaster_id: S.bid, sender_id: S.bid, message: String(text).slice(0, 450) }).then(function (r) { return r.status === 200; });
      },
      chatOficialOk: function () { return !!(S.es && S.es.status().ok.indexOf("channel.chat.message") >= 0); },
      status: function () {
        var a = auth.status(), e = S.es ? S.es.status() : null;
        return { auth: a, eventsub: S.esStatus, ok: e ? e.ok : [], failed: e ? e.failed : {}, rewards: S.rewards,
                 viewers: S.viewers, live: S.live, last: S.lastEvents.slice() };
      },
      _onEvent: onEvent
    };
    return api;
  };
})(typeof window !== "undefined" ? window : globalThis);
