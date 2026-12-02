/* ==================================================================
   core/twitch-auth.js — LOGIN OFICIAL COM A TWITCH, SEM SERVIDOR
   Fluxo "código de dispositivo" (Device Code Grant) com app do tipo
   PÚBLICO: o overlay pede um código, o streamer digita em
   twitch.tv/activate com a conta do canal, e o overlay recebe o acesso.
   - não existe senha nem segredo no overlay (o Client ID é público);
   - o acesso dura 4 h e é renovado sozinho; a renovação vale 30 dias
     (cada live renova; ficar 30 dias sem abrir pede para conectar de novo);
   - fica guardado só no armazenamento do OBS (por canal).
   Se a Twitch bloquear a chamada direta do navegador, use a "ponte"
   (servidor/ponte-login.js): mesma coisa, só repassa e libera o CORS.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  function form(obj) {
    var p = [];
    for (var k in obj) if (obj[k] != null) p.push(encodeURIComponent(k) + "=" + encodeURIComponent(obj[k]));
    return p.join("&");
  }

  /* endereços alternativos só são aceitos em localhost (testes): evita link malicioso
     apontando o login para um servidor de terceiros */
  M.safeBase = function (url, fallback) {
    if (!url) return fallback;
    try {
      var u = new URL(url);
      if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) return url.replace(/\/$/, "");
    } catch (e) { /* inválido */ }
    return fallback;
  };

  M.createTwitchAuth = function (o) {
    o = o || {};
    var fetchFn = o.fetch || (root.fetch && root.fetch.bind(root));
    var storage = o.storage === undefined ? (function () { try { return root.localStorage; } catch (e) { return null; } })() : o.storage;
    var key = "mascote:twitch:" + (o.channel || "local");
    var idBase = (o.idBase || "https://id.twitch.tv").replace(/\/$/, "");
    var authBase = o.proxy ? o.proxy.replace(/\/$/, "") : idBase;   // device + token (podem ir pela ponte)
    var now = o.now || function () { return Date.now(); };
    var setT = o.setTimeout || root.setTimeout.bind(root), clearT = o.clearTimeout || root.clearTimeout.bind(root);
    var scopes = (o.scopes || []).join(" ");

    var S = { state: "desconectado", info: null, error: null, tok: null, poll: null, refreshing: null };
    var listeners = [];
    function emit() { listeners.forEach(function (f) { try { f(api.status()); } catch (e) { /* ignora */ } }); }
    function setState(st, extra) { S.state = st; for (var k in (extra || {})) S[k] = extra[k]; emit(); }

    function load() {
      if (!storage) return null;
      try { return JSON.parse(storage.getItem(key) || "null"); } catch (e) { return null; }
    }
    function save() {
      if (!storage) return;
      try { if (S.tok) storage.setItem(key, JSON.stringify(S.tok)); else storage.removeItem(key); } catch (e) { /* cheio ou bloqueado */ }
    }

    function post(path, body) {
      return fetchFn(authBase + path, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },   // pedido "simples": sem pré-verificação de CORS
        body: form(body)
      }).then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = JSON.parse(t); } catch (e) { j = { message: t }; }
          return { ok: r.ok, status: r.status, body: j || {} };
        });
      });
    }

    function netError(err) {
      // TypeError de fetch = rede caiu ou o navegador barrou (CORS)
      return { code: "rede", message: o.proxy ? "não consegui falar com a ponte de login" :
        "o navegador barrou o login direto (configure a ponte: twitch.ponteLogin)", detail: String(err && err.message || err) };
    }

    /* ---------- código de dispositivo ---------- */
    function start() {
      if (!o.clientId) { setState("erro", { error: { code: "sem_client_id", message: "falta o Client ID (config.twitch.clientId)" } }); return Promise.resolve(null); }
      stopPolling();
      setState("pedindo", { error: null });
      return post("/oauth2/device", { client_id: o.clientId, scopes: scopes }).then(function (r) {
        if (!r.ok || !r.body.device_code) {
          setState("erro", { error: { code: "device_" + r.status, message: r.body.message || "a Twitch recusou o pedido de código" } });
          return null;
        }
        var d = r.body;
        S.device = {
          userCode: d.user_code, uri: d.verification_uri || "https://www.twitch.tv/activate",
          expiresAt: now() + (d.expires_in || 1800) * 1000, interval: Math.max(1, d.interval || 5)
        };
        setState("aguardando");
        schedulePoll(d.device_code, S.device.interval * 1000);
        return S.device;
      }, function (err) { setState("erro", { error: netError(err) }); return null; });
    }

    function stopPolling() { if (S.poll) { clearT(S.poll); S.poll = null; } }
    function schedulePoll(deviceCode, ms) { S.poll = setT(function () { pollToken(deviceCode, ms); }, ms); }

    function pollToken(deviceCode, ms) {
      S.poll = null;
      if (S.device && now() > S.device.expiresAt) { setState("erro", { error: { code: "expirou", message: "o código expirou; peça outro" } }); return; }
      post("/oauth2/token", {
        client_id: o.clientId, scopes: scopes, device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code"
      }).then(function (r) {
        if (r.ok && r.body.access_token) { gotTokens(r.body); return; }
        var msg = String(r.body.message || "").toLowerCase();
        if (/authorization_pending/.test(msg)) { schedulePoll(deviceCode, ms); return; }
        if (/slow_down/.test(msg)) { schedulePoll(deviceCode, ms + 5000); return; }
        if (/denied/.test(msg)) { setState("erro", { error: { code: "negado", message: "a autorização foi recusada" } }); return; }
        setState("erro", { error: { code: "token_" + r.status, message: r.body.message || "falhou ao pegar o acesso" } });
      }, function (err) { setState("erro", { error: netError(err) }); });
    }

    function gotTokens(b) {
      S.tok = {
        access: b.access_token, refresh: b.refresh_token || (S.tok && S.tok.refresh) || null,
        expiresAt: now() + (b.expires_in || 14400) * 1000,
        scopes: b.scope || (S.tok && S.tok.scopes) || []
      };
      save();
      return validate().then(function (v) {
        if (!v) return null;
        if (o.channel && v.login && v.login.toLowerCase() !== o.channel.toLowerCase()) {
          var who = v.login;
          forget();
          setState("erro", { error: { code: "conta_errada", message: "entrou como " + who + "; precisa ser a conta do canal " + o.channel } });
          return null;
        }
        S.device = null;
        setState("conectado", { info: v, error: null });
        return v;
      });
    }

    /* ---------- validar / renovar ---------- */
    function validate() {
      if (!S.tok) return Promise.resolve(null);
      return fetchFn(authBase + "/oauth2/validate", { headers: { Authorization: "OAuth " + S.tok.access } }).then(function (r) {
        if (r.status === 401) return refresh().then(function (ok) { return ok ? validate() : null; });
        return r.json().then(function (j) {
          S.tok.userId = j.user_id; S.tok.login = j.login; S.tok.scopes = j.scopes || S.tok.scopes;
          if (j.expires_in) S.tok.expiresAt = now() + j.expires_in * 1000;
          save();
          return { userId: j.user_id, login: j.login, scopes: j.scopes || [], clientId: j.client_id };
        });
      }, function (err) { setState("erro", { error: netError(err) }); return null; });
    }

    function refresh() {
      if (!S.tok || !S.tok.refresh) { forget(); setState("desconectado"); return Promise.resolve(false); }
      if (S.refreshing) return S.refreshing;           // uma renovação por vez (o token de renovação muda a cada uso)
      S.refreshing = post("/oauth2/token", { client_id: o.clientId, grant_type: "refresh_token", refresh_token: S.tok.refresh })
        .then(function (r) {
          S.refreshing = null;
          if (r.ok && r.body.access_token) {
            S.tok.access = r.body.access_token;
            S.tok.refresh = r.body.refresh_token || S.tok.refresh;
            S.tok.expiresAt = now() + (r.body.expires_in || 14400) * 1000;
            if (r.body.scope) S.tok.scopes = r.body.scope;
            save();
            return true;
          }
          forget();
          setState("desconectado", { error: { code: "renovar", message: "o acesso expirou (30 dias sem uso?); conecte de novo" } });
          return false;
        }, function (err) { S.refreshing = null; setState("erro", { error: netError(err) }); return false; });
      return S.refreshing;
    }

    function token() {
      if (!S.tok) return Promise.resolve(null);
      if (now() > S.tok.expiresAt - 5 * 60000) return refresh().then(function (ok) { return ok ? S.tok.access : null; });
      return Promise.resolve(S.tok.access);
    }

    function forget() { stopPolling(); S.tok = null; S.info = null; save(); }

    /* ao abrir: se já tem acesso guardado, confere e segue */
    function resume() {
      S.tok = load();
      if (!S.tok) { setState("desconectado"); return Promise.resolve(null); }
      setState("verificando");
      return validate().then(function (v) {
        if (v && o.channel && v.login && v.login.toLowerCase() !== o.channel.toLowerCase()) { forget(); setState("desconectado"); return null; }
        if (v) setState("conectado", { info: v, error: null });
        return v;
      });
    }

    var api = {
      start: start, resume: resume, token: token, refresh: refresh, validate: validate,
      forget: function () { forget(); setState("desconectado"); },
      clientId: function () { return o.clientId; },
      onChange: function (f) { listeners.push(f); },
      status: function () {
        return { state: S.state, device: S.device || null, info: S.info, error: S.error,
                 scopes: S.tok ? S.tok.scopes : [], login: S.tok ? S.tok.login : null, userId: S.tok ? S.tok.userId : null };
      }
    };
    return api;
  };
})(typeof window !== "undefined" ? window : globalThis);
