/* ==================================================================
   core/dinamica.js — MOVIMENTO NATURAL (só matemática, sem tela)
   1. segundaOrdem: um valor que persegue o alvo com "peso": demora a
      sair, passa um pouco do ponto e assenta. Três botões:
        f = rapidez (Hz) · z = amortecimento (menor = balança mais)
        r = resposta inicial (negativo = recua antes de ir: antecipação;
            maior que 1 = passa do ponto)
   2. relogio12: animação "em doze": as partes do corpo mudam 12 vezes
      por segundo (o padrão de pixel art); o deslocamento na tela
      continua liso.
   3. piscar: piscada em três fases (meia, fechado, meia), às vezes
      dupla, lenta quando cansado.
   4. respirar e pulo: curvas prontas.
   Decisões e fontes: docs/PESQUISA.md
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var PI = Math.PI;
  var QUADRO = 1000 / 12;                       // um "quadro" de animação: 83 ms

  /* Sistema de segunda ordem (integração semi-implícita, em passos de no máximo 1/120 s para não estourar) */
  function segundaOrdem(f, z, r, x0) {
    var k1 = z / (PI * f), k2 = 1 / Math.pow(2 * PI * f, 2), k3 = r * z / (2 * PI * f);
    var S = { y: x0 || 0, v: 0, xp: x0 || 0 };
    return {
      /* dt em segundos; x = alvo. Devolve a posição nova. */
      update: function (dt, x) {
        if (!(dt > 0)) return S.y;
        var n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n, xd = (x - S.xp) / dt;
        S.xp = x;
        for (var i = 0; i < n; i++) {
          var k2s = Math.max(k2, h * h / 2 + h * k1 / 2, h * k1);
          S.y += h * S.v;
          S.v += h * (x + k3 * xd - S.y - k1 * S.v) / k2s;
        }
        return S.y;
      },
      set: function (x) { S.y = x; S.v = 0; S.xp = x; },
      get: function () { return S.y; },
      vel: function () { return S.v; }
    };
  }

  /* vários valores de uma vez (ex.: cotovelo x,y + mão x,y) */
  function feixe(n, f, z, r) {
    var cs = [], out = [];
    for (var i = 0; i < n; i++) { cs.push(segundaOrdem(f, z, r, 0)); out.push(0); }
    return {
      out: out, novo: true,
      update: function (dt, alvo) { for (var i = 0; i < n; i++) out[i] = cs[i].update(dt, alvo[i]); return out; },
      set: function (alvo) { for (var i = 0; i < n; i++) { cs[i].set(alvo[i]); out[i] = alvo[i]; } this.novo = false; return out; }
    };
  }

  /* relógio em doze: diz se "virou o quadro" e quanto tempo passou desde o último */
  function relogio12() {
    var R = { q: -1, t: 0 };
    return {
      /* devolve { novo, dt (s), salto } — salto = o tempo pulou (aba escondida, teste): melhor não interpolar */
      passo: function (t) {
        var q = Math.floor(t / QUADRO), novo = q !== R.q, dt = 0, salto = false;
        if (novo) {
          dt = (t - R.t) / 1000;
          if (R.q < 0 || dt < 0 || dt > 0.4) { salto = true; dt = 0; }
          R.q = q; R.t = t;
        }
        return { novo: novo, dt: dt, salto: salto, q: q };
      }
    };
  }

  /* Piscada. rnd = sorteio (0..1). Chame olho(t, ctx) a cada quadro: devolve 0 aberto, 1 meio, 2 fechado.
     ctx: { cansado, animado, olhar (-1/0/1) } */
  function piscar(rnd) {
    rnd = rnd || Math.random;
    var P = { t0: -1, fases: null, prox: 1800 + rnd() * 2500, olhar: 0, dupla: false, ultima: -1e9 };
    var NORMAL = [50, 100, 60], LENTA = [130, 280, 170], RAPIDA = [40, 70, 40];
    function comeca(t, fases) { P.t0 = t; P.fases = fases; P.ultima = t; }
    return {
      olho: function (t, ctx) {
        ctx = ctx || {};
        if (P.t0 < 0) {
          var virou = ctx.olhar != null && ctx.olhar !== P.olhar;
          if (ctx.olhar != null) P.olhar = ctx.olhar;
          if (virou && t - P.ultima > 700 && rnd() < 0.65) { comeca(t, RAPIDA); P.prox = t + 2200 + rnd() * 3000; }   // pisca ao mudar o olhar
          else if (t >= P.prox) {
            var lenta = ctx.cansado && rnd() < 0.6;
            comeca(t, lenta ? LENTA : ctx.animado ? RAPIDA : NORMAL);
            P.dupla = !lenta && !P.dupla && rnd() < 0.18;          // de vez em quando pisca duas vezes
            var gap = ctx.cansado ? 1600 + rnd() * 2200 : ctx.animado ? 1800 + rnd() * 2000 : 2600 + rnd() * 3600;
            P.prox = P.dupla ? t + P.fases[0] + P.fases[1] + P.fases[2] + 140 : t + gap;
          }
        }
        if (P.t0 < 0) return 0;
        var d = t - P.t0, f = P.fases;
        if (d < f[0]) return 1;
        if (d < f[0] + f[1]) return 2;
        if (d < f[0] + f[1] + f[2]) return 1;
        P.t0 = -1;
        return 0;
      },
      agora: function (t) { if (P.t0 < 0) comeca(t, NORMAL); },
      piscando: function () { return P.t0 >= 0; }
    };
  }

  /* Respiração: peito sobe (1 px; 2 dormindo), segura, desce. A cabeça repete a curva um quadro depois.
     modo: "calmo" | "animado" | "ofegante" | "sono" */
  var RESP = { calmo: [3400, 0.42], animado: [2300, 0.45], ofegante: [760, 0.5], sono: [5200, 0.5] };
  function respirar(t, modo) {
    var c = RESP[modo] || RESP.calmo, k = ((t % c[0]) + c[0]) % c[0] / c[0];
    if (modo === "sono") return k < 0.12 ? 0 : k < 0.26 ? 1 : k < 0.55 ? 2 : k < 0.7 ? 1 : 0;
    return k < c[1] ? 1 : 0;
  }

  /* Pulo com peso. tt = tempo desde o começo, T = duração total, h = altura em px.
     Devolve null fora do pulo, ou { y (<=0), fase: "agacha"|"sobe"|"topo"|"desce"|"amassa", agacha (0..1), estica } */
  function pulo(tt, T, h) {
    if (tt < 0 || tt >= T) return null;
    var a = Math.min(90, T * 0.2), l = Math.min(115, T * 0.25), ar = T - a - l;
    if (tt < a) return { y: 0, fase: "agacha", agacha: h >= 6 ? 1 : 0.6, estica: false };
    if (tt < a + ar) {
      var k = (tt - a) / ar, yk, fase;
      if (k < 0.3) { var u = k / 0.3; yk = 1 - (1 - u) * (1 - u); fase = "sobe"; }          // sai rápido, freia
      else if (k < 0.62) { yk = 1; fase = "topo"; }                                         // segura no alto
      else { var w = (k - 0.62) / 0.38; yk = 1 - w * w; fase = "desce"; }                   // cai acelerando
      return { y: -Math.round(yk * h), fase: fase, agacha: 0, estica: fase === "sobe" && h >= 4 };
    }
    return { y: 0, fase: "amassa", agacha: h >= 5 ? 1 : 0.6, estica: false };
  }

  /* Boca pela letra (balão digitando): devolve "a" aberta, "o" redonda, "i" pequena, "m" fechada ou null (pausa) */
  function bocaDe(letras) {
    var s = String(letras || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (/[ae]/.test(s)) return "a";
    if (/[ou]/.test(s)) return "o";
    if (/i/.test(s)) return "i";
    if (/[mbp]/.test(s)) return "m";
    if (/[a-z]/.test(s)) return "i";
    return null;
  }

  M.dinamica = { QUADRO: QUADRO, segundaOrdem: segundaOrdem, feixe: feixe, relogio12: relogio12, piscar: piscar,
                 respirar: respirar, pulo: pulo, bocaDe: bocaDe };
  if (typeof module !== "undefined" && module.exports) module.exports = M.dinamica;
})(typeof window !== "undefined" ? window : globalThis);
