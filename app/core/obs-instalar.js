/* ==================================================================
   core/obs-instalar.js — INSTALAR SOZINHO NO OBS
   O OBS (28 em diante) tem um "controle remoto" embutido: Ferramentas →
   Configurações do servidor WebSocket. Com ele ligado, a página de adoção
   conversa com o OBS do próprio computador (127.0.0.1) e cria a fonte de
   navegador já do jeito certo: endereço, tamanho da tela, sem recarregar
   a cada troca de cena e, se o streamer quiser, em todas as cenas.

   Nada sai do computador: a conexão é local, e a senha é a que o próprio
   OBS mostra naquela tela. Protocolo: obs-websocket 5 (rpcVersion 1).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  /* SHA-256 em JavaScript puro (a senha do OBS é conferida por desafio; não dependemos de crypto.subtle) */
  function sha256(bytes) {
    var K = [], H = [], i, j, isP = function (n) { for (var f = 2; f * f <= n; f++) if (n % f === 0) return false; return true; }, frac = function (x) { return ((x - Math.floor(x)) * 4294967296) | 0; };
    for (i = 2, j = 0; j < 64; i++) if (isP(i)) { if (j < 8) H[j] = frac(Math.pow(i, 1 / 2)); K[j++] = frac(Math.pow(i, 1 / 3)); }
    var l = bytes.length, n = ((l + 8) >> 6) + 1, w = new Int32Array(n * 16);
    for (i = 0; i < l; i++) w[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    w[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
    w[n * 16 - 1] = l * 8; w[n * 16 - 2] = Math.floor(l / 536870912);
    var W = new Int32Array(64), rr = function (x, c) { return (x >>> c) | (x << (32 - c)); };
    for (var b = 0; b < n; b++) {
      for (i = 0; i < 16; i++) W[i] = w[b * 16 + i];
      for (i = 16; i < 64; i++) { var s0 = rr(W[i - 15], 7) ^ rr(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = rr(W[i - 2], 17) ^ rr(W[i - 2], 19) ^ (W[i - 2] >>> 10); W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0; }
      var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[i] + W[i]) | 0;
        var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = new Uint8Array(32);
    for (i = 0; i < 8; i++) { out[i * 4] = H[i] >>> 24; out[i * 4 + 1] = (H[i] >>> 16) & 255; out[i * 4 + 2] = (H[i] >>> 8) & 255; out[i * 4 + 3] = H[i] & 255; }
    return out;
  }
  function utf8(s) { s = unescape(encodeURIComponent(s)); var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function b64(bytes) {
    var A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", o = "", i;
    for (i = 0; i < bytes.length; i += 3) {
      var x = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      o += A[(x >> 18) & 63] + A[(x >> 12) & 63] + (i + 1 < bytes.length ? A[(x >> 6) & 63] : "=") + (i + 2 < bytes.length ? A[x & 63] : "=");
    }
    return o;
  }
  /* a resposta ao desafio do OBS: base64(sha256( base64(sha256(senha + salt)) + challenge )) */
  function obsAuth(senha, salt, challenge) { return b64(sha256(utf8(b64(sha256(utf8(senha + salt))) + challenge))); }
  M.sha256b64 = function (s) { return b64(sha256(utf8(s))); };
  M.obsAuth = obsAuth;

  /* o link para ARRASTAR para dentro do OBS (o OBS lê layer-name / layer-width / layer-height e cria a fonte) */
  M.linkDeArrastar = function (url, nome, w, h) {
    return url + (url.indexOf("?") >= 0 ? "&" : "?") + "layer-name=" + encodeURIComponent(nome) + "&layer-width=" + (w || 1920) + "&layer-height=" + (h || 1080);
  };

  /* Conecta no OBS e cria (ou atualiza) a fonte do mascote.
     o: { url, nome, senha, porta, host, todasCenas, WebSocket, avisar(texto), esperaMs }
     Devolve Promise de { ok, criada|atualizada, cena, cenas: [...], largura, altura, obs } ou rejeita com { codigo, mensagem }. */
  M.instalarNoObs = function (o) {
    o = o || {};
    var WS = o.WebSocket || root.WebSocket, avisar = o.avisar || function () {};
    var nomeFonte = o.nome || "Mascote da Live";
    return new Promise(function (resolve, reject) {
      if (!WS) return reject({ codigo: "sem-websocket", mensagem: "este navegador não tem WebSocket" });
      var ws, pend = {}, seq = 0, fim = false, versao = "";
      function falha(codigo, mensagem) { if (fim) return; fim = true; try { ws.close(); } catch (e) { /* já fechou */ } clearTimeout(tm); reject({ codigo: codigo, mensagem: mensagem }); }
      function pronto(r) { if (fim) return; fim = true; clearTimeout(tm); try { ws.close(); } catch (e) { /* ok */ } resolve(r); }
      var tm = setTimeout(function () { falha("tempo", "o OBS não respondeu. Ele está aberto, com o servidor WebSocket ligado?"); }, o.esperaMs || 8000);
      try { ws = new WS("ws://" + (o.host || "127.0.0.1") + ":" + (o.porta || 4455)); }
      catch (e) { return falha("conexao", "não consegui abrir a conexão com o OBS"); }
      function pedir(tipo, dados) {
        return new Promise(function (res, rej) {
          var id = "m" + (++seq); pend[id] = { res: res, rej: rej, tipo: tipo };
          ws.send(JSON.stringify({ op: 6, d: { requestType: tipo, requestId: id, requestData: dados || {} } }));
        });
      }
      ws.onerror = function () { falha("conexao", "não achei o OBS nesta máquina. Abra o OBS e ligue Ferramentas → Configurações do servidor WebSocket."); };
      ws.onclose = function (ev) {
        if (fim) return;
        if (ev && ev.code === 4009) return falha("senha", "senha do OBS incorreta. Ela aparece em Ferramentas → Configurações do servidor WebSocket → Mostrar informações de conexão.");
        if (ev && ev.code === 4008) return falha("senha", "o OBS pediu senha. Copie a de Ferramentas → Configurações do servidor WebSocket.");
        falha("conexao", "o OBS fechou a conexão" + (ev && ev.code ? " (código " + ev.code + ")" : ""));
      };
      ws.onmessage = function (m) {
        var msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
        var d = msg.d || {};
        if (msg.op === 0) {                                 // Hello
          versao = d.obsStudioVersion || "";
          var id = { rpcVersion: 1, eventSubscriptions: 0 };
          if (d.authentication) {
            if (!o.senha) return falha("senha", "o OBS pediu senha. Copie a de Ferramentas → Configurações do servidor WebSocket.");
            id.authentication = obsAuth(o.senha, d.authentication.salt, d.authentication.challenge);
          }
          ws.send(JSON.stringify({ op: 1, d: id }));
        } else if (msg.op === 2) {                          // Identified: pode trabalhar
          avisar("conectado ao OBS" + (versao ? " " + versao : ""));
          trabalhar().then(pronto, function (e) { falha(e.codigo || "obs", e.mensagem || String(e)); });
        } else if (msg.op === 7) {                          // resposta de um pedido
          var p = pend[d.requestId]; if (!p) return; delete pend[d.requestId];
          var st = d.requestStatus || {};
          if (st.result) p.res(d.responseData || {}); else p.rej({ codigo: "obs", mensagem: p.tipo + ": " + (st.comment || "o OBS recusou (código " + st.code + ")") });
        }
      };
      function trabalhar() {
        var r = { ok: true, obs: versao, cenas: [] }, cena;
        return pedir("GetVideoSettings").then(function (v) {
          r.largura = v.baseWidth || 1920; r.altura = v.baseHeight || 1080;
          return pedir("GetSceneList");
        }).then(function (sl) {
          cena = sl.currentProgramSceneName || ((sl.scenes || [])[0] || {}).sceneName;
          r.cena = cena; r.todas = (sl.scenes || []).map(function (s) { return s.sceneName; });
          if (!cena) throw { codigo: "obs", mensagem: "o OBS não tem nenhuma cena" };
          return pedir("GetInputList", { inputKind: "browser_source" });
        }).then(function (il) {
          var ja = (il.inputs || []).some(function (i) { return i.inputName === nomeFonte; });
          // largura/altura = a tela inteira do OBS; não desligar quando some; não recarregar a cada troca de cena
          var ajustes = { url: o.url, width: r.largura, height: r.altura, shutdown: false, restart_when_active: false };
          if (ja) { r.atualizada = true; avisar("a fonte já existia: atualizei o endereço"); return pedir("SetInputSettings", { inputName: nomeFonte, inputSettings: ajustes, overlay: true }); }
          r.criada = true; avisar("criando a fonte \"" + nomeFonte + "\" na cena \"" + cena + "\"");
          return pedir("CreateInput", { sceneName: cena, inputName: nomeFonte, inputKind: "browser_source", inputSettings: ajustes, sceneItemEnabled: true });
        }).then(function () {
          r.cenas.push(cena);
          if (!o.todasCenas) return null;
          var outras = r.todas.filter(function (s) { return s !== cena; }), seqp = Promise.resolve();
          outras.forEach(function (s) {
            seqp = seqp.then(function () { return pedir("GetSceneItemList", { sceneName: s }); }).then(function (li) {
              if ((li.sceneItems || []).some(function (it) { return it.sourceName === nomeFonte; })) { r.cenas.push(s); return null; }      // já está nessa cena
              return pedir("CreateSceneItem", { sceneName: s, sourceName: nomeFonte, sceneItemEnabled: true }).then(function () { r.cenas.push(s); });
            }).catch(function () { /* uma cena que recusou não derruba a instalação */ });
          });
          return seqp;
        }).then(function () { return r; });
      }
    });
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { instalarNoObs: M.instalarNoObs, obsAuth: obsAuth, sha256b64: M.sha256b64, linkDeArrastar: M.linkDeArrastar };
})(typeof window !== "undefined" ? window : globalThis);
