/* ==================================================================
   core/ajustes.js — OS AJUSTES DO STREAMER
   O streamer decide o quanto o mascote aparece. Os ajustes vivem em um
   lugar só e chegam ao mascote AO VIVO, sem recarregar a fonte:

     painel.html (doca do OBS ou aba do navegador)  →  armazenamento do
     navegador (mesmo endereço)  →  o overlay lê a cada 2 s e aplica.

   Ordem de quem manda: padrão do config.js < parâmetros do link < painel.
   Se o painel e o overlay não dividirem o armazenamento (endereços
   diferentes), o painel ainda serve: ele monta o link com os ajustes.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  /* interatividade: 0 quase mudo · 1 discreto · 2 normal · 3 falante · 4 tagarela (multiplica o quanto ele puxa assunto) */
  var INTERACAO = [0.3, 0.6, 1, 1.4, 1.8];
  var NOMES_INTERACAO = ["quase mudo", "discreto", "normal", "falante", "tagarela"];
  var PADRAO = { interacao: 2, humor: "acido", som: "grandes", voz: false, volume: 0.3, modo: "auto", pedir: 1, passeio: true, desafios: true,
                 pedirCuidado: true, soPeloNome: true, consulta: false, meta: null,
                 barras: false, doacoesCuidam: true, statusNoChat: true, visual: "classico", divulgar: true };
  var CAMPOS = { interacao: [0, 4], pedir: [0, 3], volume: [0, 1] };
  var ENUM = { humor: ["acido", "leve"], som: ["nenhum", "grandes", "tudo"], modo: ["auto", "jogo", "conversa", "filme", "irl"],
               visual: ["classico", "street", "skate", "rock", "neon", "chefe", "cria", "sombra"] };
  var BOOL = { voz: 1, passeio: 1, desafios: 1, pedirCuidado: 1, soPeloNome: 1, consulta: 1, barras: 1, doacoesCuidam: 1, statusNoChat: 1, divulgar: 1 };

  /* só deixa passar o que é ajuste de verdade, no formato certo (o armazenamento pode ter lixo) */
  function limpar(a) {
    var o = {}, k;
    for (k in (a || {})) {
      var v = a[k];
      if (CAMPOS[k]) { v = parseFloat(v); if (isFinite(v)) o[k] = Math.max(CAMPOS[k][0], Math.min(CAMPOS[k][1], k === "volume" ? v : Math.round(v))); }
      else if (ENUM[k]) { if (ENUM[k].indexOf(v) >= 0) o[k] = v; }
      else if (BOOL[k]) { if (v === true || v === false) o[k] = v; else if (v === "1" || v === "0") o[k] = v === "1"; }
      else if (k === "meta") {
        if (v && +v.alvo > 0) o.meta = { desc: String(v.desc || "").slice(0, 40), atual: Math.max(0, +v.atual || 0), alvo: +v.alvo, un: String(v.un || "reais").slice(0, 12) };
        else if (v === null) o.meta = null;
      }
    }
    return o;
  }
  M.ajustesPadrao = PADRAO; M.ajustesInteracao = INTERACAO; M.ajustesNomes = NOMES_INTERACAO; M.ajustesLimpar = limpar;

  M.createAjustes = function (o) {
    o = o || {};
    var cfg = o.cfg || {}, C = cfg.cerebro || {}, SO = cfg.som || {}, now = o.now || function () { return Date.now(); };
    var storage = o.storage !== undefined ? o.storage : (function () { try { return root.localStorage; } catch (e) { return null; } })();
    var key = "mascote:ajustes:" + (o.key || "local");
    /* base = config.js + link */
    var base = {}, k; for (k in PADRAO) base[k] = PADRAO[k];
    if (C.humor === "leve") base.humor = "leve";
    if (cfg.visual && ENUM.visual.indexOf(cfg.visual) >= 0) base.visual = cfg.visual;
    if (C.soPeloNome === false) base.soPeloNome = false;
    if (SO.efeitos === true || SO.efeitos === "tudo") base.som = "tudo"; else if (SO.efeitos === false || SO.efeitos === "nenhum" || SO.ativo === false) base.som = "nenhum";
    if (SO.voz === true) base.voz = true;
    if (SO.volume != null) base.volume = SO.volume;
    if ((cfg.metas || {}).pedir != null) base.pedir = cfg.metas.pedir;
    if ((cfg.consulta || {}).ativo === true) base.consulta = true;
    var CU = cfg.cuidados || {};
    if (CU.painel === "sempre") base.barras = true;
    if ((CU.doacoes || {}).ativo === false) base.doacoesCuidam = false;
    if (CU.statusNoChat === false) base.statusNoChat = false;
    if ((cfg.cerebro || {}).divulgar === false) base.divulgar = false;
    if (cfg.ajustes) { var lc = limpar(cfg.ajustes); for (k in lc) base[k] = lc[k]; }
    var doLink = limpar(o.link || {}); for (k in doLink) base[k] = doLink[k];

    var G = { t: 0, a: {}, cmd: null }, cmdVisto = null;
    function ler() {
      if (!storage) return false;
      try {
        var g = JSON.parse(storage.getItem(key) || "null");
        if (!g || typeof g !== "object") return false;
        var mudou = (g.t || 0) !== G.t;
        G = { t: g.t || 0, a: limpar(g.a), cmd: g.cmd || null };
        return mudou;
      } catch (e) { return false; }
    }
    function gravar() { if (!storage) return false; try { storage.setItem(key, JSON.stringify(G)); return true; } catch (e) { return false; } }
    ler();
    if (G.cmd) cmdVisto = G.cmd.id;                         // ordem antiga (de antes de a fonte abrir) não se repete

    var api = {
      /* os ajustes que valem agora */
      valores: function () { var v = {}, k2; for (k2 in base) v[k2] = base[k2]; for (k2 in G.a) v[k2] = G.a[k2]; v.fala = INTERACAO[v.interacao]; return v; },
      base: function () { var v = {}; for (var k2 in base) v[k2] = base[k2]; return v; },
      doPainel: function () { return JSON.parse(JSON.stringify(G.a)); },
      /* o overlay chama de tempos em tempos: true se o painel mudou alguma coisa */
      ler: ler,
      /* o painel grava (só o que mudou em relação ao padrão vai para o armazenamento) */
      set: function (obj) { var l = limpar(obj); for (var k2 in l) G.a[k2] = l[k2]; G.t = now(); return gravar(); },
      limparPainel: function () { G.a = {}; G.t = now(); return gravar(); },
      /* o painel manda uma ordem ("calar", "falar", "sumir", "voltar"...) */
      comando: function (acao, arg) { G.cmd = { id: now() + ":" + Math.floor(Math.random() * 1e6), acao: String(acao), arg: arg == null ? "" : String(arg) }; G.t = now(); return gravar(); },
      /* o overlay pega a ordem pendente (uma vez só) */
      tomarComando: function () { if (!G.cmd || G.cmd.id === cmdVisto) return null; cmdVisto = G.cmd.id; return { acao: G.cmd.acao, arg: G.cmd.arg }; },
      /* os ajustes como parâmetros de link (para quando painel e overlay não dividem o armazenamento) */
      comoLink: function () {
        var v = api.valores(), p = [];
        if (v.interacao !== PADRAO.interacao) p.push("interacao=" + v.interacao);
        if (v.humor !== PADRAO.humor) p.push("humor=" + v.humor);
        if (v.visual !== PADRAO.visual) p.push("visual=" + v.visual);
        if (v.som !== PADRAO.som) p.push("som=" + (v.som === "nenhum" ? "0" : v.som));
        if (v.voz) p.push("voz=1");
        if (v.volume !== PADRAO.volume) p.push("volume=" + v.volume);
        if (v.modo !== "auto") p.push("modo=" + v.modo);
        if (v.pedir !== PADRAO.pedir) p.push("pedir=" + v.pedir);
        if (!v.passeio) p.push("passeio=0");
        if (!v.desafios) p.push("desafios=0");
        if (!v.pedirCuidado) p.push("pedirCuidado=0");
        if (!v.soPeloNome) p.push("atalhos=1");
        if (v.consulta) p.push("consulta=1");
        if (v.barras) p.push("barras=1");
        if (!v.doacoesCuidam) p.push("doacoes=0");
        if (!v.statusNoChat) p.push("statusChat=0");
        if (!v.divulgar) p.push("divulgar=0");
        return p.join("&");
      },
      chave: key
    };
    return api;
  };
  /* parâmetros do link → ajustes (get = função que lê um parâmetro) */
  M.ajustesDoLink = function (get) {
    var a = {}, v;
    if ((v = get("interacao")) != null) a.interacao = v;
    if ((v = get("humor")) != null) a.humor = v;
    if ((v = get("visual")) != null) a.visual = String(v).toLowerCase();
    if ((v = get("som")) != null) a.som = v === "0" ? "nenhum" : v === "1" ? "tudo" : v;
    if ((v = get("voz")) != null) a.voz = v; else if (get("som") === "tudo") a.voz = "1";
    if ((v = get("volume")) != null) a.volume = v;
    if ((v = get("modo")) != null) a.modo = v;
    if ((v = get("pedir")) != null) a.pedir = v;
    if ((v = get("passeio")) != null) a.passeio = v;
    if ((v = get("desafios")) != null) a.desafios = v;
    if ((v = get("pedirCuidado")) != null) a.pedirCuidado = v;
    if (get("atalhos") === "1") a.soPeloNome = "0";
    if ((v = get("consulta")) != null) a.consulta = v;
    if ((v = get("barras")) != null) a.barras = v;
    if ((v = get("doacoes")) != null) a.doacoesCuidam = v;
    if ((v = get("statusChat")) != null) a.statusNoChat = v;
    if ((v = get("divulgar")) != null) a.divulgar = v;
    return a;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createAjustes: M.createAjustes, limpar: limpar };
})(typeof window !== "undefined" ? window : globalThis);
