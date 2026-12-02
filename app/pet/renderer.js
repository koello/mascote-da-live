/* ==================================================================
   pet/renderer.js — PIXEL ART POR PEÇAS
   O mascote é desenhado a cada quadro numa tela pequena (112x112
   pixels "lógicos") que o CSS amplia sem borrar.
   - Corpo: calculado por fórmula (dá para esmagar/esticar sem redesenhar),
     com contorno, luz, sombra e um pontilhado retrô nas transições.
   - Olhos, bocas, mãos, acessórios, placa: sprites minúsculos.
   - Cor do canal: a paleta inteira sai de UMA cor.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var W = 112, H = 112, CX = 56, GROUND = 104;
  M.STAGE = { W: W, H: H, CX: CX, GROUND: GROUND };

  /* ---------------- cor ---------------- */
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function hexToRgb(hex) {
    hex = String(hex || "").replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(function (c) { return c + c; }).join("");
    if (!/^[0-9a-f]{6}$/i.test(hex)) hex = "5fd4a8";
    var n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    if (s === 0) { var v = Math.round(l * 255); return [v, v, v]; }
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [Math.round(f(p, q, h + 1 / 3) * 255), Math.round(f(p, q, h) * 255), Math.round(f(p, q, h - 1 / 3) * 255)];
  }

  M.makePalette = function (hex) {
    var hsl = rgbToHsl.apply(null, hexToRgb(hex));
    var h = hsl[0], s = hsl[1], l = Math.min(0.72, Math.max(0.38, hsl[2]));
    // sombras puxam o tom para frio, luzes para quente (truque clássico de pixel art)
    function c(dh, ds, dl) {
      var rgb = hslToRgb((h + dh + 1) % 1, clamp01(s * ds), clamp01(l + dl));
      return [rgb[0], rgb[1], rgb[2], 255];
    }
    return {
      hex: "#" + String(hex || "").replace("#", ""),
      outline: c(0.04, 0.65, -0.36),
      deep: c(0.035, 1.05, -0.22),
      shadow: c(0.025, 1.0, -0.12),
      base: c(0, 1, 0),
      light: c(-0.015, 0.95, 0.11),
      shine: c(-0.02, 0.55, 0.25),
      belly: c(-0.01, 0.5, 0.2),
      eye: [34, 28, 46, 255], white: [255, 255, 255, 255],
      mouth: [96, 30, 54, 255], tongue: [238, 98, 120, 255], cheek: [255, 130, 160, 255],
      wood: [184, 122, 68, 255], woodDark: [98, 58, 34, 255], woodLight: [222, 166, 100, 255],
      paper: [252, 245, 226, 255],
      gold: [255, 206, 66, 255], goldDark: [196, 128, 22, 255], gem: [232, 58, 98, 255],
      pink: [255, 98, 140, 255], yellow: [255, 216, 92, 255], hatBlack: [52, 48, 72, 255], band: [226, 62, 92, 255],
      sweat: [150, 212, 255, 255], water: [92, 168, 255, 255], cup: [240, 244, 252, 255],
      star: [255, 226, 84, 255], heart: [255, 88, 140, 255], note: [255, 255, 255, 255],
      leaf: [124, 206, 92, 255], leafDark: [48, 104, 46, 255],
      coffee: [112, 68, 40, 255], headband: [222, 52, 72, 255], headbandLight: [255, 110, 120, 255],
      mustache: [72, 46, 32, 255], headset: [46, 44, 60, 255], headsetLight: [104, 100, 128, 255],
      micTip: [226, 52, 72, 255], flyWing: [220, 236, 255, 190], drool: [214, 240, 255, 210],
      stink: [150, 196, 96, 220], stinkFade: [150, 196, 96, 110], vein: [236, 56, 76, 255],
      groundShadow: [10, 6, 20, 80],
      shell: [250, 241, 222, 255], shellLight: [255, 252, 244, 255], shellShadow: [214, 198, 176, 255],
      shellOutline: [92, 76, 72, 255]
    };
  };

  /* ---------------- sprites (cada letra = uma cor da paleta) ---------------- */
  var MAP = { K: "eye", w: "white", m: "mouth", t: "tongue" };
  function S(rows, map) { return { rows: rows, w: rows[0].length, h: rows.length, map: map || MAP }; }
  var SPR = {
    eye_open:  S([".KK.", "KKwK", "KKKK", "KKKK", "KKKK", ".KK."]),
    eye_blink: S(["....", "....", "....", "KKKK", "....", "...."]),
    eye_happy: S(["....", ".KK.", "K..K", "....", "....", "...."]),
    eye_tired: S(["....", "....", "KKKK", "KKwK", ".KK.", "...."]),
    eye_sleep: S(["....", "....", "....", "K..K", ".KK.", "...."]),
    eye_wide:  S([".KKK.", "KwwwK", "KwKwK", "KwwwK", ".KKK.", "....."]),
    eye_dizzy: S(["K...K", ".K.K.", "..K..", ".K.K.", "K...K", "....."]),
    // olhos "de repouso" de cada forma
    eye_dot:   S(["KK", "KK", "KK", "KK"]),                                  // neutro
    eye_smug:  S(["KKKK", "..KK", "..KK", "...."]),                          // zoeiro (olhar de lado)
    eye_lid:   S(["....", "KKKK", "KKwK", ".KK."]),                          // magnata (pálpebra calma)
    eye_bags:  S(["....", "KKKK", "KKKK", ".KK.", "....", "dddd"], { K: "eye", d: "deep" }), // ranzinza
    eye_big:   S([".KKK.", "KwwKK", "KwwKK", "KKKKK", "KKKwK", "KKKKK", ".KKK."]),   // fofinho (olhão brilhante)
    eye_small: S(["KK", "KK"]),                                                   // baixinho
    eye_sleepy:S(["KKKK", "KKKK", ".KK."]),                                       // alto (pálpebra caída)
    eye_goo:   S([".KKK.", "KwwwK", "KwwKK", "KwwKK", ".KKK."]),                  // nojento: olho esbugalhado
    eye_goo2:  S(["KK", "KK", ".."]),                                             // nojento: o outro, miúdo

    brow_flat:  S(["KKKK"]),
    brow_up:    S([".KK.", "K..K"]),
    brow_in:    S(["KK..", "..KK"]),
    brow_angry: S(["K...", ".KK.", "...K"]),

    mouth_smile: S(["K....K", ".KKKK."]),
    mouth_open:  S(["KKKKKK", "KmmmmK", ".KttK.", "..KK.."]),
    mouth_o:     S([".K.", "KmK", ".K."]),
    mouth_grin:  S(["KKKKKK", "KwwwwK", ".KKKK."]),
    mouth_wavy:  S([".K..K.", "K.KK.K"]),
    mouth_flat:  S(["KKKK"]),
    mouth_cat:   S(["K.K.K", ".K.K."]),
    mouth_pant:  S([".KK.", "KmmK", ".KK."]),
    mouth_small: S(["KKK"]),
    mouth_smirk: S(["....K", "KKKK."]),
    mouth_frown: S([".KKKK.", "K....K"]),
    mouth_tongue: S(["KKKKKK", "KmttmK", ".KttK.", "..tt..", "..KK.."]),        // nojento: língua pra fora
    mustache:  S(["KK.......KK", ".KhK...KhK.", "..KhhKhhK..", "...KKKKK..."], { K: "eye", h: "mustache" }),
    ahoge:     S([".K.K.", "KhKhK", "KhhhK", ".KhK.", "..K..", "..K..", "..K.."], { K: "eye", h: "heart" }),
    hairs:     S(["K.....K", ".K..K.K", ".K..K..", "..K.K.."], { K: "eye" }),
    vein:      S([".r.r.", "rr.rr", ".....", "rr.rr", ".r.r."], { r: "vein" }),
    fly_a:     S(["w.w", ".K."], { K: "eye", w: "flyWing" }),
    fly_b:     S([".w.", "wKw"], { K: "eye", w: "flyWing" }),

    headband_tails: S(["KK...", "KrK..", ".KrrK", "..KrK", "...KK"], { K: "outline", r: "headband" }),
    coffee: S(["KKKKK", "KbbbK", "KcccK", "KcccKK", ".KKK."].map(function (r) { return (r + ".").slice(0, 6); }),
              { K: "eye", b: "coffee", c: "cup" }),

    hat: S(["....w....", "...www...", "....K....", "...KpK...", "...KyK...", "..KpppK..", "..KyyyK..",
            ".KpppppK.", ".KyyyyyK.", "KpppppppK", "KKKKKKKKK"],
           { K: "eye", w: "white", p: "pink", y: "yellow" }),
    crown: S([".K...K...K.", "KgK.KgK.KgK", "KgKKgrgKKgK", "KgggggggggK", "KgrggrggrgK", "KdddddddddK", "KKKKKKKKKKK"],
             { K: "eye", g: "gold", d: "goldDark", r: "gem" }),
    tophat: S(["..KKKKKKK..", "..KbbbbbK..", "..KbbbbbK..", "..KbbbbbK..", "..KrrrrrK..", "..KbbbbbK..",
               "KKKbbbbbKKK", "KbbbbbbbbbK", "KKKKKKKKKKK"],
              { K: "eye", b: "hatBlack", r: "band" }),
    bow: S(["KK.....KK", "KpK.K.KpK", "KppKpKppK", "KpK.K.KpK", "KK.....KK"], { K: "eye", p: "pink" }),

    sweat: S([".s.", "sss", "sws", ".s."], { s: "sweat", w: "white" }),
    cup: S(["KKKKK", "KbbbK", "KcccK", "KcccK", ".KKK."], { K: "eye", b: "water", c: "cup" }),
    heart: S([".h.h.", "hhhhh", ".hhh.", "..h.."], { h: "heart" }),
    star: S(["..y..", ".yyy.", "yyyyy", ".y.y.", "y...y"], { y: "star" }),
    sparkle: S([".y.", "yyy", ".y."], { y: "star" }),
    zzz: S(["zzzz", "..z.", ".z..", "zzzz"], { z: "white" }),
    note: S(["..nnn", "..n.n", "..n..", "..n..", "nnn..", "nnn.."], { n: "note" }),

    // traços sorteados da cabeça (desenhados atrás do corpo, então "brotam" dele)
    topo_antena: S([".KKK.", "KlbbK", "KbbbK", ".KKK.", "..K..", "..K..", "..K..", "..K..", "..K..", "..K..", "..K.."],
                   { K: "outline", l: "light", b: "base" }),
    topo_orelha: S(["..K...", ".KlK..", ".KlbK.", "KblbbK", "KbbbbK", "KbbbbK"], { K: "outline", l: "light", b: "base" }),
    topo_broto:  S(["KKK...KKK", "KggK.KggK", "KgggKgggK", ".KggKggK.", "..KKgKK..", "....K....", "....K...."],
                   { K: "leafDark", g: "leaf" }),
    topo_topete: S([".K..K..K.", "KbKKbKKbK", ".KbbbbbK.", "..KbbbK..", "...KKK..."], { K: "outline", b: "light" })
  };
  M.SPRITES = SPR;

  /* ---------------- sorteio leve de traços (estável por "semente") ---------------- */
  function hashStr(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* semente vazia = forma canônica da espécie; qualquer texto = variação fixa */
  M.makeTraits = function (species, seed) {
    var b = species.body, v = species.variation;
    if (!seed || !v) return { body: b, topo: "nenhum", padrao: "liso", seed: "" };
    var r = rng(hashStr(String(seed).toLowerCase()));
    function range(a) { return Math.round((a[0] + (a[1] - a[0]) * r()) * 10) / 10; }
    function pick(a) { return a[Math.floor(r() * a.length)]; }
    return {
      body: { A: range(v.A), Bt: range(v.Bt), Bb: range(v.Bb), n: range(v.n) },
      topo: pick(v.topo), padrao: pick(v.padrao), seed: String(seed)
    };
  };
  M.randomSeed = function () {
    var abc = "abcdefghjkmnpqrstuvwxyz23456789", s = "";
    for (var i = 0; i < 5; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
    return s;
  };

  /* ---------------- partículas ---------------- */
  function createFX() {
    var list = [];
    var CONF = ["heart", "star", "water", "pink", "yellow", "light"];
    return {
      list: list,
      spawn: function (type, n, x, y, o) {
        o = o || {};
        for (var i = 0; i < (n || 1); i++) {
          var p = { type: type, x: x + (o.spread ? (Math.random() - 0.5) * o.spread : 0), y: y, vx: 0, vy: 0, g: 0, life: 1.6, age: 0 };
          if (type === "confetti" || type === "shell") {
            p.vx = (Math.random() - 0.5) * (o.power || 90);
            p.vy = -40 - Math.random() * (o.power || 90);
            p.g = 170; p.life = 1.5 + Math.random() * 0.5;
            p.c = type === "shell" ? (Math.random() < 0.5 ? "shell" : "shellShadow") : CONF[Math.floor(Math.random() * CONF.length)];
            p.w = Math.random() < 0.5 ? 2 : 1; p.h = p.w === 2 ? 1 : 2;
            if (type === "shell") { p.w = 2; p.h = 2; }
          } else if (type === "heart") {
            p.vx = (Math.random() - 0.5) * 18; p.vy = -24 - Math.random() * 10; p.life = 1.6;
          } else if (type === "zzz") {
            p.vx = 7; p.vy = -11; p.life = 2.2;
          } else if (type === "note") {
            p.vx = (Math.random() - 0.5) * 16; p.vy = -20; p.life = 1.4;
          } else if (type === "sparkle") {
            p.life = 0.45;
          } else if (type === "drip") {
            p.vy = 10; p.g = 220; p.life = 0.7; p.c = o.c || "base";
          } else if (type === "glyph") {                    // "?", "!", "..." flutuando sobre a cabeça
            p.vy = -7; p.life = o.life || 1.1; p.glyph = o.glyph || "q";
          }
          else if (type === "bolha") {                       // bolha de sabão: sobe balançando
            p.vx = (Math.random() - 0.5) * 10; p.vy = -10 - Math.random() * 10; p.life = 1.1 + Math.random() * 0.6; p.r = Math.random() < 0.35 ? 2 : 1;
          } else if (type === "gota") {                      // água: respingo (power) ou chuveiro (vy)
            p.vx = (Math.random() - 0.5) * (o.power || 0); p.vy = o.vy != null ? o.vy : -30 - Math.random() * (o.power || 40);
            p.g = o.g != null ? o.g : 230; p.life = o.life || 0.7;
          } else if (type === "chama") {                     // fogo saindo da boca (pimenta)
            p.vx = o.vx != null ? o.vx : (o.dir || 1) * (30 + Math.random() * 30); p.vy = o.vy != null ? o.vy : -8 + Math.random() * 16; p.life = o.life || 0.35 + Math.random() * 0.2;
          } else if (type === "obj") {                       // um objeto com peso: cai, quica no chão, some
            p.sprite = o.sprite; p.vx = o.vx || 0; p.vy = o.vy || 0; p.g = o.g != null ? o.g : 260; p.life = o.life || 1.6; p.floor = o.floor; p.spin = 0;
          } else if (type === "pensa") {                     // balãozinho de pensamento com um desenho dentro
            p.sprite = o.sprite; p.life = o.life || 2.4;
          }
          list.push(p);
        }
      },
      update: function (dt) {
        for (var i = list.length - 1; i >= 0; i--) {
          var p = list[i];
          p.age += dt;
          if (p.age >= p.life) { list.splice(i, 1); continue; }
          p.vy += p.g * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.type === "note") p.x += Math.sin(p.age * 9) * 0.25;
          if (p.type === "bolha") p.x += Math.sin(p.age * 7 + p.y) * 0.3;
          if (p.type === "obj" && p.floor != null && p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy = -p.vy * 0.45; p.vx *= 0.6; if (Math.abs(p.vy) < 18) { p.vy = 0; p.g = 0; p.vx = 0; } }
        }
      },
      clear: function () { list.length = 0; }
    };
  }

  M.createFX = createFX;
  /* placa de madeira (usada também pelo humanoide) */
  M.paintSign = function (put, pal, r) {
    for (var y = r.y; y < r.y + r.h; y++) for (var x = r.x; x < r.x + r.w; x++) {
      var L = x === r.x, R = x === r.x + r.w - 1, T = y === r.y, Bt = y === r.y + r.h - 1;
      if ((L || R) && (T || Bt)) continue;
      if (L || R || T || Bt) { put(x, y, pal.woodDark); continue; }
      if (x <= r.x + 2 || x >= r.x + r.w - 3 || y <= r.y + 2 || y >= r.y + r.h - 3) {
        put(x, y, (y === r.y + 1) || (x === r.x + 1) ? pal.woodLight : pal.wood); continue;
      }
      put(x, y, pal.paper);
    }
    put(r.x + 2, r.y + 2, pal.woodDark); put(r.x + r.w - 3, r.y + 2, pal.woodDark);
    put(r.x + 2, r.y + r.h - 3, pal.woodDark); put(r.x + r.w - 3, r.y + r.h - 3, pal.woodDark);
  };
  M.paintSprite = function (put, pal, name, x, y, o) {
    var s = SPR[name]; if (!s) return;
    o = o || {};
    for (var r = 0; r < s.h; r++) for (var col = 0; col < s.w; col++) {
      var ch = s.rows[r].charAt(o.mirror ? s.w - 1 - col : col);
      if (ch === ".") continue;
      if (o.drop) put(x + col + 1, y + r + 1, pal.eye);
      put(x + col, y + r, pal[s.map[ch]]);
    }
  };

  /* ---------------- renderer ---------------- */
  M.createRenderer = function (canvas, species, palette, traits) {
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d");
    var img = ctx.createImageData(W, H);
    var d = img.data;
    var pal = palette;
    var fx = createFX();
    var T = traits || M.makeTraits(species, "");
    var B = T.body;
    var FORM = (species.forms && species.forms.neutro && species.forms.neutro.face) ||
               { eyes: "open", mouth: "smile", cheeks: true, belly: true };

    function put(x, y, c) {
      if (!c) return;
      x = Math.floor(x); y = Math.floor(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      var i = (y * W + x) << 2, a = c[3];
      if (a >= 255) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
      if (a <= 0) return;
      var sa = a / 255, da = d[i + 3] / 255, oa = sa + da * (1 - sa);
      d[i] = (c[0] * sa + d[i] * da * (1 - sa)) / oa;
      d[i + 1] = (c[1] * sa + d[i + 1] * da * (1 - sa)) / oa;
      d[i + 2] = (c[2] * sa + d[i + 2] * da * (1 - sa)) / oa;
      d[i + 3] = oa * 255;
    }
    function sprite(name, x, y, o) {
      var s = SPR[name]; if (!s) return;
      o = o || {};
      for (var r = 0; r < s.h; r++) {
        var row = s.rows[r];
        for (var col = 0; col < s.w; col++) {
          var ch = row.charAt(o.mirror ? s.w - 1 - col : col);
          if (ch === ".") continue;
          var c = pal[s.map[ch]];
          if (o.drop) put(x + col + 1, y + r + 1, pal.eye);
          put(x + col, y + r, c);
        }
      }
    }

    /* geometria do corpo para a pose atual.
       Traços sorteados (indivíduo) x forma da personalidade (silhueta) x pose (esmaga/estica) */
    function geom(pose, t) {
      var SH = FORM.shape || {};
      var a = B.A * (SH.sA || 1) * (pose.sx || 1);
      var bt = B.Bt * (SH.sBt || 1) * (pose.sy || 1);
      var bb = B.Bb * (SH.sBb || 1) * (pose.sy || 1);
      var legs = SH.legs || 0;
      var cx = CX + (pose.x || 0);
      var bottom = GROUND - 2 - legs + (pose.y || 0);
      var cy = bottom - bb;
      return {
        a: a, bt: bt, bb: bb, cx: cx, cy: cy, bottom: bottom, top: cy - bt,
        n: SH.n || B.n || 2.3, tilt: SH.tilt || 0, sag: SH.sag || 0, lumpy: SH.lumpy || 0,
        ph: (t || 0) * 0.0022, legs: legs, faceY: SH.faceY || 0.84, feet: SH.feet || 1
      };
    }
    /* coordenadas normalizadas já com torto (tilt), pera (sag) e contorno mole (lumpy) */
    function norm(g, x, y) {
      var dyr = y + 0.5 - g.cy;
      var dy = dyr < 0 ? dyr / g.bt : dyr / g.bb;
      var dx = (x + 0.5 - g.cx) / g.a;
      if (g.tilt) dx += g.tilt * dy;
      if (g.sag) dx /= Math.max(0.35, 1 + g.sag * dy);
      var lim = 1;
      if (g.lumpy) {
        var ang = Math.atan2(dy, dx);
        lim += g.lumpy * (0.6 * Math.sin(3 * ang + g.ph) + 0.4 * Math.sin(5 * ang - g.ph * 1.3));
      }
      return { dx: dx, dy: dy, lim: lim };
    }
    function inside(g, x, y) {
      var q = norm(g, x, y);
      return Math.pow(Math.abs(q.dx), g.n) + Math.pow(Math.abs(q.dy), g.n) <= q.lim;
    }
    function topX(g) { return g.cx - g.tilt * g.a; }       // centro do topo da cabeça (muda se for torto)
    function headTopY(g, x) {                               // primeiro pixel do corpo naquela coluna
      for (var y = Math.floor(g.top - 4); y < g.bottom; y++) if (inside(g, x, y)) return y;
      return Math.round(g.top);
    }
    function bodyBottomY(g, x) {
      for (var y = Math.ceil(g.bottom + 3); y > g.top; y--) if (inside(g, x, y)) return y;
      return Math.round(g.bottom);
    }

    function drawGroundShadow(g, pose) {
      var lift = Math.max(0, -(pose.y || 0));
      var a = (g.a ? g.a * (1 + (g.sag || 0) * 0.5) : B.A) * 1.12 * Math.max(0.55, 1 - lift / 26), b = 2.4;
      var cx = CX + (pose.x || 0) * 0.6, cy = GROUND + 1.5;
      for (var y = Math.floor(cy - b); y <= Math.ceil(cy + b); y++)
        for (var x = Math.floor(cx - a); x <= Math.ceil(cx + a); x++) {
          var dx = (x + 0.5 - cx) / a, dy = (y + 0.5 - cy) / b;
          if (dx * dx + dy * dy <= 1) put(x, y, pal.groundShadow);
        }
    }

    function drawFeet(g) {
      var spread = g.a * 0.46 * (1 + g.sag * 0.8);
      // perninhas (formas altas): colunas entre o corpo e os pés
      if (g.legs > 0) [-1, 1].forEach(function (s) {
        var lx = Math.round(g.cx + s * spread * 0.8);
        for (var y = Math.floor(g.bottom - 2); y <= g.bottom + g.legs; y++) {
          put(lx - 2, y, pal.outline); put(lx + 2, y, pal.outline);
          put(lx - 1, y, pal.shadow); put(lx, y, pal.base); put(lx + 1, y, pal.shadow);
        }
      });
      [-1, 1].forEach(function (s) {
        var fx0 = g.cx + s * spread * (g.legs > 0 ? 0.8 : 1), fy = g.bottom + g.legs + 0.6;
        var a = 4.6 * g.feet, b = 2.7 * Math.max(0.8, g.feet);
        function inF(x, y) { var dx = (x + 0.5 - fx0) / a, dy = (y + 0.5 - fy) / b; return dx * dx + dy * dy <= 1; }
        for (var y = Math.floor(fy - b - 1); y <= Math.ceil(fy + b + 1); y++)
          for (var x = Math.floor(fx0 - a - 1); x <= Math.ceil(fx0 + a + 1); x++) {
            if (!inF(x, y)) continue;
            var edge = !inF(x - 1, y) || !inF(x + 1, y) || !inF(x, y + 1) || !inF(x, y - 1);
            put(x, y, edge ? pal.outline : pal.deep);
          }
      });
    }

    var SPOTS = [[-0.55, -0.62, 1.8], [0.42, -0.78, 1.4], [0.72, -0.2, 1.5], [-0.78, 0.05, 1.3]];

    function drawTopo(g, t) {
      var topo = T.topo;
      if (!topo || topo === "nenhum" || FORM.hideTopo) return;
      if (topo === "orelhas") {
        var s = SPR.topo_orelha;
        // altura da superfície da cabeça onde a orelha nasce (não no topo do centro)
        var surf = g.cy - g.bt * Math.pow(1 - Math.pow(0.5, g.n), 1 / g.n);
        var oy = Math.round(surf) + 2 - s.h;
        var lx = Math.round(g.cx - g.a * 0.5 - s.w / 2);
        sprite("topo_orelha", lx, oy);
        sprite("topo_orelha", Math.round(2 * g.cx) - lx - s.w, oy, { mirror: true });
        return;
      }
      var name = "topo_" + (topo === "antena" ? "antena" : topo === "broto" ? "broto" : "topete");
      var sp = SPR[name];
      var sway = topo === "antena" ? (Math.floor(t / 420) % 2 ? 1 : 0) : 0;
      var tx = topX(g);
      sprite(name, Math.round(tx - sp.w / 2) + sway, headTopY(g, Math.round(tx)) + 3 - sp.h);
    }

    function drawBody(g) {
      var x0 = Math.floor(g.cx - g.a - 1), x1 = Math.ceil(g.cx + g.a + 1);
      var y0 = Math.floor(g.top - 1), y1 = Math.ceil(g.bottom + 1);
      var ba = g.a * 0.58, bcy = g.cy + g.bb * 0.2, bb2 = g.bt * 0.5;
      for (var y = y0; y <= y1; y++) {
        for (var x = x0; x <= x1; x++) {
          if (!inside(g, x, y)) continue;
          if (!inside(g, x - 1, y) || !inside(g, x + 1, y) || !inside(g, x, y - 1) || !inside(g, x, y + 1)) {
            put(x, y, pal.outline); continue;
          }
          var q = norm(g, x, y), dx = q.dx, dy = q.dy;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          var lit = (dx * -0.55 + dy * -0.84) / len;
          var r = (Math.pow(Math.abs(dx), g.n) + Math.pow(Math.abs(dy), g.n)) / q.lim;
          var dith = ((x + y) & 1) === 0;
          var col = pal.base;
          if (r > 0.3 && (lit > 0.5 || (lit > 0.36 && dith))) col = pal.light;
          if (r > 0.42 && (lit < -0.45 || (lit < -0.3 && dith))) col = pal.shadow;
          if (dy > 0.8 && r > 0.5) col = pal.shadow;
          if (T.padrao === "pintas") {
            for (var s = 0; s < SPOTS.length; s++) {
              var px0 = g.cx + SPOTS[s][0] * g.a, py0 = g.cy + SPOTS[s][1] * g.bt;
              var ddx = x + 0.5 - px0, ddy = y + 0.5 - py0;
              if (ddx * ddx + ddy * ddy <= SPOTS[s][2] * SPOTS[s][2]) col = pal.shadow;
            }
          }
          // barriga clarinha (só nas formas que têm)
          if (FORM.belly) {
            var ex = (x + 0.5 - g.cx) / ba, ey = (y + 0.5 - bcy) / bb2, e = ex * ex + ey * ey;
            if (e <= 0.86 || (e <= 1 && dith)) col = pal.belly;
          }
          put(x, y, col);
        }
      }
      // brilho (gosmento = brilho molhado extra)
      var sx = Math.round(topX(g) - g.a * 0.5), sy = Math.round(g.top + g.bt * 0.32);
      put(sx, sy, pal.shine); put(sx + 1, sy, pal.shine); put(sx, sy + 1, pal.shine); put(sx - 1, sy + 1, pal.light);
      if (FORM.gloss) {
        [[0.55, -0.45], [-0.2, -0.75], [0.7, 0.25]].forEach(function (p) {
          var gx = Math.round(g.cx + p[0] * g.a), gy = Math.round(g.cy + p[1] * (p[1] < 0 ? g.bt : g.bb));
          if (inside(g, gx, gy) && inside(g, gx + 1, gy)) { put(gx, gy, pal.shine); put(gx + 1, gy, pal.light); }
        });
      }
    }

    /* ---------- detalhes de personalidade ---------- */
    function hasExtra(name) {
      var ex = FORM.extras || (FORM.extra ? [FORM.extra] : []);
      return ex.indexOf(name) >= 0;
    }
    function warts(g) {               // verrugas/bolhas do gosmento
      [[-0.5, -0.35, 2], [0.35, -0.65, 1], [0.62, 0.1, 2], [-0.72, 0.35, 1], [0.05, -0.85, 1],
       [-0.3, 0.55, 2], [0.45, 0.6, 1], [-0.85, -0.25, 1], [0.8, -0.4, 1]].forEach(function (w) {
        var wx = Math.round(g.cx + w[0] * g.a), wy = Math.round(g.cy + w[1] * (w[1] < 0 ? g.bt : g.bb));
        for (var yy = 0; yy < w[2]; yy++) for (var xx = 0; xx < w[2]; xx++)
          if (inside(g, wx + xx, wy + yy) && inside(g, wx + xx + 1, wy + yy + 1)) put(wx + xx, wy + yy, pal.deep);
        if (inside(g, wx, wy - 1)) put(wx, wy - 1, pal.light);
      });
    }
    var dripState = [0, 0, 0];
    function drips(g, t) {            // gotas escorrendo pela lateral: fio fino + gotinha na ponta
      var xs = [-0.8, 0.12, 0.78], base = [1, 2, 0];
      xs.forEach(function (p, k) {
        var x = Math.round(g.cx + p * g.a * (1 + g.sag));
        var yb = bodyBottomY(g, x) - 1;
        var cyc = (t / 420 + k * 1.3) % 3;
        var len = base[k] + Math.floor(cyc);
        if (Math.floor(cyc) < dripState[k]) fx.spawn("drip", 1, x + 0.5, yb + len + 3);   // a gota cai
        dripState[k] = Math.floor(cyc);
        for (var i = 1; i <= len; i++) {           // fio
          put(x - 1, yb + i, pal.outline); put(x + 1, yb + i, pal.outline); put(x, yb + i, pal.light);
        }
        var by = yb + len + 1;                     // gotinha (3x2 com contorno)
        put(x - 2, by, pal.outline); put(x + 2, by, pal.outline);
        put(x - 1, by, pal.light); put(x, by, pal.shine); put(x + 1, by, pal.base);
        put(x - 1, by + 1, pal.outline); put(x, by + 1, pal.outline); put(x + 1, by + 1, pal.outline);
      });
    }
    function headset(g, eyeY) {
      var x0 = Math.round(g.cx - g.a * 0.92), x1 = Math.round(g.cx + g.a * 0.92);
      for (var x = x0; x <= x1; x++) {               // arco por cima da cabeça
        var yt = headTopY(g, x);
        put(x, yt - 3, pal.outline); put(x, yt - 2, pal.headset); put(x, yt - 1, pal.outline);
      }
      [-1, 1].forEach(function (s) {                 // conchas nas laterais
        var cx0 = Math.round(g.cx + s * g.a) - (s < 0 ? 1 : 2);
        for (var y = eyeY - 4; y <= eyeY + 3; y++) for (var x = cx0; x < cx0 + 4; x++) {
          var edge = x === cx0 || x === cx0 + 3 || y === eyeY - 4 || y === eyeY + 3;
          put(x, y, edge ? pal.outline : (x === cx0 + 1 && y < eyeY ? pal.headsetLight : pal.headset));
        }
      });
      var mx0 = Math.round(g.cx - g.a) + 1, my0 = eyeY + 3, mx1 = Math.round(g.cx - g.a * 0.42), my1 = eyeY + 7;
      line(mx0, my0, mx1, my1, function (x, y) { put(x, y, pal.outline); put(x, y + 1, pal.headset); });
      put(mx1, my1, pal.micTip); put(mx1 + 1, my1, pal.micTip); put(mx1, my1 + 1, pal.micTip); put(mx1 + 1, my1 + 1, pal.micTip);
    }
    function flies(g, t) {
      for (var k = 0; k < 2; k++) {
        var ang = t * 0.0045 + k * 3.1;
        var fx1 = Math.round(topX(g) + Math.cos(ang) * (g.a + 4)), fy1 = Math.round(g.top - 3 + Math.sin(ang * 2) * 4);
        sprite(Math.floor(t / 70 + k) % 2 ? "fly_a" : "fly_b", fx1 - 1, fy1 - 1);
      }
    }
    function stink(g, t) {            // linhas de fedor subindo (sinal universal de "eca")
      var tx = topX(g), top = g.top;
      [-0.75, 0.05, 0.8].forEach(function (k, j) {
        var bx = tx + k * g.a, rise = (t / 140 + j * 3) % 4;
        for (var i = 0; i < 7; i++) {
          var y = Math.round(top - 3 - i * 2 - rise);
          var x = Math.round(bx + Math.sin(i * 0.95 + t * 0.005 + j) * 1.6);
          var c = i < 5 ? pal.stink : pal.stinkFade;
          put(x, y, c); if (i % 2 === 0) put(x, y - 1, c);
        }
      });
    }
    function drool(x, y, t) {
      var cyc = (t % 1600) / 1600, len = Math.floor(cyc * 5);
      for (var i = 0; i < len; i++) put(x, y + i, pal.drool);
      if (len === 4 && (t % 1600) > 1580) fx.spawn("drip", 1, x, y + len, { c: "drool" });
    }

    function headband(g) {
      var y0 = Math.round(g.top + g.bt * 0.2);
      for (var y = y0; y < y0 + 3; y++)
        for (var x = Math.floor(g.cx - g.a - 1); x <= Math.ceil(g.cx + g.a + 1); x++) {
          if (!inside(g, x, y)) continue;
          var edge = !inside(g, x - 1, y) || !inside(g, x + 1, y);
          put(x, y, edge ? pal.outline : (y === y0 ? pal.headbandLight : pal.headband));
        }
      sprite("headband_tails", Math.round(g.cx + g.a) - 2, y0);
    }
    function monocle(g, eyeY) {
      var cx = Math.round(g.cx - g.tilt * g.a * (1 - g.faceY) + g.a * (FORM.eyeSpread || 0.36)), cy = eyeY;
      for (var y = cy - 5; y <= cy + 5; y++) for (var x = cx - 5; x <= cx + 5; x++) {
        var d2 = (x + 0.5 - (cx + 0.5)) * (x + 0.5 - (cx + 0.5)) + (y + 0.5 - (cy + 0.5)) * (y + 0.5 - (cy + 0.5));
        if (d2 <= 20.5 && d2 >= 12) put(x, y, d2 > 17 ? pal.goldDark : pal.gold);
      }
      for (var k = 0; k < 7; k++) put(cx + 4 + Math.floor(k / 2), cy + 4 + k, k % 2 ? pal.goldDark : pal.gold);
    }

    function face(g, pose) {
      var fcx = g.cx - g.tilt * g.a * (1 - g.faceY);          // rosto acompanha o corpo torto
      var eyeY = Math.round(g.top + g.bt * g.faceY);
      var eyeDX = g.a * (FORM.eyeSpread || 0.36);
      // "open"/"smile" = rosto de repouso da forma; "happy"/"open" = jeito da forma comemorar
      var restEyes = !pose.eyes || pose.eyes === "open";
      var eyeName = restEyes ? (FORM.eyes || "open")
                  : pose.eyes === "happy" ? (FORM.happyEyes || "happy") : pose.eyes;
      var eyeNameR = restEyes && FORM.eyesR ? FORM.eyesR : eyeName;   // olhos assimétricos
      var mouthName = (!pose.mouth || pose.mouth === "smile") ? (FORM.mouth || "smile")
                    : pose.mouth === "open" ? (FORM.openMouth || "open") : pose.mouth;
      var eyes = SPR["eye_" + eyeName] || SPR.eye_open;
      var eyesR = SPR["eye_" + eyeNameR] || eyes;
      var look = pose.look || 0;
      var lLeft = Math.round(fcx - eyeDX - eyes.w / 2);
      var rLeft = eyeNameR === eyeName ? Math.round(2 * fcx) - lLeft - eyes.w : Math.round(fcx + eyeDX - eyesR.w / 2);
      var eTop = eyeY - Math.floor(eyes.h / 2);
      sprite("eye_" + eyeName, lLeft + look, eTop);
      sprite("eye_" + eyeNameR, rLeft + look, eyeY - Math.floor(eyesR.h / 2));
      var showBrows = FORM.brows && !/^(sleep|dizzy|blink)$/.test(eyeName);
      if (showBrows) {
        var bl = SPR["brow_" + FORM.brows.l], br = SPR["brow_" + FORM.brows.r];
        var browL = Math.round(fcx - eyeDX - 2), browR = Math.round(2 * fcx) - browL - 4;
        if (bl) sprite("brow_" + FORM.brows.l, browL + look, eTop - 1 - bl.h);
        if (br) sprite("brow_" + FORM.brows.r, browR + look, eTop - 1 - br.h, { mirror: FORM.brows.r !== "up" && FORM.brows.r !== "flat" });
      }
      if ((pose.cheeks || FORM.cheeksAlways) && FORM.cheeks) {
        var cy = eyeY + Math.ceil(eyes.h / 2) + 1;
        var cl = Math.round(fcx - g.a * 0.64) - 1, cr = Math.round(2 * fcx) - cl - 3;
        for (var yy = 0; yy < 2; yy++) for (var xx = 0; xx < 3; xx++) {
          if (inside(g, cl + xx, cy + yy)) put(cl + xx, cy + yy, pal.cheek);
          if (inside(g, cr + xx, cy + yy)) put(cr + xx, cy + yy, pal.cheek);
        }
      }
      var mo = SPR["mouth_" + mouthName] || SPR.mouth_smile;
      var mouthY = eyeY + Math.max(5, Math.ceil(eyes.h / 2) + 2);
      var mouthX = Math.round(fcx - mo.w / 2) + Math.round(look / 2);
      sprite("mouth_" + mouthName, mouthX, mouthY);
      if (hasExtra("mustache")) sprite("mustache", Math.round(fcx - 5.5) + Math.round(look / 2), mouthY - 3);
      if (hasExtra("monocle") && !/^(sleep|dizzy)$/.test(eyeName)) monocle(g, eyeY);
      if (hasExtra("drool") && mouthName === "tongue") drool(mouthX + 1, mouthY + 4, lastT);
      return eyeY;
    }

    function signRect(g, pose) {
      if (!pose.sign) return null;
      var w = Math.max(40, Math.min(106, pose.sign.w | 0)), h = 22;
      if (pose.sign.pop) { w += 4; h += 2; }
      var x = Math.round(g.cx - w / 2);
      x = Math.max(2, Math.min(W - w - 2, x));
      var y = Math.round(g.top - h + 2 + (pose.sign.lower || 0));
      return { x: x, y: y, w: w, h: h };
    }
    function drawSign(r) {
      for (var y = r.y; y < r.y + r.h; y++) for (var x = r.x; x < r.x + r.w; x++) {
        var L = x === r.x, R = x === r.x + r.w - 1, T = y === r.y, Bt = y === r.y + r.h - 1;
        if ((L || R) && (T || Bt)) continue;                       // canto arredondado
        if (L || R || T || Bt) { put(x, y, pal.woodDark); continue; }
        var inFrame = x <= r.x + 2 || x >= r.x + r.w - 3 || y <= r.y + 2 || y >= r.y + r.h - 3;
        if (inFrame) {
          var hl = (y === r.y + 1) || (x === r.x + 1);
          put(x, y, hl ? pal.woodLight : pal.wood);
          continue;
        }
        put(x, y, pal.paper);
      }
      // pregos
      put(r.x + 2, r.y + 2, pal.woodDark); put(r.x + r.w - 3, r.y + 2, pal.woodDark);
      put(r.x + 2, r.y + r.h - 3, pal.woodDark); put(r.x + r.w - 3, r.y + r.h - 3, pal.woodDark);
    }

    function line(x0, y0, x1, y1, cb) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, err = dx + dy;
      for (var guard = 0; guard < 400; guard++) {
        cb(x0, y0);
        if (x0 === x1 && y0 === y1) break;
        var e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    }
    function limb(ax, ay, hx, hy) {
      var pts = [];
      line(ax, ay, hx, hy, function (x, y) { pts.push([x, y]); });
      pts.forEach(function (p) { for (var yy = -1; yy <= 2; yy++) for (var xx = -1; xx <= 2; xx++) put(p[0] + xx, p[1] + yy, pal.outline); });
      pts.forEach(function (p) { put(p[0], p[1], pal.base); put(p[0] + 1, p[1], pal.base); put(p[0], p[1] + 1, pal.base); put(p[0] + 1, p[1] + 1, pal.shadow); });
    }
    function hand(x, y) {
      x = Math.round(x) - 2; y = Math.round(y) - 2;
      var rows = [".KK.", "KlbK", "KbbK", ".KK."];
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
        var ch = rows[r].charAt(c);
        if (ch === ".") continue;
        put(x + c, y + r, ch === "K" ? pal.outline : ch === "l" ? pal.light : pal.base);
      }
    }

    function arms(g, pose, sr, t) {
      var mode = pose.arms || "down";
      var jit = pose.armJitter ? (pose.armJitter % 2 ? 1 : 0) : 0;
      var shL = { x: g.cx - g.a + 3, y: g.cy - 1 }, shR = { x: g.cx + g.a - 4, y: g.cy - 1 };
      var o = Math.floor(t / 160) % 2;
      var L = null, R = null, limbs = true;
      switch (mode) {
        case "sign":
          L = { x: sr.x + 5, y: sr.y + sr.h - 1 + jit };
          R = { x: sr.x + sr.w - 6, y: sr.y + sr.h - 1 + jit };
          break;
        case "wave":
          L = { x: g.cx - g.a - 1, y: g.cy + 4 };
          R = { x: g.cx + g.a + 4 + o * 3, y: g.top + 2 + o };
          break;
        case "out":
          L = { x: g.cx - g.a - 6, y: g.cy - 7 + (o ? 2 : -2) };
          R = { x: g.cx + g.a + 5, y: g.cy - 7 + (o ? -2 : 2) };
          break;
        case "flex":
          L = { x: g.cx - g.a - 2, y: g.top + 1 + (o ? 1 : 0) };
          R = { x: g.cx + g.a + 1, y: g.top + 1 + (o ? 0 : 1) };
          break;
        case "cover":
          L = { x: g.cx - 6, y: g.cy - g.bt * 0.16 + 1 };
          R = { x: g.cx + 5, y: g.cy - g.bt * 0.16 + 1 };
          limbs = false;
          break;
        case "cheek":
          L = { x: g.cx - g.a + 2, y: g.cy + 2 };
          R = { x: g.cx + g.a - 3, y: g.cy + 2 };
          limbs = false;
          break;
        case "cup": case "coffee":
          L = { x: g.cx - g.a - 1, y: g.cy + 4 };
          R = { x: g.cx + 7, y: g.cy + 1 };
          break;
        case "danceL":
          L = { x: g.cx - g.a - 3, y: g.top + 2 };
          R = { x: g.cx + g.a + 1, y: g.cy + 5 };
          break;
        case "danceR":
          L = { x: g.cx - g.a - 2, y: g.cy + 5 };
          R = { x: g.cx + g.a + 2, y: g.top + 2 };
          break;
        default:
          L = { x: g.cx - g.a - 1, y: g.cy + 4 };
          R = { x: g.cx + g.a, y: g.cy + 4 };
          limbs = false;
      }
      var downL = mode === "wave" || mode === "cup" || mode === "coffee";
      if (limbs) {
        if (!downL) limb(shL.x, shL.y, L.x, L.y);
        limb(shR.x, shR.y, R.x, R.y);
      }
      hand(L.x, L.y);
      hand(R.x, R.y);
      if (mode === "cup") sprite("cup", Math.round(R.x) - 1, Math.round(R.y) - 6);
      if (mode === "coffee") sprite("coffee", Math.round(R.x) - 1, Math.round(R.y) - 6);
    }

    function accessory(g, name) {
      if (!name || !SPR[name]) return 0;
      var s = SPR[name], tx = topX(g);
      if (name === "bow") { sprite("bow", Math.round(tx + g.a * 0.42 - s.w / 2), Math.round(g.top + g.bt * 0.12) - 1); return 2; }
      sprite(name, Math.round(tx - s.w / 2), headTopY(g, Math.round(tx)) - s.h + 2);
      return s.h - 2;
    }
    function headExtras(g) {          // detalhes de cabeça próprios da forma
      var tx = Math.round(topX(g)), yt = headTopY(g, tx);
      if (hasExtra("ahoge")) sprite("ahoge", tx - 2, yt + 2 - SPR.ahoge.h);
      if (hasExtra("hairs")) sprite("hairs", tx - 3, yt + 1 - SPR.hairs.h);
    }

    function stars(g, t) {
      for (var k = 0; k < 3; k++) {
        var ang = t * 0.009 + k * 2.094;
        sprite("sparkle", Math.round(g.cx + Math.cos(ang) * 15) - 1, Math.round(g.top - 3 + Math.sin(ang) * 3) - 1);
      }
    }

    function particles() {
      fx.list.forEach(function (p) {
        var fade = p.life - p.age < 0.25 && Math.floor(p.age * 20) % 2 === 0;
        if (fade) return;
        if (p.type === "confetti" || p.type === "shell") {
          for (var yy = 0; yy < p.h; yy++) for (var xx = 0; xx < p.w; xx++) put(p.x + xx, p.y + yy, pal[p.c]);
        } else if (p.type === "zzz") sprite("zzz", Math.round(p.x), Math.round(p.y), { drop: true });
        else if (p.type === "note") sprite("note", Math.round(p.x), Math.round(p.y), { drop: true });
        else if (p.type === "heart") sprite("heart", Math.round(p.x), Math.round(p.y));
        else if (p.type === "sparkle") sprite("sparkle", Math.round(p.x) - 1, Math.round(p.y) - 1);
        else if (p.type === "drip") { put(p.x, p.y, pal.outline); put(p.x, p.y + 1, pal[p.c] || pal.base); put(p.x, p.y + 2, pal.outline); }
      });
    }

    var lastT = 0;
    function draw(pose, t) {
      var dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000)); lastT = t;
      fx.update(dt);
      d.fill(0);
      var g = geom(pose, t);
      drawGroundShadow(g, pose);
      drawFeet(g);
      drawTopo(g, t);
      headExtras(g);
      drawBody(g);
      if (hasExtra("warts")) warts(g);
      if (hasExtra("drips")) drips(g, t);
      if (hasExtra("headband")) headband(g);
      var eyeY = face(g, pose);
      if (hasExtra("headset")) headset(g, eyeY);
      if (hasExtra("vein")) sprite("vein", Math.round(topX(g) + g.a * 0.42), Math.round(g.top + g.bt * 0.12));
      if (hasExtra("flies")) flies(g, t);
      if (hasExtra("stink")) stink(g, t);
      var accH = accessory(g, pose.accessory);
      if (pose.sweat) {
        var slide = Math.floor((t % 1400) / 350);
        sprite("sweat", Math.round(g.cx + g.a * 0.7), Math.round(g.top + g.bt * 0.3) + slide);
      }
      var sr = signRect(g, pose);
      if (sr) drawSign(sr);
      arms(g, pose, sr, t);
      if (pose.stars) stars(g, t);
      if (pose.flash) {                       // clarão da evolução: silhueta branca
        for (var i = 0; i < d.length; i += 4) if (d[i + 3] === 255) { d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; }
      }
      particles();
      ctx.putImageData(img, 0, 0);
      return {
        cx: g.cx, top: g.top, eyeY: eyeY, bottom: g.bottom, a: g.a,
        sign: sr, headTop: g.top - accH
      };
    }

    /* ---------- ovo (página de nascimento) ---------- */
    function drawEgg(st, t) {
      var dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000)); lastT = t;
      fx.update(dt);
      d.fill(0);
      var wob = st.wobble || 0;
      var g = { cx: CX + wob, a: 15 * (st.sx || 1), bt: 21 * (st.sy || 1), bb: 12 * (st.sy || 1), n: 2.1 };
      g.bottom = GROUND - 1; g.cy = g.bottom - g.bb; g.top = g.cy - g.bt;
      function inE(x, y) {
        var dyr = y + 0.5 - g.cy, dy = dyr < 0 ? dyr / g.bt : dyr / g.bb;
        var dx = (x + 0.5 - g.cx) / g.a * (1 + 0.3 * Math.max(0, -dy));
        return Math.pow(Math.abs(dx), g.n) + Math.pow(Math.abs(dy), g.n) <= 1;
      }
      drawGroundShadow({}, { y: 0, x: wob });
      var spots = [[-7, -9, 3], [5, -14, 2], [8, -1, 3], [-4, 4, 2.4], [1, -4, 2]];
      for (var y = Math.floor(g.top - 1); y <= Math.ceil(g.bottom + 1); y++)
        for (var x = Math.floor(g.cx - g.a * 1.4); x <= Math.ceil(g.cx + g.a * 1.4); x++) {
          if (!inE(x, y)) continue;
          if (!inE(x - 1, y) || !inE(x + 1, y) || !inE(x, y - 1) || !inE(x, y + 1)) { put(x, y, pal.shellOutline); continue; }
          var dx = (x + 0.5 - g.cx) / g.a, dyr = y + 0.5 - g.cy, dy = dyr < 0 ? dyr / g.bt : dyr / g.bb;
          var lit = (dx * -0.55 + dy * -0.84) / (Math.sqrt(dx * dx + dy * dy) || 1);
          var dith = ((x + y) & 1) === 0;
          var col = pal.shell;
          if (lit > 0.5 || (lit > 0.36 && dith)) col = pal.shellLight;
          if (lit < -0.42 || (lit < -0.28 && dith)) col = pal.shellShadow;
          for (var k = 0; k < spots.length; k++) {
            var sx = x + 0.5 - (g.cx + spots[k][0]), sy = y + 0.5 - (g.cy + spots[k][1]);
            var rr = spots[k][2];
            if (sx * sx + sy * sy <= rr * rr) col = (sx * sx + sy * sy > (rr - 1) * (rr - 1)) ? pal.shadow : pal.base;
          }
          put(x, y, col);
        }
      var cracks = [
        [[-6, -5], [-3, -8], [0, -5], [3, -8]],
        [[-6, -5], [-3, -8], [0, -5], [3, -8], [6, -5], [9, -8]],
        [[-13, -6], [-9, -3], [-6, -6], [-3, -9], [0, -6], [3, -9], [6, -6], [9, -9], [13, -6]]
      ];
      var lvl = Math.min(3, st.crack || 0);
      if (lvl > 0) {
        var pts = cracks[lvl - 1];
        for (var i = 0; i < pts.length - 1; i++)
          line(g.cx + pts[i][0], g.cy + pts[i][1], g.cx + pts[i + 1][0], g.cy + pts[i + 1][1], function (x, y) { if (inE(x, y)) put(x, y, pal.shellOutline); });
      }
      particles();
      ctx.putImageData(img, 0, 0);
      return { cx: g.cx, top: g.top };
    }

    return {
      W: W, H: H, fx: fx,
      setPalette: function (p) { pal = p; },
      setTraits: function (t) { T = t; B = t.body; },
      setForm: function (face) { if (face) FORM = face; },
      traits: function () { return T; },
      draw: draw,
      drawEgg: drawEgg,
      geom: geom
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
