/* ==================================================================
   core/ordens.js — FALAR COM ELE PELO NOME
   Todo comando começa pelo nome que o streamer deu ao mascote:

       Bolota piada            Bolota, conta uma piada
       Bolota come pizza       !bolota alimentar pizza
       Bolota, fica quieto     (streamer/mod)
       Bolota modo filme       (streamer/mod)

   Este arquivo só TRADUZ: recebe o texto do chat e, se ele começa pelo
   nome e pede alguma coisa que o mascote sabe fazer, devolve o comando
   interno equivalente. Quem executa (e confere quem pode) continua sendo
   o motor e o cérebro. Se começa pelo nome e não é pedido nenhum, não
   traduz: vira conversa normal ("oi Bolota, tudo bem?").

   O nome que vale é o da adoção (nome= no link). Se ele tiver mais de
   uma palavra ("Bolota da Silva"), a primeira também serve ("Bolota").
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  var B = "(^|[^a-z0-9])", E = "([^a-z0-9]|$)";
  function re(alts) { return new RegExp(B + "(" + alts + ")" + E); }

  /* PEDIDOS EM PORTUGUÊS → comando. A ordem importa: o primeiro que casar ganha.
     alvo: "ord:x" ordem de controle (streamer/mod) · "br:x" brincadeira/cuidado do cérebro · "eng:!x" comando do motor
     arg(m, resto): texto extra para o comando (minutos, comida, lado da moeda...) */
  function minutos(resto) { var m = /(\d{1,3})\s*(min|minuto|minutos|m)\b/.exec(resto) || /por (\d{1,3})\b/.exec(resto); return m ? String(Math.max(1, Math.min(600, parseInt(m[1], 10)))) : ""; }
  var FRASES = [
    // ---- controle (streamer e mods) ----
    [re("volta a falar|pode falar|pode voltar a falar|pode conversar|fala de novo|acabou o silencio|fim do silencio|solta a voz|desmuta|pode abrir a boca"), "ord:falar"],
    [re("fala menos|menos papo|menos conversa|menos falacao|fala pouco|mais quieto|pega leve|maneira ai"), "ord:falamenos"],
    [re("fala mais|mais papo|mais conversa|pode falar mais|solta a lingua|anima esse chat|anima ai"), "ord:falamais"],
    [re("fala normal|volta ao normal|ritmo normal|pode voltar ao normal"), "ord:falanormal"],
    [re("silencio|quieto|quietinho|calado|caladinho|shh+|xiu+|psiu|cala a boca|cala boca|para de falar|nao fala|fecha a boca|boca fechada|fica mudo|fica na sua|sem falar"), "ord:calar", minutos],
    [re("sem som|tira o som|desliga o som|sem barulho|corta o som|som off"), "ord:semsom"],
    [re("com som|liga o som|pode fazer som|pode fazer barulho|som on"), "ord:comsom"],
    [re("some|suma|sumir|se esconde|esconde|esconder|vaza|sai daqui|sai da tela|sai da frente|desaparece|da licenca"), "ord:sumir", minutos],
    [re("aparece|aparecer|pode voltar|volta|voltar|cade voce|cade vc|vem ca|vem aqui|pode aparecer"), "ord:voltar"],
    [re("modo (jogo|game|conversa|papo|filme|cinema|react|irl|rua|auto|automatico|normal)"), "br:modo", function (r, m) { return m[2].replace(/^modo /, ""); }],
    [re("hora do filme|vamos (ver|assistir)|vou (ver|assistir)|bora (ver|assistir)|vai comecar o (filme|react|episodio)|hora do react"), "br:modo", function () { return "filme"; }],
    [re("acabou o (filme|react|episodio)|fim do filme|chega de filme|sai do (modo )?filme"), "br:modo", function () { return "auto"; }],
    [re("vamos jogar|bora jogar|hora de jogar|vou jogar"), "br:modo", function () { return "jogo"; }],
    [re("vamos conversar|bora conversar|hora do papo"), "br:modo", function () { return "conversa"; }],
    [re("vai dormir|dorme|dormir|descansa|tira um cochilo|tira uma soneca"), "eng:!dormir"],
    [re("acorda|acordar|levanta"), "eng:!acordar"],
    [re("faz festa|festa|comemora|bora comemorar"), "eng:!festa"],
    [re("leva um susto|se assusta|susto|assusta"), "eng:!susto"],
    [re("evolui|evoluir|evolua|pode evoluir"), "eng:!evoluir"],
    [re("revive|reviver|renasce|renascer|ressuscita|volta a viver"), "raw:!reviver"],
    [re("quem disse|quem falou isso"), "br:quemdisse"],
    [re("desafio|faz um desafio|solta um desafio|joguinho"), "br:desafio"],
    // ---- todo mundo ----
    [re("ha quanto tempo|quanto tempo de live|quantas horas de live|tempo de live|uptime"), "br:resumo"],
    [re("danca|dance|dancar|dancinha|rebola"), "eng:!dance"],
    [re("piada|me faz rir|conta uma"), "br:piada"],
    [re("cara ou coroa|joga a moeda|moeda"), "br:moeda"],
    [re("joga o dado|rola o dado|dado"), "br:dado", function (r) { var m = /\b(\d{1,3})\b/.exec(r); return m ? m[1] : ""; }],
    [re("conselho"), "br:conselho"],
    [re("cantada"), "br:cantada"],
    [re("minha sorte|sorte|previsao"), "br:sorte"],
    [re("quanto falta (pra|para|pro) (a )?meta|como (ta|esta) a meta|a meta|meta"), "br:meta"],
    [re("que jogo e (esse|este|isso)|qual (e )?o jogo|que jogo|nome do jogo"), "br:jogo"],
    [re("clima|como (ta|esta) o chat"), "br:clima"],
    [re("aura"), "br:aura"],
    [re("resumo|como (ta|esta|foi) a live"), "br:resumo"],
    [re("recordes|recorde"), "br:recordes"],
    [re("lembranca|lembra de alguma coisa|do que voce lembra|do que vc lembra"), "br:lembra"],
    [re("bordao|bordoes"), "br:bordao"],
    [re("quem (ta|esta) (aqui|ativo|no chat)|quem mais fala|ativos"), "br:ativos"],
    [re("sobre o canal|conhece o canal|o que (voce|vc) sabe do canal"), "br:canal"],
    [re("quem (e|eh) (voce|vc|tu)|o que (voce|vc|tu) (e|eh)|de onde (voce|vc|tu) (veio|saiu)|onde (eu )?(pego|consigo|acho|arrumo) (um|uma|outro)( (igual|desse|assim))?"), "br:quemsou"],
    [re("cardapio|o que (voce|vc) come|menu"), "br:cardapio"],
    // as necessidades dele: uma só ("Bolota fome", "como tá a limpeza?") ou todas ("Bolota geral")
    [re("como (voce|vc) (ta|esta) de (fome|barriga|comida)|como (ta|esta) (a |sua |tua )?(fome|barriga)|fome|barriga"), "br:medidor", function () { return "barriga"; }],
    [re("como (voce|vc) (ta|esta) de (banho|limpeza|higiene)|como (ta|esta) (a |sua |tua )?(limpeza|higiene)|limpeza|higiene|sujeira"), "br:medidor", function () { return "limpeza"; }],
    [re("como (ta|esta) (a |sua |tua )?diversao|diversao|tedio"), "br:medidor", function () { return "diversao"; }],
    [re("como (ta|esta) (o |a |seu |sua )?(afeto|carencia)|afeto|carencia"), "br:medidor", function () { return "carinho"; }],
    [re("geral|no geral|status geral|barras|barrinhas|medidores|necessidades|painel|como (voce|vc) (ta|esta) de tudo"), "br:painel"],
    [re("toma (um )?banho|vai tomar banho|banho|se lava"), "br:banho"],
    [re("bebe (uma |um pouco de )?agua|toma (uma )?agua|agua"), "br:beber"],
    [re("pega pega|pega-pega|vamos brincar|bora brincar|brinca|brincar|joga bola|bola"), "br:brincar"],
    [re("carinho|cafune|afago|colinho"), "br:carinho"],
    [re("nana|nanar|ninar|hora de nanar"), "br:ninar"],
    // "come pizza", "toma um café": só vale se a comida existir no cardápio (senão é conversa: "quer casar comigo?")
    [re("come|comer|toma|prova|experimenta|quer|aceita|pega)\\s+(um |uma |o |a |esse |essa |uns |umas )?([a-z]{3,}(\\s[a-z]{2,}){0,2}"), "br:alimentar", function (r, m) { return m[4] || ""; }, "comida"],
    [re("ta com fome|quer comer|hora de comer|come alguma coisa|papa"), "br:alimentar"],
    [re("ajuda|help|comandos|o que (voce|vc) (faz|sabe fazer)|como (eu )?falo com (voce|vc)"), "br:comandos"]
  ];

  /* palavras que podem vir antes do pedido sem deixar de ser pedido */
  var ENCHE = /^(por favor|pfv|pf|ai|ae|ei|ow|oh|agora|entao|vai|bora|voce|vc|tu|pode|poderia|consegue|me|nos|faz|faca|da|manda|solta|conta|fica|ficar|fique|quer|quero|queria|que|eu|um|uma|uns|o|a|em|no|na|de|bem|muito|so|pouco|mais|la|ja)([\s,]+|$)/;
  var COM_ARG = /^(alimentar|comida|dar|feed|ship|zoar|elogio|abraco|hug|nome|pergunta|8ball|ppt|dado|modo|meta|pesquisar|wiki|raid|cinema|naocitar|podecitar)$/;
  var SO_CONVERSA = /^(oi)$/;                                      // "Bolota oi" é cumprimento: quem responde é a conversa

  M.createOrdens = function (o) {
    o = o || {};
    var nome = norm(o.petName || "mascote");
    var compacto = nome.replace(/[^a-z0-9]/g, "");
    var primeiro = nome.split(/[^a-z0-9]+/).filter(Boolean)[0] || compacto;
    var gatilhos = [nome, compacto, primeiro].filter(function (g, i, a) { return g && g.length >= 2 && a.indexOf(g) === i; })
                     .sort(function (a, b) { return b.length - a.length; });
    var RG = gatilhos.map(function (g) { return new RegExp("^[!@]?" + esc(g) + "(?![a-z0-9])[\\s,:;.!?-]*"); });
    var ehCerebro = o.ehCerebro || function () { return false; };       // (palavra) → é comando/ação do cérebro?
    var motor = o.motor || {};                                           // tabela de comandos do motor: { "!dance": {...} }
    var MOTOR = {}; for (var k in motor) MOTOR[norm(k)] = k;
    var consulta = o.consulta || function () { return false; };            // o streamer ligou as perguntas com fonte?
    var ehComida = o.ehComida || function (w) { return !!(M.findComida && (M.findComida(w.replace(/\s+/g, "")) || M.findComida(w.split(" ")[0]))); };

    /* o texto começa pelo nome? devolve o que vem depois (ou null) */
    function depoisDoNome(texto) {
      var n = norm(texto).replace(/\s+/g, " ");
      for (var i = 0; i < RG.length; i++) { var m = RG[i].exec(n); if (m) return n.slice(m[0].length).trim(); }
      return null;
    }
    /* Quem não é mod pedindo coisa de mod: melhor virar conversa do que sumir sem resposta ("Bolota volta aqui", "Bolota dorme").
       A exceção é mandar calar: essa ele faz questão de recusar em voz alta. rank indefinido = traduz tudo (quem chama confere depois). */
    var SO_MOD = { modo: 1, desafio: 1, quemdisse: 1 };
    function monta(alvo, arg, rank) {
      var p = alvo.split(":"), tipo = p[0], c = p.slice(1).join(":");
      if (rank != null && rank < 3) {
        if (tipo === "ord" && c !== "calar") return null;
        if (tipo === "raw") return null;
        if (tipo === "br" && SO_MOD[c]) return null;
        if (tipo === "eng") { var quem = (motor[c] || {}).who; if (quem === "mod" || (quem === "sub" && rank < 1)) return null; }
      }
      if (tipo === "eng" || tipo === "raw") return { texto: (c + (arg ? " " + arg : "")).trim(), tipo: tipo === "eng" ? "motor" : "palco", acao: c.replace(/^!/, "") };
      return { texto: ("!" + compacto + " " + c + (arg ? " " + arg : "")).trim(), tipo: tipo === "ord" ? "ordem" : "cerebro", acao: c };
    }
    /* texto do chat → { texto: comando interno, tipo, acao } ou null (não era pedido pelo nome) */
    function traduzir(texto, rank) {
      var resto = depoisDoNome(texto);
      if (resto == null || !resto || resto.length > 90) return null;
      var partes = resto.split(/\s+/), tok = partes[0].replace(/^!/, "").replace(/[.,!?;:]+$/, ""), args = partes.slice(1).join(" ");
      // 1) o nome do comando, direto: "Bolota piada", "!bolota alimentar pizza", "Bolota susto".
      //    Só quando é a palavra sozinha, ou um comando que leva complemento; senão é frase ("Bolota top demais você").
      var sozinho = partes.length === 1, leva = COM_ARG.test(tok) || partes[0].charAt(0) === "!";
      if (tok && !SO_CONVERSA.test(tok) && (sozinho || leva)) {
        if (MOTOR["!" + tok]) return monta("eng:" + MOTOR["!" + tok], args, rank);
        if (tok === "reviver") return monta("raw:!reviver", "", rank);
        if (ehCerebro(tok)) return monta("br:" + tok, args, rank);
      }
      // pergunta com fonte: "pesquisa X" sempre; "quem foi X?" só se o streamer ligou a consulta (senão é conversa)
      var mq = /^(pesquisa|pesquise|pesquisar|procura|procure|wiki|wikipedia|google|googla)\s+(sobre\s+|o que e\s+|quem (foi|e)\s+)?(.{2,})$/.exec(resto);
      if (mq) return monta("br:pesquisar", mq[4].replace(/[?!.]+$/, ""), rank);
      if (consulta()) {
        mq = /^(quem foi|quem e|quem era|o que e|o que foi|o que significa|onde fica|quando foi)\s+(.{3,})$/.exec(resto);
        if (mq && !/^(voce|vc|tu|eu|ele|ela|o streamer|a streamer|o chefe|esse|essa|isso|aquilo|o melhor|a melhor|o mais|a mais)([^a-z]|$)/.test(mq[2])) return monta("br:pesquisar", resto.replace(/[?!.]+$/, ""), rank);
      }
      // 2) pedido em português: "Bolota, fica quieto por 10 minutos". O pedido tem de estar no COMEÇO da frase
      //    (depois de "por favor", "você pode"...): "Bolota, você gosta de festa?" é conversa, não ordem.
      var ini = 0, mm;
      while ((mm = ENCHE.exec(resto.slice(ini)))) ini += mm[0].length;
      for (var i = 0; i < FRASES.length; i++) {
        var m = FRASES[i][0].exec(resto);
        if (!m || m.index + m[1].length > ini) continue;
        var arg = FRASES[i][2] ? FRASES[i][2](resto, m) : "";
        if (FRASES[i][3] === "comida" && !(arg && ehComida(arg))) continue;
        var feito = monta(FRASES[i][1], arg, rank);
        if (feito) return feito;
        return null;                                        // era pedido de mod vindo de espectador: vira conversa
      }
      return null;
    }
    return { traduzir: traduzir, depoisDoNome: depoisDoNome, gatilhos: gatilhos, prefixo: "!" + compacto,
             /* a mensagem já é um comando com o nome na frente ("!bolota piada", "!mascote piada")? */
             comNome: function (texto) { var n = norm(texto); return n === "!" + compacto || n.indexOf("!" + compacto + " ") === 0 || n === "!mascote" || n.indexOf("!mascote ") === 0; } };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createOrdens: M.createOrdens };
})(typeof window !== "undefined" ? window : globalThis);
