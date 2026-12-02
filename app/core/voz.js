/* ==================================================================
   core/voz.js — A VOZINHA E OS EFEITOS SONOROS
   Nada de arquivo de áudio: tudo é sintetizado na hora (WebAudio).
   - Voz: um "blip" por letra enquanto o balão digita, no estilo dos
     bichinhos de videogame. Cada personalidade tem timbre e altura.
   - Efeitos: placa, moeda, susto, fanfarra, risada...

   No OBS o som da fonte de navegador sai junto com o áudio do
   computador (ou marque "Controlar áudio via OBS" na fonte para ter
   um controle de volume só dele). Para desligar: ?som=0 no link ou
   som.ativo = false no config.js.

   As notas são descritas como dados ({t, f, f2, d, w, g}), então o
   mesmo som pode tocar ao vivo ou ser renderizado fora do tempo real
   (é assim que o filme de demonstração ganha áudio).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  // timbre de cada personalidade: onda, altura base (Hz), duração do blip (s)
  var VOICES = {
    neutro:    { w: "square",   base: 392, d: 0.045 },
    carinhoso: { w: "triangle", base: 622, d: 0.05 },
    nojento:   { w: "sawtooth", base: 185, d: 0.06 },
    baixinho:  { w: "square",   base: 294, d: 0.04 },
    alto:      { w: "triangle", base: 233, d: 0.075 },
    zoeiro:    { w: "square",   base: 523, d: 0.04 },
    gamer:     { w: "square",   base: 466, d: 0.035 },
    magnata:   { w: "triangle", base: 208, d: 0.065 },
    ranzinza:  { w: "sawtooth", base: 165, d: 0.06 }
  };
  var VOWEL = { a: 0, e: 4, i: 7, o: 2, u: -3 };
  var SCALE = [0, 2, 4, 7, 9];                          // pentatônica: qualquer sequência soa "afinada"
  function hz(base, semis) { return base * Math.pow(2, semis / 12); }
  var N = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5,
            G5: 784, A5: 880, B5: 987.8, C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568 };
  function seq(list, w, g, step) {                       // [freq, dur] em sequência
    var t = 0, out = [];
    list.forEach(function (n) { if (n[0]) out.push({ t: t, f: n[0], d: n[1], w: n[2] || w, g: g }); t += step != null ? step : n[1]; });
    return out;
  }

  /* cada efeito = lista de notas */
  var SFX = {
    placa:    function () { return [{ t: 0, f: 520, f2: 900, d: 0.07, w: "sine", g: 0.5 }, { t: 0.06, f: 900, d: 0.06, w: "sine", g: 0.35 }]; },
    oi:       function () { return seq([[N.E5, 0.07], [N.A5, 0.1]], "triangle", 0.45); },
    ui:       function () { return [{ t: 0, f: 480, f2: 940, d: 0.1, w: "sine", g: 0.45 }]; },
    hmm:      function () { return [{ t: 0, f: 230, f2: 200, d: 0.22, w: "triangle", g: 0.4 }, { t: 0.2, f: 200, f2: 245, d: 0.2, w: "triangle", g: 0.35 }]; },
    sobe:     function () { return seq([[N.C5, 0.05], [N.E5, 0.05], [N.G5, 0.05], [N.C6, 0.12]], "square", 0.28); },
    festa:    function () { return seq([[N.C5, 0.07], [N.E5, 0.07], [N.G5, 0.07], [N.C6, 0.16]], "square", 0.3); },
    tada:     function () { return seq([[N.G5, 0.08], [N.C6, 0.28]], "triangle", 0.5).concat([{ t: 0.08, f: 6000, d: 0.2, w: "noise", g: 0.08 }]); },
    fanfarra: function () { return seq([[N.C5, 0.09], [N.C5, 0.09], [N.C5, 0.09], [N.E5, 0.13], [N.G5, 0.13], [N.C6, 0.34]], "square", 0.3)
                              .concat(seq([[N.E4, 0.09], [N.E4, 0.09], [N.E4, 0.09], [N.G4, 0.13], [N.C5, 0.13], [N.E5, 0.34]], "triangle", 0.25)); },
    vitoria:  function () { return seq([[N.G4, 0.09], [N.C5, 0.09], [N.E5, 0.09], [N.G5, 0.2], [N.E5, 0.09], [N.G5, 0.4]], "square", 0.3); },
    nivel:    function () { return seq([[N.C5, 0.06], [N.E5, 0.06], [N.G5, 0.06], [N.C6, 0.06], [N.E6, 0.2]], "triangle", 0.42); },
    falha:    function () { return seq([[466, 0.2], [440, 0.2], [415, 0.2], [392, 0.5]], "sawtooth", 0.22); },
    alerta:   function () { return seq([[N.A5, 0.11], [N.E5, 0.11], [N.A5, 0.11], [N.E5, 0.16]], "square", 0.3); },
    desafio:  function () { return seq([[N.E5, 0.06], [N.G5, 0.06], [N.B5, 0.06], [N.E6, 0.06], [N.B5, 0.06], [N.E6, 0.22]], "square", 0.28); },
    moeda:    function () { return [{ t: 0, f: N.B5, d: 0.07, w: "square", g: 0.28 }, { t: 0.07, f: N.E6, d: 0.32, w: "square", g: 0.28 }]; },
    dado:     function () { return [0, 0.07, 0.13, 0.2, 0.26].map(function (t, i) { return { t: t, f: 1800 + i * 300, d: 0.035, w: "noise", g: 0.3 }; })
                              .concat([{ t: 0.62, f: 140, f2: 90, d: 0.09, w: "sine", g: 0.5 }]); },
    susto:    function () { return [{ t: 0, f: 950, f2: 280, d: 0.38, w: "sawtooth", g: 0.3 }, { t: 0, f: 3000, d: 0.12, w: "noise", g: 0.2 }]; },
    bonk:     function () { return [{ t: 0, f: 190, f2: 70, d: 0.2, w: "sine", g: 0.6 }, { t: 0, f: 900, d: 0.03, w: "noise", g: 0.3 }]; },
    coracao:  function () { return [{ t: 0, f: N.E6, d: 0.14, w: "sine", g: 0.3 }, { t: 0.1, f: N.G6, d: 0.22, w: "sine", g: 0.3 }]; },
    riso:     function (v) { return seq([[hz(v.base, 9), 0.06], [hz(v.base, 7), 0.06], [hz(v.base, 9), 0.06], [hz(v.base, 5), 0.06], [hz(v.base, 7), 0.09]], v.w, 0.3, 0.085); },
    rimshot:  function () { return [{ t: 0, f: 210, f2: 150, d: 0.09, w: "sine", g: 0.5 }, { t: 0.13, f: 160, f2: 110, d: 0.1, w: "sine", g: 0.5 },
                                    { t: 0.3, f: 7000, d: 0.3, w: "noise", g: 0.16 }]; },
    palmas:   function () { return [0, 0.16, 0.32, 0.48].map(function (t) { return { t: t, f: 2200, d: 0.04, w: "noise", g: 0.26 }; }); },
    evolui:   function () { return [{ t: 0, f: 180, f2: 1400, d: 2.5, w: "sine", g: 0.22, a: 0.6 }, { t: 0, f: 270, f2: 2100, d: 2.5, w: "triangle", g: 0.1, a: 0.6 }]; },
    nota0:    function () { return [{ t: 0, f: N.C5, d: 0.16, w: "triangle", g: 0.3 }]; },
    nota1:    function () { return [{ t: 0, f: N.E5, d: 0.16, w: "triangle", g: 0.3 }]; },
    nota2:    function () { return [{ t: 0, f: N.G5, d: 0.16, w: "triangle", g: 0.3 }]; },
    nota3:    function () { return [{ t: 0, f: N.A5, d: 0.16, w: "triangle", g: 0.3 }]; },
    nhac:     function () { return [{ t: 0, f: 1500, d: 0.05, w: "noise", g: 0.3 }, { t: 0.03, f: 320, f2: 200, d: 0.09, w: "square", g: 0.25 }]; },
    gole:     function () { return [{ t: 0, f: 300, f2: 520, d: 0.09, w: "sine", g: 0.4 }, { t: 0.2, f: 300, f2: 520, d: 0.09, w: "sine", g: 0.4 }]; },
    varre:    function () { return [{ t: 0, f: 2500, f2: 5000, d: 0.3, w: "noise", g: 0.2 }]; },
    bocejo:   function () { return [{ t: 0, f: 520, f2: 240, d: 0.6, w: "sine", g: 0.22, a: 0.15 }]; },
    // cuidados
    splash:   function () { return [{ t: 0, f: 900, f2: 2600, d: 0.28, w: "noise", g: 0.3 }, { t: 0, f: 160, f2: 90, d: 0.14, w: "sine", g: 0.4 }]; },
    bolha:    function () { return [{ t: 0, f: 500, f2: 1100, d: 0.07, w: "sine", g: 0.28 }]; },
    esfrega:  function () { return [{ t: 0, f: 3200, f2: 5200, d: 0.09, w: "noise", g: 0.13 }, { t: 0.14, f: 5200, f2: 3200, d: 0.09, w: "noise", g: 0.13 }]; },
    chuveiro: function () { return [{ t: 0, f: 5000, d: 0.75, w: "noise", g: 0.14, a: 0.08 }]; },
    sacode:   function () { return [0, 0.07, 0.14, 0.21, 0.28, 0.35].map(function (t, i) { return { t: t, f: i % 2 ? 1700 : 2600, d: 0.05, w: "noise", g: 0.2 }; }); },
    ronco:    function () { return [{ t: 0, f: 70, f2: 110, d: 0.3, w: "sawtooth", g: 0.3, a: 0.05 }, { t: 0.32, f: 110, f2: 60, d: 0.36, w: "sawtooth", g: 0.3 }]; },
    quique:   function () { return [{ t: 0, f: 260, f2: 150, d: 0.09, w: "sine", g: 0.5 }]; },
    cabecada: function () { return [{ t: 0, f: 330, f2: 520, d: 0.07, w: "triangle", g: 0.5 }, { t: 0, f: 1400, d: 0.02, w: "noise", g: 0.2 }]; },
    cai:      function () { return [{ t: 0, f: 1300, f2: 420, d: 0.42, w: "sine", g: 0.2 }]; },
    pega:     function () { return [{ t: 0, f: 620, f2: 880, d: 0.06, w: "square", g: 0.25 }]; },
    ardido:   function () { return [{ t: 0, f: 300, f2: 1500, d: 0.5, w: "sawtooth", g: 0.2 }, { t: 0.1, f: 4000, d: 0.5, w: "noise", g: 0.14 }]; },
    ninar:    function () { return seq([[N.G5, 0.3], [N.E5, 0.3], [N.G5, 0.3], [N.E5, 0.3], [N.D5 || 587, 0.3], [N.C5, 0.55]], "sine", 0.22, 0.34); },
    cafune:   function () { return [{ t: 0, f: 2400, f2: 3000, d: 0.12, w: "noise", g: 0.06 }, { t: 0.05, f: N.A5, d: 0.1, w: "sine", g: 0.12 }]; },
    passo:    function () { return [{ t: 0, f: 1200, d: 0.025, w: "noise", g: 0.16 }]; },
    arroto:   function () { return [{ t: 0, f: 120, f2: 70, d: 0.32, w: "sawtooth", g: 0.3 }, { t: 0, f: 400, d: 0.3, w: "noise", g: 0.12 }]; }
  };

  /* blip de uma letra */
  function blipNotes(ch, voice, rising) {
    var c = String(ch).toLowerCase().normalize("NFD").charAt(0);
    var step = VOWEL[c] != null ? VOWEL[c] : SCALE[c.charCodeAt(0) % 5] - 2;
    var f = hz(voice.base, step);
    return [{ t: 0, f: f, f2: f * (rising ? 1.18 : 0.96), d: voice.d, w: voice.w, g: voice.w === "triangle" ? 0.5 : 0.24 }];
  }

  function schedule(ctx, dest, when, notes, noise) {
    notes.forEach(function (n) {
      var t0 = when + n.t, d = n.d, g = ctx.createGain(), src;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(n.g, t0 + (n.a || 0.006));
      g.gain.setValueAtTime(n.g, t0 + Math.max(n.a || 0.006, d * 0.55));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      if (n.w === "noise") {
        src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
        var bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.8;
        bp.frequency.setValueAtTime(n.f, t0);
        if (n.f2) bp.frequency.exponentialRampToValueAtTime(n.f2, t0 + d);
        src.connect(bp); bp.connect(g);
      } else {
        src = ctx.createOscillator(); src.type = n.w;
        src.frequency.setValueAtTime(n.f, t0);
        if (n.f2) src.frequency.exponentialRampToValueAtTime(Math.max(20, n.f2), t0 + d);
        src.connect(g);
      }
      g.connect(dest);
      src.start(t0); src.stop(t0 + d + 0.03);
    });
  }
  function makeNoise(ctx) {
    var len = Math.floor(ctx.sampleRate * 0.5), buf = ctx.createBuffer(1, len, ctx.sampleRate), ch = buf.getChannelData(0), s = 12345;
    for (var i = 0; i < len; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; ch[i] = s / 0x3fffffff - 1; }
    return buf;
  }
  function chain(ctx, volume) {                          // volume geral + compressor (várias coisas ao mesmo tempo não estouram)
    var master = ctx.createGain(); master.gain.value = volume;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.12;
    master.connect(comp); comp.connect(ctx.destination);
    return master;
  }

  M.createVoz = function (o) {
    o = o || {};
    var AC = o.AudioContext || root.AudioContext || root.webkitAudioContext;
    var S = { enabled: o.enabled !== false, voz: o.voz !== false, efeitos: o.efeitos !== false,
              volume: Math.max(0, Math.min(1, o.volume == null ? 0.35 : o.volume)), form: "neutro",
              ctx: null, master: null, noise: null, log: o.log || null, muted: false, lastBlip: -1e9 };
    var clock = o.clock || function () { return root.performance ? root.performance.now() : Date.now(); };

    function ensure() {
      if (S.ctx || !AC) return S.ctx;
      try {
        S.ctx = new AC();
        S.master = chain(S.ctx, S.volume);
        S.noise = makeNoise(S.ctx);
        if (S.ctx.state === "suspended" && root.addEventListener) {     // navegador comum pede um clique; no OBS já sai tocando
          var wake = function () { if (S.ctx.state === "suspended") S.ctx.resume(); };
          root.addEventListener("pointerdown", wake); root.addEventListener("keydown", wake);
        }
      } catch (e) { S.ctx = null; }
      return S.ctx;
    }
    function emit(notes) {
      if (!S.enabled || S.muted || !notes || !notes.length) return;
      if (S.log) { S.log.push({ at: clock(), notes: notes }); return; }      // modo "gravação": só anota
      var ctx = ensure();
      if (!ctx) return;
      if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) { /* espera o clique */ } }
      if (ctx.state !== "running") return;                // sem permissão ainda: não acumula som atrasado
      schedule(ctx, S.master, ctx.currentTime + 0.01, notes, S.noise);
    }
    var api = {
      blip: function (ch, rising) {
        if (!S.voz || !/[\p{L}\p{N}]/u.test(ch)) return;
        var t = clock();
        if (t - S.lastBlip < 48) return;                  // no máximo ~20 blips por segundo
        S.lastBlip = t;
        emit(blipNotes(ch, VOICES[S.form] || VOICES.neutro, rising));
      },
      sfx: function (name) {
        if (!S.efeitos || !SFX[name]) return;
        emit(SFX[name](VOICES[S.form] || VOICES.neutro));
      },
      setForm: function (k) { S.form = VOICES[k] ? k : "neutro"; },
      setVolume: function (v) { v = Math.max(0, Math.min(1, +v)); if (!isFinite(v)) return; S.volume = v; if (S.master && S.master.gain) S.master.gain.value = v; },
      mute: function (on) { S.muted = !!on; },
      setEnabled: function (on) { S.enabled = !!on; if (on) ensure(); },
      enabled: function () { return S.enabled && !S.muted; },
      state: function () { return { enabled: S.enabled, running: !!(S.ctx && S.ctx.state === "running"), volume: S.volume, log: S.log ? S.log.length : null }; },
      log: function () { return S.log; },
      /* renderiza tudo o que foi anotado (modo gravação) em um WAV mono 16-bit, devolvido em base64 */
      renderWav: function (durationMs, sampleRate, offsetMs) {
        offsetMs = offsetMs || 0;
        var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
        if (!OAC || !S.log) return Promise.resolve(null);
        var sr = sampleRate || 22050, ctx = new OAC(1, Math.ceil(sr * durationMs / 1000), sr);
        var master = chain(ctx, S.volume), noise = makeNoise(ctx);
        S.log.forEach(function (ev) { var at = ev.at - offsetMs; if (at >= 0 && at < durationMs) schedule(ctx, master, at / 1000, ev.notes, noise); });
        return ctx.startRendering().then(function (buf) {
          var data = buf.getChannelData(0), n = data.length, bytes = new Uint8Array(44 + n * 2), dv = new DataView(bytes.buffer);
          function str(off, s) { for (var i = 0; i < s.length; i++) bytes[off + i] = s.charCodeAt(i); }
          str(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
          dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
          str(36, "data"); dv.setUint32(40, n * 2, true);
          for (var i = 0; i < n; i++) { var v = Math.max(-1, Math.min(1, data[i])); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
          var bin = "", CH = 0x8000;
          for (var j = 0; j < bytes.length; j += CH) bin += String.fromCharCode.apply(null, bytes.subarray(j, j + CH));
          return root.btoa(bin);
        });
      }
    };
    return api;
  };
  M.vozNotes = { sfx: SFX, blip: blipNotes, voices: VOICES };
  if (typeof module !== "undefined" && module.exports) module.exports = { createVoz: M.createVoz, notes: M.vozNotes };
})(typeof window !== "undefined" ? window : globalThis);
