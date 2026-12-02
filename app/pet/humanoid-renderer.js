/* ==================================================================
   pet/humanoid-renderer.js — o humanoide no overlay
   Mesma interface do renderizador antigo (draw / setForm / setPalette /
   setTraits / drawEgg / fx), então o motor, o diretor e o palco não
   precisam saber qual corpo está desenhando.

   Traduz a "pose" do diretor (olhos, boca, braços, agachar, suor, placa...)
   para o corpo paramétrico de cada personalidade.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var W = 112, H = 112, CX = 56, GROUND = 104;

  var EYE = { blink: "fechado", wide: "grande", dizzy: "tonto", sleep: "dormindo", tired: "cansado",
              angry: "bravo", focus: "focado", smug: "malandro", sleepy: "sono", closed: "fechado", dot: "miudo" };
  var MOUTH = { o: "oh", flat: "reta", wavy: "ondulada", pant: "ofegante", grin: "sorrisao", cat: "gato", tongue: "lingua",
                talk: "fala", talk2: "falinha", sad: "triste", smirk: "malandra", happy: "sorriso", big: "aberta" };

  M.createHumanoidRenderer = function (canvas, species, palette, traits) {
    var Hm = M.createHumanoid(canvas);
    // o ovo da página de nascimento continua o mesmo (e divide as partículas com o humanoide)
    var egg = M.createRenderer(canvas, M.species.gosma, palette, M.makeTraits(M.species.gosma, ""));
    var fx = egg.fx;
    var pal = palette, T = traits || M.makeHumanoidTraits(""), specBase = species.forms.neutro, look = "classico", spec = specBase;
    var lastT = 0;
    var cinema = null, cinemaOpacity = 0.75;           // modo cinema: "vidro" | "sombra" | "contorno" | null
    var SEAT_TOP = GROUND - 24;

    /* movimento natural (core/dinamica.js): as partes do corpo mudam 12 vezes por segundo e perseguem o alvo com peso.
       Cabeça, inclinação, cotovelos e mãos passam por um sistema de segunda ordem; orelha, cabelo e chapéu vão atrás. */
    var Dn = M.dinamica, relog = Dn.relogio12();
    var dyn = {
      head: Dn.feixe(2, 3.2, 0.55, 0), lean: Dn.feixe(2, 2.6, 0.5, 0),
      elbow: [Dn.feixe(2, 4.2, 0.6, 0), Dn.feixe(2, 4.2, 0.6, 0)], hand: [Dn.feixe(2, 3.4, 0.5, 0), Dn.feixe(2, 3.4, 0.5, 0)],
      follow: Dn.feixe(2, 2.3, 0.3, 0), drag: [0, 0], o: { tilt: 0, nod: 0, lean: 0, sway: 0 }, q: 0, reset: true, natural: true
    };
    function near(f, alvo, eps) { for (var i = 0; i < alvo.length; i++) if (Math.abs(f.out[i] - alvo[i]) > eps) return false; return true; }

    function put(x, y, c) { Hm.put(x, y, c); }
    function sprite(name, x, y, o) { M.paintSprite(put, pal, name, Math.round(x), Math.round(y), o); }

    /* rosto: "open"/"smile" = rosto de repouso da forma; "happy"/"open" = jeito da forma comemorar */
    function faceFor(pose) {
      var F = spec.face || {}, f = {}, k;
      for (k in F) f[k] = F[k];
      var e = pose.eyes || "open";
      if (e !== "open") { f.eyesR = null; f.eyes = e === "happy" ? (F.happyEyes || "feliz") : (EYE[e] || F.eyes); }
      var m = pose.mouth || "smile";
      if (m === "open") f.mouth = F.openMouth || "aberta";
      else if (m !== "smile") f.mouth = MOUTH[m] || f.mouth;
      if (pose.cheeks && !(spec.visual && !F.cheeks)) f.cheeks = true;      // nos visuais descolados ele não cora (só o Carinhoso, que é dele)
      if (pose.lid === 1 && e !== "happy" && !/^(fechado|feliz|tonto|dormindo)$/.test(f.eyes || "")) f.lid = true;      // meia piscada
      if (pose.brows) f.brows = pose.brows === "none" ? null : pose.brows;
      return f;
    }

    function signRect(top, cx, sign) {
      var w = Math.max(40, Math.min(106, sign.w | 0)), h = 22;
      if (sign.pop) { w += 4; h += 2; }
      var x = Math.max(2, Math.min(W - w - 2, Math.round(cx - w / 2)));
      var y = Math.max(1, Math.round(top - h + 2 + (sign.lower || 0)));
      return { x: x, y: y, w: w, h: h };
    }

    /* braços do diretor -> alvos das mãos no corpo humanoide */
    function armsFor(pose, t, state) {
      var mode = pose.arms || "down";
      if (dyn.natural) t = dyn.q * Dn.QUADRO;                   // gestos "em doze": o alvo da mão só muda quando vira o quadro
      var o = Math.floor(t / 167) % 2, q4 = Math.floor(t / 333) % 4, f2 = Math.floor(t / 84) % 2, w3 = Math.floor(t / 250) % 2;
      var jit = pose.armJitter ? (pose.armJitter % 2 ? 1 : 0) : 0;
      if (mode === "down") return null;                         // pose de repouso da forma
      var X = spec.extras || {}, hair = spec.hair || {};
      var chV = X.touca || X.boneFrente || X.bucket || (spec.outfit || {}).hoodUp;
      var over = (X.cartola && !pose.accessory ? 10 : 0) + (chV ? 3 : hair.style === "moicano" ? 8 : hair.style === "espetado" || hair.style === "coracao" || hair.style === "topete" ? 4 : 0);
      return function (L) {
        var res = targets(L);
        if (res && mode !== "sign") res.forEach(function (a) { if (a && typeof a === "object") a.max = 1.4; });
        return res;
      };
      function targets(L) {
        var top = L.hy - L.ry;
        if (mode === "sign") top -= over;
        switch (mode) {
          case "sign":
            var sg = pose.sign || { w: 40 }, sr = signRect(top, L.cx, sg);
            // formas de braço curto e cartola (Magnata) seguram a placa na frente da barriga
            if ((spec.body || {}).signHold === "peito" && !cinema) {
              sr.y = Math.round(L.hy + L.ry + 1 + (sg.lower || 0));
              state.sr = sr;
              return [{ to: [L.cx - L.sh - 1, sr.y + 3 + jit] }, { to: [L.cx + L.sh, sr.y + 3 + jit] }];
            }
            state.sr = sr;
            return [{ to: [sr.x + 5, sr.y + sr.h - 1 + jit] }, { to: [sr.x + sr.w - 6, sr.y + sr.h - 1 + jit] }];
          case "wave":
            return ["rest", { to: [L.hx + L.rx + 3 + w3 * 6, top + 2 + w3 * 3] }];
          case "out":
            return [{ to: [L.cx - L.sh - 8, L.topY - 3 + (o ? 2 : -2)] }, { to: [L.cx + L.sh + 8, L.topY - 3 + (o ? -2 : 2)] }];
          case "flex":
            return [{ to: [L.hx - L.rx - 3, L.hy - 1 + (o ? 1 : 0)], bend: 2 }, { to: [L.hx + L.rx + 3, L.hy - 1 + (o ? 0 : 1)], bend: 2 }];
          case "cover":
            return [{ to: [L.hx - 3, L.hy - 1] }, { to: [L.hx + 3, L.hy - 1] }];
          case "cheek":
            return [{ to: [L.hx - L.rx + 2, L.hy + 3] }, { to: [L.hx + L.rx - 2, L.hy + 3] }];
          case "cup": case "coffee": case "eat":
            return ["down", { to: [L.hx + 4, L.hy + L.ry * 0.55 + 4] }];
          case "danceL":
            return [{ to: [L.cx - L.sh - 4, top - 1] }, "down"];
          case "danceR":
            return ["down", { to: [L.cx + L.sh + 4, top - 1] }];
          /* ---- gestos de conversa ---- */
          case "talk":                                      // uma mão "explica" enquanto fala
            return q4 === 0 ? ["rest", { to: [L.cx + L.sh + 6, L.topY + 7] }] : q4 === 1 ? ["rest", { to: [L.cx + L.sh + 8, L.topY + 3] }]
                 : q4 === 2 ? [{ to: [L.cx - L.sh - 6, L.topY + 7] }, "rest"] : ["rest", "rest"];
          case "shrug":
            return [{ to: [L.cx - L.sh - 8, L.topY + 1 - o] }, { to: [L.cx + L.sh + 8, L.topY + 1 - o] }];
          case "pointL":
            return [{ to: [L.cx - L.sh - L.armL * 0.85, L.topY + 2 + o] }, "rest"];
          case "pointR":
            return ["rest", { to: [L.cx + L.sh + L.armL * 0.85, L.topY + 2 + o] }];
          case "pointUp":
            return ["rest", { to: [L.cx + L.sh + 4, top - 5 + o] }];
          case "facepalm":
            return ["rest", { to: [L.hx + 1, L.hy + 1] }];
          case "think":
            return [{ to: [L.cx + 2, L.topY + L.torsoH * 0.5] }, { to: [L.hx + L.rx * 0.4, L.hy + L.ry - 1] }];
          case "clap":
            return [{ to: [L.cx - (o ? 1 : 4), L.topY + L.torsoH * 0.3] }, { to: [L.cx + (o ? 1 : 4), L.topY + L.torsoH * 0.3] }];
          case "salute":
            return ["rest", { to: [L.hx + L.rx - 2, L.hy - L.ry * 0.4] }];
          case "hips":
            return ["hip", "hip"];
          case "belly":
            return ["belly", "belly"];
          case "hug":
            return [{ to: [L.cx + 3, L.topY + 5 + o] }, { to: [L.cx - 3, L.topY + 8 - o] }];
          case "up":
            return [{ to: [L.hx - L.rx - 5, top + o * 2] }, { to: [L.hx + L.rx + 5, top + (1 - o) * 2] }];
          case "toss":
            return ["rest", { to: [L.cx + L.sh + 5, L.topY - 4] }];
          case "catch":
            return ["rest", { to: [L.cx + L.sh + 4, L.topY + 5] }];
          case "scratch":
            return ["rest", { to: [L.hx + L.rx * 0.8 + o, L.hy - L.ry * 0.7] }];
          case "yawn":
            return ["rest", { to: [L.hx + 2, L.hy + L.ry * 0.5] }];
          case "tip":                                       // mão no chapéu / na aba
            return ["rest", { to: [L.hx + L.rx - 1, top - 1] }];
          case "watch":
            return [{ to: [L.cx - 1, L.topY + 6] }, "rest"];
          case "punchL":
            return [{ to: [L.cx - L.sh - L.armL * 0.8, L.topY + 3] }, { to: [L.cx + L.sh + 1, L.topY + 5], bend: 2 }];
          case "punchR":
            return [{ to: [L.cx - L.sh - 1, L.topY + 5], bend: 2 }, { to: [L.cx + L.sh + L.armL * 0.8, L.topY + 3] }];
          case "mash":                                      // apertando botão que nem doido
            return [{ to: [L.cx - 4 + f2, L.topY + L.torsoH * 0.55 + f2] }, { to: [L.cx + 4 - f2, L.topY + L.torsoH * 0.55 + (1 - f2)] }];
          case "count":                                     // contando moedas na mão
            return [{ to: [L.cx - 3, L.topY + L.torsoH * 0.45] }, { to: [L.cx + 2 + o, L.topY + L.torsoH * 0.45 - 2 + o] }];
          case "nose":
            return ["rest", { to: [L.hx + 1 + o, L.hy + L.ry * 0.25] }];
          case "stretch":
            return [{ to: [L.hx - L.rx - 8, top - 4] }, { to: [L.hx + L.rx + 8, top - 4] }];
          /* ---- cuidados ---- */
          case "pegaAlto":                                  // mão para o alto, esperando a comida cair
            return ["rest", { to: [L.cx + L.sh + 6, L.topY - 6] }];
          case "segura":                                    // segurando a comida na frente do peito
            return ["rest", { to: [L.cx + L.sh + 3, L.topY + 5] }];
          case "boca":                                      // leva à boca
            return ["rest", { to: [L.hx + 5, L.hy + L.ry * 0.55 + 4] }];
          case "esfregaL":                                  // esfregando a cabeça no banho
            return [{ to: [L.hx - L.rx * 0.5 + o * 2, top + 1] }, "rest"];
          case "esfregaR":
            return ["rest", { to: [L.hx + L.rx * 0.5 - o * 2, top + 1] }];
          case "popcorn":                                   // cinema: mão do balde até a boca
            return ["rest", { to: [L.hx + L.rx + 2.5, L.hy - 1] }];
        }
        return null;
      }
    }

    var GLYPHS = {
      q: ["XXX", "..X", ".XX", "...", ".X."], e: ["X", "X", "X", ".", "X"], dots: ["X.X.X"],
      anger: ["X.X", ".X.", "X.X"], note: [".XX", ".X.", "XX.", "XX."], star: [".X.", "XXX", ".X."]
    };
    function glyph(name, x, y) {
      var g = GLYPHS[name] || GLYPHS.q, ink = [29, 24, 40, 255], col = name === "anger" ? [224, 72, 72, 255] : name === "star" ? [255, 207, 63, 255] : [255, 255, 255, 255];
      for (var pass = 0; pass < 2; pass++) for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) {
        if (g[r].charAt(c) !== "X") continue;
        if (pass === 0) { put(x + c + 1, y + r + 1, ink); put(x + c - 1, y + r, ink); put(x + c + 1, y + r, ink); put(x + c, y + r - 1, ink); put(x + c, y + r + 1, ink); }
        else put(x + c, y + r, col);
      }
    }
    /* balãozinho de pensamento com um desenho dentro (ele pedindo comida, banho, bola, carinho) */
    function pensamento(p) {
      var x = Math.round(p.x), y = Math.round(p.y), ink = [29, 24, 40, 255], wh = [255, 255, 255, 255];
      var pop = p.age < 0.12 ? 1 : 0;
      for (var yy = -13 + pop; yy <= -1 - pop; yy++) for (var xx = -7 + pop; xx <= 7 - pop; xx++) {
        var ax = Math.abs(xx), ay = Math.abs(yy + 7), canto = ax + ay > 11 - pop * 2;
        if (canto) continue;
        var borda = ax === 7 - pop || yy === -13 + pop || yy === -1 - pop || ax + ay === 11 - pop * 2;
        put(x + xx, y + yy, borda ? ink : wh);
      }
      put(x - 7, y + 1, ink); put(x - 6, y + 1, wh); put(x - 7, y + 2, ink); put(x - 6, y, ink); put(x - 5, y + 1, ink); put(x - 6, y + 2, ink);
      put(x - 9, y + 4, ink);
      if (!pop && p.sprite) M.objetos.paint(put, p.sprite, x, y - 7, { cx: true, cy: true });
    }
    function particles() {
      fx.list.forEach(function (p) {
        if (p.life - p.age < 0.25 && Math.floor(p.age * 20) % 2 === 0) return;
        if (cinema && p.type === "confetti") return;      // nada de confete por cima do filme
        if (p.type === "confetti" || p.type === "shell") {
          for (var yy = 0; yy < p.h; yy++) for (var xx = 0; xx < p.w; xx++) put(p.x + xx, p.y + yy, pal[p.c]);
        } else if (p.type === "zzz") sprite("zzz", p.x, p.y, { drop: true });
        else if (p.type === "note") sprite("note", p.x, p.y, { drop: true });
        else if (p.type === "heart") sprite("heart", p.x, p.y);
        else if (p.type === "sparkle") sprite("sparkle", p.x - 1, p.y - 1);
        else if (p.type === "glyph") glyph(p.glyph, Math.round(p.x), Math.round(p.y));
        else if (p.type === "drip") { put(p.x, p.y, pal.outline); put(p.x, p.y + 1, pal.base); put(p.x, p.y + 2, pal.outline); }
        else if (p.type === "bolha") M.objetos.bolha(put, Math.round(p.x), Math.round(p.y), p.r);
        else if (p.type === "gota") { put(p.x, p.y, [216, 240, 255, 255]); put(p.x, p.y + 1, [110, 180, 240, 255]); }
        else if (p.type === "chama") {
          var fc = p.age < p.life * 0.5 ? [255, 214, 80, 255] : [240, 110, 40, 255];
          put(p.x, p.y, fc); put(p.x + 1, p.y, fc); put(p.x, p.y + 1, [240, 110, 40, 255]); put(p.x + 1, p.y - 1, [255, 240, 170, 255]);
        }
        else if (p.type === "obj") M.objetos.paint(put, p.sprite, p.x, p.y, { cx: true, cy: true });
        else if (p.type === "pensa") pensamento(p);
      });
    }

    function draw(pose, t) {
      var dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000)); lastT = t;
      fx.update(dt);
      Hm.clear();
      var state = { sr: null };
      var sy = pose.sy || 1;
      var acc = pose.accessory && M.SPRITES[pose.accessory] && cinema !== "vidro" ? pose.accessory : null;
      var esticar = sy > 1 ? Math.round((sy - 1) * 20) : 0, noAr = (pose.y || 0) < 0;
      var crouch = sy < 1 ? (1 - sy) * 45 : 0;

      /* alvos -> valores com peso, atualizados 12 vezes por segundo */
      var ps = relog.passo(t), nat = dyn.natural && !pose.snap;
      var snap = !nat || ps.salto || dyn.reset || !!cinema || t === dyn.lastT;      // mesmo instante de novo = página de galeria: encaixa
      dyn.lastT = t;
      dyn.reset = false; dyn.q = ps.q;
      var aHead = [(pose.tilt || 0) + (cinema ? 0 : (pose.headTurn || 0)), (sy < 0.92 ? 1 : 0) + (pose.nod || 0)];
      var aLean = [pose.lean || 0, pose.sway || 0];
      var aFollow = [(pose.worldX || 0) + (pose.x || 0), (pose.y || 0) - esticar + crouch];
      if (snap) { dyn.head.set(aHead); dyn.lean.set(aLean); dyn.follow.set(aFollow); dyn.drag = [0, 0]; }
      else if (ps.novo) {
        dyn.head.update(ps.dt, aHead); dyn.lean.update(ps.dt, aLean); dyn.follow.update(ps.dt, aFollow);
        if (near(dyn.head, aHead, 0.12)) dyn.head.set(aHead);
        dyn.drag = [Math.max(-2, Math.min(2, Math.round(dyn.follow.out[0] - aFollow[0]))),
                    Math.max(-2, Math.min(2, Math.round(dyn.follow.out[1] - aFollow[1])))];
      }
      if (snap || ps.novo) dyn.o = { tilt: Math.round(dyn.head.out[0]), nod: Math.round(dyn.head.out[1]),
                                     lean: Math.round(dyn.lean.out[0] * 2) / 2, sway: Math.round(dyn.lean.out[1]) };
      var armSnap = snap || pose.arms === "sign";
      var fp = {
        x: pose.x || 0,
        y: (pose.y || 0) - (noAr ? esticar : 0),
        rise: (pose.rise || 0) + (noAr ? 0 : esticar),          // esticar com o pé no chão = ficar na ponta do pé
        crouch: crouch,
        headDrop: dyn.o.nod,
        headX: dyn.o.tilt,
        lean: dyn.o.lean, sway: cinema ? 0 : dyn.o.sway,
        breath: pose.breath || 0, headBreath: pose.headBreath || 0,
        drag: cinema ? [0, 0] : dyn.drag,
        armsHook: function (arms) {
          arms.forEach(function (A, i) {
            var e = dyn.elbow[i], h = dyn.hand[i];
            var te = [A.ex - A.sx, A.ey - A.sy], th = [A.hx - A.sx, A.hy - A.sy];
            if (armSnap || e.novo) { e.set(te); h.set(th); }
            else if (ps.novo) {
              e.update(ps.dt, te); h.update(ps.dt, th);
              if (near(e, te, 0.3) && near(h, th, 0.3)) { e.set(te); h.set(th); }       // assentou: encaixa (sem ficar "rastejando")
            }
            A.ex = A.sx + e.out[0]; A.ey = A.sy + e.out[1]; A.hx = A.sx + h.out[0]; A.hy = A.sy + h.out[1];
          });
        },
        walk: pose.walk, walkDir: pose.walkDir, feet: pose.feet || null,
        look: pose.look || 0,
        noHat: !!acc,
        arms: armsFor(pose, t, state),
        armsLast: pose.arms === "sign" || pose.arms === "facepalm" || pose.arms === "think" || pose.arms === "yawn" || pose.arms === "nose",
        item: pose.arms === "cup" ? { hand: 1, type: "cup" } : pose.arms === "coffee" ? { hand: 1, type: "coffee" }
            : pose.arms === "eat" ? { hand: 1, type: "snack" } : null
      };
      fp.beforeArms = function (L) {
        if (!state.sr || cinema === "vidro") return;     // no vidro a placa vai por cima depois (mão invisível não fura a madeira)
        Hm.setTint(false); M.paintSign(put, pal, state.sr); Hm.setTint(!!cinema);
      };
      fp.bio = pose.bio || null;
      if (pose.ghost && !cinema) { fp.ghost = true; fp.noLegs = true; fp.crouch = 0; fp.rise = 0; fp.sit = false; fp.walk = null; }
      fp.bellyAdd = pose.bellyAdd || 0; fp.dirt = cinema ? 0 : (pose.dirt || 0); fp.earDrop = pose.earDrop || 0; fp.noSwing = !!pose.noSwing;
      if (pose.sit && !cinema) { fp.sit = true; fp.crouch = 0; fp.rise = 0; fp.walk = null; fp.feet = null; }
      if (pose.sink && !cinema) {                      // dentro da banheira: sem pernas, quadril abaixo da borda
        var Bs = M.humanoidBodyDefaults, sbd = spec.body || {};
        fp.y = (sbd.footH != null ? sbd.footH : Bs.footH) + (sbd.legH != null ? sbd.legH : Bs.legH) - 5 + ((pose.tub && pose.tub.dy) || 0);
        fp.noLegs = true; fp.crouch = 0; fp.rise = 0;
      }
      if (!cinema) (pose.objs || []).forEach(function (ob) { if (ob.back) M.objetos.paint(put, ob.s, ob.x, ob.y, { cx: true, cy: true, flip: ob.flip, bite: ob.bite }); });
      if (cinema) {
        // sentado: alinha o meio do tronco de cada corpo com o encosto da poltrona
        var Bd = M.humanoidBodyDefaults, sb = spec.body || {};
        var fH = sb.footH != null ? sb.footH : Bd.footH, lH = sb.legH != null ? sb.legH : Bd.legH, tH = sb.torsoH != null ? sb.torsoH : Bd.torsoH;
        var restTop = GROUND - fH - lH - tH;
        fp.y += Math.round(SEAT_TOP - (restTop + tH * 0.45));
        fp.crouch = 0; fp.rise = 0;
        fp.noFace = true;
        fp.headX = pose.look || 0;
        fp.walk = null; fp.feet = null; fp.lean = 0;
        fp.x = Math.max(-2, Math.min(2, fp.x));
        Hm.setTint(true);
      }
      var ch = {}, k;
      for (k in spec) ch[k] = spec[k];
      ch.skin = pal.hex || spec.cor; ch.ears = T.ears; ch.horns = T.horns; ch.face = faceFor(pose);
      if (pose.bio && pose.bio.afeto > 0.5 && !cinema && !spec.visual) ch.face.cheeks = true;      // bem amado: bochecha corada o tempo todo (no visual clássico)
      var L = Hm.figure(ch, t, fp);
      if (pose.hidden && !cinema) Hm.clear();           // (renascendo: ele está dentro do fogo)
      else if (pose.ghost && !cinema) { Hm.ghost(pose.ghostAlpha); M.objetos.aureola(put, Math.round(L.head.x), Math.round(L.hatTop) - 4); }
      if (pose.cinzas && !cinema) M.objetos.cinzas(put, CX + (pose.cinzas.x || 0), GROUND, t, pose.cinzas);

      var headTop = L.hatTop;
      if (acc) {
        var s = M.SPRITES[acc];
        if (acc === "bow") sprite("bow", L.head.x + L.head.rx * 0.45 - s.w / 2, L.top);
        else { sprite(acc, L.head.x - s.w / 2, L.top - s.h + 3 + Math.min(0, fp.drag[1])); headTop = Math.min(headTop, L.top - s.h + 3); }
      }
      if (cinema) {
        Hm.seat(CX, SEAT_TOP, true, cinema === "vidro");
        Hm.setTint(false);
        Hm.resolveMarks(cinema, cinemaOpacity, t);
        if (cinema === "vidro" && state.sr) M.paintSign(put, pal, state.sr);
        if (pose.arms === "popcorn") {                  // pipoquinha na mão (clara, para ler na silhueta)
          var ph = L.hands[1], pc = [255, 241, 200, 255];
          put(ph[0] - 1, ph[1] - 3, pc); put(ph[0], ph[1] - 3, pc); put(ph[0] - 1, ph[1] - 2, pc); put(ph[0], ph[1] - 2, pc);
        }
      }
      if (!cinema) {                                   // cenas de cuidado: banheira, espuma, comida, bola, mão do chat, medidores
        var tubo = pose.tub || pose.tubAt;
        if (tubo) M.objetos.banheira(put, CX + (pose.x || 0) + (tubo.x || 0), GROUND, t, tubo);
        if (pose.foam > 0) {                           // espuma na cabeça
          var nb = Math.round(pose.foam * 5), fxs = [[-0.55, 1, 2], [0.1, -2, 3], [0.6, 0, 2], [-0.15, -4, 2], [0.4, -4, 1]];
          for (var bi = 0; bi < nb; bi++) M.objetos.bolha(put, Math.round(L.head.x + L.head.rx * fxs[bi][0]), Math.round(L.top + fxs[bi][1]), fxs[bi][2]);
        }
        (pose.objs || []).forEach(function (ob) {
          if (ob.back) return;
          var ax = 0, ay = 0;
          if (ob.at === "hand0" || ob.at === "hand1") { var hh = L.hands[ob.at === "hand0" ? 0 : 1]; ax = hh[0]; ay = hh[1]; }
          else if (ob.at === "head") {                 // em cima da cabeça: o balão de fala sobe para não cobrir
            ax = L.head.x; ay = L.top;
            var sp = M.objetos.sprites[ob.s]; if (sp) headTop = Math.min(headTop, ay + (ob.y || 0) - sp.h / 2 - 1);
          }
          else if (ob.at === "mouth") { ax = L.head.x; ay = L.mouthY; }
          M.objetos.paint(put, ob.s, ax + (ob.x || 0), ay + (ob.y || 0), { cx: true, cy: true, flip: ob.flip, bite: ob.bite });
        });
        if (pose.hud && pose.hud.brasa != null) {      // morto: uma barra só, a da brasa
          var hx0 = 2, hy0 = GROUND - 30;
          for (var by = 0; by < 12; by++) for (var bx = 0; bx < 34; bx++) if (!((bx === 0 || bx === 33) && (by === 0 || by === 11)))
            put(hx0 + bx, hy0 + by, (bx === 0 || by === 0 || bx === 33 || by === 11) ? [29, 24, 40, 255] : [20, 14, 32, 205]);
          M.objetos.paint(put, "icoBrasa", hx0 + 2, hy0 + 2);
          M.objetos.barra(put, hx0 + 12, hy0 + 4, 19, Math.max(4, Math.min(100, pose.hud.brasa * 100)));
        }
        else if (pose.hud) M.objetos.painel(put, 2, pose.hud.so ? GROUND - 30 : GROUND - 52, pose.hud.v, pose.hud);
      }
      if (pose.prop && !cinema) {                      // moeda girando no ar / dado rolando
        var hd = L.hands[1], px = Math.round(hd[0] + (pose.prop.x || 0)), py = Math.round(hd[1] - 3 - (pose.prop.y || 0));
        if (pose.prop.type === "coin") {
          var thin = Math.floor(t / 70) % 3 === 0, G = [255, 207, 63, 255], Gd = [176, 122, 28, 255];
          if (thin) { put(px, py - 1, Gd); put(px, py, G); put(px, py + 1, Gd); }
          else { for (var cyy = -1; cyy <= 1; cyy++) for (var cxx = -1; cxx <= 1; cxx++) put(px + cxx, py + cyy, (cxx && cyy) ? Gd : G); put(px, py, [255, 241, 170, 255]); }
        } else if (pose.prop.type === "dice") {
          var Wt = [245, 243, 250, 255], Dk = [40, 34, 56, 255];
          for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) put(px + dx, py + dy, (Math.abs(dx) === 2 || Math.abs(dy) === 2) ? Dk : Wt);
          var face = Math.floor(t / 110) % 3;
          put(px, py, Dk); if (face > 0) { put(px - 1, py - 1, Dk); put(px + 1, py + 1, Dk); } if (face > 1) { put(px + 1, py - 1, Dk); put(px - 1, py + 1, Dk); }
        }
      }
      if (pose.sweat && !cinema) {
        var slide = Math.floor((t % 1400) / 350);
        sprite("sweat", L.head.x + L.head.rx * 0.75, L.head.y - L.head.ry * 0.35 + slide);
      }
      if (pose.stars) for (var i = 0; i < 3; i++) {
        var ang = t * 0.009 + i * 2.094;
        sprite("sparkle", L.head.x + Math.cos(ang) * (L.head.rx + 5) - 1, L.top - 2 + Math.sin(ang) * 3 - 1);
      }
      if (pose.flash && !cinema) Hm.whiteout();
      particles();
      Hm.flush();
      return { cx: L.cx, top: L.top, eyeY: L.eyeY, mouthY: L.mouthY, bottom: GROUND, a: L.halfW, sign: state.sr, hands: L.hands, head: L.head,
               headTop: state.sr ? state.sr.y : headTop };
    }

    return {
      W: W, H: H, fx: fx,
      setPalette: function (p) { pal = p; egg.setPalette(p); },
      setTraits: function (t) { T = t; },
      setCinema: function (style, opacity) { cinema = style || null; if (opacity != null) cinemaOpacity = opacity; },
      cinema: function () { return cinema; },
      setForm: function (face, s) { if (s && s.body) { specBase = s; spec = M.aplicarVisual(s, look); dyn.reset = true; } },
      /* visual (estilo de roupa/cabelo/atitude) por cima da personalidade: "classico", "street", "skate", "rock"... */
      setLook: function (nome) { look = M.humanoidLooks[nome] ? nome : "classico"; spec = M.aplicarVisual(specBase, look); dyn.reset = true; },
      look: function () { return look; },
      /* movimento natural ligado/desligado (desligado = como era antes: troca de pose seca; serve para comparar) */
      setNatural: function (on) { dyn.natural = !!on; dyn.reset = true; },
      traits: function () { return T; },
      draw: draw,
      drawEgg: function (st, t) { lastT = t; return egg.drawEgg(st, t); }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
