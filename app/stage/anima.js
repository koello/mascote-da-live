/* ==================================================================
   stage/anima.js — A CAMADA DE VIDA
   O diretor decide a pose ("braço acenando, olhando para a esquerda").
   Esta camada põe por cima o que todo ser vivo faz sem pensar:
   respira (com o pé plantado), pisca (em três fases, e quando muda o
   olhar), olha antes de virar a cabeça, troca o peso de perna e mexe
   a boca conforme a letra que está falando.
   Fontes e decisões: docs/PESQUISA.md
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  M.createAnima = function (o) {
    o = o || {};
    var Dn = M.dinamica, rnd = o.rnd || Math.random;
    var pisca = Dn.piscar(rnd);
    var A = { look: 0, lookAt: -1e9, turn: 0, sway: 0, swayAt: 0, on: true };

    /* q = pose do diretor; t = agora (ms);
       ctx = { mood, fatigue, parado (sem fazer nada), andando, dormindo, rapido (respira mais depressa), boca } */
    function apply(q, t, ctx) {
      ctx = ctx || {};
      if (!A.on) return q;
      var noChao = !(q.y < -1.5);

      // 1. quicadinha de 1 px vira "ponta do pé": o corpo sobe, o pé fica no chão
      if (q.y < 0 && q.y > -1.5) { q.rise = (q.rise || 0) + 1; q.y = 0; }

      // 2. respiração (o peito sobe; a cabeça repete um quadro depois). Quicando ou no ar, não.
      if (noChao && !q.rise && !q.noBreath) {
        var modo = ctx.dormindo ? "sono" : ctx.fatigue === "exausto" ? "ofegante" : ctx.mood === "animado" ? "animado" : "calmo";
        var tb = ctx.rapido ? t * 1.4 : t;
        q.breath = Dn.respirar(tb, modo);
        q.headBreath = Dn.respirar(tb - Dn.QUADRO * (ctx.rapido ? 1.4 : 1), modo);
      }

      // 3. piscada: só mexe em olho aberto (olho feliz, tonto ou fechado fica como o diretor pediu)
      if (!q.noBlink && (q.eyes == null || q.eyes === "open")) {
        var lid = pisca.olho(t, { cansado: ctx.fatigue && ctx.fatigue !== "ok", animado: ctx.mood === "animado", olhar: q.look || 0 });
        if (lid === 2) q.eyes = "blink"; else if (lid === 1) q.lid = 1;
      }

      // 4. o olho vai primeiro; a cabeça segue dois quadros depois
      var lk = q.look || 0;
      if (lk !== A.look) { A.look = lk; A.lookAt = t; }
      if (t - A.lookAt >= 2 * Dn.QUADRO) A.turn = A.look;
      q.headTurn = q.tilt ? 0 : A.turn;

      // 5. troca de peso: de 5 em 5 a 11 em 11 s o quadril vai para uma perna
      if (ctx.parado && t >= A.swayAt) {
        var op = [-1, 0, 1].filter(function (v) { return v !== A.sway; });
        A.sway = op[Math.floor(rnd() * op.length)];
        A.swayAt = t + 5000 + rnd() * 6000;
      }
      if (ctx.dormindo || ctx.andando) A.sway = 0;
      q.sway = (ctx.andando || !noChao || q.screenX) ? 0 : A.sway;

      // 6. boca pela letra que o balão está digitando
      if (ctx.boca !== undefined && !q.noTalk && /^(smile|open|flat|cat|grin|smirk|sad)$/.test(q.mouth || "smile")) {
        if (ctx.boca === "a") q.mouth = "talk"; else if (ctx.boca === "o") q.mouth = "o";
        else if (ctx.boca === "i") q.mouth = "talk2"; else if (ctx.boca === "m") q.mouth = "flat";
      }
      return q;
    }
    return {
      apply: apply,
      piscar: function (t) { pisca.agora(t); },
      ligar: function (on) { A.on = !!on; },
      ligada: function () { return A.on; }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
