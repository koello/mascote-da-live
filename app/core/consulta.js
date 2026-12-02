/* ==================================================================
   core/consulta.js — "SEGUNDO A WIKIPÉDIA..."
   Alguém pergunta pelo nome ("Bolota, quem foi Santos Dumont?") e ele
   responde com a primeira frase do verbete, citando a fonte. Sem
   servidor e sem custo: a Wikipédia tem API aberta, chamada direto da
   fonte do OBS.

   Travas (uma live é lugar público):
   - desligado por padrão; o streamer liga no painel;
   - quem pode perguntar e de quanto em quanto tempo é ajuste;
   - pergunta ou resposta que toque política, religião, crime, sexo:
     ele desvia ("essa você pesquisa sozinho");
   - nunca mais que duas falas; sempre com "segundo a Wikipédia";
   - se a consulta falhar, quem avisa é o personagem, e a vida segue.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var DELICADO = /(politic|president|deputad|senador|vereador|ministr|governador|prefeit|partido|eleic|religi|pastor|bispo|igreja|guerra|terroris|crime|crimin|assassin|estupr|pornogr|sexual|nazis|fascis|comunis|ditador|ditadura|genocid|suicid|droga|trafic|milicia|golpe)/;
  function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }

  /* corta um texto em até duas falas de no máximo "max" letras, em fim de frase ou de palavra */
  function emFalas(texto, prefixo, max) {
    max = max || 95;
    var t = String(texto || "").replace(/\s+/g, " ").replace(/\s*\([^)]{0,80}\)/g, "").trim();     // tira parênteses (datas, pronúncia)
    var frases = t.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [t], texto = "", i;
    // quantas frases inteiras cabem em duas falas? (pelo menos a primeira, mesmo que precise cortar)
    for (i = 0; i < frases.length; i++) {
      var f = frases[i].trim(); if (!f) continue;
      if (texto && ((prefixo || "") + texto + " " + f).length > max * 2 - 6) break;
      texto += (texto ? " " : "") + f;
    }
    // o melhor corte é no fim da primeira frase: fala 1 = fonte + primeira frase; fala 2 = o que couber do resto
    var f1 = (frases[0] || "").trim(), cab = (prefixo || "") + f1;
    if (f1 && cab.length <= max) {
      var resto = t.slice(t.indexOf(f1) + f1.length).trim(), fr2 = resto.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [], l2 = "";
      for (i = 0; i < fr2.length; i++) { var c2 = (l2 ? l2 + " " : "") + fr2[i].trim(); if (c2.length > max) break; l2 = c2; }
      if (!l2 && resto) { l2 = resto.slice(0, max - 1); l2 = l2.slice(0, l2.lastIndexOf(" ")).replace(/[,;:\s]+$/, "") + "…"; }
      return l2 ? [cab, l2] : [cab];
    }
    // a primeira frase não cabe numa fala: quebra em até duas linhas, em fim de palavra; se sobrar, a segunda termina em reticências
    var pal = ((prefixo || "") + texto).split(" "), linhas = [""], cortou = false;
    for (i = 0; i < pal.length; i++) {
      var L = linhas[linhas.length - 1], cand = L ? L + " " + pal[i] : pal[i];
      if (cand.length <= max) { linhas[linhas.length - 1] = cand; continue; }
      if (linhas.length === 2) { cortou = true; break; }
      linhas.push(pal[i].slice(0, max));
    }
    if (cortou) { var u = linhas[1]; while (u.length > max - 1) u = u.slice(0, u.lastIndexOf(" ")); linhas[1] = u.replace(/[,;:\s]+$/, "") + "…"; }
    return linhas.filter(Boolean);
  }
  M.emFalas = emFalas;

  M.createConsulta = function (o) {
    o = o || {};
    var fx = o.fetch || (root.fetch ? root.fetch.bind(root) : null);
    var lang = o.lang || "pt", base = o.base || ("https://" + lang + ".wikipedia.org");
    var sensivel = o.sensivel || function () { return false; };
    var limpo = o.limpo || function () { return true; };
    var espera = o.esperaMs || 6000;
    function delicado(t) { var n = norm(t); return DELICADO.test(n) || sensivel(t) || !limpo(t); }
    function json(url) {
      return new Promise(function (res, rej) {
        if (!fx) return rej(new Error("sem fetch"));
        var tm = setTimeout(function () { rej(new Error("tempo")); }, espera);
        fx(url, { headers: { Accept: "application/json" } }).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
          .then(function (j) { clearTimeout(tm); res(j); }, function (e) { clearTimeout(tm); rej(e); });
      });
    }
    return {
      delicado: delicado,
      /* Promise de { ok: true, titulo, partes: ["segundo a Wikipédia: ...", "..."] } ou { ok: false, motivo: "sensivel"|"nada"|"varios"|"erro" } */
      perguntar: function (pergunta) {
        var q = String(pergunta || "").replace(/[?!.]+$/g, "").trim().slice(0, 80);
        if (q.length < 3) return Promise.resolve({ ok: false, motivo: "nada" });
        if (delicado(q)) return Promise.resolve({ ok: false, motivo: "sensivel" });
        return json(base + "/w/api.php?action=query&list=search&srsearch=" + encodeURIComponent(q) + "&format=json&origin=*&srlimit=1").then(function (b) {
          var hit = ((b.query || {}).search || [])[0];
          if (!hit) return { ok: false, motivo: "nada" };
          return json(base + "/api/rest_v1/page/summary/" + encodeURIComponent(hit.title.replace(/ /g, "_"))).then(function (s) {
            if (s.type === "disambiguation") return { ok: false, motivo: "varios", titulo: s.title };
            if (!s.extract || s.type !== "standard") return { ok: false, motivo: "nada" };
            if (delicado(s.title + " " + (s.description || "") + " " + s.extract)) return { ok: false, motivo: "sensivel" };
            var partes = emFalas(s.extract, "segundo a Wikipédia: ", 95);
            if (!partes.length) return { ok: false, motivo: "nada" };
            return { ok: true, titulo: s.title, partes: partes };
          });
        }).catch(function () { return { ok: false, motivo: "erro" }; });
      }
    };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createConsulta: M.createConsulta, emFalas: emFalas };
})(typeof window !== "undefined" ? window : globalThis);
