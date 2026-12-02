/* ==================================================================
   stage/cenas-cuidado.js — AS CENAS DOS CUIDADOS
   O chat cuida, ele reage: come (a comida cai do céu, ele pega, morde
   e reage ao gosto), toma banho (banheira, espuma, patinho, sacudida),
   brinca (bola ou pega-pega com a mão do chat), ganha cafuné, é ninado.
   E, quando falta alguma coisa, pede sem falar (pensa em comida, coça,
   suspira, olha carente para a tela).

   Cada cena dura de 3 a 6 s: quem digitou o comando precisa ver o
   resultado mesmo com o atraso da live (docs/PESQUISA.md).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var Q = 1000 / 12;                                       // um quadro de animação
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function alt(t, ms) { return Math.floor(t / ms) % 2; }  // 0/1 alternando

  /* cx: { base(), pulo(q,tt,T,h), fx, sfx(nome), say(texto), side(), form(), edges(), layout(), glyph(g) } */
  M.cenasCuidado = function (cx) {
    var fx = cx.fx, sfx = cx.sfx, SC = cx.scale || 4;
    function L() { return cx.layout() || { head: { x: 56, y: 60, rx: 10, ry: 10 }, top: 50, cx: 56, hands: [[44, 86], [68, 86]], mouthY: 64 }; }
    function boca() { var l = L(); return [l.head.x + 2, l.mouthY != null ? l.mouthY : l.head.y + 4]; }
    function topo() { var l = L(); return [l.head.x, l.top]; }
    var COMIDAS = ["maca", "banana", "pizza", "hamburguer", "sushi", "pipoca", "brigadeiro", "sorvete"];
    var NEED = { alimentar: "barriga", banho: "limpeza", brincar: "diversao", carinho: "carinho", ninar: "carinho" };

    /* barrinha no fim da cena: o medidor enchendo de "antes" até "depois" */
    function barra(q, t, D, d, need) {
      var t0 = D - 1750;
      if (!d.depois || !d.antes || t < t0 || t > D - 150) return;
      q.hud = { v: d.depois, so: need, de: d.antes[need], k: clamp((t - t0 - 250) / 650, 0, 1) };
    }
    function barraSom(cues, D, d, need) {
      if (d.depois && d.antes && d.depois[need] > d.antes[need]) cues.push({ at: D - 1500, fn: function () { sfx("sobe"); } });
    }

    /* ============ COMER ============ */
    function comer(p) {
      var d = p.data, D = p.duration, item = d.item || "maca", bebida = item === "agua" || item === "cafe";
      var tCai = 700, mord = bebida ? [1100, 1850] : [1100, 1800, 2500], tFim = bebida ? 2650 : 3200;
      var gosto = d.gosto, jeito = item === "pimenta" && gosto !== "ama" ? "pimenta" : item === "cafe" ? "cafe" : item === "agua" ? "agua" : gosto || "normal";
      var cues = [
        { at: 0, fn: function () { sfx("cai"); } },
        { at: tCai, fn: function () { sfx("pega"); } },
        { at: tCai + 120, fn: function () { cx.say(d.say); } }
      ];
      mord.forEach(function (at) {
        cues.push({ at: at + 130, fn: function () {
          sfx(bebida ? "gole" : "nhac");
          if (!bebida) { var b = boca(); fx.spawn("shell", 3, b[0] + 3, b[1], { spread: 5, power: 28 }); }
        } });
      });
      // mais gente alimentando = chuva de comida (ele pega uma; o resto quica no chão)
      for (var i = 1; i < Math.min(6, d.n || 1); i++) (function (i) {
        cues.push({ at: 140 * i, fn: function () {
          fx.spawn("obj", 1, 56 + (i % 2 ? -1 : 1) * (15 + i * 5), -6 - i * 4, { sprite: COMIDAS[(i * 3 + item.length) % COMIDAS.length], vy: 40, g: 300, floor: 96, life: 2.1, vx: (i % 2 ? -6 : 6) });
        } });
      })(i);
      cues.push({ at: tFim + 80, fn: function () {
        var tp = topo();
        if (jeito === "ama") { sfx("coracao"); fx.spawn("heart", 6, tp[0], tp[1] + 8, { spread: 26 }); }
        else if (jeito === "odeia") { sfx("ui"); cx.glyph("anger"); }
        else if (jeito === "pimenta") { sfx("ardido"); cx.glyph("e"); }
        else if (jeito === "cafe") { sfx("sobe"); fx.spawn("sparkle", 4, tp[0], tp[1] + 10, { spread: 30 }); }
        else if (jeito === "agua") { sfx("bolha"); fx.spawn("sparkle", 3, tp[0], tp[1] + 10, { spread: 26 }); }
        else fx.spawn("sparkle", 2, tp[0], tp[1] + 10, { spread: 22 });
      } });
      if (jeito === "pimenta") for (var f = 0; f < 9; f++) (function (f) {
        cues.push({ at: tFim + 150 + f * 110, fn: function () { var b = boca(); fx.spawn("chama", 2, b[0] + 2, b[1] + 1, { dir: f % 2 ? 1 : -1 }); } });
      })(f);
      barraSom(cues, D, d, "barriga");
      return {
        cues: cues,
        pose: function (t) {
          var q = cx.base(); q.sweat = false;
          if (t < tCai) {                                   // olha para cima e estica a mão: a comida vem caindo
            var k = t / tCai;
            q.arms = "pegaAlto"; q.nod = -1; q.eyes = "wide"; q.mouth = "o"; q.brows = "ergue";
            q.objs = [{ s: item, at: "hand1", y: -5 - Math.round((1 - k * k) * 52) }];
          } else if (t < tFim) {                            // morde, mastiga, morde...
            var n = 0, naBoca = false;
            mord.forEach(function (at) { if (t >= at + 130) n++; if (t >= at && t < at + 300) naBoca = true; });
            q.noTalk = true; q.cheeks = true;
            if (bebida) {
              q.arms = item === "cafe" ? "coffee" : "cup"; q.nod = naBoca ? -1 : 0; q.eyes = naBoca ? "closed" : "happy"; q.mouth = "flat";
            } else {
              q.arms = naBoca ? "boca" : "segura";
              q.eyes = jeito === "odeia" ? "closed" : "happy"; if (jeito === "odeia") q.brows = "bravo";
              q.mouth = naBoca ? "big" : (alt(t, 2 * Q) ? "flat" : "talk2");          // mastigando
              if (!naBoca && t > mord[0]) q.rise = alt(t, 2 * Q);                      // a cabeça acompanha a mastigada
              if (n < mord.length) q.objs = [{ s: item, at: "hand1", y: -4, x: 1, bite: n }];
            }
          } else if (t < D - 350) {                         // reação ao gosto
            var tr = t - tFim;
            if (jeito === "ama") { q.arms = "cheek"; q.eyes = "happy"; q.cheeks = true; q.mouth = "cat"; if (!cx.pulo(q, tr - 80, 420, 5)) cx.pulo(q, tr - 560, 400, 4); }
            else if (jeito === "odeia") { q.mouth = "tongue"; q.eyes = "closed"; q.brows = "bravo"; q.arms = tr < 900 ? "hug" : "down"; q.x = tr < 800 ? (alt(t, Q) ? 1 : -1) : 0; }
            else if (jeito === "pimenta") {
              q.eyes = "wide"; q.mouth = "big"; q.cheeks = true; q.sweat = true; q.noTalk = true;
              if (tr < 1150) { q.arms = "out"; q.x = Math.round(Math.sin(tr / 130) * 6); q.walk = tr / 45; q.walkDir = Math.cos(tr / 130) > 0 ? 1 : -1; q.noSwing = true; q.armJitter = alt(t, Q) + 1; }
              else { q.arms = "cup"; q.nod = -1; q.eyes = "closed"; q.mouth = "flat"; }      // água!
            }
            else if (jeito === "cafe") { q.eyes = "wide"; q.mouth = "grin"; q.arms = "flex"; q.x = tr < 1100 ? (alt(t, Q) ? 1 : 0) : 0; q.brows = "ergue"; }
            else if (jeito === "agua") { q.eyes = "happy"; q.mouth = "open"; q.nod = tr < 500 ? -1 : 0; }
            else { q.arms = "belly"; q.eyes = "happy"; q.mouth = "cat"; q.cheeks = true; q.armJitter = alt(t, 2 * Q) + 1; }
          } else { q.eyes = "happy"; }
          barra(q, t, D, d, "barriga");
          return q;
        }
      };
    }

    /* ============ BANHO ============ */
    function banho(p) {
      var d = p.data, D = p.duration, forma = cx.form();
      var birra = forma === "nojento" || forma === "ranzinza";       // esses tomam banho de cara fechada
      var tCai = 420, tEnx = 3500, tSai = 4250, tSac = 4350, tFimSac = 5050;
      var cues = [
        { at: 0, fn: function () { sfx("cai"); } },
        { at: tCai, fn: function () { sfx("splash"); fx.spawn("gota", 12, 56, 90, { power: 110, life: 0.8 }); } },
        { at: tCai + 250, fn: function () { cx.say(d.say); } },
        { at: tEnx, fn: function () { sfx("chuveiro"); } },
        { at: tSai, fn: function () { fx.spawn("sparkle", 5, 56, 92, { spread: 40 }); sfx("bolha"); } },
        { at: tSac, fn: function () { sfx("sacode"); } },
        { at: tFimSac + 60, fn: function () { sfx("tada"); fx.spawn("sparkle", 6, 56, 70, { spread: 44 }); if (d.depois) cx.say(d.depois_fala || ""); } }
      ];
      for (var i = 0; i < 9; i++) (function (i) {
        cues.push({ at: tCai + 300 + i * 330, fn: function () {
          if (!birra || i % 3 === 0) sfx("esfrega");
          fx.spawn("bolha", 2, 56 + (Math.random() - 0.5) * 34, 84 - Math.random() * 20);
          if (!birra && i % 3 === 1) { sfx("nota" + (i % 4)); fx.spawn("note", 1, 44 + Math.random() * 24, 50); }      // canta no banho
        } });
      })(i);
      for (var g = 0; g < 8; g++) (function (g) {
        cues.push({ at: tEnx + g * 85, fn: function () { fx.spawn("gota", 5, 56, 22, { spread: 30, vy: 90, g: 120, life: 0.55 }); } });
      })(g);
      for (var s = 0; s < 7; s++) (function (s) {
        cues.push({ at: tSac + s * 90, fn: function () { fx.spawn("gota", 5, 56, 72, { spread: 16, power: 150, life: 0.5 }); } });
      })(s);
      barraSom(cues, D, d, "limpeza");
      return {
        cues: cues, brilho: true,
        pose: function (t) {
          var q = cx.base(); q.sweat = false; q.dirt = 0;
          if (t < tCai) {                                    // a banheira vem do céu; ele só tem tempo de olhar para cima
            var k = t / tCai;
            q.eyes = "wide"; q.mouth = "o"; q.nod = -1; q.brows = "ergue";
            q.tub = { dy: -Math.round((1 - k * k) * 100), foam: 1 };
            var l0 = d.antes ? d.antes.limpeza : 100; q.dirt = l0 < 10 ? 3 : l0 < 25 ? 2 : l0 < 50 ? 1 : 0;
          } else if (t < tSai) {                             // dentro da banheira
            var tb = t - tCai, enx = t >= tEnx;
            q.sink = true; q.tub = { dy: tb < 90 ? 2 : 0, foam: 1 };
            q.foam = enx ? clamp(1 - (t - tEnx) / 520, 0, 1) : clamp(tb / 500, 0, 1);
            q.objs = [{ s: "pato", x: 56 + 13 * cx.side(), y: 104 - 18 + alt(t, 420), flip: cx.side() < 0 }];
            if (enx) { q.eyes = "closed"; q.mouth = birra ? "flat" : "smile"; q.nod = 1; q.arms = "down"; }
            else if (birra) { q.arms = "hug"; q.eyes = "angry"; q.brows = "bravo"; q.mouth = "flat"; q.look = alt(t, 900) ? -cx.side() : 0; }
            else { q.arms = alt(t, 330) ? "esfregaL" : "esfregaR"; q.eyes = "happy"; q.cheeks = true; q.mouth = alt(t, 660) ? "open" : "cat"; q.tilt = alt(t, 330) ? 1 : -1; }
          } else if (t < tFimSac) {                          // sacode que nem cachorro
            if (t >= tSac) { q.x = alt(t, Q) ? 2 : -2; q.eyes = "closed"; q.mouth = "wavy"; q.arms = "out"; q.armJitter = alt(t, Q) + 1; }
            else { q.eyes = "open"; q.mouth = "o"; }
          } else if (t < D - 300) {                          // limpinho
            q.arms = birra ? "hips" : "up"; q.eyes = birra ? "open" : "happy"; q.mouth = birra ? "flat" : "open"; q.cheeks = true;
            if (!birra) cx.pulo(q, t - tFimSac, 420, 5);
            if (alt(t, 500)) q.stars = false;
          }
          barra(q, t, D, d, "limpeza");
          return q;
        }
      };
    }

    /* ============ BRINCAR: BOLA ============ */
    function bola(p) {
      var d = p.data, D = p.duration, sd = cx.side(), forma = cx.form();
      var X0 = sd < 0 ? -10 : 122;                                     // a bola vem do lado da tela
      var azar = (forma === "zoeiro" || forma === "alto" || forma === "ranzinza") ? 0.6 : 0.3;
      var bonk = Math.random() < azar;
      // três jogadas: cabeceia, chuta, e a última ele agarra (ou leva na cara)
      var J = [{ t0: 150, tHit: 850, tOut: 1550, tipo: "cabeca" }, { t0: 1700, tHit: 2400, tOut: 3050, tipo: "chute" }, { t0: 3200, tHit: 3900, tOut: D, tipo: bonk ? "cara" : "agarra" }];
      var cues = [
        { at: 100, fn: function () { cx.say(d.say); } },
        { at: J[0].tHit, fn: function () { sfx("cabecada"); } },
        { at: J[1].t0 + 380, fn: function () { sfx("quique"); } },
        { at: J[1].tHit, fn: function () { sfx("quique"); fx.spawn("sparkle", 2, 56 + sd * 6, 98, { spread: 6 }); } },
        { at: J[2].tHit, fn: function () {
          if (bonk) { sfx("bonk"); cx.glyph("e"); } else { sfx("pega"); }
        } },
        { at: J[2].tHit + 350, fn: function () { if (!bonk) { sfx("tada"); fx.spawn("confetti", 10, 56, 44, { spread: 30, power: 70 }); } if (d.depois_fala) cx.say(d.depois_fala); } }
      ];
      barraSom(cues, D, d, "diversao");
      function arco(k, a, b, h) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * h]; }
      return {
        cues: cues,
        pose: function (t) {
          var q = cx.base(), l = L(), cab = [l.head.x + sd * 2, l.top - 3], pe = [l.cx + sd * 7, 99], ball = null;
          q.sweat = false; q.look = sd; q.eyes = "open"; q.mouth = "open";
          var j = t < J[1].t0 ? J[0] : t < J[2].t0 ? J[1] : J[2], k;
          if (j.tipo === "cabeca") {
            if (t < j.t0) ball = null;
            else if (t < j.tHit) { k = (t - j.t0) / (j.tHit - j.t0); ball = arco(k, [X0, 60], cab, 26); q.nod = -1; cx.pulo(q, t - (j.tHit - 330), 420, 4); }
            else { k = (t - j.tHit) / (j.tOut - j.tHit); ball = arco(k, cab, [X0, 40], 30); cx.pulo(q, t - (j.tHit - 330), 420, 4); q.eyes = "happy"; if (t - j.tHit < 170) q.nod = 1; }
          } else if (j.tipo === "chute") {
            if (t < j.tHit) {                                  // vem quicando no chão
              k = (t - j.t0) / (j.tHit - j.t0);
              var meio = [(X0 + pe[0]) / 2, 100];
              ball = k < 0.55 ? arco(k / 0.55, [X0, 50], meio, 10) : arco((k - 0.55) / 0.45, meio, pe, 12);
              q.nod = 1; if (j.tHit - t < 200) { q.lean = -sd * 1.5; q.feet = sd < 0 ? [2.5, 0] : [0, 2.5]; }
            } else {
              k = (t - j.tHit) / (j.tOut - j.tHit); ball = arco(k, pe, [X0, 30], 34);
              if (t - j.tHit < 260) { q.feet = sd < 0 ? [3.5, 0] : [0, 3.5]; q.lean = sd * 1.5; q.arms = "out"; }
              q.eyes = "happy";
            }
          } else {
            var maos = [l.head.x, l.top - 6];
            if (t < j.tHit) {
              k = (t - j.t0) / (j.tHit - j.t0); ball = arco(k, [X0, 56], bonk ? [l.head.x + sd * 4, l.head.y] : maos, 30);
              q.arms = bonk ? (k > 0.7 ? "up" : "down") : "up"; q.nod = -1; q.eyes = "wide"; q.mouth = "o";
            } else if (bonk) {                                 // levou na cara: tonto, a bola sai rolando
              var tb = t - j.tHit; k = clamp(tb / 900, 0, 1);
              ball = [l.head.x + sd * 4 - sd * k * 46, Math.min(100, l.head.y + k * k * 60 - Math.sin(Math.min(1, k * 2) * Math.PI) * 10)];
              q.eyes = tb < 1300 ? "dizzy" : "open"; q.mouth = "wavy"; q.stars = tb < 1300; q.x = tb < 250 ? -sd * 2 : 0; q.lean = tb < 400 ? -sd * 2 : 0;
              if (tb > 1300) { q.eyes = "happy"; q.mouth = "open"; q.arms = "scratch"; }
            } else {                                           // agarrou! levanta a bola
              ball = [0, 0]; q.arms = "up"; q.eyes = "happy"; q.mouth = "open"; q.cheeks = true;
              q.objs = [{ s: "bola", at: "head", y: -6 }];
              cx.pulo(q, t - j.tHit - 300, 440, 5); cx.pulo(q, t - j.tHit - 820, 420, 4);
              ball = null;
            }
          }
          if (ball) q.objs = [{ s: "bola", x: Math.round(ball[0]), y: Math.round(ball[1]) }];
          barra(q, t, D, d, "diversao");
          return q;
        }
      };
    }

    /* ============ BRINCAR: PEGA-PEGA (a mão do chat corre atrás dele) ============ */
    function pega(p) {
      var d = p.data, D = p.duration, E = cx.edges();
      var dir = Math.abs(E.right) >= Math.abs(E.left) ? 1 : -1;
      var alvo = clamp(dir > 0 ? E.right : E.left, -440, 440) * 0.8;
      var pegou = Math.random() < 0.45;
      var T1 = 500, T2 = 1900, T3 = 2300, T4 = 3700, T5 = 4300;      // prepara · corre · vira · volta · fim
      var cues = [
        { at: 80, fn: function () { cx.say(d.say); sfx("ui"); } },
        { at: T2, fn: function () { sfx("varre"); } },
        { at: T4, fn: function () { if (pegou) { sfx("pega"); cx.glyph("e"); } else { sfx("sobe"); } } },
        { at: T4 + 300, fn: function () { sfx("riso"); if (d.depois_fala) cx.say(d.depois_fala); } }
      ];
      for (var i = 0; i < 16; i++) (function (i) { cues.push({ at: T1 + i * 200, fn: function () { if (T1 + i * 200 < T4 && (T1 + i * 200 < T2 || T1 + i * 200 > T3)) sfx("passo"); } }); })(i);
      barraSom(cues, D, d, "diversao");
      return {
        cues: cues,
        pose: function (t) {
          var q = cx.base(), mao; q.sweat = false;
          if (t < T1) {                                        // a mão aparece; ele se assusta e prepara a largada
            q.look = -dir; q.eyes = "wide"; q.mouth = "o"; q.lean = dir * 2; q.sy = t > 250 ? 0.93 : 1;
            mao = [56 - dir * (60 - 22 * (t / T1)), 78];
          } else if (t < T2) {                                 // corre!
            var k = (t - T1) / (T2 - T1), e = k * k * (3 - 2 * k);
            q.screenX = alvo * e; q.walk = (t - T1) / 38; q.walkDir = dir; q.lean = dir * 2.5; q.look = alt(t, 500) ? -dir : dir;
            q.eyes = "happy"; q.mouth = "open"; q.y = alt(t, 120) ? -1 : 0; q.andando = true;
            mao = [56 - dir * (38 - 10 * Math.sin(k * 6)), 78 + alt(t, 2 * Q)];
          } else if (t < T3) {                                 // freia e dribla: a mão passa direto
            var k2 = (t - T2) / (T3 - T2);
            q.screenX = alvo; q.lean = -dir * 2; q.eyes = "smug"; q.mouth = "grin"; q.look = dir; q.sy = 0.93;
            mao = [56 - dir * 38 + dir * 90 * k2, 78];
          } else if (t < T4) {                                 // volta correndo, a mão atrás
            var k3 = (t - T3) / (T4 - T3), e3 = k3 * k3 * (3 - 2 * k3);
            q.screenX = alvo * (1 - e3); q.walk = (t - T3) / 38; q.walkDir = -dir; q.lean = -dir * 2.5; q.look = alt(t, 450) ? dir : -dir;
            q.eyes = "happy"; q.mouth = "open"; q.y = alt(t, 120) ? -1 : 0; q.andando = true;
            mao = [56 + dir * (52 - (pegou ? 40 : 12) * e3), 78 + alt(t, 2 * Q)];
          } else {                                             // pegou (ou escapou)
            var tf = t - T4;
            if (pegou) {
              q.eyes = tf < 350 ? "wide" : "happy"; q.mouth = tf < 350 ? "o" : "open"; q.cheeks = true; q.arms = tf > 350 ? "belly" : "out";
              if (tf > 350) { q.x = alt(t, Q) ? 1 : -1; }      // rindo
              mao = [56 + dir * 12, 80 - (tf > 500 ? Math.round((tf - 500) / 14) : 0)];
            } else {
              cx.pulo(q, tf, 460, 8); q.eyes = "smug"; q.mouth = tf > 460 ? "tongue" : "grin"; q.arms = tf > 460 ? "hips" : "up"; q.look = dir;
              mao = [56 + dir * 40 - dir * clamp(tf / 460, 0, 1) * 70, 86 - (tf > 700 ? Math.round((tf - 700) / 12) : 0)];
            }
          }
          if (mao) q.objs = [{ s: "mao", x: Math.round(mao[0]), y: Math.round(mao[1]), flip: (t >= T2 && t < T4 ? -dir : dir) < 0 }];
          barra(q, t, D, d, "diversao");
          return q;
        }
      };
    }

    /* ============ CARINHO: a mão do chat faz cafuné ============ */
    function carinho(p) {
      var d = p.data, D = p.duration, forma = cx.form(), n = Math.min(3, d.n || 1);
      var durao = forma === "ranzinza" || forma === "baixinho";       // finge que não gosta
      var tDesce = 420, tSobe = D - 750;
      var cues = [{ at: tDesce + 100, fn: function () { cx.say(d.say); } }];
      for (var i = 0; i < 6; i++) (function (i) {
        var at = tDesce + 150 + i * 400;
        if (at < tSobe) cues.push({ at: at, fn: function () {
          sfx("cafune"); var tp = topo();
          if (!durao || i >= 3) fx.spawn("heart", forma === "carinhoso" ? 2 : 1, tp[0] + (Math.random() - 0.5) * 20, tp[1] + 4, { spread: 10 });
          if (forma === "nojento" && i % 2) fx.spawn("drip", 1, tp[0] + 3, tp[1] + 2);
        } });
      })(i);
      cues.push({ at: tSobe + 100, fn: function () { sfx("coracao"); } });
      barraSom(cues, D, d, "carinho");
      return {
        cues: cues,
        pose: function (t) {
          var q = cx.base(), l = L(), objs = []; q.sweat = false;
          var kIn = clamp(t / tDesce, 0, 1), kOut = clamp((t - tSobe) / 500, 0, 1);
          var alto = Math.round((1 - kIn * (2 - kIn)) * 46 + kOut * kOut * 46);
          var vai = Math.sin((t - tDesce) / 400 * Math.PI);                 // -1..1: a mão vai e volta no cabelo
          var ativo = t >= tDesce && t < tSobe;
          objs.push({ s: "maoAberta", at: "head", x: ativo ? Math.round(vai * 4) : 0, y: -3 - alto + (ativo && Math.abs(vai) < 0.4 ? 1 : 0) });
          if (n >= 2) objs.push({ s: "mao", x: Math.round(l.head.x + l.head.rx + 6 + (ativo ? Math.cos((t - tDesce) / 330 * Math.PI) * 2 : 0) + (1 - kIn + kOut) * 40), y: Math.round(l.head.y + 3), flip: true });
          if (n >= 3) objs.push({ s: "mao", x: Math.round(l.head.x - l.head.rx - 7 - (1 - kIn + kOut) * 40), y: Math.round(l.head.y + 5 + (ativo ? alt(t, 330) : 0)) });
          q.objs = objs;
          if (!ativo && t < tDesce) { q.nod = -1; q.eyes = "wide"; q.brows = "ergue"; q.mouth = "o"; }
          else if (ativo) {
            var meio = (t - tDesce) / (tSobe - tDesce);
            q.cheeks = true; q.nod = Math.abs(vai) < 0.5 ? 1 : 0; q.tilt = vai > 0.4 ? 1 : vai < -0.4 ? -1 : 0; q.earDrop = 1;
            if (durao && meio < 0.5) { q.arms = "hug"; q.eyes = "closed"; q.brows = "bravo"; q.mouth = "flat"; }
            else if (durao) { q.arms = "down"; q.eyes = "happy"; q.mouth = "smile"; }
            else { q.eyes = "happy"; q.mouth = "cat"; q.arms = forma === "carinhoso" ? "cheek" : "down"; if (forma === "carinhoso") q.sy = 0.95; }
          } else {
            q.eyes = "happy"; q.cheeks = true; q.mouth = durao ? "flat" : "open"; q.look = 0;
            if (forma === "carinhoso") cx.pulo(q, t - tSobe - 100, 420, 5);
            else if (!durao) q.arms = t - tSobe < 600 ? "wave" : "down";
          }
          barra(q, t, D, d, "carinho");
          return q;
        }
      };
    }

    /* ============ NINAR ============ */
    function ninar(p) {
      var d = p.data, D = p.duration;
      var cues = [
        { at: 60, fn: function () { sfx("ninar"); } },
        { at: 250, fn: function () { cx.say(d.say); } },
        { at: 1300, fn: function () { sfx("bocejo"); } }
      ];
      for (var i = 0; i < 6; i++) (function (i) { cues.push({ at: 100 + i * 340, fn: function () { fx.spawn("note", 1, 36 + (i % 3) * 20, 46 + (i % 2) * 6); } }); })(i);
      return {
        cues: cues,
        pose: function (t) {
          var q = cx.base(); q.sweat = false; q.noBlink = true;
          var k = clamp(t / D, 0, 1);
          q.sway = Math.sin(t / 700 * Math.PI) > 0.3 ? 1 : Math.sin(t / 700 * Math.PI) < -0.3 ? -1 : 0;      // embalando
          if (t > 1300 && t < 2500) { q.arms = "yawn"; q.eyes = "closed"; q.mouth = "big"; q.noTalk = true; }
          else if (k < 0.75) { q.lid = 1; q.mouth = "flat"; q.nod = t > 900 ? 1 : 0; }
          else { q.eyes = "sleep"; q.mouth = "o"; q.nod = 1; q.sit = true; q.sway = 0; q.dormindo = true; }
          return q;
        }
      };
    }

    /* ============ PAINEL (!cuidar) ============ */
    function painel(p) {
      var d = p.data, D = p.duration;
      return {
        cues: [{ at: 150, fn: function () { cx.say(d.say); sfx("placa"); } }],
        pose: function (t) {
          var q = cx.base();
          if (t > 120 && t < D - 250) { q.hud = d.morto ? { brasa: (d.brasa || 0) / (d.total || 100) } : d.so ? { v: d.valores || {}, so: d.so, de: d.de, k: clamp((t - 450) / 700, 0, 1) } : { v: d.valores || {} }; q.arms = "pointL"; q.look = -1; q.brows = "ergue"; if (d.mimo && t > 900) { q.mouth = "big"; q.brows = null; } }
          return q;
        }
      };
    }

    /* ============ RECUSAS ============ */
    function recusa(p) {
      var d = p.data, D = p.duration, r = d.recusa, sd = cx.side();
      var cues = [{ at: 150, fn: function () { cx.say(d.say); } }];
      if (r === "morto") cues.push({ at: 250, fn: function () { sfx("hmm"); } });
      if (r === "limpo") cues.push({ at: 300, fn: function () { sfx("tada"); fx.spawn("sparkle", 5, 56, 70, { spread: 40 }); } });
      if (r === "cheio" && d.acao === "alimentar") {
        cues.push({ at: 0, fn: function () { sfx("cai"); } });
        cues.push({ at: 520, fn: function () { sfx("quique"); var l = L(); fx.spawn("obj", 1, l.cx + 6, l.head.y + l.head.ry + 8, { sprite: d.item || "maca", vy: -70, vx: 34 * (sd > 0 ? -1 : 1), g: 300, floor: 96, life: 1.5 }); } });
        if (d.empanturrou) cues.push({ at: 1200, fn: function () { sfx("arroto"); fx.spawn("drip", 3, 60, 66, { spread: 8 }); } });
      }
      if (r === "foge") { cues.push({ at: 0, fn: function () { sfx("cai"); } }); cues.push({ at: 420, fn: function () { sfx("splash"); sfx("susto"); cx.glyph("e"); } }); }
      if (r === "semSono") cues.push({ at: 500, fn: function () { sfx("sobe"); } });
      if (r === "cansado") cues.push({ at: 300, fn: function () { sfx("bocejo"); } });
      var E = r === "foge" ? cx.edges() : null, dirF = E && Math.abs(E.right) >= Math.abs(E.left) ? 1 : -1;
      var alvo = E ? clamp(dirF > 0 ? E.right : E.left, -360, 360) * 0.7 : 0;
      return {
        cues: cues,
        pose: function (t) {
          var q = cx.base();
          if (r === "cheio" && d.acao === "alimentar") {
            q.bellyAdd = d.empanturrou ? 4 : 2; q.arms = "belly";
            if (t < 520) { q.objs = [{ s: d.item || "maca", x: L().cx + 6, y: Math.round(L().head.y + L().head.ry + 6 - (1 - (t / 520) * (t / 520)) * 80) }]; q.nod = -1; q.eyes = "wide"; q.mouth = "flat"; }
            else if (d.empanturrou) { q.eyes = t < 1700 ? "dizzy" : "tired"; q.mouth = t > 1200 && t < 1600 ? "big" : "wavy"; q.sit = t > 700; q.noTalk = t > 1200 && t < 1600; }       // cai sentado
            else { q.eyes = "closed"; q.mouth = "wavy"; q.tilt = t < 1500 ? (alt(t, 2 * Q) ? 1 : -1) : 0; }       // faz que não com a cabeça
          } else if (r === "limpo") { q.arms = "hips"; q.eyes = "smug"; q.mouth = "smirk"; q.brows = "ergue"; q.lean = 1; }
          else if (r === "foge") {                              // Nojento: a banheira cai e ele some correndo
            var k = clamp((t - 420) / 900, 0, 1), volta = clamp((t - (D - 900)) / 800, 0, 1), e = k * k * (3 - 2 * k) * (1 - volta * volta * (3 - 2 * volta));
            if (t < D - 1000) q.objs = [{ s: "pato", x: 56 - Math.round(alvo * e / SC) + 10, y: 104 - 18 + (t < 420 ? -Math.round((1 - (t / 420) * (t / 420)) * 100) : 0) }];
            q.tubAt = t < D - 1000 ? { dy: t < 420 ? -Math.round((1 - (t / 420) * (t / 420)) * 100) : 0, foam: 1, x: -Math.round(alvo * e / SC) } : null;
            q.screenX = alvo * e; q.eyes = "wide"; q.mouth = "o"; q.arms = t > 420 && t < D - 1000 ? "out" : "down";
            if (k > 0 && k < 1) { q.walk = t / 40; q.walkDir = dirF; q.lean = dirF * 2.5; q.andando = true; }
            else if (volta > 0 && volta < 1) { q.walk = t / 60; q.walkDir = -dirF; q.look = -dirF; q.andando = true; }
            else if (t > 420) { q.look = -dirF; q.sweat = true; }
          }
          else if (r === "cansado") { q.sy = 0.9; q.eyes = "tired"; q.mouth = alt(t, 380) ? "pant" : "wavy"; q.tilt = t > 400 && t < 1400 ? (alt(t, 2 * Q) ? 1 : -1) : 0; q.sweat = true; }
          else if (r === "cheio") { q.arms = "belly"; q.bellyAdd = 3; q.eyes = "tired"; q.mouth = "wavy"; q.tilt = t < 1300 ? (alt(t, 2 * Q) ? 1 : -1) : 0; }
          else if (r === "semSono") { q.eyes = "wide"; q.mouth = "grin"; q.arms = alt(t, 3 * Q) ? "up" : "out"; if (t > 300 && t < 1900) cx.pulo(q, (t - 300) % 400, 400, 4); }
          else if (r === "morto") { q.arms = "shrug"; q.mouth = "flat"; q.brows = "ergue"; q.tilt = t < 1200 ? (alt(t, 2 * Q) ? 1 : -1) : 0; if (t > 400 && t < D - 300) q.hud = { brasa: 1 - (d.falta || 0) / (d.total || 100) }; }
          else { q.tilt = t < 1200 ? (alt(t, 2 * Q) ? 1 : -1) : 0; q.mouth = "flat"; }
          return q;
        }
      };
    }

    /* ============ pedidos sem palavras (quando ele está parado e falta alguma coisa) ============ */
    function pensa(sprite) { var tp = topo(); fx.spawn("pensa", 1, tp[0] + 12, tp[1] - 2, { sprite: sprite, life: 2.3 }); }
    var BITS = {
      pedeComida: { dur: 2700, sfx: "ronco", start: function () { pensa(COMIDAS[Math.floor(Math.random() * COMIDAS.length)]); },
                    pose: function (q, tt) { q.arms = "belly"; q.nod = 1; q.mouth = "sad"; q.brows = "ergue"; q.armJitter = alt(tt, 3 * Q) + 1; if (tt > 1500) { q.nod = 0; q.look = cx.side(); q.eyes = "wide"; } } },
      dramaFome:  { dur: 3200, sfx: "ronco", start: function () { pensa("hamburguer"); },
                    pose: function (q, tt) { q.sy = 0.86; q.arms = "facepalm"; q.eyes = "closed"; q.mouth = "wavy"; q.lean = tt < 2400 ? -1.5 : 0; q.nod = 1; if (tt > 2400) { q.arms = "down"; q.eyes = "tired"; q.look = cx.side(); } } },
      pedeBanho:  { dur: 2600, start: function () { pensa("icoLimpeza"); },
                    pose: function (q, tt) { q.arms = alt(tt, 500) ? "scratch" : "belly"; q.tilt = alt(tt, 500) ? 1 : -1; q.mouth = "wavy"; q.eyes = alt(tt, 900) ? "closed" : "open"; q.armJitter = alt(tt, 2 * Q) + 1; } },
      pedeBrincar:{ dur: 2800, start: function () { pensa("bola"); },
                    pose: function (q, tt) { if (tt < 1300) { q.nod = 1; q.eyes = "tired"; q.mouth = "flat"; q.feet = [0, alt(tt, 320) ? 1.8 : 0]; q.arms = "hips"; } else { q.look = cx.side(); q.brows = "ergue"; q.mouth = "o"; q.arms = cx.side() < 0 ? "pointL" : "pointR"; } } },
      pedeCarinho:{ dur: 2800, start: function () { pensa("icoCarinho"); },
                    pose: function (q, tt) { q.look = cx.side(); q.eyes = "wide"; q.mouth = "sad"; q.brows = "ergue"; q.tilt = cx.side(); q.arms = tt > 900 ? "hug" : "down"; q.cheeks = tt > 900; } },
      estufado:   { dur: 2400, sfx: "arroto", start: function () { fx.spawn("drip", 2, 60, 66, { spread: 8 }); },
                    pose: function (q, tt) { q.arms = "belly"; q.eyes = tt < 500 ? "wide" : "tired"; q.mouth = tt < 500 ? "big" : "wavy"; q.noTalk = true; q.sy = 0.93; q.armJitter = alt(tt, 3 * Q) + 1; } }
    };
    /* escolhe o pedido conforme o que mais falta (ou nada). Peso pela curva: quanto mais baixo, mais ele pede. */
    function pede(care, mudo) {
      if (!care || !care.flags) return null;
      var f = care.flags, v = care.v, op = [];
      function w(x) { var k = clamp((30 - x) / 30, 0, 1); return k * k * 6 + (x < 25 ? 1 : 0); }     // curva: quase nada com 30, muito perto do zero
      if (mudo) {                                    // sem voz, a careta e o pensamento são o aviso: começa mais cedo (abaixo de 50) e aparece mais
        if (!f.drama && !f.faminto && v.barriga < 50) op.push(["pedeComida", 0.8]);
        if (!f.sujo && v.limpeza < 50) op.push(["pedeBanho", 0.6]);
        if (!f.entediado && v.diversao < 50) op.push(["pedeBrincar", 0.6]);
        if (!f.carente && v.carinho < 50) op.push(["pedeCarinho", 0.6]);
      }
      if (f.empanturrado) op.push(["estufado", 4]);
      if (f.drama) op.push(["dramaFome", 8]); else if (f.faminto) op.push(["pedeComida", w(v.barriga)]);
      if (f.sujo) op.push(["pedeBanho", w(v.limpeza)]);
      if (f.entediado) op.push(["pedeBrincar", w(v.diversao)]);
      if (f.carente) op.push(["pedeCarinho", w(v.carinho)]);
      if (!op.length) return null;
      var tot = 0, r; op.forEach(function (o2) { tot += o2[1]; });
      if (Math.random() > Math.min(mudo ? 0.95 : 0.85, (mudo ? 0.5 : 0.35) + tot * 0.08)) return null;      // nem sempre: ele não é chato
      r = Math.random() * tot;
      for (var i = 0; i < op.length; i++) { r -= op[i][1]; if (r <= 0) return op[i][0]; }
      return op[0][0];
    }

    return {
      cuidar: function (p) {
        var d = p.data || {};
        if (d.acao === "painel") return painel(p);
        if (!d.ok) return recusa(p);
        if (d.acao === "alimentar") return comer(p);
        if (d.acao === "banho") return banho(p);
        if (d.acao === "brincar") return d.modo === "pega" ? pega(p) : bola(p);
        if (d.acao === "carinho") return carinho(p);
        if (d.acao === "ninar") return ninar(p);
        return recusa(p);
      },
      bits: BITS, pede: pede, need: NEED,
      /* o pedido sem palavras de cada necessidade (est 3 de fome = drama) */
      pedidoDe: function (need, est) { return need === "barriga" ? (est >= 3 ? "dramaFome" : "pedeComida") : need === "limpeza" ? "pedeBanho" : need === "diversao" ? "pedeBrincar" : "pedeCarinho"; }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
