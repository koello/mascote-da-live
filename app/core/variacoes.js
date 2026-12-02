/* ==================================================================
   core/variacoes.js — A IA SÓ MEXE UM POUCO
   As falas do mascote são escritas à mão. Com o servidor de variações
   ligado, de tempos em tempos ele manda algumas dessas falas mais o
   CONTEXTO CONTADO da live (clima, jogo, horas, palavra do dia) e
   recebe de volta uma variação de cada uma, com o jeito daquele chat.

   O que NUNCA vai para o servidor: mensagem do chat, nick de ninguém.
   O que volta só é usado se passar por validarVariacao (abaixo):
   mesmos marcadores, tamanho, nada de nome/número/link novo, nada da
   lista proibida, nada de assunto delicado, e parecida com a original.
   Reprovou ou o servidor falhou: ele usa a fala escrita. Quem assiste
   não percebe diferença, então ele não avisa nada (falha silenciosa).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function marcadores(s) { return (String(s).match(/\{\w+\}/g) || []).sort().join(","); }
  function palavras(s) { return norm(s).replace(/\{\w+\}/g, " ").split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 4; }); }
  var VAZIAS = /^(para|pela|pelo|como|mais|menos|muito|pouco|esse|essa|isso|aqui|voce|voces|quem|qual|quando|onde|porque|hoje|agora|ainda|tambem|sempre|nunca|tudo|nada|cada|todo|toda|gente|chat|live)$/;

  /* A variação pode entrar no lugar da original? Devolve { ok } ou { ok: false, motivo }.
     ctx: { limpo(texto)→bool, sensivel(texto)→bool, permitidas: ["palavra do contexto", ...], max } */
  function validar(original, v, ctx) {
    ctx = ctx || {};
    if (typeof v !== "string") return { ok: false, motivo: "não é texto" };
    v = v.replace(/\s+/g, " ").trim();
    var max = ctx.max || 95;
    if (v.length < 6) return { ok: false, motivo: "curta demais" };
    if (v.length > max) return { ok: false, motivo: "passou de " + max + " letras" };
    if (norm(v) === norm(original)) return { ok: false, motivo: "igual à original" };
    if (marcadores(v) !== marcadores(original)) return { ok: false, motivo: "marcadores diferentes" };
    if (/https?:|www\.|\.com|\.gg|\.tv|@|#\w/i.test(v)) return { ok: false, motivo: "link, arroba ou hashtag" };
    if (/[<>{}[\]\\|`]/.test(v.replace(/\{\w+\}/g, ""))) return { ok: false, motivo: "símbolo estranho" };
    var numO = (original.match(/\d+/g) || []), numV = (v.replace(/\{\w+\}/g, "").match(/\d+/g) || []);
    if (numV.some(function (n) { return numO.indexOf(n) < 0; })) return { ok: false, motivo: "número novo" };
    // nome próprio novo: palavra com maiúscula no meio da frase que não estava na original nem no contexto
    var perm = (ctx.permitidas || []).map(norm), origN = norm(original);
    var semM = v.replace(/\{\w+\}/g, " "), reW = /[A-Za-zÀ-ÿ]+/g, mw;
    while ((mw = reW.exec(semM))) {
      var antes = semM.slice(0, mw.index).replace(/\s+$/, ""), comeco = !antes || /[.!?:…"“(]/.test(antes.slice(-1));
      if (comeco || !/^[A-ZÀ-Ý][a-zà-ÿ]{2,}$/.test(mw[0])) continue;
      var w = norm(mw[0]);
      if (origN.indexOf(w) < 0 && perm.indexOf(w) < 0) return { ok: false, motivo: "nome novo: " + w };
    }
    var up = v.replace(/[^A-Za-zÀ-ÿ]/g, ""), mai = up.replace(/[^A-ZÀ-Ý]/g, "").length;
    if (up.length >= 12 && mai / up.length > 0.6 && !/[A-Z]{4,}/.test(original)) return { ok: false, motivo: "gritando" };
    if (ctx.limpo && !ctx.limpo(v)) return { ok: false, motivo: "palavra proibida" };
    if (ctx.sensivel && ctx.sensivel(v)) return { ok: false, motivo: "assunto delicado" };
    // "só mexe um pouco": precisa dividir pelo menos uma palavra de conteúdo com a original (ou usar uma palavra do contexto)
    var po = palavras(original).filter(function (x) { return !VAZIAS.test(x); }), pv = palavras(v);
    var comum = po.filter(function (x) { return pv.indexOf(x) >= 0 || pv.some(function (y) { return y.slice(0, 5) === x.slice(0, 5); }); }).length;
    var usaCtx = perm.some(function (p) { return p.length >= 3 && norm(v).indexOf(p) >= 0; });
    if (po.length >= 2 && !comum && !usaCtx) return { ok: false, motivo: "fugiu da ideia original" };
    return { ok: true, texto: v };
  }
  M.validarVariacao = validar;

  /* o: { url, canal, fetch, now, limpo, sensivel, maxPorLive, intervaloMs, esperaMs, chance, rng } */
  M.createVariacoes = function (o) {
    o = o || {};
    var now = o.now || function () { return Date.now(); };
    var fx = o.fetch || (root.fetch ? root.fetch.bind(root) : null);
    var rng = o.rng || Math.random;
    var MAX = o.maxPorLive != null ? o.maxPorLive : 30, INT = o.intervaloMs != null ? o.intervaloMs : 10 * 60000, CHANCE = o.chance != null ? o.chance : 0.6;
    var S = { pool: {}, pedidos: 0, ultimo: -1e12, falhas: 0, foraAte: 0, aceitas: 0, recusadas: 0, motivos: {}, andando: false, ctx: null };
    var api = {
      ligado: function () { return !!(o.url && fx); },
      /* pode pedir agora? (teto por live, intervalo, pausa depois de falhar) */
      pode: function () { var t = now(); return api.ligado() && !S.andando && S.pedidos < MAX && t - S.ultimo >= INT && t >= S.foraAte; },
      /* falas: [{ k: "silencio", i: 0, t: "que silêncio. alguém respira aí." }, ...] · contexto: só fatos contados (nada de chat cru, nada de nick)
         Devolve Promise de { ok, aceitas, recusadas } e nunca rejeita. */
      pedir: function (falas, contexto) {
        if (!api.pode() || !falas || !falas.length) return Promise.resolve({ ok: false, motivo: "agora não" });
        S.andando = true; S.ultimo = now(); S.pedidos++;
        var perm = [];
        ["palavra", "bordao", "jogo", "clima"].forEach(function (k) { if (contexto && contexto[k]) String(contexto[k]).split(/\s+/).forEach(function (w) { if (w.length >= 3) perm.push(w); }); });
        var corpo = JSON.stringify({ canal: o.canal || "", contexto: contexto || {}, falas: falas.map(function (f) { return f.t; }) });
        var tm, prazo = new Promise(function (_, rej) { tm = setTimeout(function () { rej(new Error("tempo")); }, o.esperaMs || 12000); });
        return Promise.race([fx(o.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: corpo }).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); }), prazo])
          .then(function (j) {
            clearTimeout(tm);
            var v = (j && j.v) || [], ac = 0, re = 0;
            if (!Array.isArray(v) || v.length !== falas.length) throw new Error("resposta fora do formato");
            falas.forEach(function (f, i) {
              var r = validar(f.t, v[i], { limpo: o.limpo, sensivel: o.sensivel, permitidas: perm });
              if (r.ok) { (S.pool[f.k] = S.pool[f.k] || {})[f.i] = r.texto; ac++; }
              else { re++; S.motivos[r.motivo.split(":")[0]] = (S.motivos[r.motivo.split(":")[0]] || 0) + 1; }
            });
            S.aceitas += ac; S.recusadas += re; S.falhas = 0; S.andando = false;
            return { ok: true, aceitas: ac, recusadas: re };
          }, function (e) {
            clearTimeout(tm);
            S.andando = false; S.falhas++;
            if (S.falhas >= 2) S.foraAte = now() + Math.min(60, 10 * S.falhas) * 60000;      // falhou duas vezes: dá um tempo (10, 20, 30... min)
            return { ok: false, motivo: String(e && e.message || e) };
          });
      },
      /* a fala que vai para o balão: a variação aprovada (às vezes) ou a original */
      variar: function (k, i, original) {
        var v = S.pool[k] && S.pool[k][i];
        return v && rng() < CHANCE ? v : original;
      },
      /* live nova: as variações eram daquele chat, daquela noite */
      novaLive: function () { S.pool = {}; S.pedidos = 0; S.ultimo = -1e12; },
      estado: function () { return { ligado: api.ligado(), pedidos: S.pedidos, aceitas: S.aceitas, recusadas: S.recusadas, motivos: S.motivos, falhas: S.falhas, pausadoMin: Math.max(0, Math.round((S.foraAte - now()) / 60000)), guardadas: Object.keys(S.pool).reduce(function (n, k) { return n + Object.keys(S.pool[k]).length; }, 0) }; }
    };
    return api;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createVariacoes: M.createVariacoes, validar: validar };
})(typeof window !== "undefined" ? window : globalThis);
