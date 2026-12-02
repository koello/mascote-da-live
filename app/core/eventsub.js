/* ==================================================================
   core/eventsub.js — EVENTOS OFICIAIS DA TWITCH EM TEMPO REAL
   Cliente do EventSub por WebSocket (o jeito oficial sem servidor):
   1. conecta em wss://eventsub.wss.twitch.tv/ws
   2. recebe "session_welcome" com o id da sessão
   3. inscreve cada tipo de evento pela API (tem 10 s para isso)
   4. recebe "notification" com o evento; "session_keepalive" mantém vivo
   5. "session_reconnect": troca de servidor sem perder as inscrições
   6. sem notícia além do tempo combinado: reconecta do zero
   Limites (por token): 3 conexões, 300 inscrições, custo 10 — usamos ~30, custo 0.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  /* Plano de inscrições: tipo, versão, condição e a permissão que cada um exige.
     "any" = qualquer uma das permissões da lista basta. */
  M.eventSubPlan = function (bid, uid) {
    var B = { broadcaster_user_id: bid }, BU = { broadcaster_user_id: bid, user_id: uid },
        BM = { broadcaster_user_id: bid, moderator_user_id: uid };
    return [
      { type: "channel.chat.message", version: "1", condition: BU, any: ["user:read:chat"] },
      { type: "channel.chat.notification", version: "1", condition: BU, any: ["user:read:chat"] },
      { type: "channel.chat.clear", version: "1", condition: BU, any: ["user:read:chat"] },
      { type: "channel.bits.use", version: "1", condition: B, any: ["bits:read"] },
      { type: "channel.follow", version: "2", condition: BM, any: ["moderator:read:followers"] },
      { type: "channel.raid", version: "1", condition: { to_broadcaster_user_id: bid }, any: [] },
      { type: "channel.raid", version: "1", condition: { from_broadcaster_user_id: bid }, any: [] },
      { type: "channel.channel_points_custom_reward_redemption.add", version: "1", condition: B, any: ["channel:read:redemptions", "channel:manage:redemptions"] },
      { type: "channel.hype_train.begin", version: "2", condition: B, any: ["channel:read:hype_train"] },
      { type: "channel.hype_train.progress", version: "2", condition: B, any: ["channel:read:hype_train"] },
      { type: "channel.hype_train.end", version: "2", condition: B, any: ["channel:read:hype_train"] },
      { type: "channel.poll.begin", version: "1", condition: B, any: ["channel:read:polls", "channel:manage:polls"] },
      { type: "channel.poll.end", version: "1", condition: B, any: ["channel:read:polls", "channel:manage:polls"] },
      { type: "channel.prediction.begin", version: "1", condition: B, any: ["channel:read:predictions", "channel:manage:predictions"] },
      { type: "channel.prediction.lock", version: "1", condition: B, any: ["channel:read:predictions", "channel:manage:predictions"] },
      { type: "channel.prediction.end", version: "1", condition: B, any: ["channel:read:predictions", "channel:manage:predictions"] },
      { type: "channel.ad_break.begin", version: "1", condition: B, any: ["channel:read:ads"] },
      { type: "channel.goal.begin", version: "1", condition: B, any: ["channel:read:goals"] },
      { type: "channel.goal.progress", version: "1", condition: B, any: ["channel:read:goals"] },
      { type: "channel.goal.end", version: "1", condition: B, any: ["channel:read:goals"] },
      { type: "channel.charity_campaign.donate", version: "1", condition: B, any: ["channel:read:charity"] },
      { type: "stream.online", version: "1", condition: B, any: [] },
      { type: "stream.offline", version: "1", condition: B, any: [] },
      { type: "channel.update", version: "2", condition: B, any: [] },
      { type: "channel.shoutout.create", version: "1", condition: BM, any: ["moderator:read:shoutouts", "moderator:manage:shoutouts"] },
      { type: "channel.shoutout.receive", version: "1", condition: BM, any: ["moderator:read:shoutouts", "moderator:manage:shoutouts"] },
      { type: "channel.ban", version: "1", condition: B, any: ["channel:moderate"] },
      { type: "channel.vip.add", version: "1", condition: B, any: ["channel:read:vips", "channel:manage:vips"] },
      { type: "channel.moderator.add", version: "1", condition: B, any: ["moderation:read", "channel:manage:moderators"] },
      { type: "channel.shared_chat.begin", version: "1", condition: B, any: [] },
      { type: "channel.shared_chat.end", version: "1", condition: B, any: [] }
    ];
  };

  M.planForScopes = function (plan, scopes) {
    var have = {};
    (scopes || []).forEach(function (s) { have[s] = 1; });
    return plan.filter(function (p) { return !p.any.length || p.any.some(function (s) { return have[s]; }); });
  };

  M.createEventSub = function (o) {
    var WS = o.WebSocket || root.WebSocket;
    var fetchFn = o.fetch || (root.fetch && root.fetch.bind(root));
    var setT = o.setTimeout || root.setTimeout.bind(root), clearT = o.clearTimeout || root.clearTimeout.bind(root);
    var wsUrl = o.wsUrl || "wss://eventsub.wss.twitch.tv/ws?keepalive_timeout_seconds=30";
    var helix = (o.helix || "https://api.twitch.tv/helix").replace(/\/$/, "");
    var S = {
      ws: null, old: null, session: null, keepalive: 30, watchdog: null, stopped: true,
      backoff: 0, seen: [], seenSet: {}, ok: {}, failed: {}, connected: false, lastMsgAt: 0
    };
    function status(st, info) { if (o.onStatus) o.onStatus(st, info || {}); }

    function remember(id) {
      if (!id) return false;
      if (S.seenSet[id]) return true;            // a Twitch pode reenviar: ignora repetido
      S.seenSet[id] = 1; S.seen.push(id);
      if (S.seen.length > 300) delete S.seenSet[S.seen.shift()];
      return false;
    }

    function armWatchdog() {
      if (S.watchdog) clearT(S.watchdog);
      S.watchdog = setT(function () { status("sem_sinal"); reconnectFresh(); }, (S.keepalive + 10) * 1000);
    }

    function connect(url, isReconnect) {
      var ws;
      try { ws = new WS(url); } catch (e) { scheduleRetry(); return; }
      if (isReconnect) { S.old = S.ws; } else if (S.ws) { try { S.ws.onclose = null; S.ws.close(); } catch (e) { /* já fechado */ } }
      S.ws = ws;
      ws.onmessage = function (ev) {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        handle(m, ws, isReconnect);
      };
      ws.onclose = function (ev) {
        if (ws !== S.ws) return;                 // conexão antiga fechando depois do reconnect: normal
        S.connected = false;
        if (S.watchdog) clearT(S.watchdog);
        if (S.stopped) return;
        status("caiu", { code: ev && ev.code });
        scheduleRetry();
      };
      ws.onerror = function () { /* o onclose cuida */ };
    }

    function scheduleRetry() {
      if (S.stopped) return;
      var waits = [1000, 2000, 5000, 10000, 30000];
      var w = waits[Math.min(S.backoff, waits.length - 1)];
      S.backoff++;
      setT(function () { if (!S.stopped) connect(wsUrl, false); }, w);
    }

    function reconnectFresh() {
      if (S.stopped) return;
      S.ok = {}; S.failed = {};
      connect(wsUrl, false);
    }

    function handle(m, ws, isReconnect) {
      var meta = m.metadata || {}, pl = m.payload || {};
      S.lastMsgAt = Date.now();
      switch (meta.message_type) {
        case "session_welcome":
          S.session = pl.session.id;
          S.keepalive = pl.session.keepalive_timeout_seconds || 30;
          S.connected = true; S.backoff = 0;
          armWatchdog();
          if (isReconnect && S.old) { try { S.old.onclose = null; S.old.close(); } catch (e) { /* ok */ } S.old = null; status("reconectado"); }
          else { status("conectado", { session: S.session }); subscribeAll(); }
          break;
        case "session_keepalive":
          armWatchdog();
          break;
        case "notification":
          armWatchdog();
          if (remember(meta.message_id)) return;
          var type = meta.subscription_type || (pl.subscription && pl.subscription.type);
          if (o.onEvent) o.onEvent(type, pl.event || {}, pl.subscription || {});
          break;
        case "session_reconnect":
          status("trocando_servidor");
          connect(pl.session.reconnect_url, true);
          break;
        case "revocation":
          var st = pl.subscription || {};
          delete S.ok[st.type];
          S.failed[st.type] = st.status || "revogado";
          status("revogado", { type: st.type, reason: st.status });
          break;
      }
    }

    function subscribeOne(sub, retried) {
      return o.token().then(function (tok) {
        if (!tok) throw new Error("sem acesso");
        return fetchFn(helix + "/eventsub/subscriptions", {
          method: "POST",
          headers: { "Authorization": "Bearer " + tok, "Client-Id": o.clientId, "Content-Type": "application/json" },
          body: JSON.stringify({ type: sub.type, version: sub.version, condition: sub.condition,
                                 transport: { method: "websocket", session_id: S.session } })
        });
      }).then(function (r) {
        var label = sub.type + (sub.condition.from_broadcaster_user_id ? ":saindo" : "");
        if (r.status === 202 || r.status === 409) { S.ok[label] = true; delete S.failed[label]; return true; }
        if (r.status === 401 && !retried && o.refresh) return o.refresh().then(function (okr) { return okr ? subscribeOne(sub, true) : false; });
        S.failed[label] = r.status;
        return false;
      }, function (err) { S.failed[sub.type] = "rede"; return false; });
    }

    function subscribeAll() {
      var subs = o.subscriptions();
      // em sequência curta, para caber nos 10 s e não estourar limite de pedidos
      var chain = Promise.resolve();
      subs.forEach(function (s) { chain = chain.then(function () { return subscribeOne(s); }); });
      return chain.then(function () { status("inscrito", { ok: Object.keys(S.ok).length, failed: S.failed }); });
    }

    return {
      start: function () { S.stopped = false; connect(wsUrl, false); },
      stop: function () {
        S.stopped = true; S.connected = false;
        if (S.watchdog) clearT(S.watchdog);
        if (S.ws) { try { S.ws.onclose = null; S.ws.close(); } catch (e) { /* ok */ } }
      },
      status: function () {
        return { connected: S.connected, session: S.session, ok: Object.keys(S.ok), failed: S.failed };
      },
      _handle: function (m) { handle(m, S.ws, false); }   // testes
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
