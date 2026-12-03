/* ==================================================================
   core/cerebro.js — O "CÉREBRO" DO MASCOTE (lógica pura, sem DOM)
   Lê cada mensagem do chat e decide se ele tem algo a dizer:
   - analisa o NOME de quem fala (número no fim, xX, nome de vilão...);
   - entende quando falam COM ele (pergunta, elogio, xingamento, oi, tchau);
   - repara no chat (caps lock, textão, todo mundo mandando a mesma coisa,
     risada em onda, "tá sem som!", tristeza, aniversário);
   - lembra das pessoas (core/plateia.js): chegada, sumiço, amizade;
   - comandos de brincadeira (!piada, !moeda, !ppt, !ship, !nome...);
   - desafio relâmpago (digitar palavra, conta, desembaralhar).

   Ele NUNCA repete o texto que alguém digitou: só usa o apelido, e o
   apelido passa por filtro. Assunto sério (tristeza de verdade) não
   vira piada. Tudo roda no navegador; nada é enviado para servidor.

   Saída: eventos para o motor
     { type:"fala", segs:[{text, gesture}], prio, user, fx, sfx, spont }
     { type:"aviso", kind:"livre", title, sub, say, top|low, dur, fx }
     { type:"cmd", action, user }        (ex.: pediram para ele dançar)
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var DIA = 86400000;

  function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  M.normText = norm;

  /* ---------------- nomes ---------------- */
  /* Filtro de nomes. Três níveis de cuidado para não barrar nome inocente ("computador" tem "puta" no meio,
     "Fagner" tem "fag", "viaduto" começa com "viad"):
     - BAD_SUB: raiz que não aparece em palavra normal → barra em qualquer lugar do nome;
     - BAD_PRE: só barra se um pedaço do nome COMEÇA com ela;
     - BAD_TOK: só barra se um pedaço do nome É ela.
     Nome barrado vira "alguém" e não recebe comentário. Dá para somar palavras em config.cerebro.palavrasProibidas. */
  var BAD_SUB = ["porra", "caralh", "krlh", "buceta", "boceta", "bucet", "xoxota", "xereca", "cuzao", "cuzinho", "tomanocu", "arromb", "fdp",
                 "filhodaputa", "filhadaputa", "putaria", "puteiro", "piroca", "pirocu", "punhet", "boquete", "merda", "bosta", "estupr",
                 "pedofil", "incest", "zoofil", "necrofil", "nazi", "nazist", "hitler", "1488", "nigg", "nigro", "faggot", "fagot", "retard",
                 "mongoloid", "aleijad", "traveco", "sapatao", "baitola", "boiola", "bitch", "biatch", "fuck", "fuk", "shit", "cunt", "whore",
                 "slut", "pussy", "penis", "vagina", "dildo", "porn", "hentai", "nudes", "onlyfans", "xvideos", "redtube", "jizz", "boob",
                 "tesao", "tesud", "gostosa", "safad", "novinh", "rapist", "suicid", "terrorist", "binladen", "prostitut", "desgrac",
                 "siririca", "broxa", "cocksuck", "motherf", "blowjob", "handjob", "kys"];
  var BAD_PRE = ["puta", "puto", "putinh", "putao", "viado", "viadin", "viadao", "corno", "foda", "fode", "fodi", "fudi", "fude", "vadia",
                 "sexo", "sexy", "gozei", "bicha", "pirok", "xota", "mamad"];
  var BAD_TOK = ["cu", "anal", "cum", "sex", "dick", "cock", "rape", "tits", "anus", "bct", "ppk", "vsf", "vtnc", "tnc", "pqp", "fck", "pedo",
                 "isis", "loli", "shota", "milf", "nude", "crl", "krl", "pika", "teta", "tetas", "bunda", "ass", "hoe", "fag"];
  // assuntos em que ele não faz graça com o nome (mostra normal, sem comentário)
  // raiz comprida, sem ambiguidade: vale em qualquer lugar do nome
  var SENS_SUB = ["lgbt", "judeu", "jesus", "allah", "satan", "demonio", "muculm", "islam", "catolic", "evangel", "umband", "macumb",
                  "bolsonar", "petista", "comunis", "fascis", "gordinh", "maconh", "cocain", "autis", "depress", "nordest", "favela",
                  "crianca", "cachac", "queer", "hetero"];
  // raiz curta: só vale se um pedaço do nome COMEÇA com ela ("thiagod" e "cookiedebigode" não entram)
  var SENS_PRE = ["gay", "lesb", "trans", "negr", "pret", "branc", "crente", "ateu", "deus", "god", "lula", "bolso", "trump", "gordo", "gorda",
                  "magrel", "anao", "cego", "surdo", "mudo", "macaco", "indio", "cigan", "japa", "china", "arabe", "baian", "paraib", "pobre",
                  "droga", "bebad", "feio", "feia", "burro", "burra", "morte", "morto", "cancer", "aids", "covid", "kid"];
  function leetOf(low) {
    return low.replace(/0/g, "o").replace(/[1!|]/g, "i").replace(/3/g, "e").replace(/[4@]/g, "a").replace(/[5$]/g, "s").replace(/7/g, "t").replace(/8/g, "b");
  }
  function squeeze(t) { return t.replace(/(.)\1+/g, "$1"); }
  /* devolve "bad" (nome barrado), "sens" (sem piada) ou null */
  M.nameCheck = function (name, extra) {
    var low = norm(name), le = leetOf(low);
    var flat = le.replace(/[^a-z]/g, ""), raw = low.replace(/[^a-z0-9]/g, ""), sq = squeeze(flat);
    var toks = String(name).replace(/([a-z])([A-Z])/g, "$1 $2").split(/[^A-Za-zÀ-ÿ0-9@$!]+/)
      .map(function (t) { return leetOf(norm(t)).replace(/[^a-z]/g, ""); }).filter(Boolean);
    toks.push(flat);                                         // o nome inteiro também vale como um pedaço (PuT4, p_u_t_a)
    toks.slice().forEach(function (t) { var x = t.replace(/^x+|x+$/g, ""); if (x && x !== t) toks.push(x); });   // xXnomeXx
    var subs = extra && extra.length ? BAD_SUB.concat(extra.map(norm)) : BAD_SUB, i, j, w;
    for (i = 0; i < subs.length; i++) {
      w = subs[i]; if (!w) continue;
      if (flat.indexOf(w) >= 0 || raw.indexOf(w) >= 0) return "bad";
      if (w.length >= 5 && squeeze(w) === w && sq.indexOf(w) >= 0) return "bad";       // "caraaaalho"
    }
    for (j = 0; j < toks.length; j++) {
      var tk = toks[j], tq = squeeze(tk);
      if (BAD_TOK.indexOf(tk) >= 0) return "bad";
      for (i = 0; i < BAD_PRE.length; i++) if (tk.indexOf(BAD_PRE[i]) === 0 || tq.indexOf(BAD_PRE[i]) === 0) return "bad";
    }
    if (BAD_TOK.indexOf(flat) >= 0) return "bad";
    for (i = 0; i < SENS_SUB.length; i++) if (flat.indexOf(SENS_SUB[i]) >= 0) return "sens";
    for (j = 0; j < toks.length; j++) for (i = 0; i < SENS_PRE.length; i++) if (toks[j].indexOf(SENS_PRE[i]) === 0) return "sens";
    return null;
  };
  /* uma FRASE tem palavrão? (o filtro de nomes é mais duro; em frase, "tela preta" e "fiquei mudo" são normais) */
  M.fraseLimpa = function (texto, extra) {
    return String(texto == null ? "" : texto).replace(/\{\w+\}/g, " ").split(/[^A-Za-zÀ-ÿ0-9@$!]+/).every(function (w) { return !w || M.nameCheck(w, extra) !== "bad"; });
  };
  var BOTS = /^(nightbot|streamelements|moobot|fossabot|streamlabs|wizebot|soundalerts|sery_bot|commanderroot|pokemoncommunitygame|kofistreambot|botrixoficial|own3d|songlistbot|creatisbot|tangiabot|streamstickers|blerp|lumiastream|mixitupapp|firebot|pretzelrocks|buttsbot)$|bot$|_bot_/;
  var W = {
    dark: ["dark", "shadow", "killer", "death", "reaper", "ghost", "sombra", "noturno", "sniper", "assassin", "venom", "blood", "morte",
           "caveira", "skull", "psycho", "toxic", "evil", "villain", "vilao", "destroyer", "slayer", "hunter", "nightmare", "savage"],
    royal: ["king", "queen", "rei", "rainha", "lord", "imperador", "emperor", "boss", "chefe", "mestre", "master", "prince", "princesa",
            "principe", "supremo", "lenda", "legend", "mito", "goat", "majestade"],
    pro: ["pro", "gamer", "player", "mvp", "top1", "tryhard", "clutch", "ace", "godlike"],
    noob: ["noob", "newbie", "bronze", "iniciante"],
    food: ["pizza", "pao", "bolo", "cafe", "queijo", "batata", "coxinha", "pastel", "lasanha", "burger", "hamburguer", "miojo", "feijao",
           "arroz", "banana", "abacaxi", "chocolate", "bacon", "tapioca", "brigadeiro", "sushi", "taco", "churros", "pudim", "cookie",
           "biscoito", "bolacha", "pipoca", "macarrao", "nutella", "acai", "farofa", "cuscuz", "panqueca", "paçoca", "pacoca"],
    animal: ["gato", "gata", "cat", "dog", "cachorro", "doguinho", "lobo", "wolf", "urso", "bear", "panda", "coruja", "raposa", "fox",
             "tigre", "tiger", "dragao", "dragon", "pato", "sapo", "leao", "lion", "coelho", "bunny", "tubarao", "shark", "aguia", "eagle",
             "pinguim", "penguin", "tartaruga", "turtle", "polvo", "abelha", "formiga", "cobra", "snake", "jacare", "onca", "preguica"],
    love: ["love", "amor", "heart", "cute", "fofo", "fofa", "xodo", "docinho", "sweet", "lovely"],
    sleepy: ["sono", "sleepy", "zzz", "dorminhoco", "soneca", "cansado", "tired"],
    doc: ["dr", "dra", "doutor", "doutora", "prof", "professor", "professora", "teacher", "sensei"],
    familia: ["tio", "tia", "vovo", "papai", "mamae", "vovozinha", "titio", "titia"],
    br: ["br", "brasil", "brazil", "hue", "huebr"]
  };
  var ACENTO = { dragao: "dragão", leao: "leão", tubarao: "tubarão", aguia: "águia", jacare: "jacaré", onca: "onça", preguica: "preguiça",
                 pao: "pão", cafe: "café", feijao: "feijão", macarrao: "macarrão", acai: "açaí", pacoca: "paçoca", vilao: "vilão" };
  var NUM_SKIP = { 24: 1, 69: 1, 420: 1, 171: 1, 157: 1, 88: 1, 18: 1, 1488: 1, 13: 1, 17: 1, 22: 1, 45: 1 };
  var TAG_ORDER = ["xara", "n666", "n777", "n007", "n123", "capivara", "xx", "numOnly", "smash", "frase", "dark", "royal", "noob", "pro", "food",
                   "animal", "ttv", "ano", "num", "under", "long", "longo", "rep", "caps", "dim", "love", "sleepy", "doc", "familia", "br",
                   "sobrenome", "short"];

  M.analyzeName = function (raw, ctx) {
    ctx = ctx || {};
    var name = String(raw == null ? "" : raw).trim();
    var low = norm(name);
    var out = { name: name, id: low, nick: name, tags: [], data: {}, safe: true, bot: false, joke: true };
    if (!name || /^ananonymousgifter$/.test(low)) { out.nick = "alguém"; out.safe = false; out.joke = false; return out; }
    var leet = low.replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/7/g, "t").replace(/[^a-z]/g, "");
    var flat = low.replace(/[^a-z0-9]/g, "");
    var chk = M.nameCheck(name, ctx.bad);
    if (chk === "bad") { out.nick = "alguém"; out.safe = false; out.joke = false; return out; }
    if (chk === "sens") out.joke = false;
    if (BOTS.test(low) || (ctx.bots && ctx.bots.indexOf(low) >= 0)) { out.bot = true; out.joke = false; }

    /* apelido "falável": sem xX, sem underline, sem número no fim */
    var s = name;
    if (/^xX.+Xx$/.test(s)) s = s.slice(2, -2);
    s = s.replace(/^[xX]{1,2}[_\-]+/, "").replace(/[_\-]+[xX]{1,2}$/, "");
    s = s.replace(/(^|[_\-])(ttv|tv|yt|live|oficial|official)(?=[_\-]|$)/gi, " ");
    if (s.length > 6) s = s.replace(/(ttv|TTV)$/, "");
    s = s.replace(/[_\-.]+/g, " ").replace(/\d+$/, "").replace(/\s+/g, " ").trim();
    if (s.replace(/[^A-Za-zÀ-ÿ]/g, "").length < 2) s = name;
    if (s.length > 14) {
      var cutAt = s.lastIndexOf(" ", 14);
      if (cutAt >= 4) s = s.slice(0, cutAt);
      else {                                             // NomeGrudadoAssim: corta numa maiúscula
        var camel = s.replace(/([a-z])([A-Z])/g, "$1 $2").split(" "), acc = "";
        for (var ci = 0; ci < camel.length && (acc + camel[ci]).length <= 12; ci++) acc += camel[ci];
        if (acc.length >= 4) s = acc;
        else out.inteiro = true;                         // tudogrudadosemmaiuscula: não dá para cortar bonito (nick da Twitch tem no máximo 25 letras)
      }
    }
    s = s.replace(/ (de|da|do|dos|das|e|com|the|of)$/i, "");
    if (/^.{3,} [A-Za-z0-9]{1,2}$/.test(s)) s = s.replace(/ [A-Za-z0-9]{1,2}$/, "");       // "afonso ml" → "afonso"
    out.nick = s;
    if (!out.joke) return out;

    var T = out.tags, D = out.data, m;
    var digits = (low.match(/\d/g) || []).length, letters = (low.match(/[a-z]/g) || []).length;
    var tokens = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[^A-Za-zÀ-ÿ]+/g, " ").trim().split(" ").map(norm).filter(Boolean);
    function has(list) {
      for (var i = 0; i < list.length; i++) {
        var w = list[i];
        if (tokens.indexOf(w) >= 0 || (w.length >= 5 && leet.indexOf(w) >= 0)) return w;
      }
      return null;
    }
    if (ctx.petName && flat && flat === norm(ctx.petName).replace(/[^a-z0-9]/g, "")) T.push("xara");
    if (digits >= 3 && (letters < 2 || digits >= letters * 2)) T.push("numOnly");
    else if ((m = low.match(/(?:^|[^0-9])(19[5-9]\d|20[0-2]\d)$/))) { T.push("ano"); D.ano = m[1]; }
    else if ((m = low.match(/(\d+)$/))) {
      var num = m[1], v = parseInt(num, 10);
      if (num === "666") T.push("n666"); else if (num === "777") T.push("n777"); else if (num === "007") T.push("n007");
      else if (/^123(4(5(6)?)?)?$/.test(num)) T.push("n123");
      else if (v >= 2 && v <= 99999 && num.charAt(0) !== "0" && !NUM_SKIP[v]) { T.push("num"); D.n1 = v - 1; }
    }
    if (/^xX.+Xx$/.test(name) || /^x{1,2}[_\-].+[_\-]x{1,2}$/i.test(name)) T.push("xx");
    if ((name.match(/_/g) || []).length >= 3) T.push("under");
    var CONECT = /^(de|da|do|das|dos|no|na|com|e|em|sem|pra|que|o|a)$/;
    if (tokens.length >= 3 && tokens.some(function (t) { return CONECT.test(t); }) && name.length >= 12) {   // nick que é uma frase/trocadilho
      T.push("frase"); D.inteiro = name.replace(/[_\-.]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim().slice(0, 34);
    }
    if (name.length >= 18) { if (out.inteiro) T.push("longo"); else { T.push("long"); D.curto = out.nick; } }
    if (name.length <= 3) { T.push("short"); D.len = name.length; }
    if (/ttv|(^|_)tv(_|$)|(^|_)yt(_|$)/i.test(name)) T.push("ttv");
    if (has(W.dark)) T.push("dark");
    if (has(W.royal)) T.push("royal");
    if (has(W.noob) || /noob|n00b/.test(low)) T.push("noob"); else if (has(W.pro)) T.push("pro");
    if ((m = has(W.food))) { T.push("food"); D.comida = ACENTO[m] || m; }
    if (leet.indexOf("capivara") >= 0) T.push("capivara");
    else if ((m = has(W.animal))) { T.push("animal"); D.bicho = ACENTO[m] || m; }
    if (has(W.love)) T.push("love");
    if (has(W.sleepy)) T.push("sleepy");
    if (has(W.doc)) T.push("doc");
    if (has(W.familia)) T.push("familia");
    if (has(W.br) || /[a-z]BR$/.test(name) || /_br$/i.test(name)) T.push("br");
    if (/(.)\1{3,}/.test(low)) T.push("rep");
    if (letters >= 5 && name === name.toUpperCase() && T.indexOf("numOnly") < 0) T.push("caps");
    var lettersOnly = low.replace(/[^a-z]/g, "");
    if (lettersOnly.length >= 6 && /(z?inh[oa])$/.test(lettersOnly)) T.push("dim");
    if (/asdf|qwer|zxcv|hjkl|sdfg/.test(low) || tokens.some(function (t) { return t.length >= 5 && !/[aeiouy]/.test(t); })) T.push("smash");
    if (/^[A-Z][a-z]{2,}[_ ]?[A-Z][a-z]{2,}$/.test(name) && !T.length) T.push("sobrenome");
    T.sort(function (a, c) { return TAG_ORDER.indexOf(a) - TAG_ORDER.indexOf(c); });
    return out;
  };

  /* ---------------- mensagens ---------------- */
  var RE = {
    greet: /(^|[^a-z])(oi+e?|ola|opa|eae|eai|e ai|salve|hello|hi|hey|cheguei|bom dia|boa tarde|boa noite)([^a-z]|$)/,
    bye: /(^|[^a-z])(tchau|xau|flw|fui|vou nessa|vou dormir|vou indo|to indo|ate mais|ate amanha|ate logo|ate a proxima|bye|falou galera|falou chat|boa noite (gente|chat|galera|pessoal|a todos))([^a-z]|$)/,
    thanks: /(^|[^a-z])(obrigad[oa]|valeu|vlw|brigad[oa]|thanks|tmj)([^a-z]|$)/,
    insult: /(^|[^a-z])(feio|feia|chato|chata|burro|burra|inutil|lixo|bobo|boba|idiota|otario|horrivel|ridiculo|odeio|fedido|tosco|ruim|palhaco|trouxa|besta|irritante|cala a boca|cringe|sem graca|pessimo|nojento|imbecil|estupido|babaca)([^a-z]|$)/,
    compliment: /(^|[^a-z])(lindo|linda|fofo|fofa|bonito|bonita|melhor|perfeito|brabo|genio|engracado|legal|maravilhoso|incrivel|adoro|adorei|querido|show|mito|gracinha|gosto de (voce|vc|ti)|gostei de (voce|vc)|e demais|foda)([^a-z]|$)/,
    love: /te amo|amo (voce|vc|tu|o |a |esse|este)|love you|<3|❤|💜|💚|🥰|😍/,
    casa: /casa comigo|namora comigo|quer (casar|namorar)|me namora|sai comigo/,
    sad: /(^|[^a-z])(to|tou|estou|ando|fiquei) (muito |bem |meio |tao )?(triste|mal|pessim[oa]|na bad|destruid[oa]|desanimad[oa]|sozinh[oa]|pra baixo|arrasad[oa])([^a-z]|$)|dia (ruim|pessimo|horrivel|dificil)|levei um fora|fui demitid|reprovei|terminei (com|o namoro|meu namoro)|perdi (meu|minha) (emprego|vo|avo|pai|mae|cachorro|gato)/,
    crisis: /suicid|me matar|quero morrer|vontade de morrer|nao aguento mais viver|tirar (a )?minha vida|autolesa|me cortar|acabar com tudo|sumir (pra sempre|do mundo)/,
    birthday: /meu aniversario|faco anos hoje|meu niver|to de aniversario|fazendo aniversario|hoje eu faco/,
    noSound: /sem som|sem audio|ta mudo|esta mudo|mutado|mutou|sem voz|nao (da|to|estou|consigo|ta dando)( conseguindo)? (pra |para )?(ouvir|escutar)|cade o som|(microfone|mic|micro) (ta |esta )?(mudo|desligado|mutado)|(som|audio) (sumiu|caiu|cortou)/,
    lag: /live (travou|travando|caiu|lagando|congelou|ta travando)|(travou|congelou|caiu) (a live|aqui|pra mim|pra mais alguem|tudo)|ta travando|travando muito|so eu ou (travou|ta travando)|buffering/,
    blackScreen: /tela (ta |esta |ficou )?(preta|escura|congelada)|sem imagem|sem video|imagem (sumiu|travou|congelou)/,
    first: /^(primeiro|primeira|first|1o|cheguei primeiro)([^a-z]|$)/,
    sleepy: /(^|[^a-z])(que sono|com sono|morrendo de sono|bocejando|sonolent[oa])([^a-z]|$)/,
    laugh: /k{3,}|(ha){2,}|(rs){2,}|(^|[^a-z])(lol|lmao|kjkj+)([^a-z]|$)|hue(hue)+|😂|🤣/,
    hype: /(^|[^a-z])(gg|pog|poggers|bora|vamo+s?|clutch|insano|absurdo|monstro|lets go|jogou muito|que jogada|eh isso|e isso ai)([^a-z]|$)|🔥/,
    salty: /(^|[^a-z])(lixo|horrivel|pessimo|ridiculo|odeio|raiva|tilt|tiltei|tiltado|que odio|vergonha|roubo|roubado|injusto|bugado|quebrado|que jogo ruim)([^a-z]|$)|🤬|😡/,
    scared: /(^|[^a-z])(medo|medinho|susto|socorro|credo|que horror|tenso|tensao|cagaco|to tremendo|nao olha|apavorad[oa]|assustad[oa])([^a-z]|$)|😱|😨|😰|🫣/,
    cute: /(^|[^a-z])(amo|amei|fofo|fofa|lindo|linda|love|que amor|gracinha|perfeit[oa]|maravilhos[oa])([^a-z]|$)|❤|💜|💚|🥰|😍|<3/,
    question: /\?|^(por ?que|pq|como|quando|onde|qual|quem|quanto|sera|e verdade|posso|devo|tem como|o que|oq)([^a-z]|$)/,
    sensitive: /(^|[^a-z])(politica|presidente|eleicao|eleicoes|lula|bolsonaro|partido|religiao|deus|jesus|igreja|aborto|guerra|esquerda|direita|comunis\w*|fascis\w*|vacina)([^a-z]|$)/,
    qIdade: /quantos anos|sua idade|tua idade|que idade/,
    qQuem: /quem e (voce|vc|tu)|o que e (voce|vc)|oq e (voce|vc)|o que (voce|vc) e|(seu|teu) nome|como (voce|vc|tu) (se |te )?chama/,
    qRobo: /(^|[^a-z])(robo|bot|ia|inteligencia artificial|chatgpt|gpt|humano|de verdade|vivo|programado)([^a-z]|$)/,
    qGosta: /gosta de mim|me ama|gosta do chat|gosta da gente|gosta de nos/,
    qTudoBem: /tudo bem|td bem|tudo bom|tudo certo|como (voce |vc |tu )?(esta|ta|vai)|beleza|suave\?/,
    qFazendo: /fazendo o que|ta fazendo|o que (voce|vc) faz|oq (voce|vc) faz/,
    qHoras: /que horas|quantas horas/,
    qComida: /o que (voce|vc) come|(voce|vc) come|tem fome|ta com fome/,
    qDorme: /(voce|vc) dorme|ta dormindo|ta acordado/,
    pedeDanca: /(^|[^a-z])(danca|dance|dancar|rebola)([^a-z]|$)/,
    pedePiada: /piada|me faz rir|conta uma/,
    pedeCanta: /(^|[^a-z])(canta|cantar|cante)([^a-z]|$)/,
    gross: /(^|[^a-z])(eca|nojo|nojento|nojenta|credo|arroto|arrotei|peid\w*|meleca|catarro|vomit\w*|fedor|fedido|fedendo|chule)([^a-z]|$)|🤢|🤮/
  };
  var FOOD_MSG = /(^|[^a-z])(pizza|hamburguer|lanche|coxinha|pastel|lasanha|churrasco|sushi|brigadeiro|bolo|pipoca|miojo|batata frita|acai|sorvete|chocolate)([^a-z]|$)/;

  M.analyzeMsg = function (text, ctx) {
    ctx = ctx || {};
    var raw = String(text == null ? "" : text).trim();
    var n = norm(raw).replace(/\s+/g, " ");
    var a = { n: n, len: raw.length };
    var letters = raw.replace(/[^A-Za-zÀ-ÿ]/g, "");
    var upper = letters.replace(/[^A-ZÀ-Þ]/g, "").length;
    a.caps = letters.length >= 12 && upper / letters.length >= 0.8 && !/^(k|a|h|s|r|e|u)+$/i.test(letters);
    a.key = n.replace(/[^a-z0-9\u{1F300}-\u{1FAFF}]/gu, "").slice(0, 40);         // para detectar "todo mundo mandando igual"
    a.mention = false;
    (ctx.names || []).forEach(function (nm) {
      if (nm && new RegExp("(^|[^a-z0-9])@?" + esc(nm) + "([^a-z0-9]|$)").test(n)) a.mention = true;
    });
    for (var k in RE) a[k] = RE[k].test(n);
    var f = n.match(FOOD_MSG);
    a.food = f ? (ACENTO[f[2]] || f[2]) : null;
    a.bomDia = /bom dia/.test(n); a.boaNoite = /boa noite/.test(n);
    if (a.laugh && /^(k+|(ha)+h?|(rs)+|(hue)+|[😂🤣 ]+)$/u.test(n.replace(/\s/g, ""))) a.key = "@riso";
    return a;
  };

  /* o "sentimento" de uma mensagem, para medir o clima do chat: zoeira, fofo, hype, salgado, triste, sono, medo (ou null) */
  var CLIMA = [["laugh", "zoeira"], ["hype", "hype"], ["salty", "salgado"], ["scared", "medo"], ["cute", "fofo"], ["sad", "triste"], ["sleepy", "sono"]];
  /* Só para o CLIMA (não muda como ele responde a ninguém). Vem da medição de 70 mil mensagens de canais brasileiros:
     9 em cada 10 não tinham sentimento para as palavras acima, e o que mais aparecia eram emotes e gírias destas listas. */
  var EMOTES = [                                           // emotes da Twitch/BTTV/7TV, do jeito que são digitados (maiúsculas importam)
    [/(^|\s)(OMEGALUL|KEKW|KEKL|LUL|LULW|ICANT|Kappa|pepeLaugh|EleGiggle|4Head|KEKHeim)(\s|$)/, "zoeira"],
    [/(^|\s)(Pog|PogChamp|PogU|POGGERS|POGGIES|Clap|EZ|GIGACHAD|DinoDance|catJAM|HYPERS|HYPE|\w{0,12}LESGO|\w{0,12}LETSGO|CINEMA|Cinema)(\s|$)/, "hype"],
    [/(^|\s)(RAGEY|Madge|NotLikeThis|SwiftRage|WeirdChamp|DansGame)(\s|$)/, "salgado"],
    [/(^|\s)(monka[A-Za-z]{0,8}|MONKA[A-Z]{0,8}|WutFace)(\s|$)/, "medo"],
    [/(^|\s)(AYAYA|peepoLove|VirtualHug|TwitchUnity|bleedPurple)(\s|$)/, "fofo"],
    [/(^|\s)(Sadge|Sadding|BibleThump|FeelsBadMan|PepeHands|peepoSad|NOOO+)(\s|$)/, "triste"],
    [/(^|\s)(ResidentSleeper|Bedge|[zZ]{3,})(\s|$)/, "sono"]
  ];
  var GIRIAS = [                                           // sobre o texto sem acento e minúsculo
    [/(^|[^a-z])((ka){3,}|(ks){3,}|(hau){2,}h?|(hua){2,}|rsrs+)([^a-z]|$)|😹|💀/, "zoeira"],
    [/(^|[^a-z])(boa+(?!\s+(noite|tarde|sorte|live|pergunta))|foda|brabo|braba|amassou|craque|que isso|jogou demais|sensacional)([^a-z]|$)|👏|🚀|💪/, "hype"],
    [/(^|[^a-z])(af{2,}|que merda|que bosta|palhacada|nerfa|lagado|travando)([^a-z]|$)|👎/, "salgado"],
    [/(^|[^a-z])(triste|chorar|chorando|chorei|tadinh[oa]|coitad[oa])([^a-z]|$)|😢|🥺/, "triste"]
  ];
  M.climaDe = function (text, a) {
    var cru = String(text == null ? "" : text), i;
    if (cru.charAt(0) === "!") return null;
    if (!a) a = M.analyzeMsg(cru, {});
    if (a.crisis) return null;
    for (i = 0; i < CLIMA.length; i++) if (a[CLIMA[i][0]]) return CLIMA[i][1];
    for (i = 0; i < EMOTES.length; i++) if (EMOTES[i][0].test(cru)) return EMOTES[i][1];
    for (i = 0; i < GIRIAS.length; i++) if (GIRIAS[i][0].test(a.n)) return GIRIAS[i][1];
    return null;
  };

  /* ---------------- o cérebro ---------------- */
  var CMDS = {
    "!piada": "piada", "!pergunta": "pergunta", "!8ball": "pergunta", "!moeda": "moeda", "!dado": "dado", "!ppt": "ppt",
    "!ship": "ship", "!sorte": "sorte", "!abraco": "abraco", "!hug": "abraco", "!elogio": "elogio", "!zoar": "zoar", "!nome": "nome",
    "!amizade": "amizade", "!top": "top", "!aura": "aura", "!lurk": "lurk", "!quem": "quem", "!conselho": "conselho",
    "!cantada": "cantada", "!comandos": "comandos", "!mascote": "comandos", "!status": "status", "!desafio": "desafio",
    // cuidados (core/cuidados.js)
    "!alimentar": "alimentar", "!comida": "alimentar", "!dar": "alimentar", "!feed": "alimentar", "!agua": "beber",
    "!banho": "banho", "!lavar": "banho", "!brincar": "brincar", "!bola": "brincar", "!pega": "brincar",
    "!carinho": "carinho", "!pet": "carinho", "!cafune": "carinho", "!ninar": "ninar",
    "!cuidar": "painel", "!necessidades": "painel", "!geral": "painel", "!barras": "painel", "!cardapio": "cardapio", "!menu": "cardapio", "!cuidadores": "cuidadores",
    // uma necessidade só: "Bolota fome" (ou "Bolota medidor limpeza")
    "!medidor": "medidor", "!fome": "medidor", "!barriga": "medidor", "!higiene": "medidor", "!limpeza": "medidor", "!diversao": "medidor", "!tedio": "medidor",
    "!afeto": "medidor", "!carencia": "medidor",
    // diário do canal (core/diario.js)
    "!resumo": "resumo", "!recordes": "recordes", "!lembra": "lembra", "!diario": "lembra", "!bordao": "bordao",
    // quem está no chat (core/ativos.js)
    "!mascote": "quemsou", "!quemsou": "quemsou",
    "!ativos": "ativos", "!canal": "canal", "!quemdisse": "quemdisse", "!naocitar": "naocitar", "!podecitar": "podecitar",
    // tipo de live e clima do chat (core/ritmo.js)
    "!modo": "modo", "!clima": "clima",
    // meta do canal (core/metas.js): todo mundo consulta; streamer/mod define ("Bolota meta 500 reais microfone novo")
    "!meta": "meta",
    // pergunta com fonte (core/consulta.js): "Bolota, quem foi Santos Dumont?"
    "!pesquisar": "pesquisar", "!wiki": "pesquisar",
    // utilidades que os bots do canal costumam ter (medido: !followage, !tempo, !jogo, !pix...): ele responde o que já sabe
    "!jogo": "jogo", "!tempo": "resumo"
  };
  var CARE = { alimentar: 1, beber: 1, banho: 1, brincar: 1, carinho: 1, ninar: 1 };
  /* palavra → necessidade (consulta "Bolota fome", doação "cheer100 banho") */
  var NEED_DE = { fome: "barriga", barriga: "barriga", comida: "barriga", comer: "barriga", lanche: "barriga", rango: "barriga", alimentar: "barriga",
                  higiene: "limpeza", limpeza: "limpeza", banho: "limpeza", sujeira: "limpeza", sabao: "limpeza",
                  diversao: "diversao", tedio: "diversao", brincar: "diversao", brincadeira: "diversao", bola: "diversao",
                  carinho: "carinho", afeto: "carinho", carencia: "carinho", cafune: "carinho", amor: "carinho" };
  var NEED_NOME = { barriga: "barriga", limpeza: "limpeza", diversao: "diversão", carinho: "carinho" };
  var NEEDS4 = ["barriga", "limpeza", "diversao", "carinho"];
  M.necessidadeDe = function (txt) {
    var ws = norm(txt).replace(/[^a-z\s]/g, " ").split(/\s+/);
    for (var i = 0; i < ws.length; i++) if (NEED_DE[ws[i]]) return NEED_DE[ws[i]];
    return null;
  };
  var ACTIONS = {};
  for (var ak in CMDS) ACTIONS[CMDS[ak]] = 1;
  /* ORDENS do streamer/mod, dadas pelo nome ("Bolota, fica quieto"): chegam traduzidas por core/ordens.js como "!bolota calar".
     Não existem como "!calar" solto, de propósito: só valem com o nome na frente. */
  var ORD = { calar: 1, falar: 1, falamenos: 1, falamais: 1, falanormal: 1, semsom: 1, comsom: 1, sumir: 1, voltar: 1 };
  for (var ok in ORD) ACTIONS[ok] = 1;
  var PPT = { pedra: 0, rock: 0, "✊": 0, papel: 1, paper: 1, "✋": 1, tesoura: 2, scissors: 2, "✌": 2, "✌️": 2 };
  var PPT_NOME = ["pedra", "papel", "tesoura"];

  /* config.cerebro.falasExtras: o streamer soma as próprias piadas e falas sem mexer no falas.js */
  function mergeFalas(F, extra, acido) {
    if (!extra && !(acido && F.acidas)) return F;
    var out = {}, k;
    for (k in F) out[k] = F[k];
    out.base = {}; for (k in F.base) out.base[k] = F.base[k];
    out.baseLeve = {}; for (k in F.base) out.baseLeve[k] = F.base[k];      // sem as alfinetadas (humor leve e a forma carinhosa usam esta)
    if (acido) for (k in (F.acidas || {})) out.base[k] = (F.base[k] || []).concat(F.acidas[k]);       // humor ácido: as alfinetadas entram no sorteio
    for (k in (extra || {})) {
      if (!extra[k] || !extra[k].length) continue;
      if (k === "piadas") out.piadas = F.piadas.concat(extra[k].filter(function (p) { return p && p.length === 2; }));
      else if (k === "palavras") out.palavras = F.palavras.concat(extra[k].map(function (w) { return String(w).toUpperCase(); }));
      else { out.base[k] = (out.base[k] || []).concat(extra[k]); out.baseLeve[k] = (F.base[k] || []).concat(extra[k]); }
    }
    return out;
  }
  M.createCerebro = function (o) {
    o = o || {};
    var cfg = o.cfg || {}, C = cfg.cerebro || {}, DS = C.desafios || {};
    /* humor: "acido" (padrão) ou "leve". Pode mudar ao vivo pelo painel do streamer (o.humor). */
    function acido() { return (o.humor ? o.humor() : C.humor) !== "leve"; }
    var F = mergeFalas(o.falas || M.falas, C.falasExtras, true);
    var rng = o.rng || Math.random;
    var pl = o.plateia || null;
    var petName = o.petName || "Mascote";
    var clock = o.clock || function () { return new Date(); };
    var TAG0 = Math.max(0.3, Math.min(3, C.tagarela == null ? 1 : C.tagarela));
    /* quanto ele fala AGORA: o "tagarela" do config × o ritmo da live (tipo de live, horas no ar, chat cheio) */
    function tag() { var r = o.ritmo ? o.ritmo() : 1; return Math.max(0.15, Math.min(3, TAG0 * (r > 0 ? r : 1))); }
    var engineCmds = cfg.commands || {};
    var cmds = {};
    for (var ck in CMDS) cmds[ck] = CMDS[ck];
    for (var uk in (C.comandos || {})) { if (C.comandos[uk]) cmds[norm(uk)] = C.comandos[uk]; else delete cmds[norm(uk)]; }

    var S = {
      users: {}, names: {}, bags: {}, cd: {}, msgTimes: [], recent: [],
      talkAt: 0, replyAt: 0, arrivalAt: 0, arrivals: [], levelUps: [],
      eco: [], laughs: [], mentions: [], gifts: {}, botHits: {}, lastCmd: null, spont: [], care: {}, pedeAt: 0, alert: { som: [], lag: [], tela: [] }, aura: [], auraDom: null, auraAt: 0, climaLive: {},
      desafio: null, lastDesafio: 0, startedAt: null, lastChatAt: 0, silenceSaid: false, botSaid: false, chefeSaid: false, firstSaid: false
    };
    S.startedAt = o.now ? o.now() : Date.now();            // os 2 primeiros minutos são "aquecimento": quem fala já estava lá
    var cu = o.cuidados || null;
    var di = o.diario || null, MEM = o.memorias || M.memorias || [];      // o diário do canal e as falas que dependem dele
    var at = o.ativos || null;                                             // quem está no chat agora (memória curta da sessão)
    var SO_ATIVOS = C.soAtivosMin != null ? C.soAtivosMin : 30;            // só fala de pessoa que escreveu nos últimos N min (0 = fala de qualquer um)
    /* posso falar dessa pessoa? só se ela está no chat agora e não pediu para ficar de fora */
    function presente(nick) {
      if (!nick) return false;
      if (di && di.naoCitar(norm(nick))) return false;
      return !at || !SO_ATIVOS || at.ativo(nick, SO_ATIVOS);
    }
    var extraBots = (C.bots || []).map(norm);
    var cmdOff = (pl && pl.meta && pl.meta("cmdOff")) || {};       // brincadeiras que outro bot do canal já responde
    var petCmd = "!" + norm(petName).replace(/[^a-z0-9]/g, "");
    /* divulgação: só quando perguntam, e só se o streamer deixa (painel "divulgar") e há um endereço para dizer */
    function siteNome() { return String((o.site && (typeof o.site === "function" ? o.site() : o.site)) || "").replace(/^https?:\/\//, "").replace(/\/$/, ""); }
    function divulga() { return !!siteNome() && (!o.divulgar || o.divulgar()); }
    var PERGUNTA_MASCOTE = /\b(que|qual|q)\s+(mascote|bicho|bichinho|boneco|bonequinho|personagem|criatura|coisinha)\s+(e|eh|é)\s+(esse|essa|este|aquele)\b|\bonde\s+(pega|pego|consigo|baixa|baixo|arruma|arrumo|acha|acho|compra|compro|tem)\s+(esse|essa|um|uma|o)\s+(mascote|bicho|bichinho|boneco|bonequinho|personagem)\b|\bcomo\s+(coloca|coloco|instala|instalo|poe|ponho|tem|faz|faço|faco|pega|pego)\s+(esse|essa|um|uma|o)\s+(mascote|bicho|bichinho|boneco|bonequinho|personagem)\b/;
    var petNames = [norm(petName)].concat((C.apelidos || ["mascote"]).map(norm)).filter(function (x) { return x.length >= 2; });

    function now() { return o.now ? o.now() : Date.now(); }
    function busy() { return o.busy ? !!o.busy() : false; }
    /* "não é hora de falar": filme passando, ou o streamer mandou ficar em silêncio */
    function cinema() { return (o.cinema ? !!o.cinema() : false) || (o.calado ? !!o.calado() : false); }
    function form() { return o.form ? o.form() : "neutro"; }
    function cdOk(k) { return !(S.cd[k] > now()); }
    function cdSet(k, ms) { S.cd[k] = now() + ms; }
    function gap(ms) { return ms / tag(); }

    function nameOf(user) {
      var id = norm(user);
      return S.names[id] || (S.names[id] = M.analyzeName(user, { petName: petName, bad: C.palavrasProibidas, bots: extraBots }));
    }

    /* sorteio sem repetição: só repete depois de usar todas as opções */
    function bagPick(id, len) {
      var bag = S.bags[id];
      if (!bag || !bag.length) {
        bag = []; for (var i = 0; i < len; i++) bag.push(i);
        for (var j = bag.length - 1; j > 0; j--) { var r = Math.floor(rng() * (j + 1)), t = bag[j]; bag[j] = bag[r]; bag[r] = t; }
        S.bags[id] = bag;
      }
      return bag.pop();
    }
    function fill(s, data) {
      return String(s).replace(/\{(\w+)\}/g, function (_, k) { return k === "nome" ? petName : (data && data[k] != null ? data[k] : ""); });
    }
    function pick(key, data) {
      var fk = form(), fl = (F.formas[fk] || {})[key], bl = ((fk === "carinhoso" || !acido()) && F.baseLeve ? F.baseLeve : F.base)[key] || F.base[key];
      var pool = fl && bl ? (rng() < 0.75 ? fl : bl) : (fl || bl);
      if (!pool || !pool.length) return "";
      S.lastKey = key;                                     // para estatística (qual tipo de fala saiu)
      var pk = key + (pool === fl ? ":" + fk : ""), ix = bagPick(pk, pool.length), cru = pool[ix];
      if (o.variar) cru = o.variar(pk, ix, cru) || cru;      // variação aprovada pela peneira (core/variacoes.js); sem servidor, é a própria fala
      var txt = fill(cru, data);
      // concordância: "[deu|deram]" escolhe pelo número de pessoas (data.n)
      return txt.replace(/\[([^|\]]*)\|([^\]]*)\]/g, function (_, um, varios) { return data && data.n > 1 ? varios : um; });
    }
    function nameJoke(an) {
      if (C.lerNomes === false || !an.joke || !an.tags.length) return "";
      var tag = an.tags.length > 1 && rng() < 0.3 ? an.tags[1] : an.tags[0];
      var pool = F.nomes[tag];
      if (!pool) return "";
      var d = { user: an.nick }; for (var k in an.data) d[k] = an.data[k];
      return fill(pool[bagPick("nome:" + tag, pool.length)], d);
    }

    function fala(segs, opt) {
      opt = opt || {};
      if (typeof segs === "string") segs = [[segs, opt.gesture]];
      var list = segs.filter(function (s) { return s && s[0]; }).map(function (s) { return { text: s[0], gesture: s[1] || "talk" }; });
      if (!list.length) return null;
      return { type: "fala", segs: list, prio: opt.prio || "cmd", user: opt.user || null, fx: opt.fx || null, sfx: opt.sfx || null, spont: !!opt.spont,
               thought: !!opt.thought, cinema: !!opt.cinema, key: S.lastKey || "" };   // cinema: passa por cima do modo filme (só avisos curtos)
    }
    function sign(title, sub, opt) {
      opt = opt || {};
      return { type: "aviso", kind: "livre", title: title, sub: sub, say: opt.say || null, top: !!opt.top, low: !!opt.low,
               dur: opt.dur || null, fx: opt.fx || null, sfx: opt.sfx || null, noRequeue: !!opt.noRequeue };
    }

    function canReply(an, rank) { var t = now(); return t >= S.replyAt && (rank >= 3 || !(S.cd["u:" + an.id] > t)); }
    function markReply(an) { var t = now(); S.replyAt = t + gap(2200); S.cd["u:" + an.id] = t + gap(10000); S.talkAt = Math.max(S.talkAt, t + gap(5000)); }
    /* orçamento de falas espontâneas: no máximo N a cada 5 minutos (respostas e comandos não contam,
       porque foi alguém que pediu). Calibrado com chat real: sem isso ele falava 4 a 6 vezes por minuto. */
    function budgetOk() { var t = now(); while (S.spont.length && t - S.spont[0] > 300000) S.spont.shift(); return S.spont.length < Math.max(1, Math.round((C.falasPor5Min || 6) * tag())); }
    function spend() { S.spont.push(now()); }
    function canRemark(key) { return C.comentar !== false && now() >= S.talkAt && cdOk(key) && !busy() && budgetOk(); }
    function markRemark(key, ms) { S.talkAt = now() + gap(C.intervaloMs || 14000); cdSet(key, gap(ms)); spend(); }
    /* quanto mais rápido o chat, menos ele cumprimenta (num chat de 90 mensagens/min ninguém quer "oi" para cada um) */
    function arrivalGap() { var pm = pace(60000); return gap(pm >= 50 ? 90000 : pm >= 20 ? 45000 : pm >= 8 ? 25000 : 12000); }
    function arrivalChance() { var pm = pace(60000); return pm < 6 ? 1 : pm < 12 ? 0.5 : pm < 25 ? 0.25 : 0.1; }

    function pace(windowMs) {                            // mensagens nos últimos N ms
      var t = now(), n = 0;
      for (var i = S.msgTimes.length - 1; i >= 0 && t - S.msgTimes[i] <= windowMs; i--) n++;
      return n;
    }
    function distinct(list, windowMs) {
      var t = now(), seen = {}, n = 0;
      for (var i = list.length - 1; i >= 0 && t - list[i].t <= windowMs; i--) if (!seen[list[i].id]) { seen[list[i].id] = 1; n++; }
      return n;
    }
    function trim(list, windowMs) { var t = now(); while (list.length && t - list[0].t > windowMs) list.shift(); }

    /* amizade: pontos e subida de nível */
    function friend(an, pts) {
      if (!pl || an.bot || !an.safe) return;
      var up = pl.add(an.name, pts);
      if (up && up.to >= 2) {                              // pulou vários níveis de uma vez: anuncia só o mais alto
        S.levelUps = S.levelUps.filter(function (x) { return x.an.id !== an.id; });
        S.levelUps.push({ an: an, to: up.to, t: now() });
      }
    }
    function interact(an, ses) {                          // falou COM o mascote: vale ponto (1 por minuto)
      var t = now();
      if (t - (ses.intAt || -1e9) >= 60000) { ses.intAt = t; friend(an, 2); }
    }

    /* ---------- diário do canal: falas que só fazem sentido aqui ---------- */
    function canalNome() { if (!o.channel) return "o chefe"; var c = nameOf(o.channel); return c.safe ? c.nick : "o chefe"; }
    /* tenta uma fala do diário para o momento ("quando"); extra = fatos do acontecimento. Devolve a saída ou null. */
    function memFala(quando, extra, opt) {
      if (!di || C.diario === false) return null;
      var f = di.fatos(), k;
      f.forma = form(); f.canal = canalNome();
      if (acido() && f.forma !== "carinhoso") f.acido = true;      // o carinhoso não alfineta
      // gente de outras lives só entra na conversa se estiver aqui agora (ninguém quer ouvir falar de quem não veio)
      if (!presente(f.ultRaidQuem)) { delete f.ultRaidQuem; delete f.ultRaidN; }
      if (!presente(f.ultTop)) delete f.ultTop;
      if (!presente(f.primNick)) { delete f.primNick; delete f.primSeq; }
      if (!presente(f.recRaidQuem)) delete f.recRaidQuem;
      if (at) {                                           // o chat de agora: quem mais fala nos últimos 30 min, quem falava e sumiu
        var tp = at.ativos(30, 1)[0], sm = at.sumiu(20, 12);
        if (tp && tp.n >= 8 && !di.naoCitar(tp.id)) { f.ativoTop = tp.nick; f.ativoTopN = tp.n; }
        if (sm && !di.naoCitar(sm.id)) { f.sumiuQuem = sm.nick; f.sumiuMin = sm.haMin; f.sumiuN = sm.n; }
        f.ativosAgora = at.ativos(10).length;
      }
      for (k in (extra || {})) f[k] = extra[k];
      if (!f.clima) { delete f.clima; delete f.climaP; }
      if (f.clima) f.climaNome = F.aura[f.clima] || f.clima;
      if (f.ultClima) f.ultClimaNome = F.aura[f.ultClima] || f.ultClima;
      if (f.antes != null && f.qual === "dur") f.antesHoras = di.horas(f.antes);
      var r = di.escolher(MEM, quando, f, rng, opt && opt.chave);
      if (!r) return null;
      S.lastKey = "mem:" + r.id;
      var segs = Array.isArray(r.fala) ? r.fala.map(function (s) { return [fill(s[0], f), s[1]]; }) : [[fill(r.fala, f), r.gesto || "talk"]];
      return fala(segs, opt || { prio: "normal" });
    }
    /* o palco entrega as "notícias" do diário (recorde batido, raid de quem já veio, mudou o jogo, 1 h de live, fim) */
    function noticias(list) {
      var out = [];
      (list || []).forEach(function (n) {
        if (n.tipo === "abertura") { S.aberturaEm = now() + 7000; S.bordaoDito = false; S.pensados = 0; return; }       // fala daqui a pouco, depois do "oi"
        if (cinema() || n.tipo === "chefe") return;
        var f;
        if (n.tipo === "recorde") {
          f = memFala("recorde", n, { prio: "normal" });
          if (f) out.push(sign("RECORDE DO CANAL", n.qual === "msgs" ? n.n + " mensagens numa live" : n.qual === "pessoas" ? n.n + " pessoas no chat" : n.qual === "bits" ? n.n + " bits numa live"
                               : n.qual === "cheer" ? n.n + " bits de " + n.quem : n.qual === "bomba" ? n.n + " subs de " + n.quem : "live mais longa",
                               { say: f.segs[0].text, fx: "party", sfx: "nivel" }));
          return;
        }
        if (n.tipo === "raid" && !(n.jaVeio || n.maior)) return;
        f = memFala(n.tipo, n, { prio: "normal" });
        if (f) out.push(f);
      });
      return out;
    }
    /* alguém que ele conhece de outras lives chegou: tem alguma lembrança dessa pessoa? */
    function pessoaFala(an) {
      if (!di || !cdOk("memPessoa")) return null;
      if (di.naoCitar(an.id)) return null;
      var sb = di.sobre(an.nick), ft = di.fatos();
      var prim = ft.primeiro === an.nick && sb.primSeq >= 2 ? sb.primSeq + 1 : 0;
      var fiel = sb.de >= 4 && sb.lives >= 4, faltou = sb.faltas >= 3 && (sb.total || 0) >= 2;
      if (!(sb.salvou || prim >= 3 || sb.raids || sb.cheer >= 500 || fiel || faltou)) return null;
      var f = memFala("pessoa", { quem: an.nick, salvou: sb.salvou, primSeqDele: prim, raidsDele: sb.raids, maiorRaidDele: sb.maiorRaid, cheerDele: sb.cheer,
                                  livesDele: faltou ? 0 : sb.lives, deLives: sb.de, faltasDele: faltou ? sb.faltas : 0 }, { prio: "normal", user: an.name, chave: an.id });
      if (f) cdSet("memPessoa", C.lembrarPessoaACadaMs || 90000);
      return f;
    }

    /* ---------- chegadas ---------- */
    function queueArrival(an, ses, e, a, visit) {
      if (C.cumprimentar === false) return false;
      var key = null, data = { user: an.nick }, rank = e.rank || 0, joke = false;
      var hour = clock().getHours();
      if (rank >= 4) return false;
      if (visit && visit.isNew) {
        key = e.firstMsg ? "novo" : "novoPraMim"; joke = true;
        if (!e.firstMsg) {
          // não conheço, mas a Twitch não marcou como 1ª mensagem: pode ser só o overlay que acabou de abrir
          if (now() - S.startedAt < 120000) return false;
          if (!budgetOk() || rng() > Math.min(1, arrivalChance() * (an.tags.length ? 2 : 1))) return false;
        }
      }
      else if (!visit) { if (!e.firstMsg) return false; key = "novo"; joke = true; }
      else if (visit.awayMs >= 3 * 3600000) {
        var days = visit.daysAway; data.dias = days;
        if (days >= 30) key = "sumidao";
        else if (days >= 7) key = "sumido";
        else if (visit.level >= 4) key = "chegouLenda";
        else if (visit.level >= 3) key = "chegouParca";
        else if (visit.level >= 2) key = "chegouCasa";
        else if (rank >= 3 && rng() < 0.5) key = "modChegou";
        else if (budgetOk() && rng() < Math.min(1, arrivalChance() * 1.5)) key = "voltou";
      }
      if (!key) return false;
      if (a.bomDia && (hour >= 18 || hour < 4)) { key = "bomDiaErrado"; data.hora = hour; joke = false; }
      else if (a.boaNoite && hour >= 5 && hour < 12) { key = "boaNoiteCedo"; data.hora = hour; joke = false; }
      S.arrivals.push({ an: an, key: key, data: data, t: now(), joke: joke });
      return true;
    }
    function flushArrivals(out) {
      var t = now();
      S.arrivals = S.arrivals.filter(function (x) { return t - x.t <= 25000; });
      if (!S.arrivals.length || t < S.arrivalAt || busy() || cinema()) return;
      var text, user = null;
      if (S.arrivals.length >= 2) {
        var names = S.arrivals.slice(0, 3).map(function (x) { return x.an.nick; });
        var lista = names.slice(0, -1).join(", ") + " e " + names[names.length - 1];
        text = pick("chegouVarios", { lista: lista });
        S.arrivals = [];
      } else {
        var x = S.arrivals.shift(); user = x.an.name;
        text = pick(x.key, x.data);
        if (x.joke) {
          var jk = (!pl || !pl.flag(x.an.name, "j")) && rng() < 0.8 ? nameJoke(x.an) : "";
          if (!/[.!?…)\u{1F300}-\u{1FAFF}]$/u.test(text)) text += ".";
          if (jk && text.indexOf(x.an.nick) >= 0) {        // o cumprimento já disse o nome: não repete na piada
            var nk = x.an.nick;
            jk = jk.replace(", " + nk + "?", "?").replace(", " + nk + ".", ".").replace(nk + ", ", "").replace(nk + ". ", "").replace(nk + ": ", "");
          }
          if (jk) { text += " " + jk; if (pl) pl.flag(x.an.name, "j", true); }
          else text += " " + pick("novoCauda");
        }
      }
      S.arrivalAt = t + arrivalGap();
      S.talkAt = Math.max(S.talkAt, t + gap(6000));
      spend();
      out.push(fala(text, { gesture: "wave", prio: "cmd", user: user }));
    }

    /* ---------- falaram com ele ---------- */
    function bola(an) {
      var r = rng(), key = r < 0.4 ? "bolaSim" : r < 0.75 ? "bolaNao" : "bolaTalvez";
      return [[pick("qPensando"), "think"], [pick(key, { user: an.nick }), key === "bolaSim" ? "nod" : key === "bolaNao" ? "shake" : "shrug"]];
    }
    function replyTo(an, a, out) {
      var d = { user: an.nick }, dt = clock();
      d.hora = dt.getHours(); d.min = (dt.getMinutes() < 10 ? "0" : "") + dt.getMinutes();
      var opt = { prio: "cmd", user: an.name };
      function one(key, gesture, extra) { var f = fala(pick(key, d), { gesture: gesture, prio: "cmd", user: an.name, fx: extra || null }); if (f) out.push(f); }
      if (a.sensitive) return one("qSerio", "shrug");
      if (a.casa) return one("mCasa", "shy");
      if (a.insult && !a.compliment) return one("mInsulto", "smug");
      if (a.pedeDanca) { out.push({ type: "cmd", action: "dance", user: an.name }); return; }
      if (a.pedePiada) return piada(an, out);
      if (a.pedeCanta) return one("mCanta", "dance");
      if (a.question) {
        if (a.qTudoBem) return one("qTudoBem", "talk");
        if (a.qIdade) return one("qIdade", "think");
        if (a.qQuem) return one("qQuem", "bow");
        if (a.qHoras) return one("qHoras", "watch");
        if (a.qGosta) return one("qGosta", "shy");
        if (a.qFazendo) return one("qFazendo", "shrug");
        if (a.qComida) return one("qComida", "think");
        if (a.qDorme) return one("qDorme", "yawn");
        if (a.qRobo) return one("qRobo", "smug");
        var f = fala(bola(an), opt); if (f) out.push(f);
        return;
      }
      if (a.love) return one("mAmor", "love", "heart");
      if (a.compliment) return one("mElogio", "shy");
      if (a.thanks) return one("mValeu", "nod");
      if (a.bye) return one("mTchau", "wave");
      if (a.qTudoBem) return one("qTudoBem", "talk");
      if (a.greet) return one("mOi", "wave");
      return one("mDefault", "talk");
    }

    /* ---------- comandos ---------- */
    function target(arg) {
      if (!arg) return null;
      var s = String(arg).replace(/^@/, "");
      if (!/^[A-Za-z0-9_]{2,25}$/.test(s)) return null;
      var an = nameOf(s);
      if (!an.safe) return null;
      var flat = an.id.replace(/[^a-z0-9]/g, "");
      if (petNames.indexOf(an.id) >= 0 || flat === norm(petName).replace(/[^a-z0-9]/g, "")) an = { eu: true, nick: petName, id: an.id, name: s, tags: [], data: {}, joke: false, safe: true };
      else if (o.channel && an.id === norm(o.channel)) { an = Object.create(an); an.chefe = true; }
      return an;
    }
    function piada(an, out) {
      if (cu) cu.evento("piada");
      var p = F.piadas[bagPick("piadas", F.piadas.length)];
      var segs = [[p[0], "talk"], [p[1], "tada"]];
      if (rng() < 0.6) segs.push([pick("piadaDepois"), "laugh"]);
      out.push(fala(segs, { prio: "cmd", user: an.name, sfx: "piada" }));
    }
    /* ---------- cuidados: quem cuida junto vira UM cuidado com vários nomes ---------- */
    function lista(nicks) {
      if (nicks.length <= 1) return nicks[0] || "alguém";
      if (nicks.length <= 3) return nicks.slice(0, -1).join(", ") + " e " + nicks[nicks.length - 1];
      return nicks.slice(0, 2).join(", ") + " +" + (nicks.length - 2);
    }
    /* as porcentagens em uma linha curta, para mandar no chat */
    var EST_TXT = ["em dia", "começando a faltar", "precisando", "crítico"];
    function textoGeral(es) {
      if (es.morto) return petName + " · falecido · brasa " + es.brasa + "/" + es.bitsParaRenascer + " bits";
      return petName + " · " + NEEDS4.map(function (n) { return NEED_NOME[n] + " " + es.v[n] + "%"; }).join(" · ") + " · " +
             (es.v[es.pior] < 25 ? "precisa de " + F.necessidade[es.pior] : es.bem >= 75 ? "tudo em dia" : "aguentando");
    }
    /* DOAÇÃO QUE CUIDA: bits enchem o que mais falta (ou o que a pessoa escreveu junto); sub sobe tudo.
       O cuidado vale sempre; a cena (medidor subindo + uma frase) aparece no máximo a cada 25 s. */
    function mimo(an, e, out) {
      if (!cu || e.semMimo || (C.doacoesCuidam === false) || (o.doacoesCuidam && !o.doacoesCuidam())) return;
      var r, n = 0;
      if (e.type === "cheer") { n = e.bits | 0; r = cu.doacao("bits", n, { alvo: e.text ? M.necessidadeDe(e.text) : null }); }
      else {
        var peso = e.kind === "giftbomb" ? Math.max(1, e.count | 0) : (e.tier === "3000" ? 2.5 : e.tier === "2000" ? 1.5 : 1);
        n = e.kind === "giftbomb" ? Math.max(1, e.count | 0) : 1;
        r = cu.doacao("sub", peso);
      }
      if (!r || !r.ok) return;
      if (an.safe) cu.credit(an.nick, e.type === "cheer" ? Math.max(1, Math.min(5, Math.round(n / 100))) : 3);
      if (r.total < 8 || !cdOk("mimo")) return;
      cdSet("mimo", C.mimoACadaMs || 25000);
      var quem = an.safe ? an.nick : "alguém", key = e.type === "cheer" ? "mimo_" + r.alvo : (e.kind === "giftbomb" ? "mimoBomba" : "mimoSub");
      var d = { quem: quem, n: n, v: r.alvo && r.alvo !== "tudo" ? r.depois[r.alvo] : r.bem };
      var ev = { type: "cuidar", acao: "painel", ok: true, mimo: true, users: [quem], valores: r.depois, bem: r.bem, say: pick(key, d) };
      if (r.alvo && r.alvo !== "tudo" && Object.keys(r.ganhos).length === 1) { ev.so = r.alvo; ev.de = r.antes[r.alvo]; }
      out.push(ev);
    }
    /* uma necessidade piorou de estágio (1 começando · 2 precisando · 3 crítico): ele avisa falando.
       Devolve [] quando não pode falar agora (mudo, filme, chat parado): aí quem chama mostra só a careta. */
    function avisoCuidado(need, est) {
      var out = [], t = now();
      if (!cu || cinema() || (o.podePedir && !o.podePedir()) || !S.lastChatAt || t - S.lastChatAt > 120000) return out;
      if (est <= 1 && (!budgetOk() || !cdOk("pede"))) return out;          // o aviso leve respeita o ritmo da live
      cdSet("pede", gap(C.pedirACadaMs || 240000)); spend();
      var drama = need === "barriga" && est >= 3 && rng() < 0.5;
      var key = drama ? "dramaFome" : est >= 3 ? "aviso3_" + need : est === 2 ? "pede_" + need : "aviso1_" + need;
      var f = fala(pick(key), { gesture: est >= 3 ? "sad" : need === "carinho" ? "shy" : "talk", prio: "low", spont: true });
      if (f) out.push(f);
      return out;
    }
    function careCmd(act, name, an, ses, parts, rank, out) {
      if (!cu || !an.safe) return;
      var t = now();
      if (rank < 3) { if (!cdOk("care:" + an.id)) return; cdSet("care:" + an.id, C.cuidadoPorPessoaMs || 30000); }
      var item = null, modo = null;
      if (act === "beber") { act = "alimentar"; item = M.findComida("agua"); }
      else if (act === "alimentar") {
        if (parts[1]) {
          item = M.findComida(parts.slice(1).join(""));
          if (!item) item = M.findComida(parts[1]);
          if (!item) { out.push(fala(pick("semCardapio", { quem: an.nick }), { gesture: "shrug", prio: "cmd", user: an.name })); return; }
        }
      } else if (act === "brincar") modo = name === "!pega" ? "pega" : name === "!bola" ? "bola" : null;
      var b = S.care[act] || (S.care[act] = { users: [], ids: {}, item: null, modo: null, closesAt: t + 2500 });
      if (!b.ids[an.id]) { b.ids[an.id] = 1; b.users.push(an); }
      if (item && !b.item) b.item = item;
      if (modo && !b.modo) b.modo = modo;
      interact(an, ses);
    }
    function resolveCare(act, b, out) {
      var st = o.state ? o.state() : {}, forma = form(), n = b.users.length;
      var item = b.item;
      if (act === "alimentar" && !item) {                    // sem pedido: algo que ele não odeie
        var ops = M.cardapio.filter(function (c) { return c.tipo !== "bebida" && c.tipo !== "ardido" && c.tipo !== "estranho" && M.gostoDe(forma, c) !== "odeia"; });
        item = ops[Math.floor(rng() * ops.length)];
      }
      var res = cu.apply(act, { n: n, forma: forma, item: item, exausto: st.fatigueStage === "exausto",
                               comSono: st.fatigueStage === "exausto" || st.fatigueStage === "cansado" || st.mood === "sono" });
      var nicks = b.users.map(function (u) { return u.nick; });
      var d = { quem: lista(nicks), comida: item ? item.nome : "", falta: res.falta || 0, n: n };
      var key;
      if (res.recusa === "morto") key = "cuidarMorto";
      else if (act === "alimentar") {
        if (res.recusa === "cheio") key = res.empanturrou ? "empanturrou" : "comeuCheio";
        else if (item.id === "agua") key = "bebeu";
        else if (res.gosto === "ama") key = "comeuAma";
        else if (res.gosto === "odeia") key = "comeuOdeia";
        else if (item.id === "pimenta") key = "comeuPimenta";
        else if (item.id === "cafe") key = "comeuCafe";
        else key = "comeu";
      } else if (act === "banho") key = res.recusa === "limpo" ? "banhoLimpo" : res.recusa === "foge" ? "banhoFoge" : "banho";
      else if (act === "brincar") key = res.recusa === "cansado" ? "brincarCansado" : res.recusa === "cheio" ? "brincarCheio" : (b.modo === "pega" ? "brincouPega" : "brincou");
      else if (act === "carinho") key = "carinho";
      else key = res.recusa ? "ninarNao" : "ninar";
      if (res.ok) b.users.forEach(function (u) { cu.credit(u.nick, 1); friend(u, 2); });
      var modo = act === "brincar" ? (b.modo || (rng() < 0.6 ? "bola" : "pega")) : null;
      out.push({ type: "cuidar", acao: act, ok: res.ok, recusa: res.recusa, users: nicks, n: n, item: item ? item.id : null, gosto: res.gosto || null,
                 falta: res.falta || 0, total: cu.estado().bitsParaRenascer,
                 modo: modo, folego: res.folego || 0, empanturrou: !!res.empanturrou, say: pick(key, d), antes: res.antes, depois: res.depois,
                 depois_fala: act === "banho" && res.ok ? pick("banhoDepois") : act === "brincar" && res.ok ? pick("brincouDepois") : null });
    }

    function command(e, an, ses, text) {
      var parts = text.split(/\s+/), name = norm(parts[0]), act = cmds[name], direct = false;
      // "!mascote piada" ou "!bolota piada": sempre funciona, mesmo que outro bot use "!piada"
      if (name === "!mascote" || name === petCmd) {
        var sub = norm(parts[1] || "").replace(/^!/, "");
        if (sub && (cmds["!" + sub] || ACTIONS[sub])) { act = cmds["!" + sub] || sub; parts = parts.slice(1); direct = true; name = "!" + sub; }
        else act = "comandos";
      }
      if (!act || (!direct && engineCmds[parts[0].toLowerCase()])) return null;       // não é comando do cérebro
      if (!direct && act !== "comandos") {
        if (cmdOff[name]) return null;                       // cedido para o bot do canal
        S.lastCmd = { name: name, t: now() };
      }
      var out = [], rank = e.rank || 0, d = { user: an.nick };
      if (ORD[act]) {                                      // ordens pelo nome: silêncio, falar, falar menos/mais, som, sumir, voltar
        if (an.bot || !o.ordem) return out;
        if (rank < 3) {                                    // quem manda é o streamer e os mods
          if (!cinema() && cdOk("ordemNegada")) { cdSet("ordemNegada", 60000); out.push(fala(pick("ordemNegada", d), { gesture: "smug", prio: "cmd", user: an.name })); }
          return out.filter(Boolean);
        }
        var ro = o.ordem(act, parts[1] || "") || {};
        d.n = ro.min || 0;
        var ko = ro.saiuDoFilme ? "ordem_saiuFilme" : "ordem_" + act + (act === "calar" && ro.min ? "Min" : "");
        if (act === "calar" || act === "sumir" || !cinema()) out.push(fala(pick(ko, d), { gesture: act === "calar" || act === "sumir" ? "nod" : "wave", prio: "cmd", user: an.name }));
        return out.filter(Boolean);
      }
      if (act === "modo") {                                // !modo jogo|conversa|filme|irl|auto (streamer e mods); funciona até no cinema
        if (an.bot || rank < 3 || !o.modo) return out;
        var antesM = o.modo().modo, mm = parts[1] ? o.modo(parts[1]) : null;
        if (!mm) { if (!cinema()) out.push(fala(pick("modoUso"), { gesture: "think", prio: "cmd", user: an.name })); return out.filter(Boolean); }
        if (mm.modo !== "filme" && !cinema()) out.push(fala(pick("modo_" + mm.modo) || pick("modoUso"), { gesture: "nod", prio: "cmd", user: an.name }));
        // entrou no filme: avisa UMA vez, antes de o filme começar, e já diz como sair (no teste de 02/12 o streamer não sabia que tinha entrado)
        else if (mm.modo === "filme" && antesM !== "filme") out.push(fala(pick("modo_filme", d), { gesture: "nod", prio: "cmd", user: an.name, cinema: true }));
        return out.filter(Boolean);
      }
      // consultar as necessidades funciona mesmo com ele mudo (as barras aparecem, a linha vai para o chat); em filme, não
      var soMedidor = (act === "painel" || act === "medidor") && !(o.cinema && o.cinema());
      // meta pedida pelo streamer/mod no meio do filme (por voz é comum): muda em silêncio, sem fala por cima do filme
      if (act === "meta" && cinema() && !an.bot && rank >= 3 && o.meta && parts.length > 1) { o.meta(parts.slice(1).join(" "), rank); return out; }
      // pedido falado pelo streamer no meio do filme: não faz, mas avisa (de vez em quando) por que não fez e como sair
      if (cinema() && !soMedidor && e.voz && o.cinema && o.cinema() && cdOk("filmeDica")) {
        cdSet("filmeDica", 120000); out.push(fala(pick("filmeDica", d), { gesture: "shrug", prio: "cmd", user: an.name, cinema: true })); return out.filter(Boolean);
      }
      if ((cinema() && !soMedidor) || an.bot) return out;
      if (CARE[act]) { careCmd(act, name, an, ses, parts, rank, out); return out.filter(Boolean); }
      if (rank < 3) {
        if (!cdOk("cmd:" + act) || !cdOk("cmdu:" + an.id)) return out;
        cdSet("cmd:" + act, gap(4000)); cdSet("cmdu:" + an.id, gap(10000));
      }
      interact(an, ses);
      var tg = target(parts[1]), tg2 = target(parts[2]);
      function one(key, gesture, opt) {
        opt = opt || {}; opt.gesture = gesture; opt.prio = opt.prio || "cmd"; opt.user = an.name;
        var f = fala(pick(key, d), opt); if (f) out.push(f);
      }
      switch (act) {
        case "piada": piada(an, out); break;
        case "pergunta":
          if (parts.length < 2) { one("mDefault", "talk"); break; }
          var am = M.analyzeMsg(parts.slice(1).join(" "), {});
          if (am.crisis) break;
          if (am.sensitive) { one("qSerio", "shrug"); break; }
          out.push(fala(bola(an), { prio: "cmd", user: an.name }));
          break;
        case "moeda":
          d.lado = rng() < 0.5 ? "cara" : "coroa";
          out.push(fala([[pick("moedaJoga"), "toss"], [pick("moeda", d), "point"]], { prio: "cmd", user: an.name, sfx: "moeda" }));
          break;
        case "dado":
          var lados = parseInt(parts[1], 10); if (!(lados >= 2 && lados <= 1000)) lados = 6;
          d.n = 1 + Math.floor(rng() * lados);
          one(d.n === 1 ? "dadoUm" : d.n === lados ? "dadoMax" : "dado", d.n === lados ? "tada" : d.n === 1 ? "laugh" : "dice", { sfx: "dado" });
          break;
        case "ppt":
          var mine = PPT[norm(parts[1] || "")];
          if (mine == null) { one("pptUso", "shrug"); break; }
          var his = Math.floor(rng() * 3);
          d.voce = PPT_NOME[mine]; d.eu = PPT_NOME[his];
          if (mine === his) one("pptEmpate", "shrug");
          else if ((mine + 2) % 3 === his) { friend(an, 1); one("pptGanhou", "facepalm"); }
          else one("pptPerdeu", "smug");
          break;
        case "ship":
          var A = tg2 ? tg : an, B = tg2 || tg;
          if (!B || !A) { out.push(fala("usa assim: !ship fulano ciclano", { gesture: "shrug", user: an.name })); break; }
          var day = Math.floor(clock().getTime() / DIA);
          d.pct = hashStr([A.id, B.id].sort().join("+") + day) % 101;
          if (A.id === B.id) { one("shipSozinho", "love"); break; }
          if (A.eu || B.eu) { d.user = (A.eu ? B : A).nick; one("shipComigo", "shy"); break; }
          d.a = A.nick; d.b = B.nick;
          d.coment = pick(d.pct >= 90 ? "ship90" : d.pct >= 70 ? "ship70" : d.pct >= 40 ? "ship40" : d.pct >= 15 ? "ship15" : "ship0");
          one("ship", d.pct >= 70 ? "love" : d.pct >= 40 ? "talk" : "shrug", { fx: d.pct >= 70 ? "heart" : null });
          break;
        case "sorte": one("sorte", "think"); break;
        case "conselho": one("conselho", "point"); break;
        case "cantada": one("cantada", "smug", { fx: "heart" }); break;
        case "comandos":                                  // para o streamer e os mods, ele lembra também as ordens
          if (rank >= 3 && F.base.comandosChefe) out.push(fala([[pick("comandos", d), "talk"], [pick("comandosChefe", d), "salute"]], { prio: "cmd", user: an.name }));
          else one("comandos", "talk");
          break;
        case "abraco":
          if (tg && tg.eu) one("abracoEu", "hug", { fx: "heart" });
          else if (tg) { d.alvo = tg.nick; one("abraco", "hug", { fx: "heart" }); }
          else one("abracoTodos", "hug", { fx: "heart" });
          break;
        case "elogio": d.alvo = tg && !tg.eu ? tg.nick : an.nick; one("elogio", "clap"); break;
        case "zoar":
          var z = tg || an;
          if (z.eu) { one("zoarEu", "smug"); break; }
          if (z.chefe) { one("zoarChefe", "shrug"); break; }
          var zj = rng() < 0.5 ? nameJoke(z) : "";
          if (zj) out.push(fala(zj, { gesture: "point", prio: "cmd", user: an.name }));
          else { d.alvo = z.nick; one("zoar", "point"); }
          break;
        case "nome":
          var nn = tg && !tg.eu ? tg : an, nj = nameJoke(nn);
          if (nj) out.push(fala(nj, { gesture: "think", prio: "cmd", user: an.name }));
          else { d.user = nn.nick; one("nomeLimpo", "think"); }
          break;
        case "amizade":
          var inf = pl && pl.info(an.name);
          if (!inf || inf.pts < 1) { one("amizadeZero", "shrug"); break; }
          d.nivel = F.niveis[inf.level]; d.pts = inf.pts;
          if (inf.next == null) { one("amizadeMax", "bow"); break; }
          d.falta = inf.falta; d.prox = F.niveis[inf.next];
          one("amizade", "talk");
          break;
        case "top":
          var tp = pl ? pl.top(3) : [];
          if (!tp.length) { out.push(fala("ninguém ainda. sejam legais comigo.", { gesture: "shrug", user: an.name })); break; }
          out.push(sign("TOP AMIGOS", tp.map(function (r, i) { return (i + 1) + " " + nameOf(r.name).nick; }).join(" · "), { low: true }));
          break;
        case "aura": out.push(fala(auraLine(), { gesture: "think", prio: "cmd", user: an.name })); break;
        case "lurk": ses.lurk = true; one("lurk", "salute"); break;
        case "quem":
          var pool = S.recent.filter(function (r) { return r.id !== an.id; });
          if (!pool.length) { one("quemVazio", "shrug"); break; }
          d.alvo = pool[Math.floor(rng() * pool.length)].nick;
          out.push(fala([[pick("quemJoga"), "think"], [pick("quem", d), "point"]], { prio: "cmd", user: an.name, sfx: "moeda" }));
          break;
        case "status":
          var st = o.state ? o.state() : {};
          d.folego = 100 - (st.fatigue || 0); d.humor = st.mood || "calmo"; d.amigos = pl ? pl.friends() : 0;
          one("status", "talk");
          break;
        case "desafio":
          if (rank >= 3 && !S.desafio) startDesafio(out);
          break;
        case "pesquisar":                                 // a resposta chega depois (o palco busca e fala); aqui só o "deixa eu ver"
          if (!o.consultar) break;
          var rq = o.consultar(parts.slice(1).join(" "), rank, an.nick);
          var kq = { ok: "consultaPensando", off: "consultaOff", quem: "consultaQuem", espera: "consultaEspera", sensivel: "qSerio", vazio: "consultaUso" }[rq];
          if (kq && (rq === "ok" || cdOk("consultaNao"))) { if (rq !== "ok") cdSet("consultaNao", 30000); out.push(fala(pick(kq, d), { gesture: rq === "ok" ? "think" : "shrug", prio: "cmd", user: an.name, thought: rq === "ok" })); }
          break;
        case "jogo":
          var fj = di ? di.fatos() : {};
          if (fj.jogo) { d.jogo = fj.jogo; d.n = fj.jogoLives || 1; one(d.n >= 2 ? "jogoQual" : "jogoQualNovo", "point"); } else one("jogoNaoSei", "shrug");
          break;
        case "meta":
          if (!o.meta) break;
          var mr = o.meta(parts.slice(1).join(" "), rank);
          if (mr) out.push(fala(pick(mr.chave, mr.dados), { gesture: mr.bateu ? "tada" : "talk", prio: "cmd", user: an.name }));
          break;
        case "clima":                                     // o sentimento do chat na live inteira (o !aura mede só os últimos 5 min)
          var cl = climaLive();
          if (!cl) { one("climaPouco", "think"); break; }
          out.push(fala(pick("clima", { a1: cl.nome, p1: cl.p, diag: F.diagnostico[cl.c] || cl.nome }), { gesture: "think", prio: "cmd", user: an.name }));
          break;
        case "resumo":
          var rsm = di ? di.resumo() : null;
          if (!rsm) { one("semDiario", "shrug"); break; }
          out.push(memFala(rsm.aoVivo ? "resumo" : "fim", rsm, { prio: "cmd", user: an.name }) || fala(pick("semDiario"), { gesture: "shrug", prio: "cmd" }));
          break;
        case "recordes":
          var rc = di ? di.recordes() : {}, pts = [];
          if (rc.msgs) pts.push(rc.msgs.v + " msgs"); if (rc.raid && rc.raid.v) pts.push("raid " + rc.raid.v + (rc.raid.quem ? " (" + rc.raid.quem + ")" : ""));
          if (rc.cheer && rc.cheer.v) pts.push(rc.cheer.v + " bits" + (rc.cheer.quem ? " (" + rc.cheer.quem + ")" : "")); if (rc.dur) pts.push(di.horas(rc.dur.v));
          if (!pts.length) { one("semDiario", "shrug"); break; }
          out.push(sign("RECORDES DO CANAL", pts.slice(0, 3).join(" · "), { low: true }));
          break;
        case "lembra":
          var lb = di ? di.lembranca(rng, function (m) { return m.tipo === "evoluiu" || (!!m.quem && presente(m.quem)); }) : null;
          if (!lb) { one("semDiario", "shrug"); break; }
          out.push(fala(pick("lembra_" + lb.tipo, { user: lb.quem || "", n: lb.n || 0, obs: di.quando(lb.t) }) || pick("semDiario"), { gesture: "think", prio: "cmd", user: an.name }));
          break;
        case "bordao":
          var bds = di ? di.bordoes(3) : [];
          if (!bds.length) { one("semBordao", "think"); break; }
          out.push(fala(pick("bordao", { lista: bds.map(function (w) { return "\"" + w + "\""; }).join(", ") }), { gesture: "smug", prio: "cmd", user: an.name }));
          break;
        case "ativos":
          var av = at ? at.ativos(30, 3).filter(function (x) { return !di || !di.naoCitar(x.id); }) : [];
          if (av.length < 2) { one("ativosVazio", "shrug"); break; }
          out.push(sign("MAIS ATIVOS (30 MIN)", av.map(function (x, i) { return (i + 1) + " " + x.nick; }).join(" · "), { low: true }));
          break;
        case "quemsou":                                    // "Bolota, quem é você?": se apresenta e (se o streamer deixa) diz onde pegar um
          out.push(fala(pick(divulga() ? "quemSouSite" : "quemSou", { nome: petName, site: siteNome() }), { gesture: "wave", prio: "cmd", user: an.name }));
          if (divulga()) cdSet("divulgar", 600000);
          break;
        case "canal":
          var pf = di ? di.perfil() : null;
          if (!pf || pf.lives < 2) { one("semDiario", "shrug"); break; }
          var aqui = pf.frequentadores.filter(function (x) { return presente(x.nick); }).slice(0, 3).map(function (x) { return x.nick; });
          out.push(fala([[pick("canalPerfil", { n: pf.lives, pts: pf.frequentadores.length, obs: pf.ultMsgs }), "talk"],
                         [aqui.length ? pick("canalAqui", { lista: aqui.join(", ") }) : (pf.bordoes.length ? pick("bordao", { lista: pf.bordoes.map(function (w) { return "\"" + w + "\""; }).join(", ") }) : ""), "point"]],
                        { prio: "cmd", user: an.name }));
          break;
        case "quemdisse":
          if (S.desafio) break;
          if (rank < 3 && DS.quemDisseTodos !== true) break;
          startQuemDisse(out);
          break;
        case "naocitar":
          if (di) { di.naoCitar(an.id, true); out.push(fala(pick("naoCitarOk", { user: an.nick }), { gesture: "nod", prio: "cmd", user: an.name })); }
          break;
        case "podecitar":
          if (di) { di.naoCitar(an.id, false); out.push(fala(pick("podeCitarOk", { user: an.nick }), { gesture: "wave", prio: "cmd", user: an.name })); }
          break;
        case "painel":
          if (!cu) break;
          var es = cu.estado(), vv = es.v;
          if (es.morto) {
            out.push({ type: "cuidar", acao: "painel", ok: true, users: [an.nick], morto: true, brasa: es.brasa, total: es.bitsParaRenascer,
                       say: pick("painelMorto", { n: es.brasa, pts: es.bitsParaRenascer }) });
            break;
          }
          var rk = es.bem >= 75 ? "resumoOtimo" : es.bem >= 50 ? "resumoBem" : es.bem >= 28 ? "resumoPidao" : "resumoMal";
          out.push({ type: "cuidar", acao: "painel", ok: true, users: [an.nick], valores: vv, bem: es.bem, chat: textoGeral(es),
                     say: pick("painel", { b: vv.barriga, l: vv.limpeza, d: vv.diversao, c: vv.carinho, resumo: pick(rk, { pior: F.necessidade[es.pior] }) }) });
          break;
        case "medidor":                                     // uma necessidade só: "Bolota fome"
          if (!cu) break;
          var nd = NEED_DE[name.replace(/^!/, "")] || M.necessidadeDe(parts.slice(1).join(" "));
          var em = cu.estado();
          if (em.morto) { out.push({ type: "cuidar", acao: "painel", ok: true, users: [an.nick], morto: true, brasa: em.brasa, total: em.bitsParaRenascer, chat: textoGeral(em),
                                     say: pick("painelMorto", { n: em.brasa, pts: em.bitsParaRenascer }) }); break; }
          if (!nd) { out.push(fala(pick("medidorQual"), { gesture: "shrug", prio: "cmd", user: an.name })); break; }
          out.push({ type: "cuidar", acao: "painel", ok: true, users: [an.nick], valores: em.v, so: nd, bem: em.bem,
                     chat: petName + " · " + NEED_NOME[nd] + " " + em.v[nd] + "% (" + EST_TXT[em.est[nd]] + ")",
                     say: pick("medidor" + em.est[nd], { oque: NEED_NOME[nd], v: em.v[nd] }) });
          break;
        case "cardapio":
          out.push(fala([[pick("cardapio1"), "talk"], [pick("cardapio2"), "point"]], { prio: "cmd", user: an.name }));
          break;
        case "cuidadores":
          var tc = cu ? cu.topCuidadores(3) : [];
          if (!tc.length) { one("cuidadoresVazio", "shrug"); break; }
          out.push(sign("CUIDOU DELE HOJE", tc.map(function (r, i) { return (i + 1) + " " + r.nick; }).join(" · "), { low: true }));
          break;
      }
      return out.filter(Boolean);
    }

    /* ---------- aura do chat ---------- */
    function auraCount() {
      trim(S.aura, 300000);
      var c = {}, total = 0;
      var soma = 0;                                        // risada pesa 0,3 (é o fundo de todo chat brasileiro; ver diario.js)
      S.aura.forEach(function (x) { var w = x.c === "zoeira" ? 0.3 : 1; c[x.c] = (c[x.c] || 0) + w; soma += w; total++; });
      var list = Object.keys(c).map(function (k) { return { c: k, n: c[k], p: Math.round(c[k] * 100 / soma) }; })
        .sort(function (a, b) { return b.n - a.n; });
      return { total: total, list: list };
    }
    function auraLine() {
      var a = auraCount();
      if (a.total < 5) return pick("auraVazia");
      var l = a.list, second = l[1] || { c: "calmo", p: Math.max(0, 100 - l[0].p) };
      return pick("aura", { a1: F.aura[l[0].c], p1: l[0].p, a2: F.aura[second.c], p2: second.p, diag: F.diagnostico[l[0].c] });
    }

    /* o clima da live inteira: { c, nome, p } ou null. Vem do diário (que sabe onde a live começou); sem diário, do que ele mesmo contou. */
    function climaLive() {
      var r = di && di.clima ? di.clima() : null;
      if (!r && !di) {
        var tot = 0, soma = 0, top = "", tn = 0, k, v;
        for (k in S.climaLive) { tot += S.climaLive[k]; v = S.climaLive[k] * (k === "zoeira" ? 0.3 : 1); soma += v; if (v > tn) { tn = v; top = k; } }
        if (top && tot >= 15 && tn / soma >= 0.4) r = { c: top, p: Math.round(tn * 100 / soma), n: tot };
      }
      return r ? { c: r.c, nome: F.aura[r.c] || r.c, p: r.p, n: r.n } : null;
    }

    /* ---------- desafio relâmpago ---------- */
    function scramble(w) {
      var a = w.split(""), tries = 0, s;
      do {
        for (var i = a.length - 1; i > 0; i--) { var r = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[r]; a[r] = t; }
        s = a.join("");
      } while (s === w && ++tries < 8);
      return s;
    }
    function startDesafio(out) {
      var t = now(), r = rng(), d, word;
      if (r < 0.4) { word = F.palavras[bagPick("palavras", F.palavras.length)]; d = { q: "digite: " + word, a: norm(word), show: word }; }
      else if (r < 0.7) { var x = 2 + Math.floor(rng() * 8), y = 2 + Math.floor(rng() * 8); d = { q: x + " x " + y + " = ?", a: String(x * y), show: String(x * y) }; }
      else { word = F.palavras[bagPick("palavras", F.palavras.length)]; d = { q: "desembaralhe: " + scramble(word), a: norm(word), show: word }; }
      d.t0 = t; d.until = t + (DS.tempoMs || 22000); d.remindAt = t + 11500;
      S.desafio = d; S.lastDesafio = t;
      out.push(sign("DESAFIO!", d.q, { dur: 8500, sfx: "desafio", noRequeue: true }));
    }
    /* "QUEM DISSE ISSO?": uma frase recente de alguém que está no chat, três nomes na placa, o chat responde com o nome.
       Só frases curtas, sem link, sem palavrão, de quem não pediu para ficar de fora (!naocitar). */
    function startQuemDisse(out) {
      var t = now(), dias = DS.quemDisseDias != null ? DS.quemDisseDias : 7;
      var c = at ? at.citacao(rng, { maxIdadeMs: Math.max(1, dias) * 86400000 }) : null;
      if (!c) { out.push(fala(pick("quemDissePouco"), { gesture: "shrug", prio: "cmd" })); return; }
      S.desafio = { tipo: "quem", q: "quem disse: \u201c" + c.texto + "\u201d", a: norm(c.nick), a2: c.id, autor: c.id, show: c.nick, t0: t, until: t + (DS.quemDisseTempoMs || 30000), remindAt: t + 15000 };
      S.lastDesafio = t;
      out.push(sign("QUEM DISSE ISSO?", c.opcoes.join(" · "), { dur: 9500, sfx: "desafio", noRequeue: true, say: "\u201c" + c.texto + "\u201d" }));
    }
    function checkDesafio(an, a, out) {
      var d = S.desafio;
      if (!d || an.bot || !an.safe) return false;
      if (d.tipo === "quem") {
        var resp = a.n.replace(/[^a-z0-9_]/g, "");
        if (an.id === d.autor || (resp !== d.a.replace(/[^a-z0-9_]/g, "") && resp !== d.a2)) return false;
        S.desafio = null; friend(an, 3); if (cu) cu.evento("desafio");
        out.push(sign(an.nick + " acertou!", "foi " + d.show, { top: true, fx: "party", sfx: "vitoria", say: pick("quemDisseVenceu", { user: an.nick, alvo: d.show }) }));
        return true;
      }
      if (a.n.replace(/[^a-z0-9]/g, "") !== d.a.replace(/[^a-z0-9]/g, "")) return false;
      S.desafio = null;
      var secs = Math.max(1, Math.round((now() - d.t0) / 100) / 10);
      friend(an, 5);
      if (cu) cu.evento("desafio");
      out.push(sign(an.nick + " venceu!", "+5 de amizade", { top: true, fx: "party", sfx: "vitoria",
                    say: pick("desafioVenceu", { user: an.nick, tempo: String(secs).replace(".", ",") }) }));
      return true;
    }

    /* ---------- entrada principal: uma mensagem do chat ---------- */
    function onChat(e) {
      var t = now(), out = [], quiet = false;
      if (S.startedAt == null) S.startedAt = t;
      var text = String(e.text || "").trim(), rank = e.rank || 0;
      var an = nameOf(e.user);
      if (C.ativo === false) return { quiet: false, out: out };
      var voz = !!e.voz;                                    // comando falado pelo streamer (core/escuta.js): não é mensagem do chat
      if (!voz) { S.lastChatAt = t; S.silenceSaid = false; }
      if (!voz) { S.msgTimes.push(t); while (S.msgTimes.length && t - S.msgTimes[0] > 60000) S.msgTimes.shift(); }

      if (an.bot) {                                        // robôs: não entram na conversa (só um "oi, colega" na vida)
        // um bot respondeu logo depois de um comando que também é meu? na 2ª vez eu cedo o comando para ele
        if (S.lastCmd && t - S.lastCmd.t <= 4000) {
          var cn = S.lastCmd.name; S.lastCmd = null;
          S.botHits[cn] = (S.botHits[cn] || 0) + 1;
          if (S.botHits[cn] >= 2 && !cmdOff[cn]) { cmdOff[cn] = 1; if (pl && pl.meta) pl.meta("cmdOff", cmdOff); }
        }
        if (!S.botSaid && !cinema() && canRemark("bot")) { S.botSaid = true; markRemark("bot", 1e9); out.push(fala(pick("colegaBot", { user: an.nick }), { gesture: "salute", prio: "low" })); }
        return { quiet: true, out: out.filter(Boolean) };
      }
      if (at && !voz) at.msg({ id: an.id, nick: an.nick, text: text, rank: rank, seguro: an.safe });      // quem está no chat agora
      var ses = S.users[an.id] || (S.users[an.id] = { n: 0 });
      if (!voz) ses.n++;
      var visit = pl && an.safe && !voz ? pl.touch(an.name) : null;
      if (an.safe && !voz) {
        S.recent = S.recent.filter(function (r) { return r.id !== an.id; });
        S.recent.push({ id: an.id, nick: an.nick, name: an.name, t: t });
        if (S.recent.length > 30) S.recent.shift();
      }

      if (text.charAt(0) === "!") {
        if (e.semCmd) return { quiet: true, out: out };      // comando sem o nome dele na frente: não é com ele (config.cerebro.soPeloNome)
        var co = command(e, an, ses, text);
        if (co) { drain(co); return { quiet: true, out: co }; }
        return { quiet: false, out: out };
      }

      var a = M.analyzeMsg(text, { names: petNames });
      if (a.crisis) { ses.mute = true; return { quiet: true, out: out }; }   // assunto sério: silêncio total, nada de piada

      // alguém perguntou "que mascote é esse?" / "onde pega esse bicho?": ele se apresenta (1 vez a cada 10 min)
      // e, se o streamer deixa e há um endereço, diz onde pegar um; sem endereço, só diz quem é
      if (PERGUNTA_MASCOTE.test(norm(text)) && cdOk("divulgar") && !cinema()) {      // mesmo ocupado: entra na fila como um comando
        cdSet("divulgar", 600000);
        var fq = fala(pick(divulga() ? "quemSouSite" : "quemSou", { nome: petName, site: siteNome() }), { gesture: "wave", prio: "cmd", user: an.name });
        if (fq) { out.push(fq); return { quiet: true, out: out.filter(Boolean) }; }
      }

      // amizade por presença: 1 ponto por minuto de conversa, +2 na primeira do dia
      if (t - (ses.ptAt || -1e9) >= 60000) { ses.ptAt = t; friend(an, 1); }
      if (visit && visit.firstToday && !visit.isNew) friend(an, 2);

      // aura
      if (cu) { if (a.laugh) cu.evento("risada"); if (a.mention && (a.compliment || a.love)) cu.evento("elogio"); }
      var cm = M.climaDe(text, a);                          // um sentimento por mensagem (palavras, emotes e gírias)
      if (cm) { S.aura.push({ t: t, c: cm }); S.climaLive[cm] = (S.climaLive[cm] || 0) + 1; }      // sem diário, ele mede sozinho

      // sinais para a evolução: o jeito do chat puxa a personalidade (ver config.convivencia.pontos)
      if (o.signal) {
        if (a.salty) o.signal("salgado", 1);
        if (a.caps) o.signal("grito", 1);
        if (a.gross) o.signal("nojeira", 1);
        if (a.sleepy || a.len >= 160) o.signal("calmaria", 1);
      }

      if (checkDesafio(an, a, out)) return { quiet: true, out: out };
      if (a.key && a.len <= 60) { S.eco.push({ t: t, id: an.id, k: a.key }); trim(S.eco, 12000); }

      // alertas úteis para o streamer (valem até no modo cinema)
      if (C.alertas !== false) [["noSound", "som", "sem som!", "alertaSom"], ["lag", "lag", "live travando?", "alertaLag"],
        ["blackScreen", "tela", "tela preta!", "alertaTela"]].forEach(function (al) {
        if (!a[al[0]]) return;
        var list = S.alert[al[1]]; list.push({ t: t, id: an.id }); trim(list, 25000);
        var n = distinct(list, 25000);
        if (n >= (C.alertaMinimo || 3) && cdOk("alerta:" + al[1])) {
          cdSet("alerta:" + al[1], 180000); S.alert[al[1]] = [];
          out.push(sign("CHAT AVISA", al[2], { top: true, say: pick(al[3], { n: n }), sfx: "alerta", dur: 6500 }));
          quiet = true;
        }
      });
      if (cinema() || ses.mute) return { quiet: quiet, out: out };

      // chefe no chat (uma vez por live)
      if (rank >= 4 && !S.chefeSaid && ses.n === 1 && canRemark("chefe")) {
        S.chefeSaid = true; markRemark("chefe", 1e9);
        out.push(memFala("chefe", { quem: an.nick }, { prio: "low" }) || fala(pick("chefe", { user: an.nick }), { gesture: "salute", prio: "low" }));
        quiet = true;
      }

      // o bordão do canal apareceu (uma vez por live, e só depois de 3 lives para ele "conhecer" o canal)
      if (di && !S.bordaoDito && text.charAt(0) !== "!" && t - S.startedAt > 60000 && !busy()) {
        var bdo = di.bordoes(1)[0];
        if (bdo && di.fatos().liveN >= 3 && M.diarioPalavras(text).indexOf(bdo) >= 0 && canRemark("bordao")) {
          S.bordaoDito = true; markRemark("bordao", 1e9);
          var fb = memFala("bordao", { quem: an.nick }, { prio: "low" }); if (fb) { out.push(fb); quiet = true; }
        }
      }

      // falaram com ele
      if (a.mention) {
        S.mentions.push({ t: t, id: an.id }); trim(S.mentions, 20000);
        if (distinct(S.mentions, 20000) >= 5 && cdOk("fila") && t >= S.replyAt) {       // todo mundo chamando ao mesmo tempo
          cdSet("fila", 60000); S.replyAt = t + gap(9000); S.mentions = [];
          out.push(fala(pick("umDeCadaVez"), { gesture: "shock", prio: "cmd" })); quiet = true;
        } else if (canReply(an, rank)) { markReply(an); interact(an, ses); replyTo(an, a, out); if (cu) cu.evento("conversa"); quiet = true; }
      } else {
        var lembrou = ses.n === 1 && rank < 4 && !cinema() && an.safe ? pessoaFala(an) : null;      // lembrança dessa pessoa (da plateia ou do diário) ganha do "oi" comum
        if (lembrou) out.push(lembrou);
        var arrived = !lembrou && ses.n === 1 && queueArrival(an, ses, e, a, visit);
        if (!quiet && remarks(an, ses, a, out, arrived)) quiet = true;
        if (arrived) quiet = true;
      }
      drain(out);
      return { quiet: quiet, out: out.filter(Boolean) };
    }

    function remarks(an, ses, a, out, arrived) {
      var t = now(), d = { user: an.nick };
      function say(key, gesture, cd, opt) {
        opt = opt || {}; opt.gesture = gesture; opt.prio = opt.prio || "low"; opt.user = an.name;
        var f = fala(pick(key, d), opt); if (!f) return false;
        markRemark(opt.cdKey || key, cd); out.push(f); return true;
      }
      if (a.birthday && cdOk("niver") && now() >= S.replyAt) { cdSet("niver", 60000); S.replyAt = t + 2000; out.push(fala(pick("niver", d), { gesture: "tada", prio: "normal", user: an.name, fx: "party", sfx: "vitoria" })); return true; }
      if (a.sad && cdOk("triste")) { cdSet("triste", gap(45000)); out.push(fala(pick("triste", d), { gesture: "hug", prio: "cmd", user: an.name, fx: "heart" })); return true; }

      // todo mundo mandando a mesma coisa / risada em onda
      if (a.key && a.len <= 60) {
        var same = S.eco.filter(function (x) { return x.k === a.key; });
        var n = distinct(same, 12000);
        // quanto mais rápido o chat, mais gente precisa repetir para ser "onda" (em chat de 100 msgs/min, 4 iguais é o normal)
        var need = Math.max(4, Math.round(pace(20000) / 4));
        if (a.key === "@riso") { if (n >= need + 1 && canRemark("risada")) { S.eco = []; return say("risada", "laugh", 120000); } }
        else if (n >= need && canRemark("eco")) {
          S.eco = []; d.n = n;
          if (a.key === "f") return say("ecoF", "salute", 150000, { cdKey: "eco" });
          if (/^g+g+(wp)?$/.test(a.key)) return say("ecoGG", "nod", 150000, { cdKey: "eco" });
          return say("eco", "shrug", 150000);
        }
      }
      if (arrived) return false;                          // acabou de chegar: o cumprimento já está na fila
      if (a.caps && canRemark("caps") && rng() < 0.8) return say("caps", "shock", 90000);
      if (a.len >= 220 && canRemark("textao")) return say("textao", "facepalm", 120000);
      if (a.first && !S.firstSaid && t - S.startedAt < 600000 && canRemark("primeiro")) { S.firstSaid = true; return say("primeiro", "clap", 1e9); }
      if (a.bye && !a.greet && (ses.n >= 2 || (pl && (pl.info(an.name) || {}).msgs > 3)) && canRemark("tchau") && rng() < 0.75) return say("tchau", "wave", 25000);
      if (a.food && canRemark("fome") && rng() < 0.3) { d.comida = a.food; return say("fome", "think", 240000); }
      if (a.sleepy && canRemark("sono") && rng() < 0.4) return say("sono", "yawn", 240000);
      // o chat ACELEROU de repente (20 s com tanto movimento quanto os 40 s anteriores), não "o chat é rápido"
      var p20 = pace(20000);
      if (p20 >= 16 && p20 >= pace(60000) - p20 && t - S.startedAt > 90000 && canRemark("acelerou") && rng() < 0.5) return say("acelerou", "shock", 600000);
      return false;
    }

    /* avisos de "subiu de nível" saem um de cada vez */
    function drain(out) {
      var t = now();
      S.levelUps = S.levelUps.filter(function (x) { return t - x.t < 60000; });
      if (!S.levelUps.length || !cdOk("nivel") || cinema()) return;
      var x = S.levelUps.shift();
      cdSet("nivel", 60000);
      out.push(sign(x.an.nick, "virou " + F.niveis[x.to] + "!", { low: x.to < 3, fx: x.to >= 3 ? "party" : null, sfx: "nivel",
                    say: pick("nivel_" + x.to, { user: x.an.nick }) }));
    }

    /* bits, subs e seguidores também contam para a amizade */
    function onEvent(e) {
      var out = [];
      if (!e || !e.user) return out;
      var an = nameOf(e.user);
      if (e.type === "cheer" && !an.bot) mimo(an, e, out);                   // a doação cuida dele mesmo que o nome não possa ser lido
      if (!an.safe || an.bot || !pl) return out;
      if (e.type === "cheer") { pl.touch(an.name); friend(an, Math.min(20, Math.max(1, Math.round((e.bits | 0) / 50)))); }
      else if (e.type === "sub") {
        var t = now(), sup = S.gifts[an.id];
        if (e.kind === "gift" && sup && sup.left > 0 && t < sup.until) { sup.left--; return out; }   // presente que faz parte de uma bomba já contada
        if (e.kind === "giftbomb") S.gifts[an.id] = { left: (e.count | 0) || 1, until: t + 30000 };
        mimo(an, e, out);
        pl.touch(an.name); friend(an, e.kind === "giftbomb" ? Math.min(40, 5 + (e.count | 0)) : 10);
      }
      else if (e.type === "follow") { pl.touch(an.name); friend(an, 5); }
      else if (e.type === "redeem" && e.action) { pl.touch(an.name); friend(an, 3); }
      drain(out);
      return out;
    }

    /* relógio: chamado ~10x por segundo pelo palco */
    function tick() {
      var t = now(), out = [];
      if (C.ativo === false) return out;
      if (cu && !S.avisouMorto && S.lastChatAt && !busy() && !cinema() && cu.morto()) {      // o chat voltou e ele está morto: avisa na hora, uma vez
        S.avisouMorto = true; cdSet("fantasma", 150000); if (S.aberturaEm) S.aberturaEm = t + 9000;
        out.push(fala([[pick("chegouMorto"), "sad"], [pick("cuidarMorto", { quem: "gente", falta: cu.estado().falta }), "shrug"]], { prio: "normal" }));
      }
      if (S.aberturaEm && t >= S.aberturaEm && !busy() && !cinema() && !(o.espera && o.espera())) {      // (espera: o histórico do canal ainda está chegando)     // abertura da live: a fala mais específica sobre este canal
        S.aberturaEm = 0;
        var fa = memFala("abertura", {}, { prio: "normal" }); if (fa) out.push(fa);
      }
      for (var ca in S.care) if (t >= S.care[ca].closesAt) { var bk = S.care[ca]; delete S.care[ca]; resolveCare(ca, bk, out); }
      // necessidade baixa: ele pede (de vez em quando, e dentro do orçamento de falas)
      if (cu && t >= S.pedeAt && !cinema() && (!o.podePedir || o.podePedir())) {
        S.pedeAt = t + 20000;
        var ce = cu.estado();
        if (ce.morto) {                                   // fantasma: comenta de vez em quando
          var vivoChat = S.lastChatAt && t - S.lastChatAt < 120000;
          if (vivoChat && S.avisouMorto && cdOk("fantasma") && budgetOk() && !busy()) { cdSet("fantasma", 300000); spend(); out.push(fala(pick("fantasma", { falta: ce.falta }), { gesture: "shrug", prio: "low", spont: true })); }
        }
        else if (ce.v[ce.pior] < 22 && cdOk("pede") && budgetOk() && !busy() && S.lastChatAt && t - S.lastChatAt < 120000) {
          cdSet("pede", gap(C.pedirACadaMs || 240000)); spend();
          var drama = ce.pior === "barriga" && ce.flags.drama;
          out.push(fala(pick(drama ? "dramaFome" : "pede_" + ce.pior), { gesture: drama ? "sad" : ce.pior === "carinho" ? "shy" : "talk", prio: "low", spont: true }));
        }
      }
      var d = S.desafio;
      if (d) {
        if (t >= d.until) { S.desafio = null; out.push(fala(pick(d.tipo === "quem" ? "quemDisseNinguem" : "desafioNinguem", { resposta: d.show, alvo: d.show }), { gesture: "facepalm", prio: "cmd", sfx: "falha" })); }
        else if (d.remindAt && t >= d.remindAt) { d.remindAt = 0; out.push(fala(pick("desafioAinda", { pergunta: d.q }), { gesture: "point", prio: "low" })); }
      } else if (DS.auto !== false && !cinema() && !busy() && (!o.desafios || o.desafios()) && S.startedAt != null &&
                 t - Math.max(S.lastDesafio, S.startedAt) >= (DS.aCadaMin || 12) * 60000 && pace(60000) >= (DS.minMensagens || 6) &&
                 distinct(S.recent, 120000) >= 3) {
        startDesafio(out);
      }
      flushArrivals(out);
      // silêncio depois de chat movimentado
      if (!S.silenceSaid && S.lastChatAt && t - S.lastChatAt >= 32000 && t - S.lastChatAt < 45000 && !cinema() && cdOk("silencio") && !busy()) {
        S.silenceSaid = true;
        // só estranha o silêncio se o chat ESTAVA movimentado (em chat lento, 30 s sem mensagem é o normal)
        if (S.recent.length >= 4 && pace(60000) >= 8 && budgetOk()) { cdSet("silencio", 300000); spend(); out.push(fala(pick("silencio"), { gesture: "peek", prio: "low", spont: true })); }
      }
      // chat devagar mas vivo (1 a 5 mensagens por minuto): conta para a personalidade calma
      if (o.signal && t - (S.slowAt || 0) >= 60000) { S.slowAt = t; var pm = pace(60000); if (pm >= 1 && pm <= 5) o.signal("devagar", 1); }
      // a "aura" do chat mudou?
      if (t - S.auraAt >= 30000) {
        S.auraAt = t;
        var a = auraCount(), top = a.list[0];
        if (top && a.total >= 12 && top.p >= 45 && top.c !== S.auraDom) {
          var first = S.auraDom === null; S.auraDom = top.c;
          if (!first && F.base["auraMudou_" + top.c] && canRemark("aura")) { markRemark("aura", 300000); out.push(fala(pick("auraMudou_" + top.c), { gesture: top.c === "salgado" ? "shock" : "talk", prio: "low" })); }
        } else if (top && S.auraDom === null && a.total >= 12) S.auraDom = top.c;
      }
      drain(out);
      return out.filter(Boolean);
    }

    /* quando ele está à toa com chat ativo: puxa assunto */
    function ambient(user) {
      if (C.ativo === false || cinema() || !budgetOk()) return null;
      spend();
      var r = rng(), t = now(), an = user ? nameOf(user) : null, d = {};
      if (di && rng() < 0.4) {                             // pensando alto sobre ESTE canal (lembranças, bordão, recordes)
        var lm = di.lembranca(rng, function (m) { return !m.quem || presente(m.quem); }), ex = {};
        if (lm) { ex.quem = lm.quem || ""; ex.n = lm.n || 0; ex.quando = di.quando(lm.t); ex.memRaid = lm.tipo === "raid" && !!lm.quem; ex.memSalvou = lm.tipo === "renasceu" && !!lm.quem; ex.memEvoluiu = lm.tipo === "evoluiu"; }
        var fo = memFala("ocioso", ex, { prio: "low", spont: true });
        if (fo) return fo;
      }
      if (an && an.safe && !an.bot && r < 0.3) {
        var ses = S.users[an.id] || {};
        if (!ses.obs) { var jk = nameJoke(an); if (jk) { ses.obs = true; return fala(pick("obsNome", { user: an.nick, obs: jk }), { gesture: "point", prio: "low", spont: true }); } }
      }
      if (r < 0.45) {
        var best = null;
        for (var id in S.users) if (!best || S.users[id].n > S.users[best].n) best = id;
        if (best && S.users[best].n >= 15 && cdOk("topFalador") && S.names[best] && S.names[best].safe) {
          cdSet("topFalador", 600000);
          return fala(pick("topFalador", { user: S.names[best].nick, n: S.users[best].n }), { gesture: "point", prio: "low", spont: true });
        }
      }
      if (r < 0.6 && pace(60000) >= 25 && cdOk("contagem")) { cdSet("contagem", 400000); return fala(pick("contagem", { n: pace(60000) }), { gesture: "shock", prio: "low", spont: true }); }
      var v = o.viewers ? o.viewers() : null;
      if (r < 0.72 && v >= 8 && cdOk("lurkers")) {
        cdSet("lurkers", 900000); d.viewers = v; d.n = distinct(S.recent, 600000);
        if (d.n < v) return fala(pick("lurkers", d), { gesture: "peek", prio: "low", spont: true });
      }
      // Pensamento solto: cada um sai no máximo uma vez por live. Numa live de 6 horas acabam os pensamentos;
      // aí ele fica quieto (melhor que repetir a mesma frase pela terceira vez).
      var fkp = form(), np = ((F.formas[fkp] || {}).pensamento || []).length + (((fkp === "carinhoso" || !acido()) && F.baseLeve ? F.baseLeve : F.base).pensamento || []).length;
      if ((S.pensados || 0) >= np) { S.spont.pop(); return null; }
      S.pensados = (S.pensados || 0) + 1;
      return fala(pick("pensamento"), { gesture: "think", prio: "low", spont: true, thought: true });   // balão de pensamento, sem voz
    }

    return {
      onChat: onChat, onEvent: onEvent, tick: tick, ambient: ambient,
      aura: auraCount, pick: pick, nameOf: nameOf, nameJoke: nameJoke, noticias: noticias,
      quemDisse: function () { var out = []; if (!S.desafio) startQuemDisse(out); return out; },
      avisoCuidado: function (need, est) { return avisoCuidado(need, est).filter(Boolean); },
      textoGeral: function () { return cu ? textoGeral(cu.estado()) : ""; },
      /* cuidado vindo de fora do chat (pontos do canal): entra no mesmo agrupamento */
      cuidar: function (act, user, itemTxt) {
        var out = []; if (!cu || !CARE[act]) return out;
        var an = nameOf(user); if (!an.safe) return out;
        var ses = S.users[an.id] || (S.users[an.id] = { n: 0 });
        careCmd(act, "!" + act, an, ses, ["!" + act].concat(itemTxt ? [itemTxt] : []), 4, out);
        return out.filter(Boolean);
      },
      /* IA: falas escritas para pedir variação (só as que ele puxa sozinho) e o contexto CONTADO da live. Nada de chat, nada de nick. */
      amostraFalas: function (n, jaTem) {
        var fk = form(), ch = ["pensamento", "silencio", "risada", "eco", "caps", "textao", "voltou", "tchau", "primeiro", "acelerou", "topFalador", "novo", "mDefault", "mOi", "sono", "contagem"], todas = [];
        ch.forEach(function (k) {
          var fl = (F.formas[fk] || {})[k], bl = ((fk === "carinhoso" || !acido()) && F.baseLeve ? F.baseLeve : F.base)[k];
          (fl || []).forEach(function (t, i) { todas.push({ k: k + ":" + fk, i: i, t: t }); });
          (bl || []).forEach(function (t, i) { todas.push({ k: k, i: i, t: t }); });
        });
        todas = todas.filter(function (f) { return !(jaTem && jaTem(f.k, f.i)); });
        for (var i = todas.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), x = todas[i]; todas[i] = todas[j]; todas[j] = x; }
        return todas.slice(0, n || 20);
      },
      contextoIA: function () {
        var f = di ? di.fatos() : {}, cl = climaLive(), c = { personalidade: form(), humor: acido() ? "acido" : "leve", msgsPorMin: pace(60000) };
        if (cl) c.clima = cl.nome + " " + cl.p + "%";
        if (f.palavra) c.palavra = f.palavra; if (f.bordao) c.bordao = f.bordao; if (f.jogo) c.jogo = f.jogo; if (f.horas) c.horas = f.horas; if (f.liveN) c.liveN = f.liveN;
        return c;
      },
      temComando: function (w) { w = norm(w).replace(/^!/, ""); return !!(w && (cmds["!" + w] || ACTIONS[w])); },
      desafio: function () { return S.desafio; }, clima: climaLive, acido: acido,
      /* uma ordem vinda do painel do streamer (como se o streamer tivesse dito "Bolota, fica quieto") */
      ordenar: function (acao, arg) { return (command({ rank: 4 }, nameOf(canalNome()), { n: 1 }, petCmd + " " + acao + (arg ? " " + arg : "")) || []).filter(Boolean); }, tagarela: tag,
      startDesafio: function () { var out = []; if (!S.desafio) startDesafio(out); return out; },
      commands: function () { return Object.keys(cmds).filter(function (k) { return !cmdOff[k]; }); },
      yielded: function () { return Object.keys(cmdOff); },
      _state: S
    };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = { createCerebro: M.createCerebro, analyzeName: M.analyzeName, analyzeMsg: M.analyzeMsg, norm: norm };
})(typeof window !== "undefined" ? window : globalThis);
