/* ==================================================================
   pet/humanoid.js — CONCEITO: personagem humanoide de raça indefinida
   Pixel art montada por peças (cabeça, orelhas, cabelo, tronco, braços,
   pernas, roupa, acessórios). Cada peça tem sombreado próprio e contorno
   num tom mais escuro DA PRÓPRIA cor (nada de borda preta grossa).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var W = 112, H = 112, CX = 56, GROUND = 104;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function hexToRgb(hex) {
    hex = String(hex || "").replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    if (s === 0) { var v = Math.round(l * 255); return [v, v, v]; }
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1;
      return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [Math.round(f(p, q, h + 1 / 3) * 255), Math.round(f(p, q, h) * 255), Math.round(f(p, q, h - 1 / 3) * 255)];
  }
  /* rampa de uma cor: o = linha (bem escura, puxada para o violeta), s = sombra (fria), b = base, l = luz (quente), x = brilho.
     Sombra esfria e luz esquenta (troca de matiz): é o que dá volume sem acinzentar. Cor muito escura ganha luz mais forte
     (senão roupa preta vira um borrão); branco e cinza ganham sombra azulada em vez de cinza morto. */
  function ramp(hex) {
    var hsl = rgbToHsl.apply(null, hexToRgb(hex)), h = hsl[0], s = hsl[1], l = hsl[2];
    var neutro = s < 0.1, escuro = l < 0.24;
    function para(alvo, k) { if (neutro) return alvo; var dd = ((alvo - h + 1.5) % 1) - 0.5; return (h + dd * k + 1) % 1; }
    function c(hh, ss, ll) { var rgb = hslToRgb(hh, clamp01(ss), clamp01(ll)); return [rgb[0], rgb[1], rgb[2], 255]; }
    var FRIO = 0.72, QUENTE = 0.12;
    return {
      o: c(para(FRIO, 0.2), neutro ? 0.2 : s * 0.85, escuro ? l * 0.5 : Math.max(0.08, l * 0.48)),
      s: c(para(FRIO, 0.12), neutro ? 0.14 : Math.min(1, s * 1.06), escuro ? l * 0.7 : l - Math.max(0.09, l * 0.2)),
      b: c(h, s, l),
      l: c(para(QUENTE, 0.07), neutro ? s : s * 0.94, l + (escuro ? 0.1 : Math.min(0.1, (1 - l) * 0.45))),
      x: c(para(QUENTE, 0.1), neutro ? s : s * 0.62, l + (escuro ? 0.22 : Math.min(0.22, (1 - l) * 0.8)))
    };
  }
  M.ramp = ramp;

  var FIX = {
    eye: [34, 26, 44, 255], white: [255, 255, 255, 255], mouth: [110, 34, 56, 255], cheek: [255, 120, 150, 255],
    void: [24, 18, 36, 255], voidLight: [44, 34, 64, 255], glow: [255, 246, 210, 255], glowEdge: [255, 214, 140, 255],
    gold: [255, 204, 70, 255], goldDark: [190, 126, 24, 255], red: [222, 50, 70, 255], redDark: [140, 24, 44, 255],
    tongue: [240, 110, 140, 255], tongueDark: [196, 64, 100, 255], drool: [200, 236, 150, 230], droolLight: [236, 255, 210, 255],
    fly: [30, 26, 36, 255], wing: [210, 230, 255, 170], stink: [150, 190, 70, 170], stain: [150, 120, 60, 150]
  };

  /* ---------- peças geométricas (máscara + normal para o sombreado) ---------- */
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(k) { k = clamp01(k); return k * k * (3 - 2 * k); }
  function segInfo(px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy || 1;
    var k = clamp01(((px - ax) * vx + (py - ay) * vy) / L), qx = ax + vx * k, qy = ay + vy * k;
    return { d: Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy)), k: k, nx: px - qx, ny: py - qy };
  }
  /* cápsula (membro): segmento com raio que pode afinar de r0 para r1 */
  function Cap(ax, ay, bx, by, r0, r1) {
    if (r1 == null) r1 = r0;
    var m = Math.max(r0, r1);
    return {
      bb: [Math.min(ax, bx) - m, Math.min(ay, by) - m, Math.max(ax, bx) + m, Math.max(ay, by) + m],
      in: function (x, y) { var s = segInfo(x + 0.5, y + 0.5, ax, ay, bx, by); return s.d <= r0 + (r1 - r0) * s.k; },
      n: function (x, y) { var s = segInfo(x + 0.5, y + 0.5, ax, ay, bx, by), r = (r0 + (r1 - r0) * s.k) || 1; return [s.nx / r, s.ny / r]; }
    };
  }
  function Ell(cx, cy, rx, ry) {
    return {
      bb: [cx - rx, cy - ry, cx + rx, cy + ry],
      in: function (x, y) { var a = (x + 0.5 - cx) / rx, b = (y + 0.5 - cy) / ry; return a * a + b * b <= 1; },
      n: function (x, y) { return [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry]; }
    };
  }
  /* cabeça: superelipse (n=2 oval, n=3 quadrada) com afunilamento (taper>0 bochecha, <0 queixo fino) */
  function Sup(cx, cy, rx, ry, n, taper, grow) {
    grow = grow || 0; rx += grow; ry += grow;
    var mx = rx * (1 + Math.abs(taper));
    function w(ny) { return rx * (1 + taper * ny); }
    return {
      bb: [cx - mx, cy - ry, cx + mx, cy + ry],
      in: function (x, y) {
        var ny = (y + 0.5 - cy) / ry; if (Math.abs(ny) > 1) return false;
        var ax = Math.abs(x + 0.5 - cx) / w(ny);
        return Math.pow(ax, n) + Math.pow(Math.abs(ny), n) <= 1;
      },
      n: function (x, y) { var ny = (y + 0.5 - cy) / ry; return [(x + 0.5 - cx) / w(ny), ny]; }
    };
  }
  function Poly(pts) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max(1, (x1 - x0) / 2), hh = Math.max(1, (y1 - y0) / 2);
    return {
      bb: [x0, y0, x1, y1],
      in: function (x, y) {
        var px = x + 0.5, py = y + 0.5, inn = false;
        for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
          if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inn = !inn;
        }
        return inn;
      },
      n: function (x, y) { return [(x + 0.5 - cx) / hw * 0.8, (y + 0.5 - cy) / hh * 0.8]; }
    };
  }

  var BODY_DEF = {
    head: { rx: 10, ry: 10, n: 2, taper: 0 }, neck: 1, torsoH: 15, sh: 8, wa: 7, hip: 7, belly: 0, bellyY: 0.62, shR: 3,
    slope: 0, asym: 0, legH: 10, legW: 2.2, legGap: 3.4, knee: 0, footW: 3.6, footH: 2.2, footOut: 0.6, armL: 15,
    armW: 2.1, handR: 2.5, armOut: 1, arms: "down", lean: 0, neckW: 2.4, headX: 0, headDrop: 0, eyeY: 0.05, eyeGap: 0.42
  };
  M.humanoidBodyDefaults = BODY_DEF;

  M.createHumanoid = function (canvas) {
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;

    /* modo cinema: em vez de cor, cada pixel vira marcador de linha (contorno) ou de preenchimento;
       depois resolveMarks() transforma em silhueta ou em desenho de contorno */
    var tint = false, MARK_LINE = [1, 1, 1, 255], MARK_FILL = [2, 2, 2, 255];
    /* máscara do boneco: o que foi pintado (opaco) enquanto a figura era desenhada. Serve para passar a TINTA na silhueta. */
    var fm = new Uint8Array(W * H), inFig = false;
    function put(x, y, c, fill) {
      if (tint) { if (!c || c[3] < 200) return; c = fill ? MARK_FILL : MARK_LINE; }
      x = Math.floor(x); y = Math.floor(y);
      if (!c || x < 0 || y < 0 || x >= W || y >= H) return;
      var i = (y * W + x) << 2;
      if (inFig && c[3] >= 255) fm[i >> 2] = 1;
      if (c[3] >= 255) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
      var sa = c[3] / 255, da = d[i + 3] / 255, oa = sa + da * (1 - sa);
      if (oa <= 0) return;
      for (var k = 0; k < 3; k++) d[i + k] = (c[k] * sa + d[i + k] * da * (1 - sa)) / oa;
      d[i + 3] = oa * 255;
    }

    /* TINTA: toda a borda de fora do boneco escurece para um quase-preto que guarda a cor da peça. É o que segura a
       silhueta em cima de qualquer jogo; as linhas de dentro continuam na cor de cada peça (mais leves). */
    function tinta() {
      if (tint) return;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var p = y * W + x; if (!fm[p]) continue;
        if (x > 0 && fm[p - 1] && x < W - 1 && fm[p + 1] && y > 0 && fm[p - W] && y < H - 1 && fm[p + W]) continue;
        var i = p << 2;
        d[i] = d[i] * 0.3 + 9; d[i + 1] = d[i + 1] * 0.26 + 6; d[i + 2] = d[i + 2] * 0.36 + 15;
      }
    }
    /* escurece o que já está pintado (sombra projetada: queixo no peito, aba no rosto) */
    function sombra(x, y, k) {
      x = Math.floor(x); y = Math.floor(y); if (tint || x < 0 || y < 0 || x >= W || y >= H) return;
      var i = (y * W + x) << 2; if (d[i + 3] < 255 || !fm[i >> 2]) return; k = k || 0.8;
      d[i] = d[i] * k; d[i + 1] = d[i + 1] * (k - 0.03); d[i + 2] = d[i + 2] * Math.min(1, k + 0.06);
    }

    /* primitiva genérica: rasteriza a máscara, contorna a borda, sombreia o miolo */
    function shape(x0, y0, x1, y1, inside, normal, R, o) {
      o = o || {};
      x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1; x1 = Math.ceil(x1) + 1; y1 = Math.ceil(y1) + 1;
      var w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (inside(x0 + x, y0 + y)) m[y * w + x] = 1;
      function at(x, y) { return x >= 0 && y >= 0 && x < w && y < h && m[y * w + x]; }
      var eg = new Uint8Array(w * h);
      for (var ey0 = 0; ey0 < h; ey0++) for (var ex0 = 0; ex0 < w; ex0++)
        if (m[ey0 * w + ex0] && (!at(ex0 - 1, ey0) || !at(ex0 + 1, ey0) || !at(ex0, ey0 - 1) || !at(ex0, ey0 + 1))) eg[ey0 * w + ex0] = 1;
      function E(x, y) { return x >= 0 && y >= 0 && x < w && y < h && eg[y * w + x]; }
      for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
        if (!m[yy * w + xx]) continue;
        var px = x0 + xx, py = y0 + yy;
        if (o.clip && !o.clip(px, py)) continue;
        if (eg[yy * w + xx] && !o.noOutline) { put(px, py, o.outline || R.o); continue; }
        if (o.flat) { put(px, py, o.color || R.b, true); continue; }
        /* sombreado em faixas limpas (sem pontilhado): luz de cima-esquerda, sombra embaixo-direita, e um chanfro de
           1 pixel junto à linha, que é o que dá volume a braço e perna de 4 pixels de largura */
        var n = normal(px, py), len = Math.sqrt(n[0] * n[0] + n[1] * n[1]) || 1;
        var lit = (n[0] * -0.6 + n[1] * -0.8) / len, rr = Math.min(1, len), col = R.b;
        if (rr > 0.56 && lit > 0.5) col = R.l;                // luz e sombra em meia-lua junto da borda: o meio da peça fica na cor dela
        if (rr > 0.5 && lit < -0.4) col = R.s;
        if (!o.noOutline && !o.liso) {
          var eB = E(xx + 1, yy) || E(xx, yy + 1), eA = E(xx - 1, yy) || E(xx, yy - 1);
          if (eB && !eA) col = R.s; else if (eA && !eB && col !== R.s) col = R.l;
        }
        put(px, py, col, true);
      }
    }
    function ellipse(cx, cy, rx, ry, R, o) {
      shape(cx - rx, cy - ry, cx + rx, cy + ry,
        function (x, y) { var a = (x + 0.5 - cx) / rx, b = (y + 0.5 - cy) / ry; return a * a + b * b <= 1; },
        function (x, y) { return [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry]; }, R, o);
    }
    function rrect(x0, y0, x1, y1, r, R, o) {
      var cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, hw = (x1 - x0 + 1) / 2, hh = (y1 - y0 + 1) / 2;
      shape(x0, y0, x1, y1, function (x, y) {
        if (x < x0 || x > x1 || y < y0 || y > y1) return false;
        var dx = Math.max(0, Math.max(x0 + r - x - 0.5, x + 0.5 - (x1 + 1 - r)));
        var dy = Math.max(0, Math.max(y0 + r - y - 0.5, y + 0.5 - (y1 + 1 - r)));
        return dx * dx + dy * dy <= r * r + 0.01;
      }, function (x, y) {
        var nx = (x + 0.5 - cx) / hw, ny = (y + 0.5 - cy) / hh;
        return [nx * nx * nx, ny * ny * ny * (ny < 0 ? 1 : 1)];
      }, R, o);
    }
    function poly(pts, R, o) {
      var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max(1, (x1 - x0) / 2), hh = Math.max(1, (y1 - y0) / 2);
      shape(x0, y0, x1, y1, function (x, y) {
        var px = x + 0.5, py = y + 0.5, inn = false;
        for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
          if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inn = !inn;
        }
        return inn;
      }, function (x, y) { return [(x + 0.5 - cx) / hw * 0.8, (y + 0.5 - cy) / hh * 0.8]; }, R, o);
    }
    function map(rows, x, y, colors, mirror) {
      for (var r = 0; r < rows.length; r++) for (var c = 0; c < rows[r].length; c++) {
        var ch = rows[r].charAt(mirror ? rows[r].length - 1 - c : c);
        if (ch !== "." && colors[ch]) put(x + c, y + r, colors[ch]);
      }
    }
    function mirrorX(x, w) { return 2 * CX - x - w; }
    /* união de peças com UM contorno só (ex.: braço = antebraço + braço) */
    function blob(parts, R, o) {
      parts = parts.filter(Boolean); if (!parts.length) return;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      parts.forEach(function (p) { x0 = Math.min(x0, p.bb[0]); y0 = Math.min(y0, p.bb[1]); x1 = Math.max(x1, p.bb[2]); y1 = Math.max(y1, p.bb[3]); });
      shape(x0, y0, x1, y1,
        function (x, y) { for (var i = 0; i < parts.length; i++) if (parts[i].in(x, y)) return true; return false; },
        function (x, y) { for (var i = 0; i < parts.length; i++) if (parts[i].in(x, y)) return parts[i].n(x, y); return [0, 0]; },
        R, o);
    }
    function groundShadow(rx) {
      for (var y = GROUND; y <= GROUND + 3; y++) for (var x = CX - rx - 1; x <= CX + rx + 1; x++) {
        var a = (x + 0.5 - CX) / rx, b = (y + 0.5 - (GROUND + 1.5)) / 2.2;
        if (a * a + b * b <= 1) put(x, y, [10, 6, 20, 80]);
      }
    }

    /* ============ rostos (comuns aos conceitos com rosto à mostra) ============ */
    var EYES = {
      normal:  ["KKK", "KwK", "KKK", "KKK"],
      sono:    ["...", "KKK", "KKK", ".K."],
      malandro:["KKKK", ".wKK", "..KK"],
      focado:  ["KKK", "KwK", "KKK", "..."],
      bravo:   ["KK.", "KwK", "KKK", "KKK"],
      olheira: ["...", "KKK", "KwK", "KKK", "...", "ooo"],
      grande:  [".KKK.", "KwwKK", "KwKKK", "KKKKK", ".KKK."],
      miudo:   ["KK", "KK"],
      // olhos "de personagem": pálpebra reta em cima (K), branco do olho (b) e pupila. Leem de longe e têm atitude.
      atitude: ["KKKK", "bKKb", "bKKb"],
      cool:    ["KKKKK", "bbKKb", ".bKK."],                 // olhando de lado, pálpebra pesada
      meio:    ["KKKK", "bKKb"],                            // meio fechado, tranquilo
      serio:   ["KKKK", "bKKb", ".KK."],
      // expressões que o diretor pede (piscar, comemorar, susto...)
      fechado: ["...", "...", "KKK"],
      feliz:   ["...", ".K.", "K.K"],
      tonto:   ["K.K", ".K.", "K.K"],
      dormindo:["...", "K.K", ".K."],
      cansado: ["...", "KKK", "KwK", ".K."]
    };
    var MOUTHS = {
      reta: ["KKKK"], sorriso: ["K..K", ".KK."], aberta: ["KKKK", "KmmK", ".KK."],
      malandra: ["...K", "KKK."], fechada: [".KK.", "K..K"], gato: ["K.KK.K", ".K..K."],
      lingua: ["KKKKK", ".KttK", "..tT.", "..tt."],
      oh: [".KK.", "K..K", ".KK."], ondulada: ["K.K.K", ".K.K."], ofegante: [".KK.", "KmmK", "KmmK", ".KK."],
      sorrisao: ["KKKKK", "KwwwK", ".KKK."],
      fala: [".KK.", "KmmK", ".KK."], falinha: ["KK", "KK"], bico: ["KK", "KK"], triste: [".KK.", "K..K"],
      canto: ["KKK.", "...K"], dente: ["KKKK", "KwwK"]
    };
    /* meia piscada: a pálpebra cobre a metade de cima do olho */
    function lidded(E) {
      var n = E.length, cut = Math.floor(n / 2);
      if (n <= 2) return E;
      return E.map(function (row, i) { return i < cut ? row.replace(/./g, ".") : i === cut ? row.replace(/w/g, "K") : row; });
    }
    function face(cx, eyeY, gap, f, skinR, opt) {
      opt = opt || {};
      var E = EYES[f.eyes || "normal"], ew = E[0].length;
      var E2 = EYES[f.eyesR || f.eyes || "normal"], ew2 = E2[0].length;
      if (f.lid) { E = lidded(E); E2 = lidded(E2); }
      var C = { K: FIX.eye, w: FIX.white, b: FIX.white, o: skinR.s, m: FIX.mouth, t: FIX.tongue, T: FIX.tongueDark };
      var CE = opt.olho || C;                               // visor e capuz: o olho é de luz
      var lx = Math.round(cx - gap - ew / 2), rx = Math.round(cx + gap - ew2 / 2);
      if (!opt.semOlho) { map(E, lx, eyeY, CE); map(E2, rx, eyeY + (E.length - E2.length >> 1), CE); }
      if (f.brows && !opt.semSobrancelha && !/^(fechado|dormindo|tonto)$/.test(f.eyes || "")) {
        var B = { bravo: ["KK..", "..KK"], focado: ["KKK.", "...K"], ergue: [".KK.", "K..K"], reta: ["KKKK"] }[f.brows];
        if (B) {
          var bl = Math.round(lx + ew / 2 - 2), br = Math.round(rx + ew2 / 2 - 2);
          map(B, bl, eyeY - 1 - B.length, C); map(B, br, eyeY - 1 - B.length + (f.brows === "ergue" ? -1 : 0), C, true);
        }
      }
      var cy = eyeY + Math.max(E.length, 3) + 1;
      if (f.cheeks && !opt.semBochecha) { put(lx - 2, cy, FIX.cheek); put(lx - 1, cy, FIX.cheek); put(rx + ew2, cy, FIX.cheek); put(rx + ew2 + 1, cy, FIX.cheek); }
      var Mo = MOUTHS[f.mouth || "sorriso"], my = eyeY + Math.max(E.length, E2.length) + 2;
      if (f.nariz && !opt.semBoca) {                        // nariz: dois pixels de sombra dão eixo ao rosto (e a boca desce um)
        var ny = eyeY + Math.max(E.length, E2.length), nxx = Math.round(cx);
        put(nxx, ny, skinR.s); put(nxx, ny + 1, skinR.s); put(nxx + 1, ny + 1, skinR.o);
        my += 1;
      }
      if (!opt.semBoca) map(Mo, Math.round(cx - Mo[0].length / 2), my, C);
      return { lx: lx, rx: rx, ew: ew, ew2: ew2, eh: Math.max(E.length, E2.length), mouthY: my, mouthW: Mo[0].length, mouthH: Mo.length };
    }

    /* ============ conceito A/B: humanoide de cara à mostra ============ */
    function drawPerson(ch, t) {
      var P = ch.prop === "estilizado"
        ? { headY: 57, rx: 9.5, ry: 9.5, torso: [66, 85], tw: 7, legs: [84, 99], arm: [67, 82], hand: 84, eyeY: 55, gap: 4, legW: 4 }
        : { headY: 63, rx: 14, ry: 12.5, torso: [74, 90], tw: 8, legs: [88, 99], arm: [75, 86], hand: 88, eyeY: 62, gap: 5.5, legW: 5 };
      var cx = CX;
      var skin = ramp(ch.skin), top = ramp(ch.top), bot = ramp(ch.bottom), shoe = ramp(ch.shoes || "#3a3346");
      var hair = ch.hair ? ramp(ch.hairColor || "#3b2a3e") : null;
      groundShadow(P.tw + 6);

      // camada de trás: capuz do moletom, cabelo comprido
      if (ch.outfit === "moletom") ellipse(cx, P.headY - 1, P.rx + 3, P.ry + 2.5, top);

      // pernas e sapatos
      var lw = P.legW;
      rrect(cx - lw - 1, P.legs[0], cx - 2, P.legs[1], 1, ch.shorts ? skin : bot);
      rrect(cx + 1, P.legs[0], cx + lw, P.legs[1], 1, ch.shorts ? skin : bot);
      if (ch.shorts) { rrect(cx - lw - 2, P.legs[0] - 1, cx - 1, P.legs[0] + 4, 1, bot); rrect(cx, P.legs[0] - 1, cx + lw + 1, P.legs[0] + 4, 1, bot); }
      var fy = P.legs[1] + 1.5;
      if (ch.outfit === "roupao") { ellipse(cx - lw + 0.5, fy, 4.5, 2.6, ramp("#e9e2f2")); ellipse(cx + lw - 0.5, fy, 4.5, 2.6, ramp("#e9e2f2")); }
      else { ellipse(cx - lw + 0.5, fy, 3.8, 2.2, shoe); ellipse(cx + lw - 0.5, fy, 3.8, 2.2, shoe); }

      // tronco
      var tw = P.tw;
      rrect(cx - tw, P.torso[0], cx + tw - 1, P.torso[1], 4, top);
      if (ch.outfit === "terno") {
        poly([[cx - 3, P.torso[0]], [cx + 3, P.torso[0]], [cx, P.torso[0] + 8]], ramp("#f3f1f7"));
        rrect(cx - 3, P.torso[0] + 1, cx + 2, P.torso[0] + 3, 1, ramp("#d83a52"));            // gravata-borboleta
        for (var by = P.torso[0] + 9; by < P.torso[1] - 2; by += 4) put(cx, by, ramp("#f3f1f7").s);
      }
      if (ch.outfit === "roupao") {
        poly([[cx - 4, P.torso[0]], [cx + 4, P.torso[0]], [cx + 1, P.torso[0] + 9], [cx - 1, P.torso[0] + 9]], ramp(ch.top).l, {});
        rrect(cx - tw, P.torso[0] + 9, cx + tw - 1, P.torso[0] + 10, 0, ramp("#d8c9a0"));     // faixa
      }
      if (ch.outfit === "moletom") {
        put(cx - 2, P.torso[0] + 2, top.o); put(cx - 2, P.torso[0] + 3, top.o); put(cx + 1, P.torso[0] + 2, top.o); put(cx + 1, P.torso[0] + 3, top.o);
        rrect(cx - 5, P.torso[1] - 6, cx + 4, P.torso[1] - 2, 1, top);                          // bolso canguru
      }
      if (ch.outfit === "camiseta" && ch.print) map([".KK.", "KxxK", ".KK."], cx - 2, P.torso[0] + 5, { K: ramp(ch.print).o, x: ramp(ch.print).b });

      // braços (manga) e mãos
      var longSleeve = ch.outfit !== "camiseta";
      [-1, 1].forEach(function (s) {
        var ax0 = s < 0 ? cx - tw - 4 : cx + tw - 1, ax1 = s < 0 ? cx - tw : cx + tw + 3;
        rrect(ax0, P.arm[0], ax1, P.arm[1], 2, longSleeve ? top : skin);
        if (!longSleeve) rrect(ax0, P.arm[0], ax1, P.arm[0] + 4, 2, top);
        if (ch.outfit === "terno") rrect(ax0, P.arm[1] - 1, ax1, P.arm[1], 0, ramp("#f3f1f7"));
        ellipse((ax0 + ax1 + 1) / 2, P.hand, 2.7, 2.6, skin);
      });
      if (ch.coffee) {   // caneca na mão direita
        var mx = cx + tw + 2, my = P.hand - 4;
        rrect(mx - 1, my, mx + 4, my + 5, 1, ramp("#f0eef6"));
        put(mx + 5, my + 2, ramp("#f0eef6").o); put(mx + 5, my + 3, ramp("#f0eef6").o);
        for (var cxx = mx; cxx <= mx + 3; cxx++) put(cxx, my + 1, [108, 66, 40, 255]);
        put(mx + 1, my - 2, [220, 220, 230, 140]); put(mx + 2, my - 3, [220, 220, 230, 110]);
      }

      // orelhas (raça indefinida: variam por canal) e chifres
      var hy = P.headY, hrx = P.rx, hry = P.ry;
      if (ch.ears === "pontuda") {
        poly([[cx - hrx + 2, hy - 2], [cx - hrx - 6, hy - 9], [cx - hrx + 1, hy + 4]], skin);
        poly([[cx + hrx - 2, hy - 2], [cx + hrx + 6, hy - 9], [cx + hrx - 1, hy + 4]], skin);
      } else if (ch.ears === "redonda") {
        ellipse(cx - hrx + 0.5, hy - 1, 3.5, 3.5, skin); ellipse(cx + hrx - 0.5, hy - 1, 3.5, 3.5, skin);
      } else if (ch.ears === "caida") {
        ellipse(cx - hrx, hy + 3, 3, 6.5, skin); ellipse(cx + hrx, hy + 3, 3, 6.5, skin);
      }
      // cabeça
      ellipse(cx, hy, hrx, hry, skin);
      if (ch.horns) {
        var hr = ramp("#efe3c8");
        poly([[cx - 6, hy - hry + 3], [cx - 9, hy - hry - 5], [cx - 3, hy - hry + 2]], hr);
        poly([[cx + 6, hy - hry + 3], [cx + 9, hy - hry - 5], [cx + 3, hy - hry + 2]], hr);
      }
      // rosto
      var fc = face(cx, P.eyeY, P.gap, ch.face || {}, skin);
      if (ch.face && ch.face.eyes === "olheira") { /* olheira já no sprite */ }
      // cabelo (franja por cima da testa)
      if (hair) {
        var style = ch.hairStyle || "franja";
        var capY = style === "baguncado" ? hy - 3 : hy - 4;
        ellipse(cx, hy - 1, hrx + 0.6, hry + 0.6, hair, {
          clip: function (x, y) {
            var z = (x >> 2) & 1, zig = style === "espetado" ? ((x % 3) === 0 ? 2 : 0) : style === "baguncado" ? (((x * 7) % 5) > 2 ? 2 : 0) : z * 2;
            return y < capY + zig;
          }
        });
        if (style === "espetado") {
          [[-7, -1], [-2, -3], [3, -2], [8, 0]].forEach(function (s) {
            poly([[cx + s[0] - 3, hy - hry + 3], [cx + s[0] + 1, hy - hry - 4 + s[1]], [cx + s[0] + 4, hy - hry + 3]], hair);
          });
        }
        if (style === "baguncado") {
          [[-6, -4], [1, -6], [6, -3]].forEach(function (s) {
            poly([[cx + s[0] - 2, hy - hry + 2], [cx + s[0] + (s[0] > 0 ? 3 : -3), hy - hry + s[1]], [cx + s[0] + 2, hy - hry + 2]], hair);
          });
        }
      }
      // acessórios
      if (ch.headset) {
        var hs = ramp("#2c2b38");
        for (var x = Math.round(cx - hrx); x <= Math.round(cx + hrx); x++) {
          var u = (x + 0.5 - cx) / (hrx + 1.5), yy = Math.round(hy - Math.sqrt(Math.max(0, 1 - u * u)) * (hry + 2.2));
          put(x, yy, hs.o); put(x, yy + 1, hs.b);
        }
        rrect(cx - hrx - 2, hy - 3, cx - hrx + 2, hy + 4, 1, hs); rrect(cx + hrx - 2, hy - 3, cx + hrx + 2, hy + 4, 1, hs);
        var micEndX = Math.round(cx - 4), micEndY = fc.mouthY + 1;
        for (var k = 0; k <= 7; k++) put(Math.round(cx - hrx + k * (micEndX - (cx - hrx)) / 7), Math.round(hy + 4 + k * (micEndY - hy - 4) / 7), hs.o);
        put(micEndX, micEndY, FIX.red); put(micEndX + 1, micEndY, FIX.red);
      }
      if (ch.monocle) {
        var mcx = fc.rx + 1, mcy = P.eyeY + 2;
        for (var yy2 = mcy - 4; yy2 <= mcy + 4; yy2++) for (var xx2 = mcx - 4; xx2 <= mcx + 4; xx2++) {
          var d2 = (xx2 - mcx) * (xx2 - mcx) + (yy2 - mcy) * (yy2 - mcy);
          if (d2 >= 9 && d2 <= 16) put(xx2, yy2, d2 > 12 ? FIX.goldDark : FIX.gold);
        }
        for (var k2 = 0; k2 < 8; k2++) put(mcx + 3 + (k2 >> 1), mcy + 3 + k2, k2 % 2 ? FIX.goldDark : FIX.gold);
      }
      if (ch.mustache) map(["KK.KK", ".KKK."].map(function (r) { return r; }), cx - 2, fc.mouthY - 2, { K: hair ? hair.o : FIX.eye });
      if (ch.cap) {          // boné pra trás
        var cp = ramp(ch.cap);
        ellipse(cx, hy - hry + 4, hrx - 1, 5, cp, { clip: function (x, y) { return y <= hy - hry + 5; } });
        rrect(cx + hrx - 5, hy - hry + 3, cx + hrx + 3, hy - hry + 5, 1, cp);
      }
      if (ch.tophat) {
        var th = ramp("#25222f");
        rrect(cx - 6, hy - hry - 9, cx + 5, hy - hry + 1, 1, th);
        rrect(cx - 9, hy - hry, cx + 8, hy - hry + 2, 1, th);
        rrect(cx - 6, hy - hry - 2, cx + 5, hy - hry - 1, 0, ramp("#d83a52"));
      }
    }

    /* ============ FIGURA: corpo paramétrico (cada personalidade tem o seu) ============ */
    function drawFigure(ch, t, pose) {
      pose = pose || {};
      var B = {}, k;
      for (k in BODY_DEF) B[k] = BODY_DEF[k];
      for (k in (ch.body || {})) B[k] = ch.body[k];
      var hd = { rx: 10, ry: 10, n: 2, taper: 0 };
      for (k in (B.head || {})) hd[k] = B.head[k];
      /* BIOTIPO: o corpo muda devagar conforme o chat cuida (core/cuidados.js).
         peso -1 magro .. +1 gordo · pique 0 .. 1 atlético · afeto -1 cabisbaixo .. +1 radiante */
      var bio = pose.bio;
      if (bio) {
        var pw = bio.peso || 0, pq = bio.pique || 0, af = bio.afeto || 0;
        if (pw > 0) { B.belly += 3.2 * pw; B.wa += 1.4 * pw; B.hip += 1.0 * pw; B.legW += 0.35 * pw; B.armW += 0.25 * pw; hd.taper += 0.1 * pw; hd.rx += 0.6 * pw; }
        else if (pw < 0) { var mg = -pw; B.wa -= 1.4 * mg; B.sh -= 0.6 * mg; B.hip -= 1.0 * mg; B.legW -= 0.4 * mg; B.armW -= 0.3 * mg; B.belly = Math.max(0, B.belly - 1.5 * mg); hd.taper -= 0.08 * mg; }
        if (pq > 0) { B.sh += 1.4 * pq; B.armW += 0.45 * pq; B.handR += 0.3 * pq; if (pw < 0.3) B.wa -= 0.5 * pq; B.shR = Math.max(2, B.shR - 0.6 * pq); }
        if (af < -0.3) { B.headDrop += 1; B.slope += 1.3 * -af; }
        B.wa = Math.max(3.5, B.wa); B.hip = Math.max(3.5, B.hip); B.sh = Math.max(4, B.sh); B.legW = Math.max(1.4, B.legW); B.armW = Math.max(1.3, B.armW);
      }
      var sit = !!pose.sit;                                     // sentado no chão, de frente: perna em escorço, sola aparecendo
      if (sit) { B.legH = 1; B.knee = 0; }
      if (pose.rise && !sit) B.legH += pose.rise;               // na ponta do pé (pé não sai do chão)
      if (pose.crouch) { var cr = Math.min(pose.crouch, B.legH * 0.6); B.legH -= cr; B.knee += cr * 0.6; }
      if (pose.breath) { B.torsoH += pose.breath; B.headDrop += pose.breath - (pose.headBreath || 0); }   // peito sobe; a cabeça vai um quadro depois
      else if (pose.headBreath) B.headDrop -= pose.headBreath;
      if (pose.bellyAdd) { B.belly += pose.bellyAdd; B.wa += pose.bellyAdd * 0.3; }     // comeu demais
      var DR = pose.drag || [0, 0];                             // o que balança atrasado: orelha, cabelo, cartola, cachecol, barriga
      if (B.belly > 0 && DR[1]) B.belly += Math.max(-0.8, Math.min(0.8, -DR[1] * 0.5));
      if (pose.headDrop) B.headDrop += pose.headDrop;
      if (pose.headX) B.headX += pose.headX;
      if (pose.lean) B.lean += pose.lean;
      var O = ch.outfit || {}, X = ch.extras || {}, F = ch.face || {};
      if (O.baggy) B.legW += 0.9;                              // calça larga
      if (O.shoeBig) { B.footW += 0.9; B.footH += 0.5; }       // tênis grande
      if (O.type === "oversized") { B.sh += 0.8; B.wa += 1.6; B.hip += 1.4; }
      var skin = ramp(ch.skin || ch.cor || "#8fa3c0"), top = ramp(O.top || "#d9dbe6"), bot = ramp(O.bottom || "#4b5170");
      var shoe = ramp(O.shoes || "#3a3346"), hairR = ch.hair ? ramp(ch.hair.color || "#3b2a3e") : null;
      var white = ramp("#f3f1f7");
      var gy = GROUND + (pose.y || 0), bx = CX + (pose.x || 0);

      /* layout vertical, de baixo para cima */
      var ankleY = gy - B.footH, hipY = ankleY - B.legH, topY = hipY - B.torsoH;
      var hy = topY - B.neck - hd.ry + B.headDrop;
      var span = Math.max(24, gy - (hy - hd.ry));
      var sway = pose.sway || 0, legSpan = Math.max(4, gy - hipY);
      function lx(y) {                                                // centro do corpo na altura y (inclinação + peso numa perna)
        return bx + B.lean * (gy - y) / span + (sway ? sway * Math.max(0, Math.min(1, (gy - y) / legSpan)) : 0);
      }
      var hx = lx(hy) + B.headX, hrx = hd.rx, hry = hd.ry;
      var TH = B.torsoH + 2;

      /* perfil do tronco: ombro -> cintura -> quadril, + barriga, ombro arredondado */
      function tw(yy, H, flare, ext) {
        var v = Math.min(1, yy / B.torsoH);
        var w = v < 0.5 ? lerp(B.sh, B.wa, smooth(v / 0.5)) : lerp(B.wa, B.hip, smooth((v - 0.5) / 0.5));
        w += B.belly * Math.exp(-Math.pow((v - B.bellyY) / 0.26, 2));
        if (ext && yy > B.torsoH) w += flare * (yy - B.torsoH) / ext;
        var r = B.shR; if (yy < r) w = w - r + Math.sqrt(Math.max(0, r * r - (r - yy) * (r - yy)));
        var rb = 2.5; if (yy > H - rb) w = w - rb + Math.sqrt(Math.max(0, rb * rb - (yy - (H - rb)) * (yy - (H - rb))));
        return w;
      }
      function Torso(ext, flare) {
        ext = ext || 0; flare = flare || 0;
        var H = TH + ext, mw = Math.max(B.sh, B.wa, B.hip) + B.belly + flare + Math.abs(B.lean) + 2;
        return {
          bb: [bx - mw - 2, topY - 1, bx + mw + 2, topY + H + 1],
          in: function (x, y) {
            var yy = y + 0.5 - topY; if (yy < 0 || yy > H) return false;
            var dx = x + 0.5 - lx(y + 0.5), adx = Math.abs(dx);
            if (adx > tw(yy, H, flare, ext)) return false;
            var sl = B.slope + (dx < 0 ? B.asym : 0);
            return !(sl > 0 && yy < sl * Math.pow(Math.min(1, adx / B.sh), 2));
          },
          n: function (x, y) {
            var yy = y + 0.5 - topY, w = tw(yy, H, flare, ext) || 1, dx = x + 0.5 - lx(y + 0.5);
            return [dx / w, (yy / H - 0.45) * 1.2];
          }
        };
      }
      function edgeX(y, s) { var yy = Math.max(0, Math.min(B.torsoH, y - topY)); return lx(y) + s * tw(yy, TH, 0, 0); }

      /* poses de braço: ombro -> cotovelo -> mão */
      function armPose(s, kind) {
        var sy = topY + B.armW + 1 + B.slope * 0.8 + (s < 0 ? B.asym : 0);
        var sx = edgeX(sy, s) - s * B.armW * 0.7, L = B.armL, ex, ey, hx2, hy2;
        if (kind && typeof kind === "object") {      // mão num ponto: cotovelo calculado (dobra para fora)
          hx2 = kind.to[0]; hy2 = kind.to[1];
          var ddx = hx2 - sx, ddy = hy2 - sy, dist = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
          if (kind.max && dist > L * kind.max) {           // braço curto não estica até onde quiser
            var sc = L * kind.max / dist;
            hx2 = sx + ddx * sc; hy2 = sy + ddy * sc; ddx = hx2 - sx; ddy = hy2 - sy; dist = L * kind.max;
          }
          var bend = Math.sqrt(Math.max(0, L * L / 4 - dist * dist / 4)) * 0.8 + (kind.bend || 0);
          var px = -ddy / dist, py = ddx / dist;
          if (Math.abs(px) < 0.25) { if (py < 0) { px = -px; py = -py; } } else if (px * s < 0) { px = -px; py = -py; }
          ex = (sx + hx2) / 2 + px * bend; ey = (sy + hy2) / 2 + py * bend;
        }
        else if (kind === "bolso") { hy2 = hipY - 1.5; hx2 = edgeX(hy2, s) - s * 0.6; ex = sx + s * (0.9 + B.armW * 0.35); ey = sy + L * 0.52; }
        else if (kind === "hip") { ex = sx + s * L * 0.55; ey = sy + L * 0.42; hy2 = hipY - 2; hx2 = edgeX(hy2, s) + s * 0.5; }
        else if (kind === "front") { ex = sx + s * 1.5; ey = sy + L * 0.55; hy2 = sy + L * 0.66; hx2 = lx(hy2) + s * 5; }
        else if (kind === "belly") { ex = sx + s * 3.5; ey = sy + L * 0.45; hy2 = topY + B.torsoH * 0.62; hx2 = edgeX(hy2, s) - s * 1.5; }
        else if (kind === "mug") { ex = sx + s * 2.5; ey = sy + L * 0.6; hy2 = sy + L * 0.3; hx2 = edgeX(hy2, s) - s * 0.5; }
        else if (kind === "out") { ex = sx + s * L * 0.3; ey = sy + L * 0.45; hx2 = sx + s * L * 0.55; hy2 = sy + L * 0.72; }
        else if (kind === "up") { ex = sx + s * 3; ey = sy - L * 0.4; hx2 = sx + s * 1.5; hy2 = sy - L * 0.85; }
        else {   // pendurado, desviando da barriga e do quadril
          hy2 = sy + L;
          var eh = edgeX(Math.min(hy2 - 2, hipY), s);
          hx2 = s > 0 ? Math.max(sx + B.armOut, eh + B.armW + 0.6) : Math.min(sx - B.armOut, eh - B.armW - 0.6);
          ey = sy + L * 0.48;
          var em = edgeX(ey, s);
          ex = s > 0 ? Math.max((sx + hx2) / 2 + 0.5, em + B.armW * 0.6) : Math.min((sx + hx2) / 2 - 0.5, em - B.armW * 0.6);
          if (sit) { hy2 = Math.min(hy2, gy - B.handR - 0.5); ey = Math.min(ey, hy2 - 2.5); hx2 += s * 2; }      // mão apoiada no chão
          if (pose.walk != null && !pose.noSwing) {             // andando: o braço vai para trás quando a perna do mesmo lado vai para a frente
            var sw = -Math.cos(pose.walk + (s > 0 ? Math.PI : 0)) * Math.min(3, 1.2 + L * 0.1) * (pose.walkDir || 1);
            hx2 += sw; ex += sw * 0.45; hy2 -= Math.abs(sw) * 0.4;
          }
        }
        return { s: s, kind: kind, sx: sx, sy: sy, ex: ex, ey: ey, hx: hx2, hy: hy2 };
      }
      var rest = typeof B.arms === "string" ? [B.arms, B.arms] : B.arms;
      var poses = pose.arms || rest;
      if (typeof poses === "string") poses = [poses, poses];
      if (typeof poses === "function") poses = poses({ topY: topY, hipY: hipY, hx: hx, hy: hy, rx: hrx, ry: hry, cx: lx(topY), sh: B.sh, armL: B.armL, armW: B.armW,
                                                         torsoH: B.torsoH, wa: B.wa + B.belly });
      if (!poses) poses = rest;
      poses = [poses[0] === "rest" ? rest[0] : poses[0], poses[1] === "rest" ? rest[1] : poses[1]];
      var arms = [armPose(-1, poses[0]), armPose(1, poses[1])];
      var armsLast = pose.armsLast || arms.some(function (A) { return A.hy < topY + 1; });
      if (pose.armsHook) pose.armsHook(arms);                   // o renderizador suaviza cotovelo e mão (segunda ordem)

      groundShadow(Math.max(B.hip, B.wa, B.sh) + B.belly * 0.5 + 4);
      fm.fill(0); inFig = true;                                 // daqui em diante é o boneco (entra na máscara da tinta)

      /* ---- pernas, short, pés ---- */
      var legC = O.shorts ? skin : bot;
      /* andar: pose.walk é a fase do passo (radianos); um pé sobe e avança enquanto o outro apoia.
         pose.feet = [esq, dir] levanta um pé (bater o pé, chutar o ar). */
      if (!pose.noLegs && !sit) [-1, 1].forEach(function (s) {
        var lift = 0, fwd = 0;
        if (pose.walk != null) {
          var ph = pose.walk + (s > 0 ? Math.PI : 0), stride = Math.min(3.2, 1.2 + B.legH * 0.16);
          lift = Math.max(0, Math.sin(ph)) * Math.min(3.4, 1.4 + B.legH * 0.18);
          fwd = Math.cos(ph) * stride * (pose.walkDir || 1);
        }
        if (pose.feet) lift += pose.feet[s < 0 ? 0 : 1] || 0;
        lift = Math.min(lift, B.legH * 0.7);
        var aY = ankleY - lift;
        var hxp = lx(hipY) + s * B.legGap, ky = hipY + B.legH * 0.5 - lift * 0.45, kx = lx(ky) + s * (B.legGap + B.knee + lift * 0.35) + fwd * 0.5;
        var ax = lx(ankleY) + s * (B.legGap + B.footOut * 0.4) + fwd;
        blob([Cap(hxp, hipY - 2, kx, ky, B.legW * 1.05, B.legW), Cap(kx, ky, ax, aY, B.legW, B.legW * (O.baggy ? 1.05 : 0.9))], legC);
        if (O.shorts) blob([Cap(hxp, hipY - 3, lerp(hxp, kx, O.shortsLong ? 1 : 0.7), lerp(hipY, ky, O.shortsLong ? 1 : 0.7), B.legW + 0.9, B.legW + 0.8)], bot);
        if (O.socks) blob([Cap(lerp(kx, ax, 0.55), lerp(ky, aY, 0.55), ax, aY, B.legW * 0.95, B.legW * 0.9)], ramp(O.socks));
        if (O.barra && !O.shorts) blob([Cap(ax, aY - 1.6, ax, aY - 0.2, B.legW + 0.55)], bot);                // barra da calça, quebrando em cima do tênis
        if (O.rasgado && !O.shorts) { put(kx - 1, ky, skin.b); put(kx, ky, skin.b); put(kx, ky + 1, skin.s); put(kx + 1, ky - 1, bot.o); }
        var fcx = ax + s * B.footOut, fcy = gy - lift - B.footH * 0.55;
        if (O.type === "roupao") ellipse(fcx, gy - lift - B.footH * 0.5, B.footW + 0.6, B.footH * 0.85, shoe);
        else if (O.chinelo) {                                   // chinelo: o pé (ou a meia) aparece, com a tira por cima
          ellipse(fcx, fcy, B.footW, B.footH * 0.8, O.socks ? ramp(O.socks) : skin);
          var ch0 = ramp(O.chinelo), ty0 = Math.round(fcy - B.footH * 0.25);
          for (var cxs = Math.round(fcx - B.footW * 0.55); cxs <= Math.round(fcx + B.footW * 0.55); cxs++) { put(cxs, ty0, ch0.b); put(cxs, ty0 + 1, ch0.s); }
        }
        else if (O.sole) {                                      // TÊNIS: cano junto do tornozelo, bico para fora, sola clara, ponteira e cadarço
          var so = ramp(O.sole), by = gy - lift, fw = B.footW, fh = Math.max(5, B.footH + 2);
          var SHp = Cap(ax - s * (fw * 0.28), by - fh * 0.52, ax + s * (fw * 0.72), by - fh * 0.44, fh * 0.5, fh * 0.42);
          blob([SHp], shoe);
          var yS = Math.floor(by - 0.01) - 1;                   // a fileira da sola fica logo acima da linha de baixo
          for (var sxs = Math.floor(SHp.bb[0]) - 1; sxs <= Math.ceil(SHp.bb[2]) + 1; sxs++) {
            if (SHp.in(sxs, yS) && SHp.in(sxs - 1, yS) && SHp.in(sxs + 1, yS)) put(sxs, yS, (sxs - Math.round(ax)) * s > fw * 0.45 ? so.l : so.b);
            if (SHp.in(sxs, yS - 1) && SHp.in(sxs + s, yS - 1) && SHp.in(sxs + s * 2, yS - 1) === false) put(sxs, yS - 1, shoe.l);        // ponteira
          }
          var lcx = Math.round(ax + s * 1.2), lcy = yS - 2;
          if (SHp.in(lcx, lcy)) put(lcx, lcy, O.cadarco ? ramp(O.cadarco).b : white.b);                                                    // cadarço
          if (SHp.in(lcx + s * 2, lcy + 1)) put(lcx + s * 2, lcy + 1, O.cadarco ? ramp(O.cadarco).s : white.s);
        }
        else ellipse(fcx, fcy, B.footW, B.footH * 0.8, shoe);
      });

      /* ---- pescoço, tronco e roupa ---- */
      if (B.neck > 0) blob([Cap(lx(topY), topY + 2, hx, hy + hry - 1, B.neckW)], skin);
      var robe = O.type === "roupao";
      var TT = robe && !sit ? Torso(B.legH * 0.75, 4) : O.type === "oversized" && !sit ? Torso(2, 1) : Torso();
      blob([TT], top);
      var nx = lx(topY + 1);
      function dentro(x, y) { return TT.in(x, y) && TT.in(x - 1, y) && TT.in(x + 1, y) && TT.in(x, y + 1) && TT.in(x, y - 1); }      // miolo da roupa (sem pisar no contorno)
      if (O.stripes) {                                          // listras em pé (camisa de time, sem ser de time nenhum)
        var stc = ramp(O.stripes);
        for (var sy1 = Math.round(topY); sy1 <= Math.round(topY + TH + 4); sy1++) for (var sx1 = Math.round(bx) - 20; sx1 <= Math.round(bx) + 20; sx1++) {
          var rel = Math.round(sx1 - lx(sy1)) + 40;
          if (rel % 4 < 2 && dentro(sx1, sy1)) put(sx1, sy1, rel % 4 === 0 ? stc.b : stc.s);
        }
      }
      if (O.type === "jaqueta") {                               // jaqueta aberta: a camiseta de dentro aparece no meio
        var inn = ramp(O.inner || "#f1efe6"), jc = lx(topY);
        poly([[jc - 2.6, topY - 0.5], [jc + 2.6, topY - 0.5], [lx(topY + TH) + 3.6, topY + TH + 1], [lx(topY + TH) - 3.6, topY + TH + 1]], inn, { clip: TT.in, noOutline: true });
        for (var jy = Math.round(topY); jy <= Math.round(topY + TH - 1); jy++) {
          var jk = (jy - topY) / TH, jw = 2.6 + jk * 1.0, jx = lx(jy);
          if (TT.in(Math.round(jx - jw) - 1, jy)) put(Math.round(jx - jw) - 1, jy, top.o);
          if (TT.in(Math.round(jx + jw), jy)) put(Math.round(jx + jw), jy, top.o);
        }
        ellipse(nx, topY, 2.6, 2, skin, { clip: function (x, y) { return y >= topY; } });
        // gola levantada
        poly([[jc - 5.5, topY - 1.5], [jc - 2, topY - 0.5], [jc - 3.6, topY + 4]], top); poly([[jc + 5.5, topY - 1.5], [jc + 2, topY - 0.5], [jc + 3.6, topY + 4]], top);
        if (O.innerPrint) { var ip = ramp(O.innerPrint), ipy = topY + Math.round(B.torsoH * 0.42); map(["x.x", ".x.", "x.x"], Math.round(lx(ipy)) - 1, ipy, { x: ip.b }); }
        if (O.studs) [[-6, 3], [-7, 6], [5, 3], [6, 6]].forEach(function (p) { if (dentro(Math.round(lx(topY + p[1]) + p[0]), Math.round(topY + p[1]))) put(lx(topY + p[1]) + p[0], topY + p[1], [214, 214, 226, 255]); });
        if (O.neon) {                                           // filete de luz na borda da jaqueta
          var nc = ramp(O.neon);
          for (var ny1 = Math.round(topY + 2); ny1 <= Math.round(topY + TH - 2); ny1++) { var nk = (ny1 - topY) / TH, nw = 2.6 + nk * 1.0 + 2;
            if (dentro(Math.round(lx(ny1) - nw), ny1)) put(Math.round(lx(ny1) - nw), ny1, nc.l); if (dentro(Math.round(lx(ny1) + nw) - 1, ny1)) put(Math.round(lx(ny1) + nw) - 1, ny1, nc.l); }
        }
      }
      if (O.rib) {                                              // barra de malha (bomber)
        var rbc = ramp(O.rib), ry1 = Math.round(topY + TH) - 2;
        for (var rx1 = Math.round(bx) - 20; rx1 <= Math.round(bx) + 20; rx1++) for (var rq = 0; rq < 2; rq++)
          if (dentro(rx1, ry1 + rq) || (TT.in(rx1, ry1 + rq) && rq === 0 && dentro(rx1, ry1 - 1))) put(rx1, ry1 + rq, (rx1 & 1) ? rbc.b : rbc.s);
      }
      if (O.zip) for (var zy = Math.round(topY + 2); zy <= Math.round(topY + TH - 2); zy++) put(lx(zy), zy, top.o);
      if (O.stains && O.type !== "regata") [[-3, 6], [2, 9], [4, 4], [-1, 12]].forEach(function (p) { put(lx(topY + p[1]) + p[0], topY + p[1], FIX.stain); put(lx(topY + p[1]) + p[0] + 1, topY + p[1], FIX.stain); });
      if (pose.dirt && !(O.type === "regata" && O.stains)) [[-3, 6], [2, 9], [4, 4], [-1, 12], [-5, 10]].slice(0, pose.dirt >= 2 ? 5 : 2).forEach(function (p) {      // sujo: manchas na roupa
        put(lx(topY + p[1]) + p[0], topY + p[1], FIX.stain); put(lx(topY + p[1]) + p[0] + 1, topY + p[1], FIX.stain);
      });
      if (O.type === "regata") {
        ellipse(nx, topY, 3.5, 3.2, skin, { clip: function (x, y) { return y >= topY; } });
        if (O.stains) [[-3, 6], [2, 9], [4, 4], [-1, 12]].forEach(function (p) { put(lx(topY + p[1]) + p[0], topY + p[1], FIX.stain); put(lx(topY + p[1]) + p[0] + 1, topY + p[1], FIX.stain); });
      }
      if (O.type === "camiseta" || O.type === "sueter" || O.type === "oversized") ellipse(nx, topY, 3, 2.2, skin, { clip: function (x, y) { return y >= topY; } });
      if (O.print) {
        var pr = ramp(O.print), py = topY + Math.round(B.torsoH * 0.38);
        if (O.type === "sueter") map([".K.K.", "KxKxK", "KxxxK", ".KxK.", "..K.."], Math.round(lx(py)) - 2, py - 1, { K: pr.o, x: pr.b });
        else map([".KK.", "KxxK", ".KK."], Math.round(lx(py)) - 2, py, { K: pr.o, x: pr.b });
      }
      if (O.type === "sueter") for (var rx0 = -12; rx0 <= 12; rx0 += 2) put(lx(topY + TH - 3) + rx0, topY + TH - 3, top.s);
      if (O.type === "moletom") {
        var pkY = topY + Math.round(B.torsoH * 0.6), pc = Math.round(lx(pkY));
        rrect(pc - 5, pkY, pc + 4, pkY + 4, 1, top);
        put(pc - 2, topY + 2, top.o); put(pc - 2, topY + 3, top.o); put(pc + 1, topY + 2, top.o); put(pc + 1, topY + 3, top.o);
      }
      if (O.type === "terno") {
        var tc = lx(topY);
        poly([[tc - 3.5, topY], [tc + 3.5, topY], [tc, topY + 9]], white);
        rrect(Math.round(tc) - 3, topY + 1, Math.round(tc) + 2, topY + 3, 1, ramp("#d83a52"));
        for (var by = topY + 11; by < topY + B.torsoH - 1; by += 4) put(lx(by), by, top.l);
        if (X.corrente) for (var q = 0; q <= 8; q++) {
          var cy2 = topY + 12 + Math.round(Math.sin(q / 8 * Math.PI) * 3);
          if (q % 2 === 0) put(lx(cy2) + 1 + q, cy2, FIX.gold); else put(lx(cy2) + 1 + q, cy2, FIX.goldDark);
        }
      }
      if (O.type === "camisa") {
        var cc = lx(topY);
        poly([[cc - 4, topY - 1], [cc, topY + 3], [cc - 1, topY + 1]], white); poly([[cc + 4, topY - 1], [cc, topY + 3], [cc + 1, topY + 1]], white);
        for (var bb2 = topY + 5; bb2 < topY + B.torsoH; bb2 += 4) put(lx(bb2), bb2, top.l);
      }
      if (robe) {
        var rc = lx(topY);
        poly([[rc - 4, topY], [rc + 4, topY], [rc + 1, topY + 9], [rc - 1, topY + 9]], bot);
        var beltY = topY + Math.round(B.torsoH * 0.62);
        blob([Cap(edgeX(beltY, -1) + 1, beltY, edgeX(beltY, 1) - 1, beltY, 1)], ramp("#d8c9a0"));
        blob([Cap(lx(beltY) + 2, beltY + 1, lx(beltY) + 3, beltY + 6, 0.9)], ramp("#d8c9a0"));
      }
      if (O.type === "moletom" && !O.hoodUp) {
        if (O.hoodBaixo) blob([Cap(lx(topY) - B.sh * 0.6, topY + 0.5, lx(topY) + B.sh * 0.6, topY + 0.5, 2.7)], top);      // capuz caído, embolado na nuca
        else ellipse(hx, hy + 1, hrx + 3, hry + 2, top);       // capuz atrás da cabeça
      }
      if (O.cordao) { var cdc = ramp(O.cordao).b, cdx = Math.round(lx(topY + 3)); for (var cdy = 1; cdy <= 5; cdy++) { put(cdx - 2, Math.round(topY) + cdy, cdc); put(cdx + 1, Math.round(topY) + cdy, cdc); } }
      if (X.corrente && O.type !== "terno") {                   // corrente no pescoço (grossa = duas voltas)
        for (var cq = 0; cq <= 8; cq++) {
          var ccx = Math.round(lx(topY + 3)) - 4 + cq, ccy = Math.round(topY + 1 + Math.sin(cq / 8 * Math.PI) * (X.corrente === "grossa" ? 5 : 4));
          put(ccx, ccy, cq % 2 ? FIX.goldDark : FIX.gold); if (X.corrente === "grossa") put(ccx, ccy + 1, cq % 2 ? FIX.gold : FIX.goldDark);
        }
        if (X.corrente === "grossa") { var pcx = Math.round(lx(topY + 6)), pcy = Math.round(topY + 7); put(pcx, pcy, FIX.gold); put(pcx - 1, pcy, FIX.goldDark); put(pcx, pcy + 1, FIX.goldDark); put(pcx - 1, pcy + 1, FIX.gold); }
      }
      if (X.fonePescoco) {                                      // fone descansando no pescoço
        var fnc = ramp(X.fonePescoco === true ? "#2c2b38" : X.fonePescoco), fny = Math.round(topY) - 1;
        [-1, 1].forEach(function (s) { rrect(Math.round(lx(topY) + s * 5.5) - 2, fny - 1, Math.round(lx(topY) + s * 5.5) + 1, fny + 4, 1, fnc); });
      }

      if (sit) [-1, 1].forEach(function (s) {                  // pernas para a frente (por cima da roupa), sola do sapato de frente
        var jx = lx(hipY) + s * B.legGap, px2 = jx + s * (2.2 + B.footOut), py2 = gy - B.footH * 0.9;
        blob([Cap(jx, hipY - 1.5, px2, py2 - 1.5, B.legW * 1.1, B.legW)], legC);
        ellipse(px2 + s * 0.5, py2, Math.max(2.5, B.footW * 0.72), B.footH * 1.2, shoe);
      });

      if (pose.ghost) {                                         // fantasma: no lugar das pernas, a barra do "lençol" ondulando
        var gw = Math.round(Math.max(B.hip, B.wa) + B.belly * 0.5), gyb = Math.round(topY + TH);
        for (var gxx = -gw; gxx <= gw; gxx++) {
          var gl = 2 + Math.round(1.6 * Math.sin(gxx * 0.9 + t / 170));
          for (var gq = 0; gq <= gl; gq++) put(Math.round(lx(gyb)) + gxx, gyb + gq, gq === gl ? top.o : top.b);
        }
      }

      /* ---- braços e mãos ---- */
      function drawArms() {
      var sleeve = { camiseta: "short", sueter: "long", moletom: "long", terno: "long", camisa: "long", roupao: "long", regata: "none", jaqueta: "long", oversized: "short" }[O.type] || "short";
      var mangaK = O.type === "oversized" ? 0.85 : 0.55;
      arms.forEach(function (A) {
        var up = Cap(A.sx, A.sy, A.ex, A.ey, B.armW, B.armW * 0.95), lo = Cap(A.ex, A.ey, A.hx, A.hy, B.armW * 0.95, B.armW * 0.85);
        if (sleeve === "long") blob([up, lo], top);
        else {
          blob([up, lo], skin);
          if (sleeve === "short") blob([Cap(A.sx, A.sy - 0.5, lerp(A.sx, A.ex, mangaK), lerp(A.sy, A.ey, mangaK), B.armW + 0.6 + (mangaK > 0.6 ? 0.4 : 0), B.armW + 0.5 + (mangaK > 0.6 ? 0.5 : 0))], top, { outline: top.s });      // costura da manga: linha leve
        }
        if (A.kind === "bolso") { put(A.hx - A.s, A.hy - 2, top.o); put(A.hx, A.hy - 2, top.o); put(A.hx + A.s, A.hy - 1, top.o); }      // mão no bolso: só a boca do bolso
        else if (O.maoDef) blob([Ell(A.hx, A.hy + 0.2, B.handR * 0.92, B.handR * 1.05), Ell(A.hx - A.s * B.handR * 0.8, A.hy - 0.2, 1.05, 1.25)], skin);      // mão com polegar
        else ellipse(A.hx, A.hy, B.handR, B.handR * 0.95, skin);
        if (O.rib && sleeve === "long" && A.kind !== "bolso") blob([Cap(lerp(A.ex, A.hx, 0.74), lerp(A.ey, A.hy, 0.74), lerp(A.ex, A.hx, 0.86), lerp(A.ey, A.hy, 0.86), B.armW + 0.2)], ramp(O.rib));
        if (O.neon && sleeve === "long") { var nl = ramp(O.neon).l; for (var nq = 0.15; nq <= 0.9; nq += 0.12) put(lerp(A.sx, A.ex, nq) + A.s * (B.armW - 1), lerp(A.sy, A.ey, nq), nl); }
        if (O.type === "sueter") blob([Cap(lerp(A.ex, A.hx, 0.7), lerp(A.ey, A.hy, 0.7), lerp(A.ex, A.hx, 0.92), lerp(A.ey, A.hy, 0.92), B.armW + 0.7)], top);
        if (O.type === "terno") blob([Cap(lerp(A.ex, A.hx, 0.72), lerp(A.ey, A.hy, 0.72), lerp(A.ex, A.hx, 0.8), lerp(A.ey, A.hy, 0.8), B.armW)], white);
      });
      drawHeld();
      }
      if (!armsLast) drawArms();

      /* ---- coisas na mão ---- */
      function drawHeld() {
      if (X.controle && arms[0].kind === "front" && arms[1].kind === "front") {
        var cxm = (arms[0].hx + arms[1].hx) / 2, cym = (arms[0].hy + arms[1].hy) / 2 - 0.5;
        rrect(Math.round(cxm) - 4, Math.round(cym) - 2, Math.round(cxm) + 3, Math.round(cym) + 1, 1, ramp("#2c2b38"));
        put(cxm - 2, cym - 1, ramp("#2c2b38").x); put(cxm + 1, cym - 1, FIX.red); put(cxm + 2, cym - 1, [80, 200, 255, 255]);
      }
      var mA = arms[1].kind === "mug" ? arms[1] : arms[0].kind === "mug" ? arms[0] : null;
      if (pose.item) mA = arms[pose.item.hand == null ? 1 : pose.item.hand];
      var mugType = pose.item ? pose.item.type : (X.cafe && mA ? "coffee" : null);
      if (mA && mugType === "cup") {
        var ux = Math.round(mA.hx) - 2, uy = Math.round(mA.hy) - 5, gl = [190, 230, 255, 200];
        for (var uy2 = uy; uy2 <= uy + 5; uy2++) for (var ux2 = ux - 1; ux2 <= ux + 4; ux2++) {
          var edgeU = ux2 === ux - 1 || ux2 === ux + 4 || uy2 === uy + 5;
          put(ux2, uy2, edgeU ? [120, 170, 210, 255] : uy2 > uy + 1 ? [90, 170, 240, 255] : gl);
        }
      }
      if (mA && mugType === "snack") {                 // biscoito (recompensa "alimentar")
        var kx = Math.round(mA.hx) - 2, ky = Math.round(mA.hy) - 4;
        ellipse(kx + 1.5, ky + 1.5, 3, 2.8, ramp("#c98a4a"));
        put(kx, ky + 1, [92, 52, 30, 255]); put(kx + 2, ky, [92, 52, 30, 255]); put(kx + 3, ky + 2, [92, 52, 30, 255]);
      }
      if (mA && mugType === "coffee") {
        var mx = Math.round(mA.hx) - 2, my = Math.round(mA.hy) - 5;
        rrect(mx - 1, my, mx + 4, my + 5, 1, ramp("#f0eef6"));
        put(mx + 5, my + 2, ramp("#f0eef6").o); put(mx + 5, my + 3, ramp("#f0eef6").o);
        for (var c3 = mx; c3 <= mx + 3; c3++) put(c3, my + 1, [108, 66, 40, 255]);
        var st = Math.floor(t / 400) % 2;
        put(mx + 1 + st, my - 2, [220, 220, 230, 140]); put(mx + 2 - st, my - 3, [220, 220, 230, 110]);
      }
      }
      if (X.cachecol) {
        var sc = ramp(X.cachecol), ny0 = topY - Math.max(0, B.neck) + 1;
        blob([Cap(lx(ny0) - 4, ny0 + 1, lx(ny0) + 4, ny0 + 1, 2.4)], sc);
        blob([Cap(lx(ny0) + 2, ny0 + 2, lx(ny0) + 3.5 + DR[0] * 1.5, ny0 + 13 + Math.min(0, DR[1]), 1.7, 1.9)], sc);
        for (var f2 = 0; f2 < 3; f2++) put(lx(ny0) + 1.5 + f2 + DR[0] * 1.5, ny0 + 15 + Math.min(0, DR[1]), sc.s);
      }

      /* ---- orelhas, cabeça, chifres ---- */
      var dgx = DR[0], dgy = DR[1] + (pose.earDrop || 0);
      var ek = Math.max(0.78, Math.min(1, hrx / 10));          // orelha acompanha o tamanho da cabeça
      var chapeuV = !pose.noHat && (X.touca || X.boneFrente || X.bucket);      // chapéu do visual (cobre o cabelo de cima)
      var coberto = chapeuV || (!pose.noHat && (X.bone || X.cartola));          // crista e topete não furam chapéu
      if (O.hoodUp) { /* capuz levantado: sem orelha à mostra */ }
      else if (ch.ears === "pontuda") {
        poly([[hx - hrx + 2, hy - 2 * ek], [hx - hrx - 6 * ek + dgx, hy - 9 * ek + dgy], [hx - hrx + 1, hy + 4 * ek]], skin);
        poly([[hx + hrx - 2, hy - 2 * ek], [hx + hrx + 6 * ek + dgx, hy - 9 * ek + dgy], [hx + hrx - 1, hy + 4 * ek]], skin);
      } else if (ch.ears === "redonda") {
        ellipse(hx - hrx + 0.5 + dgx * 0.5, hy - 1 + dgy * 0.5, 3.5 * ek, 3.5 * ek, skin); ellipse(hx + hrx - 0.5 + dgx * 0.5, hy - 1 + dgy * 0.5, 3.5 * ek, 3.5 * ek, skin);
      } else if (ch.ears === "caida") {
        ellipse(hx - hrx + dgx * 0.5, hy + 3 * ek + dgy, 3 * ek, (6.5 - Math.abs(dgy) * 0.5) * ek, skin); ellipse(hx + hrx + dgx * 0.5, hy + 3 * ek + dgy, 3 * ek, (6.5 - Math.abs(dgy) * 0.5) * ek, skin);
      }
      for (var cs = 0; cs < 2; cs++) for (var csx = Math.round(hx - hrx * 0.72) + cs; csx <= Math.round(hx + hrx * 0.72) - cs; csx++) sombra(csx, Math.round(hy + hry) + cs, cs ? 0.87 : 0.74);      // sombra do queixo no peito
      blob([Sup(hx, hy, hrx, hry, hd.n, hd.taper)], skin);
      if (ch.horns && !O.hoodUp) {
        var hr = ramp("#efe3c8");
        poly([[hx - 6, hy - hry + 3], [hx - 9, hy - hry - 5], [hx - 3, hy - hry + 2]], hr);
        poly([[hx + 6, hy - hry + 3], [hx + 9, hy - hry - 5], [hx + 3, hy - hry + 2]], hr);
      }
      if (O.hoodUp) {                                           // capuz levantado: o rosto fica na sombra, só os olhos acesos
        blob([Sup(hx, hy - 0.5, hrx + 2.2, hry + 2.2, hd.n, hd.taper)], top);
        if (!pose.noFace) ellipse(hx, hy + 1.2, hrx - 1.2, hry - 2.4, null, { noOutline: true, flat: true, color: FIX.void });
      }
      if (X.verrugas) [[-0.62, 0.35], [0.5, -0.45], [0.7, 0.3]].forEach(function (p) { ellipse(hx + hrx * p[0], hy + hry * p[1], 1.4, 1.3, skin); });

      /* ---- cabelo ---- */
      var HS = hairR ? ch.hair.style || "franja" : null, hTop = hy - hry;
      if (O.hoodUp) HS = null;
      if (HS === "moicano") {                                   // crista no meio, lados raspados
        var fundo = pose.noFace ? hy + hry * 0.55 : hy - hry * 0.45;
        blob([Sup(hx, hy - 0.5, hrx, hry, hd.n, hd.taper, 0.7)], hairR, { clip: function (x, y) { return Math.abs(x + 0.5 - hx) <= 2.6 && y < fundo; } });
        if (!coberto) blob([Ell(hx + 0.5 + dgx * 0.6, hTop - 1.6 + dgy * 0.3, 3.3, 6.6),                              // crista: uma barbatana cheia no meio...
                             Poly([[hx - 5, hTop + 3.5], [hx - 4.4 + dgx, hTop - 2.6 + dgy * 0.5], [hx - 1.2, hTop + 3.5]]),      // ...e uma ponta de cada lado
                             Poly([[hx + 2.2, hTop + 3.5], [hx + 5.4 + dgx, hTop - 2.6 + dgy * 0.5], [hx + 6, hTop + 3.5]])], hairR, { clip: function (x, y) { return y < hTop + 3.5; } });
      } else if (HS === "topete") {                             // topete alto jogado para o lado
        var tfy = pose.noFace ? hy + hry * 0.55 : hy - hry * 0.5;
        blob([Sup(hx, hy - 0.5, hrx, hry, hd.n, hd.taper, 0.7)], hairR, { clip: function (x, y) { return y < tfy; } });
        if (!coberto) { ellipse(hx + 1.5 + dgx, hTop + 0.5 + dgy * 0.5, hrx * 0.74, 4.3, hairR); ellipse(hx + 4 + dgx, hTop - 1.5 + dgy * 0.5, hrx * 0.4, 2.6, hairR); }
      } else if (HS === "lateral") {                            // franja comprida caindo de um lado
        var lfy = hy - hry * 0.42;
        blob([Sup(hx, hy - 0.5, hrx, hry, hd.n, hd.taper, 0.7)], hairR, { clip: function (x, y) { return pose.noFace ? y < hy + hry * 0.55 : y < lfy + Math.max(0, hx - 1 - x) * 0.55; } });
        if (!coberto) {
          poly([[hx - hrx - 0.5, hTop + 4.5], [hx - hrx * 0.7 + dgx, hTop - 1.5 + dgy * 0.5], [hx + dgx, hTop - 3 + dgy * 0.5], [hx + hrx * 0.75 + dgx, hTop - 1 + dgy * 0.5], [hx + hrx + 1.5 + dgx, hTop + 2.5 + dgy * 0.5],
                [hx + hrx * 0.5, hTop + 3.5], [hx - 1, hTop + 3]], hairR);
          if (!pose.noFace) poly([[hx - hrx + 0.5, hTop + 2], [hx + 1, hTop + 2], [hx - hrx * 0.45 + dgx, hy + 1 + dgy * 0.5], [hx - hrx + 0.5 + dgx, hy - 1]], hairR);      // a mecha que cai na cara
        }
      } else
      if (hairR && HS && ch.hair.style !== "coracao" && ch.hair.style !== "careca") {
        var style = ch.hair.style || "franja", capY = pose.noFace ? hy + hry * 0.55 : hy - hry * (style === "baguncado" ? 0.3 : 0.4);
        blob([Sup(hx, hy - 0.5, hrx, hry, hd.n, hd.taper, 0.7)], hairR, {
          clip: function (x, y) {
            var zig = style === "espetado" ? ((x % 3) === 0 ? 2 : 0) : style === "baguncado" ? (((x * 7) % 5) > 2 ? 2 : 0) : ((x >> 2) & 1) * 2;
            return y < capY + zig;
          }
        });
        if (style === "espetado" && !chapeuV) [[-7, -1], [-2, -3], [3, -2], [8, 0]].forEach(function (s) {
          var sx2 = hx + s[0] * hrx / 10;
          poly([[sx2 - 3, hy - hry + 3], [sx2 + 1 + dgx, hy - hry - 4 + s[1] + dgy * 0.5], [sx2 + 4, hy - hry + 3]], hairR);
        });
        if (style === "baguncado" && !chapeuV) [[-6, -4], [1, -6], [6, -3]].forEach(function (s) {
          var sx3 = hx + s[0] * hrx / 10;
          poly([[sx3 - 2, hy - hry + 2], [sx3 + (s[0] > 0 ? 3 : -3) + dgx, hy - hry + s[1] + dgy * 0.5], [sx3 + 2, hy - hry + 2]], hairR);
        });
      }
      if (hairR && ch.hair.style === "coracao" && !chapeuV && !O.hoodUp) {
        var hc = { H: hairR.b, h: hairR.l, o: hairR.o };
        map([".oo.oo.", "ohhoHHo", "oHHHHHo", ".oHHHo.", "..oHo..", "...o..."], Math.round(hx + dgx) - 3, Math.round(hy - hry + dgy) - 5, hc);
      }

      /* ---- rosto (por cima do cabelo) ---- */
      var eyeY = Math.round(hy + hry * B.eyeY) - 2;
      var surpresa = /^(grande|tonto)$/.test(F.eyes || "");
      var oculos = X.oculos && !X.monoculo && !O.hoodUp && !X.visor ? X.oculos : null, fopt = null;
      if (O.hoodUp) fopt = { olho: { K: skin.l, w: FIX.white, b: skin.x, o: FIX.void }, semBoca: true, semSobrancelha: true, semBochecha: true };
      else if (X.visor && !pose.noFace) {                       // visor: uma faixa escura no lugar dos olhos, e os olhos viram luz
        var vz = ramp(X.visor === true ? "#3af0ff" : X.visor), vy0 = eyeY - 2, vy1 = eyeY + 5, vd = ramp("#16151f");
        blob([Sup(hx, hy, hrx + 0.7, hry, hd.n, hd.taper)], vd, { clip: function (x, y) { return y >= vy0 && y <= vy1; } });
        for (var vx = Math.round(hx - hrx) + 2; vx <= Math.round(hx + hrx) - 3; vx++) put(vx, vy0 + 1, [70, 66, 96, 255]);
        fopt = { olho: { K: vz.l, w: FIX.white, b: vz.x, o: vd.b }, semSobrancelha: true, semBochecha: true };
      }
      else if (oculos && !surpresa) fopt = { semOlho: true };
      var fc = pose.noFace ? { lx: hx - 5, rx: hx + 3, ew: 3, ew2: 3, eh: 4, mouthY: eyeY + 6, mouthW: 4, mouthH: 1 }
                           : face(hx + (pose.look || 0), eyeY, hrx * B.eyeGap, F, skin, fopt);
      if (oculos && !pose.noFace) {                             // óculos: escondem o olho; no susto escorregam para a ponta do nariz
        var LENS = { escuro: ["KKKKKK", "KhhKKK", "KKKKKK", "KKKKKK", ".KKKK."], redondo: [".KKK.", "KhKKK", "KKKKK", "KKKKK", ".KKK."],
                     lupa: ["FFFFFFF", "FccmmyF", ".FmyyF."] }[oculos] || null;
        if (LENS) {
          var lw = LENS[0].length, gy0 = eyeY - (oculos === "lupa" ? 0 : 1) + (surpresa ? fc.eh + 1 : 0);
          var gl = Math.round(fc.lx + fc.ew / 2 - lw / 2), gr = Math.round(fc.rx + fc.ew2 / 2 - lw / 2);
          var GC = { K: [26, 23, 36, 255], h: [128, 138, 170, 255], F: [236, 236, 244, 255], c: [70, 214, 255, 255], m: [255, 96, 200, 255], y: [255, 214, 80, 255] };
          var fr = oculos === "lupa" ? GC.F : GC.K;
          for (var gx = gl + lw; gx < gr; gx++) put(gx, gy0 + 1, fr);                                        // ponte
          for (var ga = Math.round(hx - hrx) + 1; ga < gl; ga++) put(ga, gy0 + 1, fr);                       // hastes
          for (var gb = gr + lw; gb <= Math.round(hx + hrx) - 2; gb++) put(gb, gy0 + 1, fr);
          map(LENS, gl, gy0, GC); map(LENS, gr, gy0, GC, true);
        }
      }
      if (X.palito && !pose.noFace && !O.hoodUp) { var px0 = Math.round(hx + fc.mouthW / 2), py0 = fc.mouthY; put(px0, py0, [238, 222, 180, 255]); put(px0 + 1, py0 + 1, [238, 222, 180, 255]); put(px0 + 2, py0 + 1, [210, 190, 140, 255]); }
      if (X.piercing && !pose.noFace && !O.hoodUp) { put(fc.rx + fc.ew2, eyeY - 3, [226, 226, 238, 255]); }

      /* ---- acessórios de cabeça ---- */
      if (X.faixa) {
        var fx = ramp(X.faixa), b0 = Math.round(hy - hry * 0.62);
        blob([Sup(hx, hy, hrx, hry, hd.n, hd.taper, 0.6)], fx, { clip: function (x, y) { return y >= b0 && y <= b0 + 2; } });
        blob([Cap(hx + hrx, b0 + 1, hx + hrx + 4, b0 + 4, 1)], fx);
      }
      if (X.headset) {
        var hs = ramp("#2c2b38");
        for (var x = Math.round(hx - hrx); x <= Math.round(hx + hrx); x++) {
          var u = (x + 0.5 - hx) / (hrx + 1.5), yy = Math.round(hy - Math.sqrt(Math.max(0, 1 - u * u)) * (hry + 2.2));
          put(x, yy, hs.o); put(x, yy + 1, hs.b);
        }
        rrect(Math.round(hx - hrx) - 2, Math.round(hy) - 3, Math.round(hx - hrx) + 2, Math.round(hy) + 4, 1, hs);
        rrect(Math.round(hx + hrx) - 2, Math.round(hy) - 3, Math.round(hx + hrx) + 2, Math.round(hy) + 4, 1, hs);
        var mex = Math.round(hx - 4), mey = fc.mouthY + 1;
        if (!pose.noFace) for (var k4 = 0; k4 <= 7; k4++) put(Math.round(hx - hrx + k4 * (mex - (hx - hrx)) / 7), Math.round(hy + 4 + k4 * (mey - hy - 4) / 7), hs.o);
        if (!pose.noFace) { put(mex, mey, FIX.red); put(mex + 1, mey, FIX.red); }
      }
      if (X.monoculo && !pose.noFace) {
        var mcx = fc.rx + fc.ew2 / 2 - 0.5, mcy = eyeY + 1;
        for (var yy2 = mcy - 4; yy2 <= mcy + 4; yy2++) for (var xx2 = mcx - 4; xx2 <= mcx + 4; xx2++) {
          var d2 = (xx2 - mcx) * (xx2 - mcx) + (yy2 - mcy) * (yy2 - mcy);
          if (d2 >= 6.5 && d2 <= 11) put(xx2, yy2, FIX.gold);
        }
        for (var k5 = 0; k5 < 4; k5++) put(mcx + 3, mcy + 3 + k5, k5 % 2 ? FIX.goldDark : FIX.gold);
      }
      if (X.bigode && !pose.noFace) {
        var mc = hairR || ramp("#3b2a3e");
        map(["o.....o", "oHHoHHo", ".oo.oo."], Math.round(hx) - 3, fc.mouthY - 3, { H: mc.b, o: mc.o });
      }
      if (X.touca && !pose.noHat) {                             // touca (gorro): cobre a testa, com a barra dobrada
        var tcR = ramp(X.touca), ty1 = pose.noFace ? Math.round(hy + hry * 0.3) : eyeY - 3, TS = Sup(hx, hy - 1.5, hrx + 0.9, hry + 2.2, hd.n, hd.taper);
        blob([TS], tcR, { clip: function (x, y) { return y <= ty1; } });
        for (var tyy = ty1 - 3; tyy <= ty1 - 1; tyy++) for (var txx = Math.round(hx - hrx) - 2; txx <= Math.round(hx + hrx) + 2; txx++)
          if (TS.in(txx, tyy) && TS.in(txx - 1, tyy) && TS.in(txx + 1, tyy)) put(txx, tyy, tyy === ty1 - 3 ? tcR.s : (txx & 1) ? tcR.l : tcR.b);
      }
      if (X.boneFrente && !pose.noHat) {                        // boné de aba reta, um pouco virado
        var bcR = ramp(X.boneFrente), abR = ramp(X.aba || X.boneFrente), by0 = pose.noFace ? Math.round(hy - hry * 0.2) : Math.min(eyeY - 2, Math.round(hy - hry * 0.25));
        blob([Sup(hx, hy - 1.2, hrx + 0.5, hry + 1.4, hd.n, hd.taper)], bcR, { clip: function (x, y) { return y <= by0; } });
        if (!pose.noFace) {
          var ax0 = Math.round(hx - hrx * 0.5), ax1 = Math.round(hx + hrx) + 3;
          for (var abx = ax0; abx <= ax1; abx++) { if (abx > ax0 && abx < ax1) put(abx, by0 - 1, abR.l); put(abx, by0, abR.b); put(abx, by0 + 1, abR.o); }
          for (var sbx = ax0 + 1; sbx <= Math.round(hx + hrx) - 2; sbx++) sombra(sbx, by0 + 2, 0.72);     // sombra da aba no rosto
          if (X.logo) { var lg = ramp(X.logo); put(hx + 1, by0 - 4, lg.b); put(hx + 2, by0 - 4, lg.b); put(hx + 1, by0 - 3, lg.s); put(hx + 2, by0 - 3, lg.b); }
        }
      }
      if (X.bucket && !pose.noHat) {                            // chapéu bucket
        var bkR = ramp(X.bucket), bt = pose.noFace ? Math.round(hy - hry * 0.2) : eyeY - 4;
        blob([Sup(hx, hy - 1.2, hrx + 0.3, hry + 1.2, hd.n, hd.taper)], bkR, { clip: function (x, y) { return y <= bt; } });
        poly([[hx - hrx * 0.8, bt - 1], [hx + hrx * 0.8, bt - 1], [hx + hrx + 4, bt + 2.6], [hx - hrx - 4, bt + 2.6]], bkR);
      }
      if (X.bone && !pose.noHat) {
        var cp = ramp(X.bone);
        blob([Sup(hx, hy, hrx, hry, hd.n, hd.taper, 0.8)], cp, { clip: function (x, y) { return y <= hy - hry * 0.45; } });
        rrect(Math.round(hx + hrx) - 5, Math.round(hy - hry) + 3, Math.round(hx + hrx) + 3, Math.round(hy - hry) + 5, 1, cp);
      }
      if (X.cartola && !pose.noHat) {
        var th = ramp("#25222f"), tx = Math.round(hx + dgx * 0.5), ty = Math.round(hy - hry + Math.min(0, dgy));
        rrect(tx - 6, ty - 10, tx + 5, ty + 1, 1, th);
        rrect(tx - 9, ty, tx + 8, ty + 2, 1, th);
        rrect(tx - 6, ty - 3, tx + 5, ty - 2, 0, ramp("#d83a52"));
      }
      if (X.raiva) map(["r.r", ".r.", "r.r"].map(function (r) { return r; }), Math.round(hx + hrx * 0.45), Math.round(hy - hry) + 1, { r: FIX.red });

      /* ---- nojeiras ---- */
      if (X.baba && !pose.noFace) {
        var dx0 = Math.round(hx - fc.mouthW / 2) + fc.mouthW - 1, dy0 = fc.mouthY + 1, len = 3 + (Math.floor(t / 350) % 3);
        for (var dd = 0; dd < len; dd++) put(dx0 + (dd > 1 ? 1 : 0), dy0 + dd, FIX.drool);
        put(dx0 + 1, dy0 + len, FIX.droolLight); put(dx0 + 1, dy0 + len + 1, FIX.drool);
      }
      inFig = false;                                            // fedor e moscas ficam soltos, fora da silhueta
      if (X.fedor || pose.dirt >= 2) {
        var wav = Math.floor(t / 300) % 2, sy0 = Math.round(topY) - 9;
        [[-B.sh - 2, 0], [B.sh + 1, 2], [-2, -6]].forEach(function (p, i) {
          for (var r = 0; r < 5; r++) put(Math.round(lx(topY) + p[0] + (((r + wav + i) & 1) ? 1 : 0)), sy0 + p[1] + r, FIX.stink);
        });
      }
      if (X.moscas || pose.dirt >= 3) for (var m = 0; m < 2; m++) {
        var ang = t / (260 + m * 90) + m * 2.6, fxp = Math.round(hx + Math.cos(ang) * (hrx + 6)), fyp = Math.round(hy - hry - 2 + Math.sin(ang * 1.7) * 4);
        put(fxp, fyp, FIX.fly); put(fxp + 1, fyp, FIX.fly);
        var flap = Math.floor(t / 60 + m) % 2;
        put(fxp, fyp - 1 - flap, FIX.wing); put(fxp + 1, fyp - 1, FIX.wing);
      }

      var hatTop = hy - hry - (X.cartola && !pose.noHat ? 11 : X.bone && !pose.noHat ? 1 : chapeuV ? 3 : O.hoodUp ? 3 : 0)
                   - (chapeuV || O.hoodUp ? 0 : HS === "moicano" ? 9 : HS === "topete" ? 5 : HS === "lateral" ? 2 : HS === "espetado" ? 5 : ch.hair && ch.hair.style === "coracao" ? 5 : 0);
      var info = { hands: arms.map(function (A) { return [A.hx, A.hy]; }), head: { x: hx, y: hy, rx: hrx, ry: hry },
                   top: hy - hry, hatTop: hatTop, eyeY: eyeY, mouthY: fc.mouthY, ground: gy, cx: lx(topY), topY: topY,
                   halfW: Math.max(B.sh, B.wa + B.belly, B.hip), hipY: hipY, torsoH: B.torsoH, legs: B.legH + B.footH };
      if (pose.beforeArms) pose.beforeArms(info);
      if (armsLast) { inFig = true; drawArms(); inFig = false; }
      tinta();
      return info;
    }

    /* ============ conceito C: criatura encapuzada (rosto em sombra) ============ */
    function drawHooded(ch, t) {
      var cx = CX, cl = ramp(ch.skin), hy = 63;
      groundShadow(15);
      // pezinhos de sombra
      ellipse(cx - 5, 101, 3.5, 2.2, ramp("#2a2140")); ellipse(cx + 5, 101, 3.5, 2.2, ramp("#2a2140"));
      // manto em sino
      poly([[cx - 9, 71], [cx + 9, 71], [cx + 15, 100], [cx - 15, 100]], cl);
      if (ch.trim) rrect(cx - 15, 98, cx + 14, 100, 0, ramp(ch.trim));
      // mangas e mãozinhas de sombra juntas na frente
      // braços: manga larga descendo rente ao manto, mãozinha de sombra na ponta
      var sh = ramp("#2a2140");
      poly([[cx - 8, 72], [cx - 4, 74], [cx - 9, 89], [cx - 14, 88]], cl);
      ellipse(cx - 11.5, 90, 2.4, 2.1, sh);
      if (!ch.coffee) {
        poly([[cx + 8, 72], [cx + 4, 74], [cx + 9, 89], [cx + 14, 88]], cl);
        ellipse(cx + 11.5, 90, 2.4, 2.1, sh);
      } else {
        poly([[cx + 7, 72], [cx + 3, 75], [cx + 4, 86], [cx + 10, 86]], cl);
        ellipse(cx + 5, 87, 2.4, 2.1, sh);
      }
      // orelhas/chifres no capuz
      if (ch.ears === "pontuda") {
        poly([[cx - 10, hy - 7], [cx - 13, hy - 18], [cx - 4, hy - 10]], cl);
        poly([[cx + 10, hy - 7], [cx + 13, hy - 18], [cx + 4, hy - 10]], cl);
      } else if (ch.ears === "caida") {
        ellipse(cx - 12, hy + 2, 3.5, 7, cl); ellipse(cx + 12, hy + 2, 3.5, 7, cl);
      } else if (ch.ears === "redonda") {
        ellipse(cx - 9, hy - 10, 4, 4, cl); ellipse(cx + 9, hy - 10, 4, 4, cl);
      }
      if (ch.horns) {
        var hr = ramp("#efe3c8");
        poly([[cx - 7, hy - 8], [cx - 10, hy - 17], [cx - 3, hy - 10]], hr);
        poly([[cx + 7, hy - 8], [cx + 10, hy - 17], [cx + 3, hy - 10]], hr);
      }
      // capuz
      ellipse(cx, hy, 13, 12.5, cl);
      // rosto em sombra
      ellipse(cx, hy + 2.5, 9, 7.5, null, { noOutline: true, flat: true, color: FIX.void });
      for (var x = cx - 8; x <= cx + 8; x++) put(x, Math.round(hy - 4.5 + Math.abs(x - cx) * 0.12), FIX.voidLight);
      // olhos que brilham (a expressão inteira está neles)
      var G = {
        normal:   [".gg.", "gwwg", "gwwg", ".gg."],
        sono:     ["....", "gggg", ".gg.", "...."],
        malandro: ["gggg", ".gwg", "..g.", "...."],
        focado:   ["gggg", "gwwg", ".gg.", "...."],
        bravo:    ["g...", "gg..", "gwg.", ".ggg"],
        olheira:  ["....", "gggg", "gwwg", ".gg."],
        grande:   [".gg.", "gwwg", "gwwg", "gwwg", ".gg."]
      }[(ch.face && ch.face.eyes) || "normal"];
      var C = { g: FIX.glowEdge, w: FIX.glow };
      var ew = G[0].length, lx = cx - 4 - Math.ceil(ew / 2), ey = hy;
      map(G, lx, ey, C); map(G, mirrorX(lx, ew), ey, C, true);
      if (ch.face && ch.face.mouth === "aberta") map([".ww.", "w..w"], cx - 2, ey + 6, { w: FIX.glowEdge });
      // acessórios por cima do capuz
      if (ch.headset) {
        var hs = ramp("#2c2b38");
        for (var xx = cx - 13; xx <= cx + 13; xx++) {
          var u = (xx + 0.5 - cx) / 14.5, yy = Math.round(hy - Math.sqrt(Math.max(0, 1 - u * u)) * 14.5);
          put(xx, yy, hs.o); put(xx, yy + 1, hs.b);
        }
        rrect(cx - 15, hy - 3, cx - 11, hy + 4, 1, hs); rrect(cx + 11, hy - 3, cx + 15, hy + 4, 1, hs);
        for (var k = 0; k <= 6; k++) put(cx - 12 + k, hy + 5 + Math.round(k * 0.6), hs.o);
        put(cx - 6, hy + 9, FIX.red); put(cx - 5, hy + 9, FIX.red);
      }
      if (ch.tophat) {
        var th = ramp("#25222f");
        rrect(cx - 6, hy - 22, cx + 5, hy - 11, 1, th); rrect(cx - 9, hy - 12, cx + 8, hy - 10, 1, th);
        rrect(cx - 6, hy - 14, cx + 5, hy - 13, 0, ramp("#d83a52"));
      }
      if (ch.monocle) {
        var mcx = mirrorX(lx, ew) + 1, mcy = ey + 1;
        for (var a = mcy - 4; a <= mcy + 4; a++) for (var b = mcx - 4; b <= mcx + 4; b++) {
          var d2 = (b - mcx) * (b - mcx) + (a - mcy) * (a - mcy);
          if (d2 >= 9 && d2 <= 16) put(b, a, d2 > 12 ? FIX.goldDark : FIX.gold);
        }
        for (var k3 = 0; k3 < 8; k3++) put(mcx + 3 + (k3 >> 1), mcy + 3 + k3, k3 % 2 ? FIX.goldDark : FIX.gold);
      }
      if (ch.coffee) {
        var mx = cx + 3, my = 81;
        rrect(mx - 1, my, mx + 4, my + 5, 1, ramp("#f0eef6"));
        for (var c2 = mx; c2 <= mx + 3; c2++) put(c2, my + 1, [108, 66, 40, 255]);
        put(mx + 1, my - 2, [220, 220, 230, 140]); put(mx + 2, my - 3, [220, 220, 230, 110]);
      }
      if (ch.cap) {
        var cp = ramp(ch.cap);
        ellipse(cx, hy - 9, 11, 4.5, cp, { clip: function (x, y) { return y <= hy - 8; } });
        rrect(cx + 7, hy - 10, cx + 15, hy - 8, 1, cp);
      }
    }

    /* estilo VIDRO: corpo 100% transparente; só um brilho fino na borda (luz de cima/esquerda),
       uma sombra quase invisível do outro lado e um reflexo que atravessa de vez em quando */
    function glass(a, t) {
      var mk = new Uint8Array(W * H);
      for (var j = 0; j < W * H; j++) {
        var q = j * 4;
        mk[j] = (d[q + 3] === 255 && d[q] === d[q + 1] && d[q] === d[q + 2] && d[q] >= 1 && d[q] <= 2) ? d[q] : 0;
      }
      function empty(k, i) { return !mk[k] && d[i + 3] === 0; }
      var ph = (t % 7000) / 1300, band = ph <= 1 ? ph * (W + H) - 10 : -999;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var k = y * W + x; if (!mk[k]) continue;
        var i = k * 4;
        var up = y > 0 && empty(k - W, i - W * 4), left = x > 0 && empty(k - 1, i - 4);
        var down = y < H - 1 && empty(k + W, i + W * 4), right = x < W - 1 && empty(k + 1, i + 4);
        var c;
        if (up || left) c = [255, 255, 255, Math.round(a * 0.55)];
        else if (down || right) c = [24, 18, 44, Math.round(a * 0.26)];
        else if (mk[k] === 1) c = [255, 255, 255, Math.round(a * 0.14)];
        else c = [255, 255, 255, Math.round(a * 0.02)];
        if (Math.abs(x + y - band) < 2.5) c = [255, 255, 255, Math.round(a * 0.4)];
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3];
      }
    }

    return {
      /* camadas para o renderizador do overlay: limpa, desenha a figura, desenha por cima, publica */
      clear: function () { d.fill(0); },
      figure: function (ch, t, pose) { return drawFigure(ch, t || 0, pose); },
      put: put,
      flush: function () { ctx.putImageData(img, 0, 0); },
      setTint: function (on) { tint = !!on; },
      /* poltrona de cinema (vista de trás) + vizinhas da fileira + balde de pipoca no braço */
      seat: function (cx, top, pipoca, soLugar) {
        var sR = ramp("#3a3050");
        if (!soLugar) [-38, 38].forEach(function (dx) { rrect(Math.round(cx + dx) - 14, top + 3, Math.round(cx + dx) + 13, GROUND + 10, 5, sR); });
        rrect(Math.round(cx) - 21, top + 9, Math.round(cx) - 16, GROUND + 10, 2, sR);
        rrect(Math.round(cx) + 15, top + 9, Math.round(cx) + 20, GROUND + 10, 2, sR);
        rrect(Math.round(cx) - 16, top, Math.round(cx) + 15, GROUND + 10, 5, sR);
        if (pipoca) {
          var bx0 = Math.round(cx) + 15, by0 = top + 1;
          poly([[bx0, by0], [bx0 + 7, by0], [bx0 + 6, by0 + 8], [bx0 + 1, by0 + 8]], ramp("#e04848"));
          [[1, -1], [3, -2], [5, -1], [2, 0], [4, 0], [6, 0]].forEach(function (p) { ellipse(bx0 + p[0] + 0.5, by0 + p[1] + 0.5, 1.4, 1.3, ramp("#fff1c8")); });
        }
      },
      resolveMarks: function (style, opacity, t) {
        var a = Math.round(255 * (opacity == null ? 0.75 : opacity));
        if (style === "vidro") return glass(a, t || 0);
        var line = style === "contorno" ? [236, 232, 255, Math.round(a * 0.95)] : [12, 9, 20, a];
        var fill = style === "contorno" ? [255, 255, 255, Math.round(a * 0.1)] : [12, 9, 20, a];
        // sombra: borda de fora um pouco mais clara (luz da tela batendo), para não sumir em cena escura
        var rim = [84, 72, 112, Math.round(a * 0.9)];
        function isMark(i) { return d[i + 3] === 255 && d[i] === d[i + 1] && d[i] === d[i + 2] && d[i] >= 1 && d[i] <= 2; }
        var mk = new Uint8Array(W * H);
        for (var j = 0; j < W * H; j++) mk[j] = isMark(j * 4) ? 1 : 0;
        for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
          var k = y * W + x; if (!mk[k]) continue;
          var i = k * 4, c = d[i] === 1 ? line : fill;
          if (style !== "contorno") {
            var outer = (x > 0 && !mk[k - 1] && d[i - 1] === 0) || (x < W - 1 && !mk[k + 1] && d[i + 7] === 0) ||
                        (y > 0 && !mk[k - W] && d[i - W * 4 + 3] === 0) || (y < H - 1 && !mk[k + W] && d[i + W * 4 + 3] === 0);
            if (outer) c = rim;
          }
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3];
        }
      },
      /* fantasma: tudo o que foi desenhado fica claro, azulado e meio transparente */
      ghost: function (alpha) {
        for (var i = 0; i < d.length; i += 4) {
          if (!d[i + 3]) continue;
          d[i] = (d[i] + 225) >> 1; d[i + 1] = (d[i + 1] + 238) >> 1; d[i + 2] = (d[i + 2] + 255) >> 1;
          d[i + 3] = Math.round(d[i + 3] * (alpha == null ? 0.62 : alpha));
        }
      },
      whiteout: function () { for (var i = 0; i < d.length; i += 4) if (d[i + 3] === 255) { d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; } },
      draw: function (ch, t, pose) {
        d.fill(0);
        var out = null;
        if (ch.body) out = drawFigure(ch, t || 0, pose);
        else if (ch.concept === "encapuzado") drawHooded(ch, t || 0); else drawPerson(ch, t || 0);
        if (ch.silhouette) {    // teste de silhueta: tudo de uma cor só
          var sc = ch.silhouette === true ? [22, 16, 34] : ch.silhouette;
          for (var i = 0; i < d.length; i += 4) {
            if (d[i + 3] >= 200) { d[i] = sc[0]; d[i + 1] = sc[1]; d[i + 2] = sc[2]; d[i + 3] = 255; } else d[i + 3] = 0;
          }
        }
        ctx.putImageData(img, 0, 0);
        return out;
      }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
