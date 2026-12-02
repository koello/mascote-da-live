/* ==================================================================
   voz/ouvido.js — A ORELHA (roda no painel do streamer)
   microfone do streamer → Vosk (local, lista fechada de frases) →
   core/escuta.js (nome + comando?) → manda o comando para o mascote.

   Como o comando chega ao mascote (os dois caminhos ficam ligados):
   1. armazenamento compartilhado (mascote:voz:<canal>): vale quando o
      painel e o mascote estão no mesmo navegador e no mesmo endereço
      (o painel como doca do OBS: testado, a doca e a fonte se enxergam);
   2. WebSocket do OBS (obs-browser "emit_event"): vale quando o painel
      está numa aba de navegador comum. Precisa da senha do servidor
      WebSocket do OBS (fica só neste navegador).

   Leveza: o modelo (32 MB) só baixa quando o streamer liga a voz; o
   reconhecimento roda num worker; com silêncio o áudio nem é entregue
   ao reconhecedor (porta de ruído com 0,3 s de "pré-rolo" para não
   cortar o começo da fala).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var PARTES = 3, BYTES = 32440432;                       // modelo-pt.part0..2 (vosk-model-small-pt-0.3.tar.gz)

  function carregaScript(src) {
    return new Promise(function (ok, erro) {
      var s = document.createElement("script"); s.src = src; s.onload = ok;
      s.onerror = function () { erro(new Error("não carregou " + src)); };
      document.head.appendChild(s);
    });
  }
  /* baixa as partes do modelo e junta num arquivo só (na memória) */
  function baixaModelo(base, progresso) {
    var feito = 0, partes = [];
    function uma(i) {
      return fetch(base + "modelo-pt.part" + i).then(function (r) {
        if (!r.ok) throw new Error("modelo: parte " + i + " respondeu " + r.status);
        if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { feito += b.byteLength; progresso(feito / BYTES); return b; });
        var leitor = r.body.getReader(), pedacos = [];
        function le() { return leitor.read().then(function (x) { if (x.done) return new Blob(pedacos); pedacos.push(x.value); feito += x.value.byteLength; progresso(feito / BYTES); return le(); }); }
        return le();
      });
    }
    var seq = Promise.resolve();
    for (var i = 0; i < PARTES; i++) (function (i) { seq = seq.then(function () { return uma(i); }).then(function (p) { partes.push(p); }); })(i);
    return seq.then(function () { return URL.createObjectURL(new Blob(partes, { type: "application/gzip" })); });
  }

  /* o: { base: "voz/", petName, chamada, deviceId, aoComando(cmd), aoEstado(st), aoNivel(0..1), aoOuvir(texto) } */
  M.createOuvido = function (o) {
    o = o || {};
    var base = o.base || "voz/";
    var escuta = o.escuta || M.createEscuta({ petName: o.petName, chamada: o.chamada });
    var st = { estado: "parado", msg: "", progresso: 0 }, model = null, rec = null, ctx = null, stream = null, node = null, src = null;
    var LIMIAR = o.limiarDb != null ? o.limiarDb : -52, SEGURA_MS = 1200, PRE = 4;      // porta de ruído
    var aberto = false, ultimoSom = 0, pre = [], nivel = 0;
    function estado(e, msg, extra) { st.estado = e; st.msg = msg || ""; if (extra) for (var k in extra) st[k] = extra[k]; if (o.aoEstado) o.aoEstado(st); }

    function ligar() {
      if (st.estado === "ouvindo" || st.estado === "carregando") return Promise.resolve(st);
      if (!escuta.ativo) { estado("erro", "o nome do mascote não dá para chamar por voz: escolha um apelido de voz"); return Promise.resolve(st); }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        estado("erro", location.protocol === "file:" ? "aberto direto da pasta não dá: a voz precisa do endereço do site (https)" : "este navegador não deixa usar o microfone aqui");
        return Promise.resolve(st);
      }
      estado("carregando", "pedindo o microfone…");
      var cons = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      if (o.deviceId) cons.deviceId = { exact: o.deviceId };
      return navigator.mediaDevices.getUserMedia({ audio: cons, video: false }).then(function (s) {
        stream = s;
        estado("carregando", "carregando o reconhecedor…");
        return root.Vosk ? null : carregaScript(base + "vosk.js");
      }).then(function () {
        if (model) return model;
        estado("carregando", "baixando o modelo de voz (32 MB, só na primeira vez)…", { progresso: 0 });
        return baixaModelo(base, function (p) { estado("carregando", "baixando o modelo de voz: " + Math.round(p * 100) + "%", { progresso: p }); })
          .then(function (url) { estado("carregando", "preparando o modelo…"); return root.Vosk.createModel(url, -1); })
          .then(function (m) { model = m; return m; });
      }).then(function () {
        var AC = root.AudioContext || root.webkitAudioContext;
        try { ctx = new AC({ sampleRate: 16000 }); } catch (e) { ctx = new AC(); }       // 16 kHz é o que o modelo usa: o navegador reamostra (barato) e o reconhecedor não
        rec = new model.KaldiRecognizer(ctx.sampleRate, JSON.stringify(escuta.gramatica()));
        rec.setWords(true);
        rec.on("result", function (m) {
          var r = m && m.result; if (!r || !r.text) return;
          if (o.aoOuvir) o.aoOuvir(r.text);
          var cmd = escuta.ouviu(r);
          if (cmd && o.aoComando) o.aoComando(cmd);
        });
        src = ctx.createMediaStreamSource(stream);
        node = ctx.createScriptProcessor(ctx.sampleRate <= 16000 ? 2048 : 4096, 1, 1);
        node.onaudioprocess = function (ev) {
          var b = ev.inputBuffer, d = b.getChannelData(0), s = 0;
          for (var i = 0; i < d.length; i++) s += d[i] * d[i];
          var db = 10 * Math.log10(s / d.length + 1e-12), agora = performance.now();
          nivel = Math.max(0, Math.min(1, (db + 70) / 60));
          if (o.aoNivel) o.aoNivel(nivel);
          if (db > LIMIAR) ultimoSom = agora;
          var falando = agora - ultimoSom < SEGURA_MS;
          if (falando) {
            if (!aberto) { aberto = true; pre.forEach(function (p) { rec.acceptWaveform(p); }); pre = []; }
            rec.acceptWaveform(b);
          } else {
            if (aberto) { aberto = false; rec.retrieveFinalResult(); }
            var c = ctx.createBuffer(1, b.length, b.sampleRate); c.copyToChannel(d, 0);       // guarda o finzinho do silêncio (o começo da próxima fala)
            pre.push(c); if (pre.length > PRE) pre.shift();
          }
        };
        src.connect(node); node.connect(ctx.destination);
        if (ctx.state === "suspended") ctx.resume();
        estado("ouvindo", "ouvindo: fale \"" + escuta.chamada + ", fica quieto\"");
        return st;
      }).catch(function (e) {
        desligar(true);
        var n = e && e.name;
        // dentro do OBS, sem --enable-media-stream o erro chega como NotFoundError (doca) ou NotAllowedError (fonte): a saída é a mesma
        var msg = root.obsstudio && /^(NotFoundError|NotReadableError|NotAllowedError)$/.test(n) ? "o OBS bloqueou o microfone: feche o OBS e abra pelo atalho com --enable-media-stream"
                : n === "NotFoundError" || n === "NotReadableError" ? "não achei microfone"
                : n === "NotAllowedError" ? "o microfone foi recusado (libere no cadeado da barra de endereço)"
                : (e && e.message) || String(e);
        estado("erro", msg);
        return st;
      });
    }
    function desligar(silencioso) {
      try { if (node) { node.disconnect(); node.onaudioprocess = null; } } catch (e) { /* ok */ }
      try { if (src) src.disconnect(); } catch (e) { /* ok */ }
      try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ok */ }
      try { if (ctx) ctx.close(); } catch (e) { /* ok */ }
      try { if (rec) rec.remove(); } catch (e) { /* ok */ }
      node = src = stream = ctx = rec = null; aberto = false; pre = [];
      if (!silencioso) estado("parado", "desligado");
    }
    function microfones() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
      return navigator.mediaDevices.enumerateDevices().then(function (l) { return l.filter(function (d) { return d.kind === "audioinput"; }); });
    }
    return { ligar: ligar, desligar: function () { desligar(false); }, estado: function () { return st; }, microfones: microfones,
             nivel: function () { return nivel; }, escuta: escuta, trocarMicrofone: function (id) { o.deviceId = id || null; if (st.estado === "ouvindo") { desligar(true); return ligar(); } return Promise.resolve(st); } };
  };

  /* ---------- levar o comando até o mascote ---------- */
  M.chaveVoz = function (canal) { return "mascote:voz:" + (canal || "local"); };
  var seq = 0;
  M.mandarVoz = function (canal, cmd, obs) {
    var d = { id: Date.now().toString(36) + "-" + (++seq), t: Date.now(), texto: cmd.texto, frase: cmd.frase };
    try { localStorage.setItem(M.chaveVoz(canal), JSON.stringify(d)); } catch (e) { /* sem armazenamento */ }
    if (obs && obs.ligado()) obs.emitir("mascote-voz", d);
    return d;
  };

  /* WebSocket do OBS só para avisar as fontes de navegador (obs-browser emit_event). Fica conectado e reconecta sozinho. */
  M.createObsEmissor = function (o) {
    o = o || {};
    var WS = o.WebSocket || root.WebSocket, ws = null, pronto = false, fila = [], n = 0, parado = false, tentativa = null;
    var url = "ws://127.0.0.1:" + (o.porta || 4455);
    function aviso(e, m) { if (o.aoEstado) o.aoEstado(e, m); }
    function conecta() {
      if (parado) return;
      try { ws = new WS(url); } catch (e) { aviso("erro", "não abriu a conexão com o OBS"); return; }
      ws.onmessage = function (m) {
        var d; try { d = JSON.parse(m.data); } catch (e) { return; }
        if (d.op === 0) {                                     // Hello: identifica (com senha, se o OBS pedir)
          var id = { rpcVersion: 1, eventSubscriptions: 0 };
          if (d.d && d.d.authentication) {
            if (!o.senha) { aviso("erro", "o OBS pede a senha do WebSocket"); parado = true; ws.close(); return; }
            id.authentication = M.obsAuth(o.senha, d.d.authentication.salt, d.d.authentication.challenge);
          }
          ws.send(JSON.stringify({ op: 1, d: id }));
        } else if (d.op === 2) { pronto = true; aviso("ok", "ligado ao OBS"); fila.splice(0).forEach(envia); }
        else if (d.op === 7 && d.d && d.d.requestStatus && !d.d.requestStatus.result) aviso("erro", "o OBS recusou: " + (d.d.requestStatus.comment || d.d.requestStatus.code));
      };
      ws.onclose = function (ev) {
        pronto = false;
        if (ev && ev.code === 4009) { parado = true; aviso("erro", "senha do WebSocket errada"); return; }
        if (!parado) { aviso("espera", "sem o OBS: tentando de novo…"); clearTimeout(tentativa); tentativa = setTimeout(conecta, 5000); }
      };
      ws.onerror = function () { /* o onclose cuida */ };
    }
    function envia(x) { ws.send(JSON.stringify({ op: 6, d: { requestType: "CallVendorRequest", requestId: "voz-" + (++n), requestData: { vendorName: "obs-browser", requestType: "emit_event", requestData: { event_name: x.nome, event_data: x.dados } } } })); }
    conecta();
    return {
      emitir: function (nome, dados) { if (pronto) envia({ nome: nome, dados: dados }); },     // sem OBS agora: o comando não fica guardado para depois
      ligado: function () { return pronto; },
      fechar: function () { parado = true; clearTimeout(tentativa); try { ws.close(); } catch (e) { /* ok */ } }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
