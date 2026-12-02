/* ==================================================================
   core/nome-mascote.js — O NOME, ESCOLHIDO ANTES DE NASCER
   O nome é o gatilho de tudo: o chat chama por ele ("Pipoca, come
   pizza") e o streamer também, por voz ("Pipoca, fica quieto"). Por isso
   cada streamer escolhe o seu antes de chocar (não tem nome pronto), e a
   página já avisa:
   - nome curto demais ou palavra comum no chat (ele atenderia sem ser
     chamado) → não deixa chocar;
   - nome que o reconhecedor de voz não conhece → pode chocar (no chat
     funciona igual), mas sugere um "apelido de voz" para os comandos
     falados.
   Usado pelo site (site/index.html) e pela página de adoção (nascer.html).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var COMUNS = /^(chat|live|gente|galera|mano|cara|bot|mod|mods|oi|ola|sim|nao|boa|bom|kkk|amor|deus|vida|jogo|sub|pix|meta|top|eu|ele|ela|voce|streamer|mascote|bicho|boneco|tchau|obrigado|valeu|mascotinho)$/;
  /* sugestões: todas conhecidas pelo reconhecedor de voz (o teste confere) e raras no chat */
  var SUGESTOES = ["Pipoca", "Biscoito", "Bolinha", "Pirata", "Faísca", "Torresmo", "Coxinha", "Pudim", "Chiclete", "Rapadura", "Trovão", "Pixel",
                   "Tico", "Fubá", "Cacau", "Farofa", "Tampinha", "Pastel", "Cocada", "Jujuba", "Pamonha", "Mingau", "Biruta", "Fofura", "Gororoba",
                   "Cuscuz", "Tapioca", "Rabisco", "Pingo", "Foguete", "Graveto", "Chumbinho", "Croquete", "Marreco", "Tatu", "Gnomo", "Duende", "Dragão"];
  function semAcento(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  M.limpaNomeMascote = function (s) { return String(s || "").replace(/[<>"&!@#?]/g, "").replace(/\s+/g, " ").trim().slice(0, 16); };

  /* nome → { ok, aviso, voz } ; temPalavra(w) (opcional) diz se o reconhecedor de voz conhece a palavra */
  M.avaliarNome = function (nome, temPalavra) {
    var n = M.limpaNomeMascote(nome), p = semAcento(n).split(/[^a-z0-9]+/).filter(Boolean)[0] || "";
    var r = { nome: n, ok: false, aviso: "", voz: null };
    if (!n) { r.aviso = "Escolha um nome para ele: é por ele que o chat (e a sua voz) chama."; return r; }
    if (p.length < 3) { r.aviso = "Nome muito curto: todo pedido começa por ele, e com duas letras fica fácil alguém chamar sem querer."; return r; }
    if (COMUNS.test(p)) { r.aviso = "\"" + n + "\" é palavra comum no chat: ele ia achar que estão falando com ele o tempo todo."; return r; }
    r.ok = true;
    if (temPalavra && M.nomeNaVoz && temPalavra("pipoca") != null) r.voz = M.nomeNaVoz(n, temPalavra);
    return r;
  };
  M.sugerirNome = function (rng, evitar) {
    var l = SUGESTOES.filter(function (s) { return s !== evitar; });
    return l[Math.floor((rng || Math.random)() * l.length)];
  };
  M.sugestoesDeNome = SUGESTOES;

  /* carrega o vocabulário do reconhecedor só quando a pessoa começa a digitar o nome (418 KB; o resto da página não espera) */
  var carregando = null;
  M.carregarPalavrasVoz = function (url) {
    if (M.palavrasVoz) return Promise.resolve(true);
    if (!carregando) carregando = new Promise(function (ok) {
      var s = document.createElement("script"); s.src = url; s.async = true;
      s.onload = function () { ok(!!M.palavrasVoz); }; s.onerror = function () { ok(false); };
      document.head.appendChild(s);
    });
    return carregando;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = { avaliarNome: M.avaliarNome, sugerirNome: M.sugerirNome, sugestoesDeNome: SUGESTOES };
})(typeof window !== "undefined" ? window : globalThis);
