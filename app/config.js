/* ==================================================================
   config.js — tudo o que dá para ajustar SEM mexer no código.
   (Aparência e falas ficam no arquivo da espécie: pet/species-gosma.js)

   Princípio: o mascote só LÊ o chat e REAGE. Bits, subs e raids já
   aparecem como mensagens no chat da Twitch; ninguém recebe nem
   repassa dinheiro por aqui.
   ================================================================== */
window.MASCOTE_CONFIG = {
  engine: {
    // Janela de agrupamento: eventos do mesmo tipo dentro dela viram UMA reação.
    // (4 cheers seguidos = 1 placa com a soma; 200 subs de presente = 1 festa)
    windowMs: 2500,

    // Fila curta. Quando lota, os nomes que sobram viram "+N" na próxima placa.
    queueMax: 3,
    maxNamesOnSign: 3,
    expireMs: { command: 6000, normal: 60000 },

    // Cooldowns (ms). Mods e o streamer ignoram os cooldowns de comando.
    cooldownMs: {
      keyword: 8000,        // reação a palavras do chat (kkk, amei, gg...)
      ambient: 120000,      // comentário ou pensamento espontâneo (era 25 s; com chat real ficava tagarela)
      commandGlobal: 3000,  // mesmo comando, qualquer pessoa
      commandUser: 15000,   // mesma pessoa, qualquer comando
      firstmsg: 8000,       // boas-vindas a quem fala pela 1ª vez no canal
      autoSusto: 60000,     // susto automático por gritaria no chat
      rest: 30000,          // pausa para beber água quando está cansado
      solo: 150000          // pensamento em voz alta com o chat parado
    },

    sleepAfterMs: 240000,       // chat parado por esse tempo -> cochila (antes disso ele passeia e pensa alto)
    soloAfterIdleMs: 75000,     // sem chat e sem fazer nada por esse tempo -> solta um pensamento
    ambientAfterIdleMs: 30000,  // parado mas com chat ativo -> puxa assunto
    hypePace: { windowMs: 20000, msgs: 12 }, // chat rápido -> humor "animado"

    // Duração base de cada reação (ms). Cansado = mais lento (fatigueSpeed).
    durations: {
      small: 2200, medium: 3600, big: 4600, mega: 6800,
      raid_in: 6800, raid_out: 6000, susto: 4800, party: 4200,
      command: 2400, keyword: 1000, ambient: 2600, firstmsg: 2800,
      rest: 5600, cheerup: 2200, wake: 1800, evolve: 8000,
      // eventos da conexão oficial (login com a Twitch)
      follow: 3200, aviso: 4200, avisoTop: 5600, mascotReward: 3000, ban: 1800, clear: 2400
    },

    // Fadiga: cada placa cansa um pouco; descansa sozinho com o tempo.
    fatigue: {
      cost: { small: 5, medium: 12, big: 18, mega: 28, raid_in: 20, raid_out: 8, susto: 10, party: 8,
              follow: 3, aviso: 4, avisoTop: 10, brincar: 8 },
      decayPerSec: 1.0,     // recuperação normal
      restDecayPerSec: 4,   // recuperação enquanto bebe água
      tired: 40,            // a partir daqui: "cansado" (suor, mais lento)
      exhausted: 75,        // a partir daqui: "exausto" (ofegante, placa baixa)
      max: 100,
      restAt: 50,           // parado e com fadiga >= isso -> pausa para água
      cheerUp: 15           // !força do chat devolve esse tanto de fôlego
    },
    fatigueSpeed: { ok: 1, cansado: 1.2, exausto: 1.45 },

    // Tamanho da reação conforme a soma da janela
    levels: {
      bits: [
        { min: 1000, level: "mega" }, { min: 500, level: "big" },
        { min: 100, level: "medium" }, { min: 1, level: "small" }
      ],
      subs: [
        { min: 10, level: "mega" }, { min: 3, level: "big" }, { min: 1, level: "medium" }
      ]
    },

    // Susto automático: N pessoas diferentes "gritando" no chat em poucos segundos.
    autoSusto: {
      enabled: true, windowMs: 3000, minUsers: 5,
      pattern: "a{4,}h*|socorro|que susto|me assustei|meu deus"
    }
  },

  // Comandos do chat. who: all | sub | vip | mod  (mod inclui o streamer)
  commands: {
    "!oi":      { who: "all", action: "wave" },
    // (!pet e !carinho agora são cuidados de verdade: ver "cuidados" mais abaixo)
    "!dance":   { who: "all", action: "dance" },
    "!love":    { who: "all", action: "love" },
    "!forca":   { who: "all", action: "cheerup" },
    "!força":   { who: "all", action: "cheerup" },
    "!chapeu":  { who: "sub", action: "hat" },
    "!susto":   { who: "mod", action: "susto" },     // aperta na hora do jumpscare
    "!raid":    { who: "mod", action: "raid_out" },  // !raid nomedocanal
    "!festa":   { who: "mod", action: "party" },
    "!dormir":  { who: "mod", action: "sleep" },
    "!acordar": { who: "mod", action: "wake" },
    "!evoluir": { who: "mod", action: "evolve" },     // força a evolução agora (evento na live)
    "!cinema":  { who: "mod", action: "cinema" }      // hora do filme: liga/desliga (ou !cinema on / off)
    // ("!filme" saiu daqui: em canais reais ele já é comando do próprio canal)
  },

  /* CONEXÃO OFICIAL COM A TWITCH (opcional, recomendada)
     Sem ela o mascote lê o chat de forma anônima (bits, subs, raids e chat funcionam).
     Com ela, o streamer entra UMA vez com a conta do canal e o mascote passa a receber
     tudo o que a Twitch libera: seguidor, pontos do canal, Power-ups, Hype Train,
     enquete, palpite, intervalo, metas, caridade, live on/off, shoutout, raid de saída...
     Como entrar: abrir o overlay com ?conectar=1 (aparece um código para digitar em
     twitch.tv/activate). Nada passa por servidor nosso; o acesso fica guardado no OBS. */
  twitch: {
    clientId: "",            // Client ID do app registrado em dev.twitch.tv/console (tipo "Público")
    ponteLogin: "",          // reserva: hoje o login direto funciona; só preencha se um dia a Twitch bloquear (servidor/ponte-login.js)
    // Permissões pedidas ao streamer. Cada uma libera um grupo de eventos.
    escopos: [
      "user:read:chat",              // chat oficial (substitui a leitura anônima)
      "bits:read",                   // bits, Power-ups e Power-ups personalizados
      "moderator:read:followers",    // novo seguidor
      "channel:manage:redemptions",  // pontos do canal (ler resgates + criar as recompensas do mascote)
      "channel:read:hype_train",     // Hype Train
      "channel:read:polls",          // enquetes
      "channel:read:predictions",    // palpites
      "channel:read:ads",            // intervalo comercial
      "channel:read:goals",          // metas
      "channel:read:charity",        // doações para caridade
      "moderator:read:shoutouts",    // shoutouts
      "channel:read:vips",           // novo VIP
      "moderation:read",             // novo moderador
      "channel:read:subscriptions"   // (reserva) contagem de inscritos
    ],
    // Permissões que dão PODER (desligadas por padrão; o streamer vê na tela de autorização):
    escoposExtras: {
      falarNoChat: false,      // "user:write:chat": o mascote manda mensagem no chat (com a conta do canal). Também liga pelo link: falarNoChat=1
      marcadores: false,       // "channel:manage:broadcast": marca no VOD quando ele evolui
      moderacao: false         // "channel:moderate": reagir a ban (vê quando alguém é banido)
    },
    publicoACada: 60000,       // consulta de espectadores ao vivo (ms)
    marcosDePublico: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
    // categorias que ligam o modo cinema sozinhas quando o streamer troca para elas (nome exato na Twitch)
    categoriasCinema: []
  },

  /* PONTOS DO CANAL: recompensas que o mascote cria no canal quando conectado
     (só para Afiliados e Parceiros; dá para mudar nome e preço). */
  pontos: {
    criarRecompensas: true,
    recompensas: [
      { id: "alimentar", titulo: "Alimentar o mascote", custo: 300, cor: "#5fd4a8", acao: "alimentar" },
      { id: "carinho",   titulo: "Carinho no mascote",  custo: 100, cor: "#ff5fa2", acao: "carinho" },
      { id: "banho",     titulo: "Dar banho no mascote", custo: 200, cor: "#5aaaf0", acao: "banho" },
      { id: "brincar",   titulo: "Brincar com o mascote", custo: 200, cor: "#ffcf3f", acao: "brincar" },
      { id: "chapeu",    titulo: "Chapéu no mascote",   custo: 1000, cor: "#ffcf3f", acao: "chapeu" },
      { id: "danca",     titulo: "Mascote, dança!",     custo: 500, cor: "#9146ff", acao: "danca" },
      { id: "susto",     titulo: "Dar um susto no mascote", custo: 2000, cor: "#e04848", acao: "susto" }
    ],
    reagirAOutrosResgates: true   // resgate de outras recompensas do canal: plaquinha pequena
  },

  /* MODO CINEMA: na hora do filme ele senta numa poltrona, de costas, e assiste junto.
     Vira um desenho discreto que se mistura com a tela. Ligar: !cinema (mod) ou ?cinema=1 no link. */
  cinema: {
    estilo: "vidro",       // "vidro" = quase invisível, só um brilho fino na borda (padrão)
                           // "sombra" = silhueta escura semitransparente | "contorno" = traço claro
    opacidade: 0.8,        // 0 a 1: quanto aparece (no vidro, 0.5 já fica quase sumido)
    falas: false,          // balão de fala por cima do filme? (a placa de quem doou continua)
    som: false,            // efeitos sonoros durante o filme?
    evoluir: false         // evolução espera o filme acabar
  },

  /* O "CÉREBRO": ele lê os nomes e as mensagens do chat e conversa.
     Nunca repete o que alguém digitou (só o apelido, e filtrado); assunto sério não vira piada. */
  cerebro: {
    ativo: true,
    tagarela: 1,            // 0.5 = fala metade do normal · 1 = normal · 2 = fala o dobro
    // COMANDOS PELO NOME: tudo o que se pede a ele começa pelo nome dado na adoção.
    //   "Bolota piada" · "Bolota, conta uma piada" · "!bolota piada" · "Bolota come pizza" · "Bolota, fica quieto" (streamer/mod)
    // soPeloNome: true  → "!piada" solto NÃO funciona (não briga com Nightbot/StreamElements); só com o nome na frente.
    // soPeloNome: false → os atalhos antigos (!piada, !alimentar, !susto...) também funcionam. No link: atalhos=1.
    soPeloNome: true,
    humor: "acido",         // "acido" = alfineta o atraso, o sumiço, o chat parado (zoa a situação, nunca a pessoa) · "leve" = só as falas gentis
    apelidos: ["mascote"],  // além do nome dele, palavras que contam como "falaram comigo"
    lerNomes: true,         // comentar o nick de quem chega (xX_..., número no fim, nome de vilão...)
    cumprimentar: true,     // dar oi para quem chega, notar quem voltou e quem sumiu
    comentar: true,         // reparar em caps lock, textão, todo mundo mandando igual, risada em onda...
    alertas: true,          // placa "CHAT AVISA: tá sem som!" quando várias pessoas reclamam ao mesmo tempo
    alertaMinimo: 3,        // quantas pessoas diferentes precisam reclamar (em 25 s)
    intervaloMs: 14000,     // respiro mínimo entre dois comentários espontâneos
    falasPor5Min: 6,        // teto de falas que ELE puxa a cada 5 minutos (respostas e comandos não contam)
    // Comandos de brincadeira. Para desligar um, ponha null. Para trocar o nome, crie outra linha:
    //   comandos: { "!piada": null, "!anedota": "piada" }
    // Ações: piada, pergunta, moeda, dado, ppt, ship, sorte, abraco, elogio, zoar, nome,
    //        amizade, top, aura, lurk, quem, conselho, cantada, comandos, status, desafio (só mod)
    comandos: {},
    cuidadoPorPessoaMs: 30000,  // cada pessoa pode cuidar dele uma vez a cada 30 s
    pedirACadaMs: 240000,       // com necessidade baixa, ele pede falando no máximo a cada 4 min
    // Se outro bot do canal (Nightbot, StreamElements...) responder ao mesmo comando duas vezes, o mascote cede
    // aquele comando sozinho. "!mascote piada" (ou "!nomedele piada") funciona sempre. Bots com outro nome: liste aqui.
    bots: [],
    // Palavras a mais para o filtro de nomes (nick com elas vira "alguém" e não recebe comentário).
    palavrasProibidas: [],
    // Suas próprias falas, somadas às dele. Ex.: { piadas: [["pergunta?", "resposta."]], pensamento: ["frase do canal."] }
    falasExtras: {},
    // Desafio relâmpago: "digite: PIPOCA", "7 x 8 = ?", "desembaralhe: TAGO". Quem acerta primeiro ganha amizade.
    lembrarPessoaACadaMs: 90000, // no máximo uma lembrança de pessoa ("fulano nunca falta") a cada 90 s
    soAtivosMin: 30,            // ele só fala de pessoa que escreveu nos últimos 30 min (0 = fala de qualquer um)
    // "quem disse isso?": !quemdisse (mods; quemDisseTodos: true libera para todos). Só frases de quem está no chat,
    // dos últimos quemDisseDias dias. Quem não quiser ser citado: !naocitar
    desafios: { auto: true, aCadaMin: 12, tempoMs: 22000, minMensagens: 6, quemDisseDias: 7, quemDisseTempoMs: 30000, quemDisseTodos: false }
  },

  /* VISUAL: a roupa, o cabelo e a atitude dele. "classico" (o desenho original) · "street" · "skate" · "rock" · "neon" ·
     "chefe" · "cria" · "sombra". O streamer escolhe na página de adoção ou no painel; no link é visual=street.
     A personalidade (corpo, postura, objeto) continua vindo do chat e vale por cima de qualquer visual. */
  visual: "classico",

  /* SITE: o endereço que ele diz quando alguém no chat pergunta "que mascote é esse?" ou "Bolota, quem é você?".
     Vazio = o endereço de onde a fonte foi carregada (o site oficial, quando instalado por lá). Ele só diz quando
     perguntam, no máximo uma vez a cada 10 minutos, e o streamer desliga no painel ("divulgar") ou com divulgar=0 no link. */
  versao: "202612030612",
  site: "koello.github.io/mascote-da-live",

  /* CUIDADOS: o chat cuida dele. Quatro medidores (barriga, limpeza, diversão, carinho) que caem devagar
     enquanto a live tem chat. Falta de cuidado não mata: ele pede, faz drama e muda de humor (e de corpo, devagar).
     O que mata é ficar muitos dias sem live: ver "morte", mais abaixo.
     Comandos (todos, para qualquer pessoa): !alimentar [comida] · !agua · !banho · !brincar (!bola, !pega) ·
     !carinho (!pet, !cafune) · !ninar · !cuidar (mostra os medidores) · !cardapio · !cuidadores
     Quem manda junto conta junto: vira um cuidado só, com os nomes.

     BICHINHO VIRTUAL: cada medidor tem três linhas (estagios). Ao cruzar cada uma ele avisa: "tô começando a ficar com
     fome" (50), pede (25), faz drama (10). Se estiver mudo (ordem do streamer, ou "pedirCuidado" desligado no painel),
     não fala: faz careta e mostra em pensamento o que quer. Sem banho vai ficando nojento: manchas (50), fedor (25), moscas (10).
     Consulta, pelo nome dele: "Bolota fome" (uma necessidade) · "Bolota geral" (todas).
     Barrinhas para o layout: barras.html?canal=seucanal (outra fonte de navegador no OBS; &so=fome mostra uma só). */
  cuidados: {
    ativo: true,
    quedaPorMinuto: { barriga: 1.4, limpeza: 0.5, diversao: 1.5, carinho: 1.1 },   // de cheio a "com fome" em ~55 min de live
    banhoDoNojento: 3,          // o Nojento só toma banho se 3 pessoas mandarem !banho juntas
    empanturradoMs: 240000,     // comeu demais: 4 minutos estufado (não brinca, não come)
    sonecaACadaMs: 1200000,     // !ninar funciona de 20 em 20 min (ou quando ele está cansado)
    painel: "pedido",           // "pedido" = medidores aparecem com !cuidar · "sempre" = ficam fixos ao lado dele (no painel: "barrinhas ao lado dele")
    estagios: [50, 25, 10],     // abaixo de: começando a faltar · precisando · crítico
    // DOAÇÃO QUE CUIDA: bits enchem o que mais falta (ou o que a pessoa escrever junto: "cheer100 banho"); sub sobe tudo.
    // 100 bits × 0,5 = 50 pontos de medidor. Cada sub: +35 em tudo (tier 2 vale 1,5 sub; tier 3, 2,5; bomba, um por sub).
    doacoes: { ativo: true, pontosPorBit: 0.5, sub: 35 },
    statusNoChat: true,         // "Bolota fome"/"Bolota geral" também respondem no chat (só com a conexão oficial + twitch.escoposExtras.falarNoChat)
    statusNoChatMs: 8000        // no máximo uma linha no chat a cada 8 s
  },

  /* DIÁRIO DO CANAL: ele lembra do que acontece nas lives deste canal (quantas, dias seguidos, recordes, raids,
     jogos, as palavras que este chat repete) e usa isso nas falas. Comandos: !resumo · !recordes · !lembra · !bordao.
     As falas ficam em pet/memorias.js (é só texto). Guarda só contagens, nunca as mensagens. */
  diario: {
    ativo: true,
    novaLiveAposMs: 10800000,   // sem a conexão oficial: 3 h sem chat e a próxima mensagem abre outra live
    maxLembrancas: 60
  },

  /* HISTÓRICO DO CHAT: ao abrir, o mascote lê o chat dos últimos dias do canal para já chegar conhecendo:
     quantas lives, recordes, raids, bordão, quem é frequentador. É o método dos jogos de "quem disse isso?":
     não existe API oficial da Twitch para mensagens passadas; existem arquivos públicos, mantidos por terceiros,
     com o chat de milhões de canais. Só contagens ficam guardadas; as frases ficam na memória até fechar o OBS.
     Quem saiu desses arquivos (eles têm opção de saída) não aparece; aqui, !naocitar tira a pessoa das citações. */
  historico: {
    ativo: true,
    arquivos: ["https://logs.zonian.dev", "https://logxx.dev", "https://logs.twitchmetrics.xyz"],   // tenta na ordem
    dias: 30,                 // só olha lives dos últimos 30 dias (nada de coisa velha)
    maxLives: 6,              // no máximo os 6 dias mais recentes com chat (hoje incluído)
    mensagensPorDia: 1200,    // de cada dia, só as últimas 1200 mensagens (canal grande não trava a fonte)
    recentes: true,           // canal fora dos arquivos: usa o serviço das "últimas mensagens" (as últimas horas)
    esperaMs: 20000
  },

  /* MORTE E FÊNIX: ficou muito tempo sem live, ele morre. Na volta, aparece como fantasma em cima das cinzas
     (continua levantando placa e conversando, mas não aceita cuidado). Renasce das cinzas quando o chat junta os
     bits abaixo (vale somar vários cheers) ou quando alguém dá sub. Mod também pode usar !reviver.
     Cada dia sem live antes disso ele emagrece um pouco. */
  morte: {
    ativo: true,
    diasSemLive: 10,          // dias sem nenhuma live com chat para ele morrer
    bitsParaRenascer: 100,    // bits (somados) para renascer
    subRenasce: true          // um sub ou sub de presente também faz renascer
  },

  /* AMIZADE: cada pessoa do chat junta pontos com o mascote (conversando, interagindo, apoiando).
     Níveis: desconhecido → conhecido → da casa → parça → LENDA. Fica guardado só no OBS. */
  plateia: { niveis: [0, 5, 25, 80, 250], maximo: 400 },

  /* PASSEIO: de vez em quando ele anda pela borda da tela e volta. alcance = pixels de tela para cada lado. */
  passeio: { ativo: true, alcance: 320, pausaMin: 22000, pausaMax: 55000 },

  /* METAS: ele lê a meta do canal (da Twitch, ou a que o streamer disser: "Bolota meta 500 reais microfone novo")
     e lembra o chat de ajudar. Ele só fala: não recebe, não cobra e não repassa nada.
     pedir: 0 nunca · 1 só na reta final (80% em diante) · 2 de vez em quando · 3 bastante. Muda ao vivo no painel do streamer. */
  metas: { pedir: 1 },

  /* IA QUE SÓ MEXE UM POUCO (opcional; vazio = desligado, e tudo funciona como sempre).
     Com o endereço do servidor (servidor/ia-worker.mjs, um Cloudflare Worker), de tempos em tempos ele manda algumas
     falas escritas + o contexto contado da live (clima, jogo, horas, palavra do dia) e recebe uma variação de cada.
     Nunca manda chat nem nick. Cada variação passa por uma peneira antes de ser usada; se reprovar, vale a escrita. */
  ia: { url: "", maxPorLive: 30, intervaloMs: 600000, falasPorPedido: 20 },

  /* PERGUNTA COM FONTE: "Bolota, quem foi Santos Dumont?" → "segundo a Wikipédia: ..." (API aberta, sem servidor).
     Desligado por padrão (liga no painel). quem: 0 todos · 1 subs, VIPs e mods · 3 só mods. Assunto delicado ele desvia. */
  consulta: { ativo: false, quem: 1, intervaloMs: 60000 },

  /* DESEMPENHO: quadros por segundo do desenho. A animação dele é em doze por segundo; 30 já sobra.
     Em PC fraco, 20 deixa ainda mais leve (no link: qps=20). Medir: node test/medir-cpu.js */
  desempenho: { qps: 30 },

  /* SOM: tudo sintetizado, sem arquivos. Numa live de horas, som repetido cansa; por isso o padrão é quase mudo:
     - voz: a vozinha (um blip por letra quando ele fala). DESLIGADA por padrão.
     - efeitos: "grandes" = só em evento grande (sub, raid, bits altos, evolução, fênix, desafio)
                "tudo"    = todos os efeitos (comer, banho, piada...)  ·  "nenhum" = mudo
     - intervaloMs: tempo mínimo entre dois eventos com som (em chat cheio e live longa ele estica sozinho).
     No link: som=0 (mudo) · som=tudo (voz e todos os efeitos) · voz=1 (só liga a vozinha).
     Em live de filme/react não toca nada, de jeito nenhum (ver "live" abaixo). */
  som: { ativo: true, volume: 0.3, voz: false, efeitos: "grandes", intervaloMs: 30000 },

  /* TIPO DE LIVE: o que o pessoal faz em live (jogar, conversar, assistir filme/react, IRL) muda o quanto ele aparece.
     Automático pela categoria e pelo título quando a conexão oficial está ligada; o streamer ou um mod troca na mão
     com  !modo jogo | conversa | filme | irl | auto  (vale até a live acabar). No link: modo=filme.
       jogo      fala um pouco menos (o pessoal está olhando o jogo)
       conversa  o normal dele
       filme     senta, fica translúcido, não fala sozinho e não faz som (é o modo cinema)
       irl       fala menos e não passeia pela tela (a câmera é o assunto)
     Além disso: quanto mais horas de live, menos ele puxa assunto; e chat muito cheio também faz ele falar menos. */
  live: {
    padrao: "jogo",           // tipo usado quando ele não sabe a categoria (só chat anônimo)
    // modos: { jogo: { fala: 0.8 }, irl: { passeio: true } },         // para ajustar um tipo (fala, som, desafios, passeio, cinema)
    // categorias: { filme: ["Chess"], conversa: [], irl: [] },         // nomes de categoria da Twitch que valem para cada tipo
    cansaco: [[60, 1], [120, 0.85], [240, 0.7], [null, 0.55]],          // [até N minutos de live, quanto ele fala]
    multidao: [[25, 1], [60, 0.8], [150, 0.6], [null, 0.45]]            // [até N mensagens por minuto, quanto ele fala] (canais grandes passam de 200/min)
  },

  /* ================================================================
     CONVIVÊNCIA E EVOLUÇÃO (inspirado no Tamagotchi / Digimon V-Pet)
     Ele nasce "neutro". Tudo que o chat faz soma pontos de afinidade.
     Quando junta pontos suficientes (e tempo mínimo de live com chat),
     ele evolui para a forma com MAIS afinidade. Os contadores zeram
     depois de evoluir, como nos bichinhos virtuais. Ninguém morre.
     ================================================================ */
  convivencia: {
    ativo: true,
    pontosParaEvoluir: 400,   // ~2 a 3 lives de chat médio
    minutosMinimos: 45,       // minutos de live COM chat ativo antes de poder evoluir
    // Se o chat só conversa e nunca interage com ele, vira esta (o "Numemon" daqui):
    formaPadrao: "ranzinza",
    afinidadeMinima: 15,      // abaixo disso em todas as formas, usa a formaPadrao
    formas: ["zoeiro", "carinhoso", "gamer", "magnata", "ranzinza", "baixinho", "nojento", "alto"],
    // Quanto cada coisa soma. Número = só convivência geral; objeto = afinidade.
    pontos: {
      mensagem:   0.25,                   // qualquer mensagem no chat
      risada:     { zoeiro: 1 },          // kkk, haha, rsrs...
      susto:      { zoeiro: 6 },          // jumpscare (comando ou gritaria)
      carinho:    { carinhoso: 1 },       // amei, fofo, 💜...
      cmdCarinho: { carinhoso: 3 },       // !love (o !carinho de verdade conta em cuidadoCarinho, mais abaixo)
      hype:       { gamer: 1 },           // gg, clutch, bora...
      cmdHype:    { gamer: 2 },           // !dance
      animado:    { gamer: 3 },           // cada minuto de chat acelerado
      bits100:    { magnata: 2 },         // a cada 100 bits
      sub:        { magnata: 3 },         // cada sub (bomba de 50 = 50 subs, com teto abaixo)
      exausto:    { ranzinza: 10 },       // cada vez que fizeram ele chegar à exaustão
      descanso:   { ranzinza: 2 },
      sono:       { ranzinza: 2 },        // cochilou porque o chat parou
      // conexão oficial
      seguidor:   { carinhoso: 1 },       // cada novo seguidor
      pontos:     { carinhoso: 2 },       // cada vez que gastaram pontos do canal com ele
      // o que o "cérebro" lê nas mensagens
      salgado:    { baixinho: 1 },        // chat reclamando: "lixo", "que ódio", "roubado", tilt...
      grito:      { baixinho: 2 },        // mensagem inteira em CAPS LOCK
      nojeira:    { nojento: 3 },         // "eca", "que nojo", arroto, 🤢...
      calmaria:   { alto: 2 },            // textão ou gente com sono
      devagar:    { alto: 1 },            // cada minuto de chat lento mas vivo (1 a 5 mensagens)
      // como o chat cuida dele (core/cuidados.js)
      cuidadoCarinho: { carinhoso: 2 },   // cada !carinho
      cuidadoComida:  { carinhoso: 1 },   // cada vez que alimentaram
      cuidadoBanho:   { carinhoso: 1 },
      cuidadoBrincar: { zoeiro: 1, gamer: 1 },
      bemCuidado:     { carinhoso: 0.5 }, // cada minuto com tudo em dia
      comeuDemais:    { nojento: 4, magnata: 2 },  // empanturraram ele
      sujeira:        { nojento: 1 },     // cada minuto sujo sem ninguém dar banho
      fomeIgnorada:   { ranzinza: 1 }     // cada minuto com fome sem ninguém alimentar
    },
    tetoPorEvento: 60         // nenhum evento sozinho soma mais que isso (bomba de 500 subs não decide tudo)
  },

  // Palavras no chat que dão uma reaçãozinha (com cooldown, sem balão).
  // "match": lista de palavras inteiras; "pattern": expressão regular.
  keywords: [
    { pattern: "k{3,}|(?:ha){2,}|(?:rs){2,}|\\blol\\b", action: "laugh" },
    { match: ["amo", "amei", "love", "fofo", "fofa", "lindo", "linda", "❤", "💜", "💚"], action: "love" },
    { match: ["gg", "clutch", "boa", "nice", "vamo", "bora"], action: "hype" },
    { match: ["{nome}"], action: "notice" }   // alguém falou o nome do mascote
  ],

  // Recompensas: acessório que ele ganha depois da placa (nome, duração ms)
  rewards: {
    cheer: { medium: ["hat", 45000], big: ["tophat", 60000], mega: ["crown", 90000] },
    sub:   { medium: ["bow", 45000], big: ["tophat", 60000], mega: ["crown", 90000] },
    raid_in: ["hat", 90000],
    hat: ["tophat", 20000]
  }
};
