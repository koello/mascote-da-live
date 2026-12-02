/* ==================================================================
   pet/objetos.js — COISAS DE CENA (pixel art)
   A comida do cardápio, a bola, a banheira, o patinho, a mão do chat
   e o painel dos medidores. Tudo desenhado no mesmo quadro lógico do
   mascote (112x112), com a função put(x, y, [r,g,b,a]) do renderizador.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  function hex(h) { h = h.replace("#", ""); var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]; }
  var INK = hex("#1d1828");

  /* cada desenho: linhas de texto + paleta (letra -> cor). "." = transparente */
  function S(rows, pal) { var p = {}; for (var k in pal) p[k] = typeof pal[k] === "string" ? hex(pal[k]) : pal[k]; return { rows: rows, pal: p, w: rows[0].length, h: rows.length }; }
  var SPR = {
    maca: S(["....g...", "...gG...", ".orrrro.", "orRrrrro", "orRrrrro", "orrrrrro", "orrrrrdo", ".orrddo.", "..oooo.."],
            { o: "#7a1c2c", r: "#e23b4e", R: "#ff8f8f", d: "#b82a40", g: "#6b4a2a", G: "#62b34a" }),
    banana: S([".......ob", "......oyo", ".....oyYo", "....oyYo.", ".ooyyYo..", "oyyyYo...", "oyYoo....", ".oo......"],
              { o: "#8a6a12", y: "#ffd84a", Y: "#fff0a0", b: "#5a3d1a" }),
    salada: S([".gG.gG.g.", "gGgrGgGg.", "GgGgGgrGg", "owwwwwwwo", "owwwwwwso", ".owwwsso.", "..ooooo.."],
              { o: "#59607a", w: "#f3f1f7", s: "#cfcbe0", g: "#3f8f3a", G: "#7ed05a", r: "#e23b4e" }),
    pizza: S(["occccccco", "oyryyyryo", ".oyyryyo.", ".oyyyyyo.", "..oyryo..", "..oyyyo..", "...oyo...", "....o...."],
             { o: "#8a4a1c", c: "#e0a45a", y: "#ffd24a", r: "#d83a3a" }),
    hamburguer: S(["..ooooo..", ".obbbbbo.", "obbsbbsbo", "oGgGgGgGo", "ommmmmmmo", "oyyyyyyyo", "obbbbbbbo", ".ooooooo."],
                  { o: "#6b3a14", b: "#e0a04a", s: "#fff0c0", g: "#3f8f3a", G: "#7ed05a", m: "#7a4024", y: "#ffd24a" }),
    sushi: S([".ooooooo.", "osssSssso", "osSsssSso", "okwwwwwko", "okwwwwwko", ".ooooooo."],
             { o: "#2a2536", s: "#ff8a5c", S: "#ffc0a0", k: "#2f3a34", w: "#fbfaf5" }),
    miojo: S([".s..s...", "..s..s..", "oyyYyyYo", "orrrrrro", "owwwwwwo", "orrrrrro", ".orrrro.", "..oooo.."],
             { o: "#6b1c24", y: "#ffe07a", Y: "#fff4c0", r: "#e04848", w: "#f3f1f7", s: [230, 230, 240, 150] }),
    pipoca: S([".ww.ww..", "wwywwww.", ".wwwyww.", "orwrwrwo", "orwrwrwo", ".orwrwo.", ".orwrwo.", "..oooo.."],
              { o: "#7a1c2c", r: "#e04848", w: "#fff6dc", y: "#ffe08a" }),
    brigadeiro: S(["..ooo..", ".obbbo.", "obsbbso", "obbsbbo", "oyyyyyo", ".oyYyo.", "..ooo.."],
                  { o: "#2e1a12", b: "#5a3420", s: "#c9925a", y: "#ffd24a", Y: "#fff0a0" }),
    sorvete: S(["..ooo..", ".opPpo.", "opPpppo", "opppppo", "ocpppco", ".occco.", ".ocCco.", "..oco..", "...o..."],
               { o: "#8a4a5c", p: "#ffa6c9", P: "#ffd9e8", c: "#e0a45a", C: "#c98a3a" }),
    cafe: S(["..s.s...", ".s.s....", "owwwwwo.", "owkkkwoo", "owwwwwoo", "owwwwwo.", ".ooooo.."],
            { o: "#59607a", w: "#f0eef6", k: "#6c4228", s: [230, 230, 240, 150] }),
    agua: S(["o....o", "oaaaao", "obbbbo", "obBbbo", "obbbbo", "obbbbo", ".oooo."],
            { o: "#78aad2", a: [190, 230, 255, 200], b: "#5aaaf0", B: "#b8e0ff" }),
    pimenta: S(["....gg..", "...g....", "..orro..", ".orRrro.", ".orrrro.", "..orrro.", "...orro.", "....oo.."],
               { o: "#7a1420", r: "#e62e2e", R: "#ff8a7a", g: "#3f8f3a" }),
    jilo: S(["...g...", "..ogo..", ".oGgGo.", "oGgggGo", "oGgggdo", "oGggddo", ".oGddo.", "..ooo.."],
            { o: "#2e5a22", g: "#7ab83a", G: "#a8d860", d: "#5a9430" }),
    bola: S(["..ooo..", ".orrwo.", "orrwwro", "owwwrro", "owwrrro", ".owrro.", "..ooo.."],
            { o: INK, r: "#e04848", w: "#f8f6ff" }),
    pato: S(["..ooo...", ".oyyyo..", ".oykyOO.", "ooyyyoo.", "oyyyyyyo", "oyYYyyyo", ".oooooo."],
            { o: "#8a6a12", y: "#ffd84a", Y: "#fff0a0", k: INK, O: "#ff8a3a" }),
    /* a mão do chat (luvinha de cursor) */
    mao: S(["..oo.....", ".owwo....", ".owwooo..", ".owwwwwoo", "oowwwwwwo", "owwwwwwwo", "owwwwwwwo", ".owwwwwo.", "..ooooo.."],
           { o: INK, w: "#ffffff" }),
    maoAberta: S([".o.o.o...", "owowowo..", "owowowoo.", "owwwwwwwo", "owwwwwwwo", "owwwwwwwo", ".owwwwwo.", "..ooooo.."],
                 { o: INK, w: "#ffffff" }),
    /* ícones dos medidores (7x7) */
    icoBarriga: S([".....gg", "..rr.g.", ".rRrrr.", "rRrrrrr", "rrrrrrr", ".rrrrr.", "..r.r.."], { r: "#e23b4e", R: "#ff9a9a", g: "#62b34a" }),
    icoLimpeza: S(["...b...", "..bBb..", "..bBb..", ".bBbbb.", "bBbbbbb", "bbbbbbb", ".bbbbb."], { b: "#5aaaf0", B: "#c4e6ff" }),
    icoDiversao: S(["..yyy..", ".yYyyy.", "yYyyyyy", "yyyyyyy", "yyyyyyy", ".yyyyy.", "..yyy.."], { y: "#ffcf3f", Y: "#fff0a0" }),
    icoBrasa: S(["...y...", "..yo...", "..oyo..", ".oyyo.o", ".oYyooo", "ooYYyo.", ".ooooo."], { o: "#f06a28", y: "#ffd650", Y: "#fff2b0" }),
    /* asa de fogo (renascimento de fênix); a outra é espelhada */
    asaFogo: S(["y...........", "oy....y.....", "ooy..oy.....", "rooyooy..y..", ".roooooyoy..", ".rroooooooy.", "..rrooooooo.", "...rrrooooo.", "....rrroooo.", "......rrroo.", "........rr.."],
               { r: "#d8401c", o: "#ff8a2a", y: "#ffe070" }),
    icoCarinho: S([".pp.pp.", "pPppppp", "pPppppp", "ppppppp", ".ppppp.", "..ppp..", "...p..."], { p: "#ff5fa2", P: "#ffc0dc" })
  };
  var ICONE = { barriga: "icoBarriga", limpeza: "icoLimpeza", diversao: "icoDiversao", carinho: "icoCarinho" };

  /* desenha um objeto com o canto de cima/esquerda em (x, y).
     o.bite = 0..3 mordidas (um arco some do lado direito de cima); o.flip espelha; o.cx centraliza em x */
  function paint(put, name, x, y, o) {
    var s = SPR[name]; if (!s) return;
    o = o || {};
    x = Math.round(o.cx ? x - s.w / 2 : x); y = Math.round(o.cy ? y - s.h / 2 : y);
    var br = o.bite ? o.bite * s.w * 0.36 : 0;
    for (var r = 0; r < s.h; r++) for (var c = 0; c < s.w; c++) {
      var ch = s.rows[r].charAt(o.flip ? s.w - 1 - c : c);
      if (ch === "." || !s.pal[ch]) continue;
      if (br) { var dx = c - (s.w - 1), dy = r - 0.5; if (dx * dx + dy * dy < br * br) continue; }
      put(x + c, y + r, s.pal[ch]);
    }
  }

  /* banheira antiga, de pezinho. cx = centro, gy = chão, o.foam 0..1 espuma na borda, t = tempo (a espuma mexe) */
  var TUB = { w: "#f6f4fb", s: "#cdc8de", o: "#5b5670", l: "#ffffff", f: "#c9a44a", fo: "#7a5c1c", a: "#8fd0ff", A: "#d8f0ff" };
  var TUBC = {}; for (var tk in TUB) TUBC[tk] = hex(TUB[tk]);
  function banheira(put, cx, gy, t, o) {
    o = o || {};
    var x0 = Math.round(cx) - 19, x1 = Math.round(cx) + 19, top = gy - 13 + (o.dy || 0), bot = gy + (o.dy || 0);
    for (var y = top; y <= bot; y++) {
      var k = (y - top) / (bot - top), inset = k > 0.55 ? Math.round((k - 0.55) * 9) : 0;
      for (var x = x0 + inset; x <= x1 - inset; x++) {
        var edge = x === x0 + inset || x === x1 - inset || y === bot;
        put(x, y, edge ? TUBC.o : k > 0.7 ? TUBC.s : (x < x0 + 6 && k < 0.6 ? TUBC.l : TUBC.w));
      }
    }
    for (var xr = x0 - 1; xr <= x1 + 1; xr++) { put(xr, top - 1, TUBC.o); put(xr, top, TUBC.l); put(xr, top + 1, TUBC.o); }   // borda
    put(x0 - 2, top, TUBC.o); put(x1 + 2, top, TUBC.o);
    [[x0 + 5, 1], [x1 - 5, -1]].forEach(function (p) {                                    // pezinhos dourados
      put(p[0], bot + 1, TUBC.fo); put(p[0] + p[1], bot + 1, TUBC.f); put(p[0], bot + 2, TUBC.fo); put(p[0] + p[1], bot + 2, TUBC.fo); put(p[0] - p[1], bot + 2, TUBC.fo);
    });
    var foam = o.foam == null ? 1 : o.foam;
    if (foam > 0) for (var i = 0; i < 9; i++) {                                            // espuma transbordando
      var bx = x0 + 2 + i * 4.3, r = 2 + ((i * 7) % 3 === 0 ? 1 : 0), wob = Math.sin(t / 260 + i * 1.7) > 0.3 ? 1 : 0;
      if (i / 9 > foam) continue;
      bolha(put, Math.round(bx), top - 2 - wob - (i % 2), r);
    }
  }
  function bolha(put, cx, cy, r) {
    for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) {
      var d = x * x + y * y;
      if (d > r * r + 0.5) continue;
      put(cx + x, cy + y, d > (r - 1) * (r - 1) + 0.5 ? TUBC.a : (x < 0 && y < 0 ? TUBC.l : TUBC.A));
    }
  }

  /* painel dos medidores, em pixel art. valores 0..100. o.so = mostra só um (com "de -> para" animado em o.k 0..1) */
  var HUD = { bg: [20, 14, 32, 205], bd: [255, 255, 255, 60], ok: hex("#5fd4a8"), meio: hex("#ffcf3f"), ruim: hex("#ff5d5d"), fundo: hex("#3a2e5c"), ganho: hex("#ffffff") };
  function barra(put, x, y, w, v, de) {
    var cor = v >= 50 ? HUD.ok : v >= 25 ? HUD.meio : HUD.ruim, n = Math.round(w * v / 100), n0 = de == null ? n : Math.round(w * de / 100);
    for (var i = 0; i < w; i++) for (var j = 0; j < 3; j++) put(x + i, y + j, i < Math.min(n, n0) ? cor : i < n ? HUD.ganho : HUD.fundo);
    for (var k = -1; k <= w; k++) { put(x + k, y - 1, INK); put(x + k, y + 3, INK); }
    for (var m = 0; m < 3; m++) { put(x - 1, y + m, INK); put(x + w, y + m, INK); }
  }
  function painel(put, x, y, valores, o) {
    o = o || {};
    var needs = o.so ? [o.so] : ["barriga", "limpeza", "diversao", "carinho"], W = 34, Hh = needs.length * 9 + 3;
    for (var yy = 0; yy < Hh; yy++) for (var xx = 0; xx < W; xx++) {
      var canto = (xx === 0 || xx === W - 1) && (yy === 0 || yy === Hh - 1);
      if (canto) continue;
      put(x + xx, y + yy, (xx === 0 || yy === 0 || xx === W - 1 || yy === Hh - 1) ? INK : HUD.bg);
    }
    needs.forEach(function (n, i) {
      var v = valores[n] || 0, de = null;
      if (o.so && o.de != null) { de = o.de; v = o.de + (v - o.de) * Math.min(1, o.k == null ? 1 : o.k); }
      paint(put, ICONE[n], x + 2, y + 2 + i * 9);
      barra(put, x + 12, y + 4 + i * 9, 19, v, de);
    });
  }

  /* as cinzas dele (morto). o.brasa 0..1 = quanto falta pouco para renascer; o.fogo 0..1 = pegando fogo (renascendo) */
  var CZ = { a: hex("#8d8a99"), b: hex("#6b6878"), c: hex("#4a4756"), l: hex("#b9b6c6"), e1: hex("#ff8a2a"), e2: hex("#ffd650"), e3: hex("#d8401c") };
  function cinzas(put, cx, gy, t, o) {
    o = o || {}; cx = Math.round(cx);
    var br = Math.max(0, Math.min(1, o.brasa || 0)), fogo = Math.max(0, Math.min(1, o.fogo || 0)), fl = Math.floor(t / 110);
    for (var y = 0; y <= 5; y++) {
      var hw = Math.round(4 + (y / 5) * 9);
      for (var x = -hw; x <= hw; x++) {
        var edge = Math.abs(x) === hw || y === 5, n = (x * 7 + y * 13) & 7;
        put(cx + x, gy - 5 + y, edge ? CZ.c : n === 0 ? CZ.l : n < 3 ? CZ.b : CZ.a);
      }
    }
    var nb = 1 + Math.round(br * 6);                                   // brasinhas: quanto mais bits, mais acesa
    for (var i = 0; i < nb; i++) {
      var ex = cx + ((i * 5 + 3) % 15) - 7, ey = gy - 1 - ((i * 3) % 4);
      put(ex, ey, ((fl + i) % 3) ? CZ.e1 : CZ.e2); if (br > 0.5 && (fl + i) % 2) put(ex, ey - 1, CZ.e3);
    }
    if (o.fumaca !== false && !fogo) for (var s = 0; s < 2; s++) {      // fio de fumaça
      var k = ((t / 900) + s * 0.5) % 1, sx = cx - 3 + s * 6 + Math.round(Math.sin(k * 6 + s) * 1.5);
      put(sx, gy - 7 - Math.round(k * 9), [200, 200, 215, Math.round(150 * (1 - k))]);
    }
    if (fogo) for (var fx2 = -8; fx2 <= 8; fx2++) {                    // labaredas
      var h = Math.round(fogo * (5 + 12 * Math.abs(Math.sin(fx2 * 1.3 + fl * 0.9))) * (1 - Math.abs(fx2) / 11));
      for (var fy = 0; fy < h; fy++) put(cx + fx2, gy - 5 - fy, fy > h * 0.66 ? CZ.e3 : fy > h * 0.3 ? CZ.e1 : CZ.e2);
    }
  }
  /* auréola do fantasma */
  function aureola(put, cx, y) {
    var g = hex("#ffe070"), gd = hex("#d9a528");
    for (var x = -5; x <= 5; x++) { var e = Math.abs(x) === 5; if (!e) { put(cx + x, y - 1, g); put(cx + x, y + 1, gd); } else put(cx + x, y, g); }
    put(cx - 4, y, gd); put(cx + 4, y, gd);
  }

  M.objetos = { sprites: SPR, paint: paint, banheira: banheira, bolha: bolha, painel: painel, icone: ICONE, cinzas: cinzas, aureola: aureola, barra: barra };
})(typeof window !== "undefined" ? window : globalThis);
