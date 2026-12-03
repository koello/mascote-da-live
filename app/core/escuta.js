/* ==================================================================
   core/escuta.js — COMANDOS DE VOZ DO STREAMER
   O streamer fala com o mascote pelo microfone, do mesmo jeito que o
   chat escreve:  "Bolota, fica quieto"  ·  "Bolota modo filme".

   Como funciona (e por que é leve):
   - o reconhecimento roda no próprio computador (Vosk, ver voz/ouvido.js);
     o áudio não sai da máquina e nada é gravado;
   - o reconhecedor só conhece uma LISTA FECHADA de frases: o nome do
     mascote seguido de um comando. Fala comum vira "[unk]" e é ignorada.
     Isso deixa ele preciso (o nome no começo da frase é o que mais se
     perde no modo livre) e barato;
   - o que foi ouvido vira o texto que o chat escreveria ("Bolota fica
     quieto") e entra no MESMO tradutor do chat (core/ordens.js), como
     mensagem do streamer. Tudo o que o chat já faz funciona por voz.

   Este arquivo é só lógica (testável em node): monta a lista de frases,
   confere o que voltou do reconhecedor e devolve o comando. Também diz
   se o nome escolhido na adoção dá para ser chamado por voz.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  /* COMANDOS DE VOZ PADRÃO (nível 1: só o mascote, nada na Twitch).
     [o que o streamer fala, o que entra no tradutor do chat (vazio = a própria frase)]
     Só palavras que o modelo de português conhece (o teste confere contra o vocabulário). */
  var COMANDOS = [
    // silêncio e ritmo
    ["fica quieto"], ["fica calado"], ["silêncio"], ["cala a boca"],
    ["pode falar"], ["volta a falar"],
    ["fala menos"], ["fala mais"], ["volta ao normal"],
    ["sem som"], ["com som"],
    // aparecer e sumir
    ["some"], ["se esconde"], ["sai da tela"], ["volta"], ["aparece"],
    // tipo de live
    ["modo jogo"], ["modo conversa"], ["modo filme"], ["modo cinema"], ["modo rua", "modo irl"], ["modo automático", "modo auto"], ["modo normal", "modo auto"],
    ["vamos ver um filme"], ["acabou o filme"], ["chega de filme", "acabou o filme"], ["vamos jogar"], ["vamos conversar"],
    // cuidar dele
    ["banho"], ["brincar"], ["carinho"], ["dorme"], ["acorda"],
    ["come pizza"], ["come hambúrguer"], ["come sushi"], ["come miojo"], ["come pipoca"], ["come brigadeiro"], ["come sorvete"],
    ["come maçã"], ["come banana"], ["come salada"], ["toma café"], ["toma água"],
    ["geral"], ["fome"], ["limpeza"], ["diversão"],
    // brincadeiras
    ["festa"], ["dança"], ["piada"], ["leva um susto"], ["cara ou coroa"], ["joga o dado"],
    // meta (o valor vem falado: "Bolota meta quinhentos reais")
    ["meta"], ["como tá a meta"],
    // conversa
    ["oi"], ["quem é você"], ["resumo"]
  ];

  /* números falados → dígitos ("quinhentos e vinte" → 520; "dois mil" → 2000) */
  var UNID = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, "três": 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
    onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
    cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600,
    setecentos: 700, oitocentos: 800, novecentos: 900 };
  var NUMEROS = Object.keys(UNID).concat(["mil", "e", "reais", "real"]);
  function ehNumero(w) { return UNID[w] != null || w === "mil"; }
  /* lê números por extenso a partir de toks[i]; devolve { n, fim } ou null */
  function lerNumero(toks, i) {
    var total = 0, grupo = 0, viu = false, j = i;
    while (j < toks.length) {
      var w = toks[j];
      if (UNID[w] != null) { grupo += UNID[w]; viu = true; j++; continue; }
      if (w === "mil") { total += (grupo || 1) * 1000; grupo = 0; viu = true; j++; continue; }
      if (w === "e" && viu && j + 1 < toks.length && ehNumero(toks[j + 1])) { j++; continue; }
      break;
    }
    return viu ? { n: total + grupo, fim: j } : null;
  }
  M.numeroFalado = function (txt) { var t = String(txt || "").toLowerCase().split(/\s+/).filter(Boolean), r = lerNumero(t, 0); return r && r.fim === t.length ? r.n : null; };

  function limpa(s) { return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9à-öø-ÿ\s-]/g, " ").replace(/\s+/g, " ").trim(); }

  /* O nome dá para ser chamado por voz? temPalavra(w) diz se o modelo conhece a palavra.
     Usa o nome inteiro (até 2 palavras) se o modelo conhece todas; senão a primeira palavra; senão não dá. */
  M.nomeNaVoz = function (nome, temPalavra) {
    var ws = limpa(nome).split(" ").filter(Boolean), fora = ws.filter(function (w) { return !temPalavra(w); });
    if (!ws.length) return { ok: false, chamada: "", faltam: [] };
    if (!fora.length && ws.length <= 2) return { ok: true, chamada: ws.join(" "), faltam: [] };
    if (temPalavra(ws[0]) && ws[0].length >= 3) return { ok: true, chamada: ws[0], faltam: fora };
    return { ok: false, chamada: "", faltam: fora };
  };

  /* o texto que entra no tradutor do chat para cada frase falada */
  var PARA = {}; COMANDOS.forEach(function (c) { PARA[c[0]] = c[1] || c[0]; });
  var FIRME = { "modo filme": 1, "modo cinema": 1, "vamos ver um filme": 1 };
  var FRASES = COMANDOS.map(function (c) { return c[0].split(" "); }).sort(function (a, b) { return b.length - a.length; });

  /* o: { petName, chamada (apelido de voz já conferido; senão usa o nome), now, repeteMs, confMin } */
  M.createEscuta = function (o) {
    o = o || {};
    var chamada = limpa(o.chamada || o.petName || "").split(" ").filter(Boolean);
    var petName = String(o.petName || chamada.join(" ") || "mascote").trim();
    var REPETE = o.repeteMs != null ? o.repeteMs : 2500, CONF = o.confMin != null ? o.confMin : 0.5, MEDIA = o.confMedia != null ? o.confMedia : 0.65;
    var now = o.now || function () { return Date.now(); };
    var ultimo = { frase: "", t: -1e12 };

    /* a lista fechada que vai para o reconhecedor: "bolota fica quieto", ..., os números e "[unk]" (o resto do mundo) */
    function gramatica() {
      if (!chamada.length) return [];
      var c = chamada.join(" ");
      return COMANDOS.map(function (x) { return c + " " + x[0]; }).concat(NUMEROS, ["[unk]"]);
    }
    /* resultado do reconhecedor ({ text, result: [{word, conf}] } ou só o texto) → { texto, frase, voz: true } ou null */
    function ouviu(res) {
      if (!chamada.length || res == null) return null;
      var text = typeof res === "string" ? res : (res.text || "");
      var palavras = (res && res.result) || null;
      var toks = limpa(text.replace(/\[unk\]/g, " | ")).split(" ").filter(Boolean);
      for (var i = 0; i + chamada.length <= toks.length; i++) {
        var achouNome = true;
        for (var k = 0; k < chamada.length; k++) if (toks[i + k] !== chamada[k]) { achouNome = false; break; }
        if (!achouNome) continue;
        var ini = i + chamada.length;
        for (var f = 0; f < FRASES.length; f++) {
          var fr = FRASES[f], ok = true;
          for (var q = 0; q < fr.length; q++) if (toks[ini + q] !== fr[q]) { ok = false; break; }
          if (!ok) continue;
          var falada = fr.join(" "), cmd = PARA[falada], fim = ini + fr.length;
          if (falada === "meta") {                                  // "meta quinhentos reais" → "meta 500 reais"; "meta" sozinho = quanto falta
            var num = lerNumero(toks, fim);
            // na voz o único valor é dinheiro, e o "reais" do fim às vezes se perde: vai sempre "reais" (com meta já criada, só atualiza)
            if (num) { cmd = "meta " + num.n + " reais"; fim = num.fim; if (toks[fim] === "reais" || toks[fim] === "real") fim++; }
          }
          // confiança: o reconhecedor devolve uma nota por palavra; nome + comando precisam estar firmes
          if (palavras && palavras.length) {
            var alvo = toks.slice(i, fim), notas = [];
            for (var p = 0, a = 0; p < palavras.length && a < alvo.length; p++) {
              if (limpa(palavras[p].word) === alvo[a]) { notas.push(+palavras[p].conf || 0); a++; }
              else if (a > 0) { a = 0; notas = []; if (limpa(palavras[p].word) === alvo[0]) { notas.push(+palavras[p].conf || 0); a = 1; } }
            }
            if (notas.length === alvo.length) {         // média firme E nenhuma palavra chutada ("o bolota é muito engraçado" → "bolota meta", com meta 0.40)
              var media = notas.reduce(function (s, x) { return s + x; }, 0) / notas.length;
              var firme = FIRME[falada] ? 0.15 : 0;      // entrar no filme cala o mascote até alguém tirar: pede mais certeza
              if (media < MEDIA + firme || Math.min.apply(null, notas) < CONF + firme) return null;
            }
          }
          var t = now();
          if (cmd === ultimo.frase && t - ultimo.t < REPETE) return null;     // o mesmo pedido repetido em seguida: uma vez só
          ultimo = { frase: cmd, t: t };
          return { texto: petName + " " + cmd, frase: falada, comando: cmd, voz: true };
        }
      }
      return null;
    }
    return { gramatica: gramatica, ouviu: ouviu, chamada: chamada.join(" "), ativo: chamada.length > 0, comandos: COMANDOS.map(function (c) { return c[0]; }) };
  };
  M.comandosDeVoz = COMANDOS.map(function (c) { return c[0]; });

  /* o vocabulário do modelo (voz/palavras-pt.js, carregado só quando precisa): a palavra existe para o reconhecedor? */
  var VOC = null;
  M.temPalavraVoz = function (w) {
    if (!VOC) {
      if (!M.palavrasVoz) return null;                               // ainda não carregou: não dá para dizer
      VOC = new Set(); var prev = "";
      M.palavrasVoz.split("|").forEach(function (x) { var w2 = prev.slice(0, x.charCodeAt(0) - 65) + x.slice(1); VOC.add(w2); prev = w2; });
    }
    return VOC.has(String(w || "").toLowerCase());
  };

  if (typeof module !== "undefined" && module.exports) module.exports = { createEscuta: M.createEscuta, nomeNaVoz: M.nomeNaVoz, numeroFalado: M.numeroFalado, comandosDeVoz: M.comandosDeVoz, temPalavraVoz: M.temPalavraVoz };
})(typeof window !== "undefined" ? window : globalThis);
