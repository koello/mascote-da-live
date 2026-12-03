/* ==================================================================
   core/ritmo.js — O RITMO DA LIVE
   Uma live dura de 2 a 8 horas e não é sempre a mesma coisa: tem jogo,
   tem conversa, tem filme/react e tem rua (IRL). Este módulo decide,
   a cada momento, QUANTO o mascote aparece:

   1. TIPO DE LIVE (modo): jogo · conversa · filme · irl
      - automático pela categoria e pelo título (conexão oficial);
      - na mão: !modo filme (streamer/mod) ou modo=filme no link;
        o modo na mão vale até a live acabar (ou !modo auto).
   2. QUANTO ELE FALA: tipo de live × cansaço (horas no ar) × multidão
      (mensagens por minuto). É um multiplicador do "tagarela" do cérebro.
   3. SOM: por padrão só toca em evento grande (sub, raid, bits altos,
      evolução, fênix, desafio) e com intervalo mínimo entre um e outro.
      Em filme não toca nada. A vozinha letra a letra fica desligada.

   Não desenha nem toca nada: só responde perguntas. Testável sem navegador.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var MIN = 60000, GAP = 30 * MIN;
  var NIVEL = { nenhum: 0, grandes: 1, tudo: 2 };

  /* o que muda em cada tipo de live. "som" aqui é o TETO do tipo (o nível de verdade vem de config.som.efeitos):
     em filme o teto é "nenhum", então nem evento grande toca. */
  var PADRAO = {
    jogo:     { fala: 0.8,  som: "tudo",   desafios: true,  passeio: true,  cinema: false },
    conversa: { fala: 1,    som: "tudo",   desafios: true,  passeio: true,  cinema: false },
    filme:    { fala: 0.25, som: "nenhum", desafios: false, passeio: false, cinema: true },
    irl:      { fala: 0.6,  som: "tudo",   desafios: true,  passeio: false, cinema: false }
  };
  /* categorias da Twitch (nome em inglês, minúsculo) → tipo. O que não estiver aqui e tiver nome é jogo. */
  var CATEGORIAS = {
    conversa: ["just chatting", "talk shows & podcasts", "politics", "sports", "music", "art", "makers & crafting", "science & technology",
               "software and game development", "beauty & body art", "special events", "crypto", "stocks and bonds"],
    filme:    ["watch parties", "asmr", "i'm only sleeping", "co-working & studying", "lofi"],
    irl:      ["irl", "travel & outdoors", "food & drink", "fitness & health", "animals, aquariums, and zoos", "pools, hot tubs, and beaches",
               "always on", "fishing"]
  };
  /* palavras no TÍTULO da live que indicam "estamos assistindo alguma coisa" */
  var TITULO_FILME = /(^|[^a-z])(react|reacts|reagindo|assistindo|filme|filmes|cinema|cineminha|watch ?party|serie|series|anime|episodio|documentario|maratona de)([^a-z]|$)/;
  var TITULO_IRL = /(^|[^a-z])(irl|na rua|rolezinho|role|viagem|viajando|passeio|ao vivo de|direto de)([^a-z]|$)/;
  var NOMES = { jogo: "jogo", conversa: "conversa", filme: "filme", irl: "IRL" };
  var APELIDO = { jogo: "jogo", game: "jogo", jogando: "jogo", gameplay: "jogo",
                  conversa: "conversa", papo: "conversa", chat: "conversa", bate: "conversa", justchatting: "conversa",
                  filme: "filme", cinema: "filme", react: "filme", serie: "filme", anime: "filme", assistir: "filme", assistindo: "filme", quieto: "filme",
                  irl: "irl", rua: "irl", role: "irl", viagem: "irl" };

  function semAcento(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* nível de som a partir do config/link: true|"tudo" · "grandes" · false|"nenhum"|"0" */
  function nivelDe(v, padrao) {
    if (v === true || v === "tudo" || v === "1" || v === "todos") return "tudo";
    if (v === false || v === "nenhum" || v === "0" || v === "mudo") return "nenhum";
    if (v === "grandes" || v === "eventos") return "grandes";
    return padrao;
  }
  M.somNivel = nivelDe;

  /* a performance é um "evento grande"? (o som padrão só toca nesses) */
  function grande(p) {
    if (!p) return false;
    var d = p.data || {};
    if (p.kind === "raid_in" || p.kind === "renascer" || p.kind === "evolve") return true;
    if (p.kind === "sub") return true;
    if (p.kind === "cheer") return p.level !== "small";
    if (p.kind === "follow") return p.level === "big";
    if (p.kind === "aviso") return !!d.top;                   // hype train, meta batida, desafio vencido, aviso do chat
    return false;
  }
  M.eventoGrande = grande;

  M.createRitmo = function (o) {
    o = o || {};
    var cfg = o.cfg || {}, L = cfg.live || {}, SO = cfg.som || {};
    var now = o.now || function () { return Date.now(); };
    var storage = o.storage !== undefined ? o.storage : (function () { try { return root.localStorage; } catch (e) { return null; } })();
    var key = "mascote:modo:" + (o.key || "local");
    var MODOS = {}, k, j;
    for (k in PADRAO) { MODOS[k] = {}; for (j in PADRAO[k]) MODOS[k][j] = PADRAO[k][j]; for (j in ((L.modos || {})[k] || {})) MODOS[k][j] = L.modos[k][j]; }
    var CAT = {};
    for (k in CATEGORIAS) CATEGORIAS[k].concat((L.categorias || {})[k] || []).forEach(function (c) { CAT[semAcento(c)] = k; });
    ((cfg.twitch || {}).categoriasCinema || []).forEach(function (c) { CAT[semAcento(c)] = "filme"; });      // compatível com a opção antiga
    var padrao = MODOS[L.padrao] ? L.padrao : "jogo";
    var CANS = L.cansaco || [[60, 1], [120, 0.85], [240, 0.7], [null, 0.55]];        // [até quantos minutos de live, multiplicador]
    var MULT = L.multidao || [[25, 1], [60, 0.8], [150, 0.6], [null, 0.45]];                      // [até quantas mensagens por minuto, multiplicador]
    var somBase = nivelDe(o.som != null ? o.som : SO.efeitos, "grandes");
    if (SO.ativo === false) somBase = "nenhum";
    var intervalo = SO.intervaloMs != null ? SO.intervaloMs : 30000;
    var vozLigada = o.voz != null ? !!o.voz : SO.voz === true;

    var S = { manual: null, auto: null, motivo: "", categoria: "", titulo: "", inicio: null, ult: null, msgs: [], somId: null, somEm: -1e12, calados: 0, tocados: 0,
              calado: 0, sumido: 0, falaMan: null, somMan: null,
              aj: {} };      // ajustes do painel do streamer: { fala, som, voz, modo, passeio, desafios }       // ordens do streamer (valem até a live acabar): silêncio, sumir, falar menos/mais, sem som
    var ATE_O_FIM = 8 * 60 * MIN;
    (function carregar() {                                   // modo escolhido na mão sobrevive a um "atualizar" da fonte do OBS
      if (!storage) return;
      try {
        var g = JSON.parse(storage.getItem(key) || "null");
        if (g && g.ate > now()) { if (MODOS[g.m]) S.manual = g.m; S.calado = g.cal || 0; S.sumido = g.sum || 0; S.falaMan = g.fm || null; S.somMan = g.sm || null; }
      } catch (e) { /* ignora */ }
    })();
    if (o.modo && MODOS[APELIDO[semAcento(o.modo)] || semAcento(o.modo)]) S.manual = APELIDO[semAcento(o.modo)] || semAcento(o.modo);       // link: modo=filme
    var fixoNoLink = !!S.manual && !!o.modo;

    function guardar() {
      if (!storage) return;
      var m = S.manual && !fixoNoLink ? S.manual : null;
      try {
        if (m || S.calado > now() || S.sumido > now() || S.falaMan || S.somMan) storage.setItem(key, JSON.stringify({ m: m, ate: now() + ATE_O_FIM, cal: S.calado, sum: S.sumido, fm: S.falaMan, sm: S.somMan }));
        else storage.removeItem(key);
      } catch (e) { /* cheio */ }
    }
    function deduzir() {
      var c = semAcento(S.categoria), t = " " + semAcento(S.titulo) + " ";
      if (c && CAT[c] === "filme") return ["filme", "categoria"];
      if (S.titulo && TITULO_FILME.test(t)) return ["filme", "título"];
      if (c && CAT[c]) return [CAT[c], "categoria"];
      if (S.titulo && TITULO_IRL.test(t)) return ["irl", "título"];
      if (c) return ["jogo", "categoria"];
      return [null, ""];
    }
    /* quem manda no tipo de live: !modo no chat (até a live acabar) > painel do streamer > modo= do link > categoria/título > padrão */
    function modo() { var pn = MODOS[S.aj.modo] ? S.aj.modo : null; return (S.manual && !fixoNoLink ? S.manual : null) || pn || S.manual || S.auto || padrao; }
    function preset() { return MODOS[modo()]; }
    function faixa(tab, v) { for (var i = 0; i < tab.length; i++) if (tab[i][0] == null || v < tab[i][0]) return tab[i][1]; return tab[tab.length - 1][1]; }
    function porMin() { var t = now(); while (S.msgs.length && t - S.msgs[0] > MIN) S.msgs.shift(); return S.msgs.length; }
    function minutos() { return S.inicio == null ? 0 : Math.max(0, (now() - S.inicio) / MIN); }
    function calado() { return S.calado > now(); }
    function sumido() { return S.sumido > now(); }
    function somNivel() {
      if (S.somMan || calado() || sumido()) return "nenhum";
      var a = NIVEL[S.aj.som] != null ? S.aj.som : somBase, b = preset().som;
      return NIVEL[b] < NIVEL[a] ? b : a;
    }
    function somIntervalo() {
      var pm = porMin(), m = minutos();
      return intervalo * (pm >= 60 ? 3 : pm >= 25 ? 2 : 1) * (m >= 180 ? 1.5 : 1);
    }

    var api = {
      /* chegou mensagem no chat: conta o movimento e marca o começo da live */
      msg: function () {
        var t = now(), mudou = false;
        if (S.ult != null && t - S.ult > GAP) {              // a live anterior acabou: o modo escolhido na mão não vale para a próxima
          S.inicio = null;
          if ((S.manual && !fixoNoLink) || S.calado || S.sumido || S.falaMan || S.somMan) {
            if (!fixoNoLink) S.manual = null;
            S.calado = 0; S.sumido = 0; S.falaMan = null; S.somMan = null; guardar(); mudou = true;
          }
        }
        if (S.inicio == null) S.inicio = t;
        S.ult = t; S.msgs.push(t);
        if (S.msgs.length > 600) S.msgs.splice(0, S.msgs.length - 600);
        return mudou;
      },
      comecou: function (t) { S.inicio = t != null ? t : now(); },
      /* a Twitch avisou a categoria/título (conexão oficial). Devolve true se o tipo de live mudou. */
      categoria: function (nome, titulo) {
        var antes = modo();
        if (nome != null && S.categoria && semAcento(nome) !== semAcento(S.categoria) && S.manual && !fixoNoLink) { S.manual = null; guardar(); }   // trocou de categoria: o modo na mão já era
        if (nome != null) S.categoria = String(nome);
        if (titulo != null) S.titulo = String(titulo);
        var d = deduzir(); S.auto = d[0]; S.motivo = d[1];
        return modo() !== antes;
      },
      /* escolha na mão: "filme", "jogo", "conversa", "irl" ou "auto". Devolve o modo que ficou, ou null se não entendeu. */
      escolher: function (txt, semGuardar) {
        var a = semAcento(txt).split(/\s+/)[0];
        if (!a) return null;
        if (a === "auto" || a === "automatico" || a === "normal") { S.manual = null; fixoNoLink = false; guardar(); return modo(); }
        var m = MODOS[a] ? a : APELIDO[a];
        if (!m) return null;
        S.manual = m; fixoNoLink = false;
        if (!semGuardar) guardar();
        return m;
      },
      modo: modo, preset: preset, nome: function (m) { return NOMES[m || modo()] || m; },
      manual: function () { return !!S.manual; },
      minutos: minutos, porMin: porMin,
      /* multiplicador de quanto ele fala agora (1 = normal) */
      fala: function () {
        if (calado() || sumido()) return 0;
        return Math.round(preset().fala * (S.aj.fala > 0 ? S.aj.fala : 1) * (S.falaMan || 1) * faixa(CANS, minutos()) * faixa(MULT, porMin()) * 100) / 100;
      },
      desafios: function () { return preset().desafios !== false && S.aj.desafios !== false && !calado() && !sumido(); },
      passeio: function () { return preset().passeio !== false && S.aj.passeio !== false && !calado() && !sumido(); },
      /* o painel do streamer mudou alguma coisa (core/ajustes.js). Campo ausente = volta ao padrão. Devolve true se o tipo de live mudou. */
      ajustar: function (a) { var antes = modo(); S.aj = a || {}; return modo() !== antes; },
      /* ORDENS do streamer/mod pelo nome ("Bolota, fica quieto"). min = por quantos minutos (0 = até a live acabar).
         calar · falar · falamenos · falamais · falanormal · semsom · comsom · sumir · voltar */
      ordem: function (acao, arg) {
        var t = now(), min = Math.max(0, Math.min(600, parseInt(arg, 10) || 0)), ate = t + (min ? min * MIN : ATE_O_FIM), saiu = false;
        /* "pode falar" e "volta ao normal" no meio do filme: o streamer quer o mascote falando, então o filme acaba.
           (No teste de voz do Gabriel, 02/12, ele ficou preso no filme mandando "voltar".) Se o filme veio sozinho
           (categoria ou título da live), fica em conversa até a próxima live. */
        function sairDoFilme() {
          if (!preset().cinema) return false;
          S.manual = null; fixoNoLink = false;
          if (preset().cinema) S.manual = "conversa";
          return true;
        }
        if (acao === "calar") S.calado = ate;
        else if (acao === "falar") { S.calado = 0; saiu = sairDoFilme(); }
        else if (acao === "falamenos") { S.falaMan = 0.5; S.calado = 0; }
        else if (acao === "falamais") { S.falaMan = 1.5; S.calado = 0; }
        else if (acao === "falanormal") { S.falaMan = null; S.calado = 0; S.sumido = 0; saiu = sairDoFilme(); }    // "volta ao normal": tudo de volta
        else if (acao === "semsom") S.somMan = "nenhum";
        else if (acao === "comsom") S.somMan = null;
        else if (acao === "sumir") S.sumido = ate;
        else if (acao === "voltar") { S.sumido = 0; S.calado = 0; }
        else return null;
        guardar();
        return { acao: acao, min: acao === "calar" || acao === "sumir" ? min : 0, calado: calado(), sumido: sumido(), saiuDoFilme: saiu };
      },
      calado: calado, sumido: sumido,
      cinema: function () { return !!preset().cinema; },
      /* pode tocar este efeito agora? p = a performance que está acontecendo (ou null) */
      som: function (p, nome) {
        var n = somNivel(), t = now();
        if (n === "nenhum") { S.calados++; return false; }
        if (n === "tudo") { S.tocados++; return true; }
        if (!grande(p)) { S.calados++; return false; }
        if (p.id != null && p.id === S.somId) { S.tocados++; return true; }       // os sons do MESMO evento tocam juntos
        if (t - S.somEm < somIntervalo()) { S.calados++; return false; }
        S.somId = p.id != null ? p.id : null; S.somEm = t; S.tocados++;
        return true;
      },
      /* a vozinha (um blip por letra) */
      voz: function () { return (S.aj.voz != null ? !!S.aj.voz : vozLigada) && somNivel() !== "nenhum"; },
      somNivel: somNivel, somIntervalo: somIntervalo,
      estado: function () {
        return { modo: modo(), manual: !!S.manual, motivo: S.manual ? "na mão" : (S.motivo || "padrão"), categoria: S.categoria, fala: api.fala(),
                 som: somNivel(), voz: api.voz(), intervaloMs: Math.round(somIntervalo()), min: Math.round(minutos()), porMin: porMin(), tocados: S.tocados, calados: S.calados,
                 calado: calado(), sumido: sumido(), falaMan: S.falaMan, semSom: !!S.somMan };
      }
    };
    return api;
  };
  M.ritmoModos = PADRAO; M.ritmoCategorias = CATEGORIAS;
  if (typeof module !== "undefined" && module.exports) module.exports = { createRitmo: M.createRitmo, grande: grande, nivelDe: nivelDe };
})(typeof window !== "undefined" ? window : globalThis);
