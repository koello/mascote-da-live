/* ==================================================================
   pet/species-gosma.js — A ESPÉCIE
   - Corpo e sorteio leve de traços (cada canal ganha um indivíduo).
   - Formas: ele nasce NEUTRO e evolui conforme convive com o chat.
     Cada forma muda o rosto em repouso, detalhes visuais e as falas.
   Marcadores nas falas: {user} {bits} {count} {target} {viewers} {nome}
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  M.species = M.species || {};

  M.species.gosma = {
    id: "gosma",
    nomePadrao: "Gosma",
    corPadrao: "#7f93ab",                         // neutro de nascença; o canal escolhe a cor
    body: { A: 18, Bt: 17, Bb: 12, n: 2.3 },

    variation: {
      A:  [16, 19.5],
      Bt: [15, 21],
      Bb: [11, 13],
      n:  [2.1, 2.6],
      topo: ["nenhum", "antena", "orelhas", "broto", "topete"],
      padrao: ["liso", "liso", "pintas"]
    },

    /* ---------- voz base (forma neutra): seca, irônica, adulta ---------- */
    lines: {
      hello:      ["opa.", "cheguei. finjam que eu sou útil."],
      cheerMega:  ["{bits} bits. {user}, respeito.", "{user} mandou {bits} bits. anotado."],
      subMega:    ["{user} presenteou {count} subs. ok, isso foi muito.", "{count} subs. vou precisar sentar."],
      subMegaGroup: ["{count} subs. calma, gente."],
      raid_in:    ["raid do {user}. fiquem à vontade.", "chegou gente. oi, galera do {user}."],
      raid_out:   ["indo pro {target}. comportem-se lá.", "partiu {target}. levem um abraço."],
      susto:      ["AAAH—", "o que foi ISSO"],
      sustoAfter: ["ninguém viu isso.", "foi estratégico."],
      tired:      ["ok. pausa.", "muita placa hoje."],
      exhausted:  ["eu não fui feito pra isso.", "sindicato dos mascotes, cadê vocês."],
      rest:       ["água.", "intervalo."],
      restDone:   ["voltei."],
      wake:       ["tava só piscando devagar.", "acordado. totalmente."],
      sleep:      ["zzz"],
      firstmsg:   ["gente nova: {user}.", "bem-vindo, {user}. puxa uma cadeira."],
      ambient:    ["@{user}, tô de olho.", "chat tá bom hoje.", "@{user} 👀"],
      notice:     ["chamou?", "presente."],
      cheerup:    ["valeu, {user}. melhorou.", "ok, energia de volta."],
      wave:       ["opa, {user}."],
      happy:      ["...tá, isso foi bom.", "ok. gostei."],
      dance:      ["não conta pra ninguém.", "🎶"],
      love:       ["anotado, {user}."],
      hat:        ["chapéu. elegante."],
      party:      ["festa. ok."],
      evolveStart:["hm? tem algo acontecendo comigo..."],
      // conexão oficial (só os momentos grandes falam; o resto a placa diz)
      feed:       ["valeu pelo lanche, {user}.", "hm. comida. {user}, gostei de você."],
      followMany: ["tá chegando gente. oi.", "seguidores novos. sejam bem-vindos."],
      celebration:["{user} soltou fogos. tá bom.", "ok, isso foi bonito, {user}."],
      customPower:["{user} ativou {title}.", "pedido de {user} anotado."],
      hypeStart:  ["hype train. segurem-se.", "o trem saiu. ninguém desce."],
      hypeEnd:    ["nível {level}. respeito.", "o trem parou no nível {level}. bom trabalho."],
      goalDone:   ["meta batida. quem diria.", "conseguimos. anotado."],
      charity:    ["{user} doou para caridade. gente boa.", "isso sim é bonito, {user}."],
      online:     ["começou. finjam surpresa.", "live no ar. comportem-se."],
      offline:    ["acabou. vou dormir.", "fim. até a próxima."],
      adbreak:    ["intervalo. vou pegar água.", "comercial. já volto."],
      adback:     ["voltei. sentiram falta?", "voltamos. onde a gente tava?"],
      ban:        ["eita. {user} foi de base.", "tchau, {user}."],
      clear:      ["limpei. ninguém viu nada.", "chat zerado."]
    },

    /* ---------- formas (evolução por convivência) ----------
       face: olhos/boca "de repouso", sobrancelhas, extras visuais.
       lines: só o que muda em relação à voz base. */
    forms: {
      neutro: {
        nome: "Neutro",
        face: { eyes: "dot", mouth: "small", happyEyes: "happy", openMouth: "smile", cheeks: false, belly: false, brows: null,
                shape: {} },
        lines: {}
      },
      nojento: {
        nome: "Nojento",
        descricao: "gosmento de verdade: pinga, baba e tem mosca",
        face: { eyes: "goo", eyesR: "goo2", mouth: "tongue", happyEyes: "goo", openMouth: "tongue", cheeks: false, belly: false,
                brows: null, gloss: true, extras: ["warts", "drips", "flies", "drool", "stink"],
                shape: { lumpy: 0.1, sA: 1.08, sBt: 0.9, sBb: 1.1, n: 2.2, sag: 0.08 } },
        lines: {
          hello:      ["*slurp* cheguei", "oi. não encosta em mim. ou encosta."],
          cheerMega:  ["{bits} bits! vou babar em você, {user}", "{user} mandou {bits} bits. tô pingando de emoção"],
          susto:      ["AAAH escorreguei na minha própria gosma", "SLURP?!"],
          exhausted:  ["tô derretendo... literalmente", "virei uma poça"],
          firstmsg:   ["{user}! cuidado onde pisa, tá tudo melado", "bem-vindo, {user}. desculpa a meleca."],
          ambient:    ["@{user} quer um abraço gosmento?", "*pinga*", "@{user} 🪰"],
          love:       ["obrigado, {user}. deixei uma gosma pra você 💚"],
          evolve:     ["evoluí. agora pingo. de nada."]
        }
      },
      baixinho: {
        nome: "Baixinho",
        descricao: "atarracado e invocado",
        face: { eyes: "small", mouth: "flat", happyEyes: "happy", openMouth: "grin", cheeks: false, belly: false,
                brows: { l: "angry", r: "angry" }, eyeSpread: 0.3,
                shape: { sA: 1.05, sBt: 0.8, sBb: 0.85, n: 2.9, feet: 1.05, faceY: 0.74 } },
        lines: {
          hello:      ["cheguei. e não, não sou pequeno.", "opa. olhem pra baixo."],
          cheerMega:  ["{bits} bits! {user}, você é gigante. eu também, por dentro."],
          susto:      ["QUEM FOI??", "VEM AQUI QUE EU TE PEGO"],
          sustoAfter: ["eu ia derrubar ele, tá?", "foi tática."],
          exhausted:  ["perna curta cansa mais, sabia?"],
          firstmsg:   ["{user} chegou. sou eu aqui embaixo."],
          ambient:    ["@{user} tá rindo da minha altura?", "alguém me põe num banquinho"],
          evolve:     ["evoluí. continuo baixinho. algum problema?"]
        }
      },
      alto: {
        nome: "Alto",
        descricao: "esticado, calmo e meio lerdo",
        face: { eyes: "sleepy", mouth: "small", happyEyes: "happy", openMouth: "smile", cheeks: false, belly: false,
                brows: null, eyeSpread: 0.4,
                shape: { sA: 0.74, sBt: 1.5, sBb: 1.0, n: 2.2, legs: 5, tilt: 0.05, faceY: 0.55 } },
        idle: { slow: true },
        lines: {
          hello:      ["...oi. cheguei devagar.", "boa noite lá de cima."],
          cheerMega:  ["{bits} bits... uau. tô vendo daqui de cima, {user}."],
          susto:      ["AAAH— bati a cabeça no teto"],
          tired:      ["preguiça...", "vou sentar um pouco."],
          exhausted:  ["muito longe do chão pra tanta placa"],
          firstmsg:   ["oi, {user}... bem-vindo."],
          ambient:    ["daqui de cima o chat tá bonito.", "@{user}... oi."],
          evolve:     ["evoluí. cresci. muito."]
        }
      },
      zoeiro: {
        nome: "Zoeiro",
        descricao: "chat que ri de tudo e adora um susto",
        face: { eyes: "smug", mouth: "grin", happyEyes: "happy", openMouth: "grin", cheeks: false, belly: false, brows: { l: "flat", r: "up" },
                shape: { tilt: 0.17, sA: 1.02 } },
        idle: { lookEvery: 1200 },
        lines: {
          ban:        ["KKKKK {user} foi de vasco", "F no chat pro {user}"],
          adbreak:    ["intervalo! hora de fofocar", "comercial, aproveitem pra ir no banheiro"],
          hypeStart:  ["TREM DA ZOEIRA PARTIU", "segura que lá vem"],
          hello:      ["voltei, palhaçada pode começar", "cheguei. quem vai passar vergonha hoje?"],
          cheerMega:  ["{user} mandou {bits} bits KKKKK rico demais", "{bits} bits?? {user} tá lavando dinheiro aqui"],
          subMega:    ["{user} comprou {count} subs, alguém interna", "{count} subs KKKKKK vocês são doentes"],
          susto:      ["MEU DEUS DO CÉU", "quem botou isso aí????"],
          sustoAfter: ["foi o chat que gritou, não eu", "eu não caí, eu deitei rápido"],
          exhausted:  ["vocês me odeiam né", "isso é bullying com mascote"],
          firstmsg:   ["{user} chegou na hora errada kkk", "bem-vindo ao hospício, {user}"],
          ambient:    ["@{user} confia", "chat, vocês são uns palhaços (elogio)", "@{user} 🤡"],
          raid_in:    ["raid do {user}! chegaram no lugar errado kkk", "galera do {user}, aqui é zoeira, fiquem"],
          raid_out:   ["indo zoar o {target}, bora", "partiu {target}, não passem vergonha (passem sim)"],
          evolve:     ["evoluí. virei zoeiro. culpa de vocês."]
        }
      },
      carinhoso: {
        nome: "Carinhoso",
        descricao: "chat que dá carinho, !pet e muito 💜",
        face: { eyes: "big", mouth: "cat", happyEyes: "happy", openMouth: "open", cheeks: true, cheeksAlways: true, belly: true, brows: null,
                extras: ["ahoge"], hideTopo: true, eyeSpread: 0.4,
                shape: { sA: 0.92, sBt: 0.86, sBb: 0.95, n: 2.0, feet: 0.8, faceY: 0.8 } },
        lines: {
          feed:       ["nhac! obrigado, {user} 💜", "que delícia, {user}!"],
          ban:        ["ai, {user}... se comporta da próxima vez.", "tadinho do {user}."],
          hello:      ["oi gente! 💚", "cheguei! senti saudade 👋"],
          cheerMega:  ["{bits} BITS?! {user}, eu te amo 😭💜", "UAU!! {user} mandou {bits} bits!! 😱"],
          subMega:    ["{user} presenteou {count} subs!!! 😭🎉", "{count} SUBS DE UMA VEZ?! 🎉🎉"],
          tired:      ["ufa... calma gente 😅"],
          exhausted:  ["*ofegando* vocês vão me matar 😵"],
          firstmsg:   ["bem-vindo(a), {user}! 👋💚", "gente nova! oi, {user} 💚"],
          ambient:    ["oi @{user}! 👋", "amo esse chat 💚", "@{user} tá aí? 💚"],
          love:       ["também te amo, {user} 💜"],
          happy:      ["*ronrona* 😊", "hihi 💚"],
          evolve:     ["evoluí! vocês me encheram de carinho 💚"]
        }
      },
      gamer: {
        nome: "Gamer",
        descricao: "chat de hype, gg e jogada de pro",
        face: { eyes: "open", mouth: "flat", happyEyes: "open", openMouth: "grin", cheeks: false, belly: false, brows: { l: "in", r: "in" },
                extras: ["headset"], shape: { n: 2.75, sA: 0.98, sBt: 1.05 } },
        idle: { bobFaster: true },
        lines: {
          hello:      ["bora. foco total.", "aquecendo os dedos."],
          cheerMega:  ["{bits} bits! {user} carregou o time", "GG {user}, {bits} bits é jogada de pro"],
          subMega:    ["{user} deu {count} subs, MVP da partida", "{count} subs, lineup completa"],
          susto:      ["PULO NO REFLEXO", "lag! LAG!"],
          sustoAfter: ["foi lag, juro", "ping alto, só isso"],
          tired:      ["tô com lag...", "stamina baixa."],
          exhausted:  ["preciso de um respawn", "game over pra mim."],
          rest:       ["pausa técnica.", "isotônico."],
          raid_in:    ["time do {user} chegou! bora carregar", "reforço chegou: galera do {user}"],
          raid_out:   ["partiu {target}, segura a linha lá", "bora pro {target}, GG"],
          ambient:    ["@{user} tá de olho na jogada?", "chat, foco.", "GG chat"],
          evolve:     ["evoluí. modo competitivo ativado."]
        }
      },
      magnata: {
        nome: "Magnata",
        descricao: "chat generoso: bits e subs",
        face: { eyes: "lid", mouth: "smirk", happyEyes: "lid", openMouth: "smirk", cheeks: false, belly: true, brows: null,
                extras: ["monocle", "mustache"], shape: { sag: 0.2, sA: 1.1, sBt: 0.95, sBb: 1.12 } },
        lines: {
          charity:    ["filantropia. dedutível, {user}?", "nobre, {user}."],
          hypeStart:  ["o mercado está aquecido.", "alta histórica. comprem."],
          goalDone:   ["meta atingida. bônus para todos (não).", "resultado acima do esperado."],
          hello:      ["bom dia, investidores.", "o mercado abriu."],
          cheerMega:  ["{bits} bits. excelente investimento, {user}.", "{user}, seu aporte foi registrado."],
          subMega:    ["{user} adquiriu {count} subs. um visionário.", "{count} subs. o conselho aprova."],
          tired:      ["nem o dinheiro compra descanso.", "meu contador diz que preciso parar."],
          exhausted:  ["isso já é exploração.", "vou falar com meu advogado."],
          firstmsg:   ["novo acionista: {user}.", "seja bem-vindo ao clube, {user}."],
          ambient:    ["@{user}, já investiu hoje?", "o chat está em alta.", "@{user} 🧐"],
          raid_in:    ["fusão com a empresa do {user} concluída.", "bem-vindos, sócios do {user}."],
          raid_out:   ["expandindo para o {target}.", "abrindo filial no {target}."],
          evolve:     ["evoluí. agora vocês trabalham pra mim."]
        }
      },
      ranzinza: {
        nome: "Ranzinza",
        descricao: "chat que fez ele trabalhar demais (ou ignorou ele)",
        face: { eyes: "bags", mouth: "frown", happyEyes: "bags", openMouth: "flat", cheeks: false, belly: false, brows: { l: "angry", r: "angry" },
                extras: ["vein"], shape: { sag: 0.26, sBt: 0.88, sA: 1.04, faceY: 0.86 } },
        idle: { prop: "coffee" },
        lines: {
          adbreak:    ["finalmente. silêncio.", "intervalo. graças."],
          online:     ["de novo isso.", "começou. que seja rápido."],
          offline:    ["finalmente.", "acabou? ótimo."],
          hello:      ["de novo isso.", "cheguei. infelizmente."],
          cheerMega:  ["{bits} bits. tá. obrigado. eu acho.", "{user}, {bits} bits. vou sorrir por dentro."],
          subMega:    ["{count} subs. mais placa pra segurar.", "{user} deu {count} subs. ótimo. ótimo."],
          susto:      ["EU ODEIO ESSE JOGO", "PARA COM ISSO"],
          sustoAfter: ["eu pedi demissão ontem.", "ninguém vai ver isso, certo?"],
          tired:      ["mais uma placa? sério?", "minha lombar."],
          exhausted:  ["chega. CHEGA.", "eu vou chamar o RH."],
          rest:       ["café.", "me deixa."],
          firstmsg:   ["mais um. oi, {user}.", "{user} chegou. tá. oi."],
          ambient:    ["@{user}, por que você tá assim?", "chat barulhento.", "*suspiro*"],
          wake:       ["quem me acordou", "eu tava descansando, obrigado."],
          raid_in:    ["mais gente. oi, galera do {user}.", "raid do {user}. limpem os pés."],
          raid_out:   ["vão pro {target}. finalmente silêncio.", "tchau. levem o barulho pro {target}."],
          evolve:     ["evoluí. e não gostei."]
        }
      }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
