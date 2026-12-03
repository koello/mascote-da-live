/* ==================================================================
   stage/stage.js — PALCO (o que roda dentro da fonte de navegador do OBS)

   Parâmetros na URL (aceita português ou inglês):
     canal / channel   canal da Twitch para escutar
     nome / name       nome do mascote
     cor / color       cor principal (hex, sem #)
     especie           humanoide (padrão) | gosma (a arte antiga)
     forma / seed      código do sorteio de traços (padrão: o nome do canal;
                       "0" = forma clássica)
     pos               br (baixo-direita, padrão) | bl | bc | tr | tl
     escala / scale    tamanho do pixel (2 a 8; padrão 4)
     teste=1           painel de botões para testar reações
     demo=1            roda sozinho mostrando tudo
     debug=1           mostra conexão, fôlego, humor, fila e convivência
     mostrarNome=0     esconde a plaquinha com o nome embaixo
     evo=zoeiro        força uma forma (só para testar; não salva)
     resetar=1         apaga a convivência salva e volta a neutro
     cinema=1          já começa no modo cinema (ou cinema=vidro / sombra / contorno)
     estiloCinema      vidro | sombra | contorno (estilo usado quando um mod digita !cinema)
     opacidade         0 a 1, quanto ele aparece no modo cinema
     conectar=1        mostra o cartão "Conectar com a Twitch" (login oficial, uma vez só)
     clientId          Client ID do app (se não estiver no config.js)
     oficial=0         ignora a conexão oficial e fica só no chat anônimo
     som=0             mudo   ·   som=tudo  voz e todos os efeitos   ·   voz=1  liga a vozinha
                       (padrão: sem voz, som só em evento grande)   ·   volume=0.3 (0 a 1)
     interacao=0..4    quanto ele aparece (0 quase mudo · 2 normal · 4 tagarela)   ·   humor=leve
     pedir=0..3        lembrar o chat da meta (0 nunca · 1 só na reta final · 2 de vez em quando · 3 bastante)
     desafios=0        não abre desafio sozinho   ·   pedirCuidado=0  não pede comida/banho (só careta e pensamento)
     visual=street     o estilo dele: classico · street · skate · rock · neon · chefe · cria · sombra (também no painel)
     barras=1          barrinhas das necessidades fixas ao lado dele   ·   doacoes=0  bits e subs não mexem nas necessidades
     falarNoChat=1     com a conexão oficial: "Bolota fome"/"Bolota geral" respondem também no chat   ·   statusChat=0 desliga
                       (tudo isso também se ajusta ao vivo em painel.html?canal=...)
     atalhos=1         aceita também "!piada" solto (padrão: comando só com o nome dele na frente: "Bolota piada")
     qps               quadros por segundo do desenho (padrão 30; 20 deixa ainda mais leve)
     modo              jogo | conversa | filme | irl  (tipo de live fixo; sem isso é automático / !modo)
     passeio=0         ele não sai do lugar
     cerebro=0         desliga a conversa com o chat (fica só nas reações)
   ================================================================== */
(function () {
  "use strict";
  var M = window.Mascote, CFG = window.MASCOTE_CONFIG;
  var qs = new URLSearchParams(location.search);
  function get() {
    for (var i = 0; i < arguments.length; i++) {
      var v = qs.get(arguments[i]);
      if (v != null && v !== "") return v;
    }
    return null;
  }
  var species = M.species[get("especie", "species") || "humanoide"] || M.species.humanoide || M.species.gosma;
  var channel = (get("canal", "channel") || "").toLowerCase().replace(/^[#@]/, "").trim();
  var petName = (get("nome", "name") || species.nomePadrao).slice(0, 18);
  var color = "#" + String(get("cor", "color") || species.corPadrao).replace("#", "");
  var formaParam = get("forma", "seed");
  var seed = formaParam === "0" ? "" : (formaParam || channel || "");
  var S = Math.max(2, Math.min(8, parseInt(get("escala", "scale") || "4", 10) || 4));
  var pos = (get("pos", "posicao") || "br").toLowerCase();
  var test = get("teste", "test") === "1";
  var demo = get("demo") === "1";
  var debug = get("debug") === "1" || test;
  var showName = get("mostrarNome", "showname") !== "0";
  var CIN = CFG.cinema || {};
  var cinemaParam = (get("cinema") || "").toLowerCase();
  var ESTILOS = /^(vidro|sombra|contorno)$/;
  var cinemaStyle = ESTILOS.test(cinemaParam) ? cinemaParam
                  : (ESTILOS.test((get("estiloCinema") || "").toLowerCase()) ? get("estiloCinema").toLowerCase() : (CIN.estilo || "vidro"));
  var cinemaOpacity = parseFloat(get("opacidade") || CIN.opacidade || 0.7);
  if (!(cinemaOpacity > 0 && cinemaOpacity <= 1)) cinemaOpacity = 0.7;
  var cinemaOn = false;
  var W = M.STAGE.W, H = M.STAGE.H, CX = M.STAGE.CX, GROUND = M.STAGE.GROUND;

  /* ---------- DOM ---------- */
  var home = document.createElement("div");
  home.id = "home";
  home.className = "pos-" + (/^(br|bl|bc|tr|tl)$/.test(pos) ? pos : "br");
  home.style.width = W * S + "px";
  home.style.height = H * S + "px";
  home.style.setProperty("--s", S);
  var mover = document.createElement("div"); mover.id = "mover";
  var canvas = document.createElement("canvas"); canvas.id = "pet";
  canvas.style.width = W * S + "px"; canvas.style.height = H * S + "px";
  var placa = document.createElement("div"); placa.id = "placa";
  placa.innerHTML = '<span class="t1"></span><span class="t2"></span>';
  var balao = document.createElement("div"); balao.id = "balao";
  balao.innerHTML = '<span class="txt"></span><span class="rest"></span><i class="tail"></i>';
  var nameplate = document.createElement("div"); nameplate.id = "nameplate";
  nameplate.textContent = petName;
  if (!showName) nameplate.style.display = "none";
  mover.appendChild(canvas); mover.appendChild(placa); mover.appendChild(balao); mover.appendChild(nameplate);
  home.appendChild(mover);
  document.body.appendChild(home);

  /* ---------- núcleo ---------- */
  var traits = species.makeTraits ? species.makeTraits(seed) : M.makeTraits(species, seed);
  var R = species.createRenderer ? species.createRenderer(canvas, M.makePalette(color), traits)
                                 : M.createRenderer(canvas, species, M.makePalette(color), traits);
  var engine = M.createEngine(CFG, { petName: petName, now: performance.now() });

  /* ritmo da live: tipo de live (jogo, conversa, filme, IRL), o quanto ele fala e quando pode fazer som */
  var SOM = CFG.som || {};
  var somParam = (get("som") || "").toLowerCase();
  var ritmo = M.createRitmo({
    cfg: CFG, key: channel || "local", storage: demo ? null : undefined, modo: get("modo", "mode"),
    som: somParam ? somParam : null,
    voz: get("voz") === "1" || somParam === "tudo" ? true : get("voz") === "0" ? false : null
  });
  /* ajustes do streamer (painel) e metas do canal */
  var ajustes = M.createAjustes({ cfg: CFG, key: channel || "local", storage: demo ? null : undefined, link: M.ajustesDoLink(get) });
  var AJ = ajustes.valores();
  var metas = M.createMetas({ cfg: CFG, key: channel || "local", storage: demo ? null : undefined });
  /* IA com travas: variação das falas (só com servidor configurado) e pergunta com fonte (Wikipédia) */
  var IA = CFG.ia || {}, CQ = CFG.consulta || {};
  function delicado(t) { var a = M.analyzeMsg(t, {}); return !!(a.sensitive || a.crisis); }
  var iaUrl = IA.url || (get("iaTeste") && M.safeBase ? (M.safeBase(get("iaTeste"), null) ? get("iaTeste") + "/variar" : "") : "");      // iaTeste: só localhost (testes)
  var variacoes = M.createVariacoes({ url: iaUrl, canal: channel || "local", limpo: M.fraseLimpa, sensivel: delicado, maxPorLive: IA.maxPorLive, intervaloMs: IA.intervaloMs });
  var consulta = M.createConsulta({ sensivel: delicado, limpo: M.fraseLimpa, base: get("wikiTeste") && M.safeBase && M.safeBase(get("wikiTeste"), null) ? get("wikiTeste") : undefined });
  var consultaEm = -1e12, consultando = false;
  var curPerf = null;                                          // a performance que está acontecendo (para saber se o som é de evento grande)
  function perfAgora() { return curPerf && engine.state().busy ? curPerf : null; }

  /* som: vozinha e efeitos (sintetizados; nenhum arquivo de áudio). Quem decide se toca é o ritmo. */
  var somVol = parseFloat(get("volume"));
  var voz = M.createVoz({
    enabled: somParam !== "0" && SOM.ativo !== false, voz: true, efeitos: true,
    volume: somVol >= 0 && somVol <= 1 ? somVol : SOM.volume,
    log: get("somLog") === "1" ? [] : null                    // modo gravação (filme de demonstração)
  });

  /* convivência / evolução */
  var evoParam = (get("evo") || "").toLowerCase();
  var forced = species.forms && species.forms[evoParam] ? evoParam : null;
  var conv = M.createConvivencia(CFG, { key: channel || "local", forced: forced, storage: demo ? null : undefined });
  if (get("resetar", "reset") === "1") conv.reset();
  var currentForm = "neutro", evolving = false;
  function applyForm(key) {
    var spec = (species.forms && (species.forms[key] || species.forms.neutro)) || null;
    if (spec) R.setForm(spec.face, spec);
    currentForm = species.forms && species.forms[key] ? key : "neutro";
    voz.setForm(currentForm);
  }
  applyForm(conv.state().forma);
  engine.onSignal = function (name, amount) { conv.signal(name, amount); };

  /* placa: mede o texto para decidir a largura da madeira */
  var measureCtx = document.createElement("canvas").getContext("2d");
  var signCache = {};
  var T1 = Math.round(4.4 * S), T2 = Math.round(3.4 * S);
  function signWidth(title, sub) {
    var key = title + "|" + sub;
    if (signCache[key]) return signCache[key].w;
    measureCtx.font = "700 " + T1 + 'px "Pixelify Sans", monospace';
    var wt = measureCtx.measureText(title).width;
    measureCtx.font = "600 " + T2 + 'px "Pixelify Sans", monospace';
    var ws = measureCtx.measureText(sub).width;
    var maxInner = (106 - 10) * S, t1 = T1;
    if (wt > maxInner) { t1 = Math.max(Math.round(2.4 * S), Math.floor(T1 * maxInner / wt)); wt = maxInner; }
    var w = Math.max(40, Math.min(106, Math.ceil(Math.max(wt, ws) / S) + 10));
    signCache[key] = { w: w, t1: t1 };
    return w;
  }
  var signContent = null;
  function setSign(c) {
    signContent = c;
    if (c) {
      var m = signCache[c.title + "|" + c.sub] || { t1: T1 };
      placa.querySelector(".t1").textContent = c.title;
      placa.querySelector(".t2").textContent = c.sub;
      placa.querySelector(".t1").style.fontSize = m.t1 + "px";
      placa.querySelector(".t2").style.fontSize = T2 + "px";
    }
  }

  /* balão de fala: ele "digita" letra por letra, com um blip de voz por letra */
  var balaoUntil = 0, typing = null, bocaQ = -1, bocaV = null;
  var TYPE_MS = M.falaTiming([]).typeMs;
  var txtEl = balao.querySelector(".txt"), restEl = balao.querySelector(".rest");
  function say(text, opts) {
    opts = opts || {};
    if (cinemaOn && !CIN.falas && !opts.cinema) return;           // nada de balão por cima do filme (menos o aviso de como sair dele)
    var chars = Array.from(String(text));
    balao.classList.toggle("pensa", !!opts.thought);            // pensamento: balão de nuvem, sem voz
    typing = { chars: chars, i: 0, t0: performance.now(), rising: /\?\s*$/.test(text), thought: !!opts.thought,
               hold: opts.hold || M.tempoLeitura(chars.length) };
    txtEl.textContent = ""; restEl.textContent = String(text);   // o resto fica invisível, só para o balão já ter o tamanho final
    balaoUntil = Infinity;
    balao.classList.add("show");
  }
  function typeStep(now) {
    if (!typing) return;
    var n = Math.min(typing.chars.length, Math.floor((now - typing.t0) / TYPE_MS) + 1);
    if (n > typing.i) {
      if (!typing.thought && !cinemaOn && ritmo.voz()) for (var k = typing.i; k < n; k++) if (k % 2 === 0) voz.blip(typing.chars[k], typing.rising && k > typing.chars.length - 6);
      typing.i = n;
      txtEl.textContent = typing.chars.slice(0, n).join("");
      restEl.textContent = typing.chars.slice(n).join("");
    }
    if (n >= typing.chars.length) { balaoUntil = now + typing.hold; typing = null; }
  }

  /* recompensas (acessórios) */
  var RANK_ACC = { bow: 1, hat: 2, tophat: 3, crown: 4 };
  var accUntil = 0, accTimer = null;
  function reward(kind, level) {
    var RW = CFG.rewards || {};
    var r = kind === "hat" ? RW.hat : kind === "raid_in" ? RW.raid_in : (RW[kind] && RW[kind][level]);
    if (!r) return;
    var cur = director.accessory(), now = performance.now();
    if (cur && now < accUntil && (RANK_ACC[cur] || 0) > (RANK_ACC[r[0]] || 0)) return;  // não troca coroa por laço
    director.setAccessory(r[0]);
    accUntil = now + r[1];
    clearTimeout(accTimer);
    accTimer = setTimeout(function () { director.setAccessory(null); }, r[1]);
  }

  /* até onde ele pode correr no susto (borda da fonte do OBS) */
  function edges() {
    var hr = home.getBoundingClientRect();
    var vw = window.innerWidth;
    var A = traits.body.A;
    var bodyL = hr.left + roamPx + (CX - A) * S, bodyR = hr.left + roamPx + (CX + A) * S;
    var left = -Math.max(0, bodyL - 4), right = Math.max(0, vw - 4 - bodyR);
    return { left: Math.round(left / S) * S, right: Math.round(right / S) * S };
  }

  /* passeio: até onde ele pode andar sem a placa sair da tela (em pixels lógicos) */
  var PAS = CFG.passeio || {}, roamPx = 0, lastL = null;
  function roamRange() {
    if (cinemaOn || PAS.ativo === false || get("passeio") === "0" || !ritmo.passeio()) return null;
    var hr = home.getBoundingClientRect(), reach = PAS.alcance != null ? PAS.alcance : 320;
    var min = -Math.min(reach, Math.max(0, hr.left - 8)), max = Math.min(reach, Math.max(0, window.innerWidth - 8 - hr.right));
    return { min: Math.round(min / S), max: Math.round(max / S) };
  }
  function side() {                                 // de que lado fica "a tela" em relação a ele
    var hr = home.getBoundingClientRect();
    return hr.left + roamPx + hr.width / 2 > window.innerWidth / 2 ? -1 : 1;
  }

  var director = M.createDirector({
    R: R, species: species, cfg: CFG, petName: petName,
    say: say, setSign: setSign, signWidth: signWidth, edges: edges, reward: reward,
    talking: function () { return !!typing && !typing.thought; },
    boca: function () {                              // boca pela letra: olha o que foi digitado no último "quadro" (12 por segundo)
      if (!typing) return undefined;
      var q12 = Math.floor(performance.now() / M.dinamica.QUADRO);
      if (q12 !== bocaQ) { bocaQ = q12; bocaV = M.dinamica.bocaDe(typing.chars.slice(Math.max(0, typing.i - 3), typing.i).join("")); }
      return bocaV;
    },
    sfx: function (name) { if ((!cinemaOn || CIN.som) && ritmo.som(perfAgora(), name)) voz.sfx(name); },
    roamRange: roamRange, side: side,
    head: function () { return lastL ? { x: lastL.head.x, top: lastL.top } : null; },
    layout: function () { return lastL; }, scale: S,
    form: function () { return currentForm; },
    barras: function () { return !!AJ.barras; },                                   // medidores fixos ao lado dele (ajuste do streamer)
    mudo: function () { return ritmo.calado() || AJ.pedirCuidado === false; },     // sem voz: as necessidades aparecem em careta e pensamento
    cinema: function () { return cinemaOn; },
    setForm: function (to) {                    // chamado no meio da animação de evolução
      if (!forced) conv.commit(to); else conv.state().forma = to;
      if (diario) diario.evento({ type: "evolve", to: (species.forms[to] || {}).nome || to }, {});
      applyForm(to);
      evolving = false;
      if (oficial) {
        var nomeForma = (species.forms[to] || {}).nome || to;
        oficial.marker(petName + " evoluiu: " + nomeForma);
        if (TC.escoposExtras && TC.escoposExtras.falarNoChat) oficial.say(petName + " evoluiu para " + nomeForma + "!");
      }
    }
  });

  engine.onPerform = function (p) { curPerf = p; director.perform(p, performance.now()); };
  /* modo cinema */
  function applyCinema(on) {
    cinemaOn = !!on;
    // cinema e "live de filme" são a mesma coisa: quem liga um, liga o outro (!cinema, ?cinema=1, !modo filme, categoria)
    if (cinemaOn && ritmo.modo() !== "filme") ritmo.escolher("filme", true);
    else if (!cinemaOn && ritmo.modo() === "filme") { ritmo.escolher("auto", true); if (ritmo.modo() === "filme") ritmo.escolher("conversa", true); }
    if (R.setCinema) R.setCinema(on ? cinemaStyle : null, cinemaOpacity);
    document.body.classList.toggle("cinema", cinemaOn);
    document.body.classList.toggle("cinema-mudo", cinemaOn && !CIN.falas);
    if (cinemaOn) { balao.classList.remove("show"); typing = null; director.goHome(); }
  }
  engine.onCinema = applyCinema;
  /* o tipo de live mudou (categoria, título, !modo): filme liga o cinema; IRL e filme não passeiam */
  function aplicarModo() {
    var quer = ritmo.cinema();
    if (quer !== cinemaOn) engine.setCinema(quer);
    if (!ritmo.passeio() && director.goHome) director.goHome();
  }
  engine.onMood = function (m) { director.setMood(m); };
  var cuidaTick = 0, avisosPend = [], barrasJson = "", barrasEm = 0;
  /* AS BARRINHAS DO LAYOUT (barras.html, outra fonte do OBS) leem daqui: só os quatro números e o nome */
  function publicarBarras(ce) {
    if (demo && get("barrasDemo") !== "1") return;
    var j = JSON.stringify({ nome: petName, v: ce.v, est: ce.est, morto: !!ce.morto, brasa: ce.morto ? Math.round(100 * ce.brasa / (ce.bitsParaRenascer || 100)) : 0, sumido: ritmo.sumido() });
    var ag = Date.now();
    if (j === barrasJson && ag - barrasEm < 5000) return;
    barrasJson = j; barrasEm = ag;
    try { localStorage.setItem("mascote:barras:" + (channel || "local"), j.slice(0, -1) + ',"t":' + ag + "}"); } catch (e) { /* sem armazenamento */ }
  }
  setInterval(function () {
    engine.tick(performance.now());
    if (brain) brain.tick().forEach(route);
    if (diario && brain && (++diarioTick % 20) === 0) brain.noticias(diario.tick()).forEach(function (o2) { engine.push(o2, performance.now()); });
    if (cuidados) {                                 // os medidores só caem com a live viva (chat nos últimos 5 min)
      var es0 = engine.state(), agora = performance.now();
      cuidados.tick(100, { vivo: lastChatMs && agora - lastChatMs < 300000 && !cinemaOn, dormindo: es0.sleeping });
      var ce0 = cuidados.estado();
      director.setCare(ce0);
      if ((++cuidaTick % 10) === 0) {               // uma vez por segundo: alguma necessidade piorou? publica as barrinhas
        avisosPend = avisosPend.concat(cuidados.avisos());
        if (avisosPend.length && !cinemaOn && !ritmo.sumido() && !es0.sleeping) {
          // fala se pode falar; mudo (ordem do streamer, "não pede") ou sem chat: só a careta com o pensamento do que ele quer
          var av = avisosPend[0], falou = brain && !ritmo.calado() ? brain.avisoCuidado(av.need, av.est) : [];
          if (falou.length) { avisosPend.shift(); falou.forEach(route); }
          else if (!es0.busy && director.pedeMudo(av.need, av.est, agora)) avisosPend.shift();
          else if (agora - (av.desde || (av.desde = agora)) > 20000) avisosPend.shift();                      // ocupado: tenta de novo já já (desiste em 20 s)
        } else if (avisosPend.length > 4) avisosPend.shift();
        publicarBarras(ce0);
      }
    }
    // hora de evoluir? espera terminar placas/comandos, mas passa na frente de pausa e conversa à toa
    var es = engine.state();
    var cinemaHold = cinemaOn && !CIN.evoluir;    // evolução espera o filme acabar
    if (!evolving && !cinemaHold && conv.ready() && es.buckets.length === 0 && (!es.busy || es.curPriority === 0)) {
      evolving = true;
      engine.trigger("evolve", { from: currentForm, to: conv.choose() }, 3);
    }
  }, 100);

  /* o "cérebro": lê nomes e mensagens e decide o que ele tem a dizer */
  var PLA = CFG.plateia || {};
  var plateia = M.createPlateia({ key: channel || "local", storage: demo ? null : undefined, niveis: PLA.niveis, max: PLA.maximo });
  if (get("resetar", "reset") === "1") plateia.reset();
  /* os cuidados: quatro medidores que o chat mantém (core/cuidados.js) */
  var cuidados = (CFG.cuidados || {}).ativo === false || get("cuidados") === "0" || !M.createCuidados ? null
    : M.createCuidados({ cfg: CFG, key: channel || "local", storage: demo ? null : undefined,
                         signal: function (name, amount) { conv.signal(name, amount); } });
  if (cuidados && get("resetar", "reset") === "1") cuidados.reset();
  /* o diário do canal: o que acontece nas lives DESTE canal (core/diario.js) */
  var diario = (CFG.diario || {}).ativo === false || get("diario") === "0" || !M.createDiario ? null
    : M.createDiario({ cfg: CFG, key: channel || "local", storage: demo ? null : undefined });
  if (diario && get("resetar", "reset") === "1") diario.reset();
  /* quem está no chat agora (memória curta, só da sessão) e o histórico do canal vindo dos arquivos públicos */
  var ativos = M.createAtivos ? M.createAtivos({ podeCitar: function (id) { return !diario || !diario.naoCitar(id); } }) : null;
  var HI = CFG.historico || {}, histPend = false, histInfo = "";
  var brain = (CFG.cerebro || {}).ativo === false || get("cerebro") === "0" ? null : M.createCerebro({
    cfg: CFG, petName: petName, channel: channel, plateia: plateia, cuidados: cuidados, diario: diario, ativos: ativos,
    espera: function () { return histPend; },
    now: function () { return performance.now(); },
    form: function () { return currentForm; },
    busy: function () { return engine.state().busy; },
    cinema: function () { return cinemaOn; },
    calado: function () { return ritmo.calado() || ritmo.sumido(); },    // o streamer mandou ficar quieto (ou sumir)
    humor: function () { return AJ.humor; },
    variar: function (k, i, t) { return variacoes.variar(k, i, t); },
    consultar: function (q, rank, quem) {                                // "Bolota, quem foi Santos Dumont?"
      if (!AJ.consulta) return "off";
      if (rank < (CQ.quem != null ? CQ.quem : 1)) return "quem";
      if (!q || q.length < 3) return "vazio";
      if (consulta.delicado(q)) return "sensivel";
      var agora = performance.now();
      if (consultando || (rank < 3 && agora - consultaEm < (CQ.intervaloMs || 60000))) return "espera";
      consultando = true; consultaEm = agora;
      consulta.perguntar(q).then(function (r) {
        consultando = false;
        if (cinemaOn || ritmo.calado() || ritmo.sumido()) return;
        var segs = r.ok ? r.partes.map(function (p, i) { return { text: p, gesture: i ? "talk" : "point" }; })
                        : [{ text: brain.pick(r.motivo === "varios" ? "consultaVarios" : r.motivo === "sensivel" ? "qSerio" : r.motivo === "erro" ? "problema_consulta" : "consultaNada"), gesture: "shrug" }];
        engine.push({ type: "fala", segs: segs, prio: "cmd" }, performance.now());
      });
      return "ok";
    },
    podePedir: function () { return AJ.pedirCuidado !== false; },
    doacoesCuidam: function () { return AJ.doacoesCuidam !== false; },
    // onde pegar um mascote: o config, senão o endereço de onde esta fonte foi carregada (nunca arquivo local nem localhost)
    site: function () { return get("site") || CFG.site || (/^https:$/.test(location.protocol) && !/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) ? location.hostname : ""); },
    divulgar: function () { return AJ.divulgar !== false; },
    meta: function (txt, rank) {                                         // "Bolota meta" (todos) · "Bolota meta 500 reais microfone" (streamer/mod)
      if (txt && rank >= 3) { var r = metas.definir(txt); if (r) { if (r.bateu && metas.atual()) metas.disse({ tipo: "bateu", id: metas.atual().id }); return r; } }
      return metas.situacao();
    },
    ordem: function (acao, arg) { var r = ritmo.ordem(acao, arg); aplicarOrdem(true); aplicarModo(); return r; },
    ritmo: function () { return ritmo.fala(); },                       // tipo de live × horas no ar × chat cheio
    desafios: function () { return ritmo.desafios(); },
    modo: function (arg) {                                             // !modo (streamer/mod): troca o tipo de live na mão
      if (arg) { if (!ritmo.escolher(arg)) return null; aplicarModo(); }
      var e = ritmo.estado(); e.nome = ritmo.nome();
      return e;
    },
    state: function () { return engine.state(); },
    viewers: function () { return oficial ? oficial.status().viewers : null; },
    signal: function (name, amount) { conv.signal(name, amount); }
  });
  engine.onAmbient = function (who) { return brain ? brain.ambient(who) : null; };
  var chatEm = -1e9, MIMO_ESPERA = (((CFG.engine || CFG.motor || {}).windowMs) || 2500) + 400;
  function route(o) {
    // doação que cuidou: a cena do medidor subindo entra DEPOIS da placa dos bits/sub (que espera a janela de agrupamento)
    if (o && o.mimo && !o.depois) { o.depois = true; setTimeout(function () { route(o); }, MIMO_ESPERA); return; }
    if (o && o.type === "cuidar") anotar(o).forEach(soltar);
    // consulta das porcentagens: além de mostrar na tela, manda uma linha no chat (se o streamer autorizou o mascote a escrever)
    if (o && o.chat && oficial && oficialOn && AJ.statusNoChat !== false && TC.escoposExtras && TC.escoposExtras.falarNoChat && performance.now() - chatEm > ((CFG.cuidados || {}).statusNoChatMs || 8000)) {
      chatEm = performance.now(); oficial.say(o.chat);
    }
    engine.push(o, performance.now());
  }
  function soltar(o2) { engine.push(o2, performance.now()); }
  /* tudo o que acontece passa pelo diário; o que ele achar digno de nota vira fala do cérebro */
  function anotar(e) {
    if (!diario || !brain) return [];
    var an = e.user ? brain.nameOf(e.user) : null;
    var x = an && !an.bot ? { id: an.safe ? an.id : null, nick: an.nick, seguro: an.safe, novo: !!e.firstMsg, viewers: oficial ? oficial.status().viewers : 0,
                                clima: e.type === "chat" && M.climaDe ? M.climaDe(e.text) : null } : {};
    if (an && an.bot) return [];
    return brain.noticias(diario.evento(e, x));      // quem chama solta DEPOIS do evento (a fala sobre o raid vem depois da placa do raid)
  }
  /* COMANDOS PELO NOME (core/ordens.js): "Bolota piada", "Bolota, fica quieto" → comando interno.
     Com soPeloNome (padrão), "!comando" solto não é com ele: passa só como mensagem. (Sair das citações funciona sempre.) */
  var ordens = M.createOrdens ? M.createOrdens({ petName: petName, ehCerebro: brain ? brain.temComando : null, motor: CFG.commands, consulta: function () { return !!AJ.consulta; } }) : null;
  var SO_NOME = !!ordens && AJ.soPeloNome !== false;
  function peloNome(e) {
    if (e.type !== "chat" || !ordens) return e;
    var t = String(e.text || "").trim(), tr = ordens.traduzir(t, e.rank || 0), c, k;
    if (tr) { c = {}; for (k in e) c[k] = e[k]; c.text = tr.texto; c.original = t; c.viaNome = tr.tipo; return c; }
    if (SO_NOME && t.charAt(0) === "!" && !ordens.comNome(t) && !/^!(naocitar|podecitar)(\s|$)/i.test(t)) { c = {}; for (k in e) c[k] = e[k]; c.semCmd = true; return c; }
    return e;
  }
  /* AJUSTES AO VIVO: o painel do streamer grava no armazenamento; aqui a gente lê a cada 2 s e aplica sem recarregar nada */
  var metaPainel = undefined;
  function aplicarAjustes() {
    AJ = ajustes.valores();
    var p = ajustes.doPainel();
    SO_NOME = !!ordens && AJ.soPeloNome !== false;
    if (ritmo.ajustar({ fala: AJ.fala, som: p.som, voz: p.voz, modo: p.modo, passeio: AJ.passeio, desafios: AJ.desafios })) { /* o tipo de live mudou */ }
    aplicarModo();
    if (voz.setVolume) voz.setVolume(somVol >= 0 && somVol <= 1 && p.volume == null ? somVol : AJ.volume);
    metas.nivel(AJ.pedir);
    if (R.setLook && R.look() !== (AJ.visual || "classico")) R.setLook(AJ.visual || "classico");      // o streamer trocou o visual
    var mj = JSON.stringify(p.meta === undefined ? "-" : p.meta);
    if (mj !== metaPainel) { metaPainel = mj; if (p.meta !== undefined) metas.manual(p.meta); }
  }
  setInterval(function () {
    if (ajustes.ler()) aplicarAjustes();
    var c = ajustes.tomarComando();                          // botão do painel: silêncio, pode falar, sumir, voltar...
    if (c && brain) brain.ordenar(c.acao, c.arg).forEach(route);
  }, 2000);
  window.addEventListener("storage", function (ev) { if (ev.key === ajustes.chave && ajustes.ler()) aplicarAjustes(); });

  /* VOZ DO STREAMER (voz/ouvido.js, no painel): o comando falado chega pronto ("Bolota fica quieto") e entra como se
     o próprio streamer tivesse escrito no chat. Dois caminhos: o armazenamento compartilhado (painel como doca do OBS)
     e o evento "mascote-voz" que o OBS entrega às fontes (painel numa aba comum, pela WebSocket do OBS). */
  var CHAVE_VOZ = "mascote:voz:" + (channel || "local"), vozVista = {}, vozUltimo = null;
  try { var v0 = JSON.parse(localStorage.getItem(CHAVE_VOZ) || "null"); if (v0 && v0.id) vozVista[v0.id] = 1; } catch (e) { /* sem armazenamento */ }
  function ouvirVoz(d) {
    if (!d || !d.id || !d.texto || vozVista[d.id]) return;
    vozVista[d.id] = 1;
    if (Math.abs(Date.now() - (+d.t || 0)) > 15000) return;            // velho demais: o painel mandou com o mascote fechado
    pushVoz(String(d.texto).slice(0, 120));
  }
  function lerVoz() { try { ouvirVoz(JSON.parse(localStorage.getItem(CHAVE_VOZ) || "null")); } catch (e) { /* ok */ } }
  window.addEventListener("storage", function (ev) { if (ev.key === CHAVE_VOZ) lerVoz(); });
  setInterval(lerVoz, 400);
  window.addEventListener("mascote-voz", function (ev) { ouvirVoz(ev.detail); });
  function pushVoz(texto) {
    if (!brain) return;
    var now = performance.now();
    var e = peloNome({ type: "chat", user: channel || "streamer", text: texto, rank: 4, voz: true, ts: Date.now() });
    if (cuidados && /^!(dance|danca|dança)\b/i.test(e.text || "")) cuidados.evento("danca");
    var r = brain.onChat(e);                                             // não conta como mensagem do chat (cerebro: e.voz)
    if (r.quiet) { var c = {}; for (var k in e) c[k] = e[k]; c.quiet = true; e = c; }
    engine.push(e, now);
    r.out.forEach(route);
    director.nudge(now);
    vozUltimo = { t: Date.now(), texto: texto };
  }
  M.vozDoStreamer = function (texto) { pushVoz(texto); };                 // para o painel de teste

  /* O PRÓPRIO MASCOTE OUVE (ouvir=1 no link): a fonte do OBS liga o microfone e reconhece sozinha, sem painel nem doca.
     Nasceu do teste no OBS do Gabriel (02/12), em que as docas ficaram brancas. Precisa do OBS aberto com
     --enable-media-stream e do mascote em https (o modelo não baixa de arquivo local). Nada aparece na tela da live:
     o estado vai para o painel de depuração e para mascote:voz-estado:<canal> (o painel mostra). */
  var vozEstado = null, vozPico = 0, vozOuviu = [];   // vozOuviu: as últimas frases que o reconhecedor entendeu (✓ = virou comando)                      // vozPico: nível do microfone (0..1) para a depuração
  function carregaJs(src) {
    return new Promise(function (ok, erro) { var s = document.createElement("script"); s.src = src + (CFG.versao ? "?v=" + CFG.versao : ""); s.onload = ok; s.onerror = function () { erro(new Error("não carregou " + src)); }; document.head.appendChild(s); });
  }
  function anotaVozEstado(st) {
    vozEstado = { estado: st.estado, msg: st.msg, t: Date.now() };
    try { localStorage.setItem("mascote:voz-estado:" + (channel || "local"), JSON.stringify(vozEstado)); } catch (e) { /* ok */ }
  }
  if (get("ouvir") === "1") setTimeout(function () {
    var faltam = [];
    if (!M.createEscuta) faltam.push("core/escuta.js");
    if (!M.createOuvido) faltam.push("voz/ouvido.js");
    if (!M.palavrasVoz) faltam.push("voz/palavras-pt.js");
    faltam.reduce(function (p, src) { return p.then(function () { return carregaJs(src); }); }, Promise.resolve()).then(function () {
      var ch = (get("chamada") || "").trim();
      var nv = ch ? M.nomeNaVoz(ch, M.temPalavraVoz) : M.nomeNaVoz(petName, M.temPalavraVoz);
      if (!nv.ok) { anotaVozEstado({ estado: "erro", msg: "o reconhecedor não conhece \"" + (ch || petName) + "\": ponha chamada=<palavra comum> no link" }); return; }
      var mic = null; try { mic = localStorage.getItem("mascote:voz-mic:" + channel) || null; } catch (e) { /* ok */ }   // o microfone escolhido no painel, se houver
      var ouvido = M.createOuvido({ base: "voz/", petName: petName, chamada: nv.chamada, deviceId: mic, aoEstado: anotaVozEstado,
        aoNivel: function (n) { vozPico = Math.max(vozPico * 0.97, n); },
        aoOuvir: function (t) { if (!t) return; vozOuviu.push({ texto: t, t: Date.now(), ok: false }); if (vozOuviu.length > 4) vozOuviu.shift(); },
        aoComando: function (cmd) { if (vozOuviu.length) vozOuviu[vozOuviu.length - 1].ok = true; pushVoz(cmd.texto); } });
      M.ouvidoDoMascote = ouvido;
      ouvido.ligar();
    }).catch(function (e) { anotaVozEstado({ estado: "erro", msg: e.message }); });
  }, 3000);

  /* sinal de vida para o painel (ele mostra "ligado ao Bolota · live: jogo · meta 64%") */
  if (!demo) setInterval(function () {
    try {
      var r = ritmo.estado(), g = metas.atual(), c = brain && brain.clima ? brain.clima() : null;
      localStorage.setItem("mascote:vivo:" + (channel || "local"), JSON.stringify({ t: Date.now(), nome: petName, modo: ritmo.nome() + (r.manual ? " (na mão)" : ""), calado: r.calado, sumido: r.sumido,
        fala: r.fala, clima: c ? c.nome + " " + c.p + "%" : "", meta: g ? g.pct + "% (" + g.atualTxt + " de " + g.alvoTxt + ")" : "" }));
    } catch (e) { /* sem armazenamento */ }
  }, 4000);

  /* IA: a cada meio minuto vê se é hora de pedir variações (chat vivo, fora de filme, dentro do teto). Falhou? Ninguém fica sabendo. */
  var liveIA = -1;
  setInterval(function () {
    if (!variacoes.ligado() || !brain) return;
    var ln = diario ? diario.fatos().liveN : 0;
    if (ln !== liveIA) { if (liveIA >= 0) variacoes.novaLive(); liveIA = ln; }
    if (!variacoes.pode() || cinemaOn || ritmo.calado() || ritmo.sumido() || !lastChatMs || performance.now() - lastChatMs > 120000) return;
    variacoes.pedir(brain.amostraFalas(IA.falasPorPedido || 20), brain.contextoIA());
  }, 30000);

  /* META: de tempos em tempos (na dose que o streamer escolheu) ele lembra o chat. Só com chat vivo, fora de filme e de silêncio. */
  setInterval(function () {
    var l = metas.lembrar(), agora = performance.now();
    if (!l || !brain || cinemaOn || ritmo.calado() || ritmo.sumido() || engine.state().busy) return;
    if (l.tipo !== "bateu" && (!lastChatMs || agora - lastChatMs > 180000)) return;
    var txt = brain.pick(l.chave, l.dados); if (!txt) return;
    metas.disse(l);
    if (l.tipo === "bateu") engine.push({ type: "aviso", kind: "livre", title: "META BATIDA!", sub: l.dados.alvo + (l.dados.desc ? " · " + l.dados.desc : ""), say: txt, top: true, fx: "party", sfx: "vitoria" }, agora);
    else engine.push({ type: "fala", segs: [{ text: txt, gesture: l.tipo === "marco" ? "clap" : "point" }], prio: "normal" }, agora);
  }, 5000);

  /* silêncio e sumiço pedidos pelo streamer: o balão some (depois da resposta "tá, fiquei quieto") e, no sumiço, ele todo */
  var ordemTimer = null;
  function aplicarOrdem(comResposta) {
    var quieto = ritmo.calado() || ritmo.sumido();
    var poe = function () { ordemTimer = null; document.body.classList.toggle("calado", ritmo.calado() || ritmo.sumido()); home.classList.toggle("sumido", ritmo.sumido()); };
    clearTimeout(ordemTimer); ordemTimer = null;
    if (comResposta && quieto) { document.body.classList.remove("calado"); ordemTimer = setTimeout(poe, 3200); }      // dá tempo de ele responder "tá, fiquei quieto"
    else poe();
    if (quieto && director.goHome) director.goHome();
  }
  setInterval(function () { if (!ordemTimer) aplicarOrdem(false); }, 1000);                  // silêncio com prazo ("por 10 minutos") acaba sozinho
  function push(e) {
    e = peloNome(e);
    var nots = anotar(e);
    pushCore(e);
    nots.forEach(soltar);
  }
  var lastChatMs = 0, diarioTick = 0;

  /* HISTÓRICO: ao abrir, lê o chat dos últimos dias nos arquivos públicos (o método dos jogos de "quem disse isso?").
     Lives passadas entram no diário (só contagens); frases recentes de quem está ativo alimentam o jogo; e o trecho de
     conversa que ainda está rolando vira a live de agora. Nada disso faz o mascote reagir: é só para ele saber. */
  function carregarHistorico() {
    if (!brain || !diario || !ativos || !channel || demo || HI.ativo === false || get("historico") === "0" || !M.buscarHistorico) return;
    histPend = true;
    var solta = setTimeout(function () { histPend = false; }, HI.esperaMs || 20000);       // não segura a abertura para sempre
    var info = function (e) { var an = brain.nameOf(e.user); return an.bot ? null : { id: an.safe ? an.id : null, nick: an.nick, seguro: an.safe, novo: !!e.firstMsg, clima: e.type === "chat" && M.climaDe ? M.climaDe(e.text) : null }; };
    var usar = function (evs, fonte) {
      var agora = Date.now(), diasFrase = ((CFG.cerebro || {}).desafios || {}).quemDisseDias != null ? CFG.cerebro.desafios.quemDisseDias : 7;
      var r = diario.importar(evs, info, HI.mensagensPorDia || 1200);
      var chats = evs.filter(function (e) { return e.type === "chat"; });
      chats.forEach(function (e) {                                  // frases e atividade recentes (com a hora em que foram escritas)
        if (agora - e.ts > Math.max(1, diasFrase) * 86400000) return;
        var x = info(e); if (x && x.id) ativos.msg({ id: x.id, nick: x.nick, text: e.text, ts: e.ts, rank: e.rank, seguro: x.seguro });
      });
      var vivos = chats.filter(function (e) { return agora - e.ts < 3 * 3600000; }).map(function (e) { var x = info(e) || {}; return { id: x.id, nick: x.nick, text: e.text, ts: e.ts, seguro: x.seguro, novo: x.novo, clima: x.clima }; });
      brain.noticias(diario.absorver(vivos)).forEach(soltar);
      histInfo = fonte ? "histórico: " + r.lives + " lives novas de " + fonte + " · " + ativos.frases() + " frases" : "";
    };
    M.buscarHistorico(channel, { hosts: HI.arquivos, dias: HI.dias, maxDias: HI.maxLives, porDia: HI.mensagensPorDia, esperaMs: HI.esperaMs })
      .then(function (h) {
        if (h.eventos.length || HI.recentes === false) return h;
        return M.buscarRecentes(channel, { url: HI.recentesUrl }).then(function (l) { return { fonte: l.length ? "recent-messages" : null, eventos: l }; });   // canal fora dos arquivos: pelo menos as últimas horas
      })
      .then(function (h) { try { usar(h.eventos, h.fonte); } catch (err) { if (window.console) console.warn("histórico:", err); } })
      .then(function () { clearTimeout(solta); histPend = false; }, function () { clearTimeout(solta); histPend = false; });
  }
  var CARE_EVT = { susto: "susto", raid_in: "placa", cheer: "placa", sub: "placa" };
  function pushCore(e) {
    var now = performance.now();
    if (e.type === "chat") { lastChatMs = now; if (ritmo.msg()) { aplicarModo(); aplicarOrdem(false); } }
    if (cuidados && CARE_EVT[e.type]) cuidados.evento(CARE_EVT[e.type]);
    if (cuidados && e.type === "chat" && !e.semCmd && /^!(dance|danca|dança)\b/i.test(e.text || "")) cuidados.evento("danca");
    // MORTO: bits viram brasa (100 somados = renasce), sub renasce na hora, mod pode usar !reviver
    if (cuidados && cuidados.morto()) {
      var salvou = null, via = "bits";
      if (e.type === "cheer") {
        var rb = cuidados.brasa(e.bits, e.user);
        if (rb.renasceu) salvou = e.user;
        else if (brain) engine.push({ type: "fala", segs: [{ text: brain.pick("brasa", { user: brain.nameOf(e.user).nick, falta: rb.falta }), gesture: "love" }], prio: "normal" }, now);
      } else if (e.type === "powerup" && (e.bits | 0) > 0) {             // Power-up também é bits; um Power-up do canal chamado "reviver/renascer/fênix" renasce na hora
        var rp = /reviv|renasc|f[eê]nix|ressusc/i.test(e.title || "") ? (cuidados.reviver(e.user, "powerup") ? { renasceu: true } : {}) : cuidados.brasa(e.bits, e.user);
        if (rp.renasceu) salvou = e.user;
      } else if (e.type === "sub" && cuidados.subRenasce) { if (cuidados.reviver(e.user, "sub")) { salvou = e.user; via = "sub"; } }
      else if (e.type === "chat" && !e.semCmd && (e.rank || 0) >= 3 && /^!reviver\b/i.test(e.text || "")) { if (cuidados.reviver(e.user, "mod")) { salvou = e.user; via = "mod"; } }
      if (salvou != null) {
        var nomeSalvou = brain ? brain.nameOf(salvou).nick : salvou;
        engine.push({ type: "renascer", user: via === "mod" ? "" : nomeSalvou, via: via, say: brain ? brain.pick("renasceu", { user: nomeSalvou }) : "" }, now);
        if (via !== "mod") anotar({ type: "renascer", user: salvou }).forEach(soltar);
        director.setCare(cuidados.estado());
        if (via === "mod") return;
        var e2 = {}; for (var k2 in e) e2[k2] = e[k2]; e2.semMimo = true; e = e2;      // a doação que reviveu já fez a parte dela
      }
    }
    // pontos do canal "alimentar" e "carinho" viram cuidado de verdade (mesma regra dos comandos)
    if (brain && cuidados && e.type === "redeem" && /^(alimentar|carinho|banho|brincar)$/.test(e.action || "")) {
      conv.signal("pontos", 1);
      brain.cuidar(e.action, e.user, e.input || "").forEach(route);
      return;
    }
    if (brain && e.type === "chat") {
      var r = brain.onChat(e);
      if (r.quiet) { var c = {}; for (var k in e) c[k] = e[k]; c.quiet = true; e = c; }
      engine.push(e, now);
      r.out.forEach(route);
      director.nudge(now);
      return;
    }
    engine.push(e, now);
    if (brain) brain.onEvent(e).forEach(route);
  }

  /* ---------- conexão oficial com a Twitch ----------
     Regra para não contar nada duas vezes:
     - com a oficial ligada, bits, subs e raids vêm SÓ dela (o chat anônimo vira só texto);
     - o texto do chat vem do chat anônimo (que tem a marca de "1ª mensagem no canal");
       se o anônimo cair, o texto passa a vir da oficial. */
  var TC = CFG.twitch || {};
  if (get("falarNoChat") === "1") { TC.escoposExtras = TC.escoposExtras || {}; TC.escoposExtras.falarNoChat = true; }     // o streamer deixou ele escrever no chat (pede a permissão no login)
  var clientId = get("clientId") || TC.clientId || "";
  var wantLogin = get("conectar") === "1";
  var oficial = null, oficialOn = false, ircUp = false;
  var testBase = get("twitchTeste");                    // só localhost (testes automáticos)
  function fromIrc(e) {
    if (oficialOn && (e.type === "cheer" || e.type === "sub" || e.type === "raid_in")) return;
    push(e);
  }
  function fromOficial(e) {
    if (e.type === "chat" && ircUp) return;
    if (e.type === "category") {
      anotar(e).forEach(soltar);
      ritmo.categoria(e.name, e.title);                  // jogo, conversa, filme ou IRL (pela categoria e pelo título)
      aplicarModo();
      return;
    }
    if (e.type === "aviso") { metas.evento(e); if (e.mudo) return; }       // progresso de meta: ele só toma nota
    push(e);
  }
  var card = document.createElement("div"); card.id = "conectar";
  document.body.appendChild(card);
  function renderCard(st) {
    var a = st.auth || {};
    var show = wantLogin && a.state !== "conectado" && a.state !== "verificando";
    if (a.state === "conectado" && card.dataset.state !== "conectado" && wantLogin) {
      card.innerHTML = "<b>Twitch conectada ✓</b><span>" + (a.login || "") + "</span>";
      card.className = "show ok";
      setTimeout(function () { card.className = ""; }, 5000);
    } else if (show && a.state === "aguardando" && a.device) {
      card.innerHTML = "<b>Conectar com a Twitch</b><span>abra <u>twitch.tv/activate</u> com a conta do canal e digite:</span>" +
        "<code>" + a.device.userCode + "</code><small>o código vale 30 min · só aparece até conectar</small>";
      card.className = "show";
    } else if (show && a.state === "erro") {
      card.innerHTML = "<b>Não conectou</b><span>" + ((a.error && a.error.message) || "erro") + "</span><small>recarregue a fonte para tentar de novo</small>";
      card.className = "show err";
    } else if (show && a.state === "pedindo") {
      card.innerHTML = "<b>Conectar com a Twitch</b><span>pedindo o código…</span>";
      card.className = "show";
    }
    card.dataset.state = a.state;
  }
  function oficialStatus(st) {
    oficialOn = st.auth && st.auth.state === "conectado";
    renderCard(st);
  }
  if (clientId && channel && get("oficial") !== "0" && !demo) {
    oficial = M.createOficial({
      cfg: TC, pontos: CFG.pontos, clientId: clientId, channel: channel, push: fromOficial, onStatus: oficialStatus,
      proxy: TC.ponteLogin || null,
      idBase: M.safeBase(testBase, "https://id.twitch.tv"),
      helix: M.safeBase(testBase && testBase + "/helix", "https://api.twitch.tv/helix"),
      wsUrl: testBase && M.safeBase(testBase, null) ? testBase.replace(/^http/, "ws") + "/ws" : undefined
    });
    oficial.start(wantLogin);
  }

  /* ---------- quadro a quadro ----------
     LEVEZA: o PC do streamer já está ocupado com jogo e transmissão. O mascote desenha no máximo a 30 quadros por
     segundo (a animação dele é em doze; mais que isso é processador jogado fora) e quase para quando está sumido. */
  var QPS = Math.max(10, Math.min(60, parseInt(get("qps"), 10) || (CFG.desempenho || {}).qps || 30)), ultQuadro = -1e9;
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - ultQuadro < (ritmo.sumido() && home.classList.contains("sumido") ? 500 : 1000 / QPS) - 3) return;
    ultQuadro = now;
    typeStep(now);
    var q = director.frame(now);
    q.worldX = (q.roamX || 0) + (q.screenX || 0) / S;      // onde ele está na tela (para orelha e cabelo irem atrás)
    var L = R.draw(q, now);
    lastL = L.head ? L : null;
    roamPx = cinemaOn ? 0 : Math.round(q.roamX || 0) * S;
    var sx = cinemaOn ? 0 : Math.round((q.screenX || 0) / S) * S + roamPx;   // no cinema ele não sai da poltrona
    mover.style.transform = "translate(" + sx + "px," + ((q.shakeY || 0) * S) + "px)";

    // texto da placa acompanha a madeira
    if (L.sign && signContent) {
      placa.style.display = "flex";
      placa.style.left = (L.sign.x + 3) * S + "px";
      placa.style.top = (L.sign.y + 3) * S + "px";
      placa.style.width = (L.sign.w - 6) * S + "px";
      placa.style.height = (L.sign.h - 6) * S + "px";
    } else placa.style.display = "none";

    // balão acima da cabeça (ou da placa), sem sair da tela
    if (balao.classList.contains("show")) {
      if (now > balaoUntil) balao.classList.remove("show");
      var anchorY = L.sign ? L.sign.y : L.headTop - 1;
      var gap = 8 + (L.sign ? 0 : (traits.horns ? 5 : 2) * S) + (balao.classList.contains("pensa") ? 10 : 0);   // não encosta em chifre/cabelo
      balao.style.bottom = ((H - anchorY) * S + gap) + "px";
      var bw = balao.offsetWidth, cxPx = L.cx * S;
      var left = cxPx - bw / 2;
      var mr = mover.getBoundingClientRect();
      var minL = 8 - mr.left, maxL = window.innerWidth - 8 - mr.left - bw;
      left = Math.max(minL, Math.min(maxL, left));
      balao.style.left = Math.round(left) + "px";
      balao.querySelector(".tail").style.left = Math.round(Math.max(10, Math.min(bw - 22, cxPx - left - 6))) + "px";
    }
  }
  requestAnimationFrame(frame);

  /* ---------- debug ---------- */
  var statusText = channel ? "conectando…" : (demo ? "demo" : test ? "teste" : "sem canal");
  if (debug) {
    var dbg = document.createElement("div"); dbg.id = "debug";
    document.body.appendChild(dbg);
    setInterval(function () {
      var st = engine.state(), pr = conv.progress();
      var af = "";
      Object.keys(pr.afinidade).forEach(function (k) {
        var v = Math.round(pr.afinidade[k]);
        af += "<div class='af'><span>" + k + "</span><span class='bar'><i style='width:" +
              Math.min(100, v / 2) + "%'></i></span> " + v + "</div>";
      });
      dbg.innerHTML =
        "<b>" + statusText + "</b>" + (oficial ? oficialLine() : (clientId ? "" : " <small>(sem conexão oficial)</small>")) + "<br>" +
        "fôlego <span class='bar'><i style='width:" + (100 - st.fatigue) + "%'></i></span> " + st.fatigueStage + "<br>" +
        "humor: " + st.mood + (st.cur ? " · fazendo: " + st.cur : "") + "<br>" +
        (histInfo ? histInfo + "<br>" : "") +
        (vozEstado ? "orelha: " + String(vozEstado.estado === "ouvindo" ? "ouvindo · mic " + "▮".repeat(Math.round(vozPico * 10)) + "▯".repeat(10 - Math.round(vozPico * 10)) : (vozEstado.msg || vozEstado.estado)).replace(/[<>&]/g, "") +
          "<br>" + vozOuviu.slice().reverse().map(function (v) { return (v.ok ? "✓ " : "✗ ") + "\"" + String(v.texto).replace(/[<>&]/g, "") + "\" há " + Math.round((Date.now() - v.t) / 1000) + " s"; }).join("<br>") + "<br>" : "") +
        (vozUltimo ? "voz: \"" + String(vozUltimo.texto).replace(/[<>&]/g, "") + "\" há " + Math.round((Date.now() - vozUltimo.t) / 1000) + " s<br>" : "") +
        (cuidados ? (function (v) { return "barriga " + v.barriga + " · limpeza " + v.limpeza + " · diversão " + v.diversao + " · carinho " + v.carinho + "<br>"; })(cuidados.valores()) : "") +
        (function (r) { return "live: <b>" + ritmo.nome() + "</b> (" + r.motivo + ") · fala ×" + r.fala + " · som: " + r.som + (r.voz ? " + voz" : "") +
                                 " · " + r.min + " min · " + r.porMin + " msg/min<br>"; })(ritmo.estado()) +
        (brain && brain.clima ? (function (c) { return c ? "clima do chat: " + c.nome + " " + c.p + "%<br>" : ""; })(brain.clima()) : "") +
        (variacoes.ligado() ? (function (v) { return "IA: " + v.pedidos + " pedidos · " + v.aceitas + " variações aceitas, " + v.recusadas + " recusadas" + (v.pausadoMin ? " · pausada " + v.pausadoMin + " min" : "") + "<br>"; })(variacoes.estado()) : "") +
        (function (g) { return g ? "meta: " + g.pct + "% (" + g.atualTxt + " de " + g.alvoTxt + ") · pedir ajuda: nível " + metas.nivel() + "<br>" : ""; })(metas.atual()) +
        (cinemaOn ? "🎬 modo cinema (" + cinemaStyle + ")<br>" : "") +
        (st.queue.length ? "fila: " + st.queue.join(", ") : "fila vazia") +
        (st.buckets.length ? " · juntando: " + st.buckets.join(", ") : "") +
        "<hr>forma: <b>" + (species.forms[currentForm] || {}).nome + "</b>" + (forced ? " (forçada)" : "") + "<br>" +
        (currentForm === "neutro"
          ? "convivência " + pr.total + "/" + pr.meta + " · " + pr.minutos + "/" + pr.minutosMeta + " min<br>" +
            "vai virar: <b>" + ((species.forms[pr.palpite] || {}).nome || "?") + "</b>" + af
          : "<small>já evoluiu</small>") +
        "<br><small>traços: " + (traits.seed || "clássico") + " · " + traits.topo + " · " + traits.padrao + "</small>";
    }, 250);
  }

  function oficialLine() {
    var st = oficial.status(), a = st.auth;
    if (a.state !== "conectado") return "<br>oficial: " + a.state + (a.error ? " (" + a.error.message + ")" : "");
    var nf = Object.keys(st.failed || {}).length;
    return "<br>oficial: <b>" + (a.login || "") + "</b> · " + st.ok.length + " eventos" + (nf ? " · " + nf + " sem permissão" : "") +
           (st.viewers != null ? " · " + st.viewers + " assistindo" : "") + "<br><small>pontos: " + st.rewards + "</small>";
  }

  /* ---------- painel de teste ---------- */
  function gift(user, n, spanMs) {
    push({ type: "sub", kind: "giftbomb", user: user, count: n });
    var i = 0, iv = setInterval(function () {
      push({ type: "sub", kind: "gift", user: user });
      if (++i >= n) clearInterval(iv);
    }, Math.max(5, spanMs / n));
  }
  var N = 0;
  function u(p) { return (p || "viewer") + (++N); }
  /* evento oficial de mentira, no formato exato da Twitch, passando pela mesma tradução */
  var fakeCtx = { broadcasterId: "111", rewardActions: {}, rewardTitles: {} };
  ((CFG.pontos || {}).recompensas || []).forEach(function (r) { fakeCtx.rewardTitles[r.titulo.toLowerCase()] = r.acao; });
  function fake(type, ev) {
    if (ev.user_name && !ev.user_login) ev.user_login = String(ev.user_name).toLowerCase();
    M.eventSubToEvents(type, ev, fakeCtx).forEach(fromOficial);
  }
  /* simula uma live inteira de um tipo de chat: um sinal de cada vez, como na vida real */
  function live(mix) {
    for (var k in mix) for (var i = 0; i < mix[k]; i++) conv.signal(k, 1);
    conv.signal("minuto", 25);
  }
  /* no painel e na demo os comandos saem no formato que vale: "Bolota piada" (padrão) ou "!piada" (atalhos) */
  var CM = SO_NOME ? petName + " " : "!";
  function cm(c) { return SO_NOME ? c.replace(/^!/, CM) : c; }
  var TESTS = [
    ["Chat", [
      ["oi", function () { push({ type: "chat", user: u(), text: "oi gente", rank: 0 }); }],
      ["kkk", function () { push({ type: "chat", user: u(), text: "kkkkkkk", rank: 0 }); }],
      ["amei", function () { push({ type: "chat", user: u(), text: "amei 💜", rank: 0 }); }],
      ["falar o nome", function () { push({ type: "chat", user: u(), text: "oi " + petName + "!", rank: 0 }); }],
      ["1ª mensagem", function () { push({ type: "chat", user: u("novato"), text: "primeira vez aqui", rank: 0, firstMsg: true }); }]
    ]],
    ["Conversa (ele lê nomes e mensagens)", [
      ["chega gente nova", function () {
        var nicks = ["xX_DarkKiller_Xx", "joao2009", "capivara_nervosa", "pizza_de_calabresa_com_borda", "Pedro7", "asdfghjk", "ReiDoGado", "lobo_solitario42",
                     "GAMERBR", "fofinha", "noobmaster", "lucas666", "prof_xavier", "ana", "88991234", "gato_ttv", "TioPaulo", "ProPlayer"];
        push({ type: "chat", user: nicks[(N++) % nicks.length], text: "oi gente", rank: 0, firstMsg: true });
      }],
      ["voltou (12 dias)", function () { var n = u("sumido"); plateia.backdate(n, 12 * 86400000, 8); push({ type: "chat", user: n, text: "voltei", rank: 0 }); }],
      ["chega um parça", function () { var n = u("parca"); plateia.backdate(n, 2 * 86400000, 120); push({ type: "chat", user: n, text: "salve", rank: 0 }); }],
      ["bom dia (de noite)", function () { push({ type: "chat", user: u("madrugador"), text: "bom dia chat", rank: 0, firstMsg: true }); }],
      ["oi, mascote", function () { push({ type: "chat", user: u("fã"), text: "oi " + petName + ", tudo bem?", rank: 0 }); }],
      ["pergunta pra ele", function () { push({ type: "chat", user: u("curioso"), text: petName + ", eu vou ganhar hoje?", rank: 0 }); }],
      ["xinga ele", function () { push({ type: "chat", user: u("hater"), text: petName + " vc é muito chato", rank: 0 }); }],
      ["elogia ele", function () { push({ type: "chat", user: u("fã"), text: petName + " é o melhor mascote", rank: 0 }); }],
      ["casa comigo", function () { push({ type: "chat", user: u("apaixonado"), text: petName + " casa comigo", rank: 0 }); }],
      ["CAPS LOCK", function () { var n = u("gritao"); push({ type: "chat", user: n, text: "a", rank: 0 }); push({ type: "chat", user: n, text: "EU NAO ACREDITO NISSO QUE ACONTECEU AGORA", rank: 0 }); }],
      ["textão", function () { var n = u("escritor"); push({ type: "chat", user: n, text: "a", rank: 0 }); push({ type: "chat", user: n, text: new Array(60).join("bla bla "), rank: 0 }); }],
      ["onda de F", function () { for (var i = 0; i < 5; i++) (function (i) { setTimeout(function () { var n = "eco" + i; push({ type: "chat", user: n, text: "x", rank: 0 }); push({ type: "chat", user: n, text: "F", rank: 0 }); }, i * 250); })(i); }],
      ["onda de kkk", function () { for (var i = 0; i < 6; i++) (function (i) { setTimeout(function () { var n = "riso" + i; push({ type: "chat", user: n, text: "x", rank: 0 }); push({ type: "chat", user: n, text: "kkkkkkkk", rank: 0 }); }, i * 250); })(i); }],
      ["tá sem som! (3x)", function () { for (var i = 0; i < 3; i++) (function (i) { setTimeout(function () { push({ type: "chat", user: u("aviso"), text: "ta sem som", rank: 0 }); }, i * 400); })(i); }],
      ["tô triste", function () { var n = u("pessoa"); push({ type: "chat", user: n, text: "x", rank: 0 }); push({ type: "chat", user: n, text: "to muito triste hoje", rank: 0 }); }],
      ["aniversário", function () { var n = u("niver"); push({ type: "chat", user: n, text: "x", rank: 0 }); push({ type: "chat", user: n, text: "hoje é meu aniversário", rank: 0 }); }],
      ["tchau", function () { var n = u("indo"); push({ type: "chat", user: n, text: "x", rank: 0 }); push({ type: "chat", user: n, text: "tchau gente", rank: 0 }); }]
    ]],
    ["Brincadeiras (comandos do chat)", ["!piada", "!moeda", "!dado", "!dado 20", "!ppt pedra", "!ship Ana Pedro", "!nome xX_DarkKiller_Xx", "!zoar Pedro7", "!elogio Ana",
      "!abraço", "!sorte", "!conselho", "!cantada", "!quem", "!amizade", "!top", "!aura", "!status", "!comandos"].map(function (c) {
        return [cm(c), function () { push({ type: "chat", user: "Mod", text: cm(c), rank: 3 }); }];
      }).concat([
        ["!desafio (mod)", function () { push({ type: "chat", user: "Mod", text: CM + "desafio", rank: 3 }); }],
        ["alguém acerta", function () { var d = brain && brain.desafio(); if (d) push({ type: "chat", user: u("esperto"), text: d.show.toLowerCase(), rank: 0 }); }]
      ])],
    ["Cuidados (o chat cuida dele)", ["!alimentar", "!alimentar pizza", "!alimentar pimenta", "!alimentar jilo", "!agua", "!alimentar cafe", "!banho", "!bola", "!pega",
      "!carinho", "!ninar", "!cuidar", "!cardapio", "!cuidadores"].map(function (c) {
        return [cm(c), function () { push({ type: "chat", user: u("cuida"), text: cm(c), rank: 0 }); }];
      }).concat([
        ["5 alimentam juntos", function () { for (var i = 0; i < 5; i++) push({ type: "chat", user: u("fome"), text: CM + "alimentar hamburguer", rank: 0 }); }],
        ["3 fazem carinho", function () { for (var i = 0; i < 3; i++) push({ type: "chat", user: u("fofo"), text: CM + "carinho", rank: 0 }); }],
        ["3 dão banho", function () { for (var i = 0; i < 3; i++) push({ type: "chat", user: u("banho"), text: CM + "banho", rank: 0 }); }],
        ["consulta: fome", function () { push({ type: "chat", user: u("curioso"), text: CM + "fome", rank: 0 }); }],
        ["consulta: geral", function () { push({ type: "chat", user: u("curioso"), text: CM + "geral", rank: 0 }); }],
        ["100 bits (cuidam dele)", function () { push({ type: "cheer", user: u("bits"), bits: 100, text: "Cheer100" }); }],
        ["100 bits 'banho'", function () { push({ type: "cheer", user: u("bits"), bits: 100, text: "Cheer100 banho nele" }); }],
        ["sub (dia de spa)", function () { push({ type: "sub", kind: "sub", user: u("sub") }); }],
        ["começando a ter fome (49)", function () { if (cuidados) cuidados.set("barriga", 49.9); }],
        ["um pouco sujo (40)", function () { if (cuidados) cuidados.set("limpeza", 40); }],
        ["sujo (20)", function () { if (cuidados) cuidados.set("limpeza", 20); }],
        ["ficar com fome", function () { if (cuidados) cuidados.set("barriga", 12); }],
        ["ficar faminto (drama)", function () { if (cuidados) cuidados.set("barriga", 3); }],
        ["ficar sujo", function () { if (cuidados) cuidados.set("limpeza", 8); }],
        ["ficar entediado", function () { if (cuidados) cuidados.set("diversao", 10); }],
        ["ficar carente", function () { if (cuidados) cuidados.set("carinho", 10); }],
        ["encher a barriga", function () { if (cuidados) cuidados.set("barriga", 99); }],
        ["tudo em dia", function () { if (cuidados) ["barriga", "limpeza", "diversao", "carinho"].forEach(function (n) { cuidados.set(n, 80); }); }],
        ["biotipo: gordo", function () { if (cuidados) { cuidados.setBio("peso", 1); } }],
        ["biotipo: magro", function () { if (cuidados) { cuidados.setBio("peso", -1); } }],
        ["biotipo: atlético", function () { if (cuidados) { cuidados.setBio("pique", 1); cuidados.setBio("peso", 0); } }],
        ["biotipo: cabisbaixo", function () { if (cuidados) cuidados.setBio("afeto", -1); }],
        ["biotipo: radiante", function () { if (cuidados) cuidados.setBio("afeto", 1); }],
        ["biotipo: normal", function () { if (cuidados) ["peso", "pique", "afeto"].forEach(function (k) { cuidados.setBio(k, 0); }); }],
        ["morrer (10 dias sem live)", function () { if (cuidados) cuidados.matar(); }],
        ["60 bits (brasa)", function () { push({ type: "cheer", user: u("brasa"), bits: 60 }); }],
        ["!reviver (mod)", function () { push({ type: "chat", user: "Mod", text: CM + "reviver", rank: 3 }); }],
        ["movimento natural liga/desliga", function () { var on = !director.anima.ligada(); director.anima.ligar(on); if (R.setNatural) R.setNatural(on); }]
      ])],
    ["Ordens do streamer (pelo nome) e meta", [
      [petName + ", fica quieto", function () { push({ type: "chat", user: "Chefe", text: petName + ", fica quieto", rank: 4 }); }],
      ["silêncio por 1 min", function () { push({ type: "chat", user: "Chefe", text: petName + " silêncio por 1 minuto", rank: 4 }); }],
      ["pode falar", function () { push({ type: "chat", user: "Chefe", text: petName + " pode falar", rank: 4 }); }],
      ["fala menos", function () { push({ type: "chat", user: "Chefe", text: petName + " fala menos", rank: 4 }); }],
      ["volta ao normal", function () { push({ type: "chat", user: "Chefe", text: petName + " volta ao normal", rank: 4 }); }],
      ["some", function () { push({ type: "chat", user: "Chefe", text: petName + " some", rank: 4 }); }],
      ["volta", function () { push({ type: "chat", user: "Chefe", text: petName + " volta", rank: 4 }); }],
      ["espectador tenta mandar", function () { push({ type: "chat", user: u("folgado"), text: petName + " cala a boca", rank: 0 }); }],
      ["meta 500 reais", function () { push({ type: "chat", user: "Chefe", text: petName + " meta 500 reais microfone novo", rank: 4 }); }],
      ["meta +120", function () { push({ type: "chat", user: "Chefe", text: petName + " meta +120", rank: 4 }); }],
      ["quanto falta?", function () { push({ type: "chat", user: u("curioso"), text: petName + ", quanto falta pra meta?", rank: 0 }); }],
      ["lembrar da meta agora", function () { var l = metas.atual(); if (l && brain) engine.push({ type: "fala", segs: [{ text: brain.pick(l.pct >= 80 ? "metaQuase" : "metaPedirDesc", { falta: l.faltaTxt, pct: l.pct, desc: l.desc || "a meta", alvo: l.alvoTxt, atual: l.atualTxt }), gesture: "point" }], prio: "normal" }, performance.now()); }],
      ["meta fim", function () { push({ type: "chat", user: "Chefe", text: petName + " meta fim", rank: 4 }); }],
      ["o chat caiu (25 s)", function () { sinalChat("conectado"); sinalChat("reconectando…"); }],
      ["o chat voltou", function () { sinalChat("conectado"); }]
    ]],
    ["Tipo de live (muda o quanto ele fala e o som)", [
      ["jogo", function () { ritmo.escolher("jogo"); aplicarModo(); }],
      ["conversa", function () { ritmo.escolher("conversa"); aplicarModo(); }],
      ["filme / react", function () { ritmo.escolher("filme"); aplicarModo(); }],
      ["IRL", function () { ritmo.escolher("irl"); aplicarModo(); }],
      ["automático", function () { ritmo.escolher("auto"); aplicarModo(); }],
      ["categoria: Just Chatting", function () { fake("channel.update", { category_name: "Just Chatting", title: "papo com o chat" }); }],
      ["título: REACT de filme", function () { fake("channel.update", { category_name: "Just Chatting", title: "REACT: assistindo filme com o chat" }); }],
      ["categoria: um jogo", function () { fake("channel.update", { category_name: "Elden Ring", title: "zerando hoje" }); }],
      ["3 h de live", function () { ritmo.comecou(Date.now() - 3 * 3600000); }],
      ["chat lotado (80 msg)", function () { for (var i = 0; i < 80; i++) ritmo.msg(); }],
      ["clima: salgado", function () { for (var i = 0; i < 14; i++) push({ type: "chat", user: "sal" + (i % 7), text: "que jogo ruim, que raiva", rank: 0 }); }],
      ["clima: zoeira", function () { for (var i = 0; i < 14; i++) push({ type: "chat", user: "riso" + (i % 7), text: "kkkkkkkkkk", rank: 0 }); }],
      ["!clima", function () { push({ type: "chat", user: u("curioso"), text: CM + "clima", rank: 0 }); }]
    ]],
    ["Diário do canal (ele lembra das lives)", [
      ["canal com história (6 lives, raid do Rafa, bordão)", function () {
        if (!diario) return; var D = diario._d(), ag = Date.now(), DIA = 86400000;
        D.n = 6; D.seguidas = 1; D.horas = [21, 21, 21.1, 20.9, 21]; D.atual = null; D.usadas = {};
        D.ultima = { inicio: ag - 6 * DIA, fim: ag - 6 * DIA + 7800000, min: 130, msgs: 420, pessoas: 31, novos: 4, bits: 300, subs: 2, raids: 1, jogo: "", top: "Ana", palavra: "calabreso", raidQuem: "Rafa", raidN: 42, recs: 0, cuidados: 5 };
        D.voc = { calabreso: { n: 140, l: 4 } }; D.mem = [{ t: ag - 6 * DIA, live: 6, tipo: "raid", quem: "Rafa", n: 42 }];
        D.rec = { msgs: { v: 420, live: 6 }, raid: { v: 42, quem: "Rafa", live: 6 } };
        push({ type: "chat", user: u("volta"), text: "oi, voltamos", rank: 0 });
      }],
      ["raid do Rafa (60)", function () { push({ type: "raid_in", user: "Rafa", viewers: 60 }); }],
      ["alguém fala o bordão", function () { push({ type: "chat", user: u("bordao"), text: "calabreso kkkk", rank: 0 }); }],
      ["chat conversando (8 pessoas, 3 min atrás)", function () {
        if (!ativos) return; var nomes = ["Ana", "Bia", "Caio", "Duda", "Edu", "Fabi", "Gil", "Hugo"], fr = ["eu juro que esse boss é impossível", "alguém mais tá com fome ou só eu", "hoje o chefe tá jogando de olho fechado",
          "minha mãe mandou eu sair do computador", "esse jogo tem a trilha sonora perfeita", "prometi dormir cedo e olha eu aqui", "quem pediu pizza de abacaxi merece cadeia", "tô rindo sozinho no ônibus agora"];
        for (var i = 0; i < 32; i++) ativos.msg({ id: nomes[i % 8].toLowerCase(), nick: nomes[i % 8], text: fr[(i * 3) % 8], ts: Date.now() - 180000 - i * 20000, seguro: true });
      }],
      ["!quemdisse", function () { push({ type: "chat", user: "Mod", text: CM + "quemdisse", rank: 3 }); }],
      ["!ativos", function () { push({ type: "chat", user: "Mod", text: CM + "ativos", rank: 3 }); }],
      ["!canal", function () { push({ type: "chat", user: "Mod", text: CM + "canal", rank: 3 }); }],
      ["!resumo", function () { push({ type: "chat", user: "Mod", text: CM + "resumo", rank: 3 }); }],
      ["!recordes", function () { push({ type: "chat", user: "Mod", text: CM + "recordes", rank: 3 }); }],
      ["!lembra", function () { push({ type: "chat", user: "Mod", text: CM + "lembra", rank: 3 }); }],
      ["!bordao", function () { push({ type: "chat", user: "Mod", text: CM + "bordao", rank: 3 }); }],
      ["fim de live (aviso oficial)", function () { push({ type: "stream", phase: "offline" }); }]
    ]],
    ["Vida (trejeitos e passeio)", [
      ["trejeito", function () { var b = director.bits(); director.bit(b[Math.floor(Math.random() * b.length)], performance.now()); }],
      ["passear", function () { var r = roamRange(); if (r) director.walkTo(Math.round(r.min + Math.random() * (r.max - r.min))); }],
      ["voltar pro canto", function () { director.walkTo(0); }],
      ["som liga/desliga", function () { voz.setEnabled(!voz.state().enabled); }]
    ]],
    ["Bits", [
      ["50", function () { push({ type: "cheer", user: u("fan"), bits: 50 }); }],
      ["100", function () { push({ type: "cheer", user: u("fan"), bits: 100 }); }],
      ["4 seguidos", function () {
        [100, 50, 300, 10].forEach(function (b, i) { setTimeout(function () { push({ type: "cheer", user: u("fan"), bits: b }); }, i * 350); });
      }],
      ["1000", function () { push({ type: "cheer", user: u("baleia"), bits: 1000 }); }]
    ]],
    ["Subs", [
      ["sub", function () { push({ type: "sub", kind: "sub", user: u("sub") }); }],
      ["resub 14m", function () { push({ type: "sub", kind: "resub", user: u("veterano"), months: 14 }); }],
      ["5 presentes", function () { gift(u("generoso"), 5, 800); }],
      ["bomba de 200", function () { gift("Generosa", 200, 4000); }]
    ]],
    ["Raid e susto", [
      ["raid chegando", function () { push({ type: "raid_in", user: "CanalAmigo", viewers: 87 }); }],
      ["!raid (saindo)", function () { push({ type: "chat", user: "mod", text: CM + "raid canalamigo", rank: 3 }); }],
      ["!susto", function () { push({ type: "chat", user: "mod", text: CM + "susto", rank: 3 }); }],
      ["gritaria", function () {
        for (var i = 0; i < 6; i++) (function (i) { setTimeout(function () { push({ type: "chat", user: u("grita"), text: "AAAAAAH", rank: 0 }); }, i * 250); })(i);
      }]
    ]],
    ["Comandos", [
      ["!dance", function () { push({ type: "chat", user: u(), text: CM + "dance", rank: 0 }); }],
      ["!love", function () { push({ type: "chat", user: u(), text: CM + "love", rank: 0 }); }],
      ["!pet", function () { push({ type: "chat", user: u(), text: CM + "pet", rank: 0 }); }],
      ["!chapeu (sub)", function () { push({ type: "chat", user: u("sub"), text: CM + "chapeu", rank: 1 }); }],
      ["!festa (mod)", function () { push({ type: "chat", user: "mod", text: CM + "festa", rank: 3 }); }],
      ["!força", function () { push({ type: "chat", user: u(), text: CM + "força", rank: 0 }); }]
    ]],
    ["Estado", [
      ["deixar exausto", function () { engine.setFatigue(82); }],
      ["descansado", function () { engine.setFatigue(0); }],
      ["dormir (mod)", function () { push({ type: "chat", user: "mod", text: CM + "dormir", rank: 3 }); }],
      ["acordar (mod)", function () { push({ type: "chat", user: "mod", text: CM + "acordar", rank: 3 }); }]
    ]],
    ["Oficial (simula a Twitch)", [
      ["seguidor", function () { fake("channel.follow", { user_name: u("seguidor") }); }],
      ["30 seguidores", function () { for (var i = 0; i < 30; i++) (function (i) { setTimeout(function () { fake("channel.follow", { user_name: u("seg") }); }, i * 60); })(i); }],
      ["pontos: alimentar", function () { fake("channel.channel_points_custom_reward_redemption.add", { user_name: u("fã"), reward: { id: "x1", title: "Alimentar o mascote", cost: 300 } }); }],
      ["pontos: dança", function () { fake("channel.channel_points_custom_reward_redemption.add", { user_name: u("fã"), reward: { id: "x2", title: "Mascote, dança!", cost: 500 } }); }],
      ["pontos: outra", function () { fake("channel.channel_points_custom_reward_redemption.add", { user_name: u("fã"), reward: { id: "x9", title: "Hidratar o streamer", cost: 200 } }); }],
      ["Power-up festa", function () { fake("channel.bits.use", { user_name: u("bits"), bits: 100, type: "power_up", power_up: { type: "celebration" } }); }],
      ["Power-up próprio", function () { fake("channel.bits.use", { user_name: u("bits"), bits: 1000, type: "custom_power_up", custom_power_up: { title: "Gatinho ruge" } }); }],
      ["Hype Train", function () {
        fake("channel.hype_train.begin", { id: "h" + N, level: 1, type: "regular" });
        setTimeout(function () { fake("channel.hype_train.progress", { id: "h" + N, level: 2 }); }, 6500);
        setTimeout(function () { fake("channel.hype_train.progress", { id: "h" + N, level: 3 }); }, 12000);
        setTimeout(function () { fake("channel.hype_train.end", { id: "h" + N, level: 3 }); }, 18000);
      }],
      ["enquete", function () {
        var id = "p" + (++N);
        fake("channel.poll.begin", { id: id, title: "Qual jogo amanhã?" });
        setTimeout(function () { fake("channel.poll.end", { id: id, title: "Qual jogo amanhã?", status: "completed",
          choices: [{ title: "Minecraft", votes: 62 }, { title: "Valorant", votes: 38 }] }); }, 7000);
      }],
      ["palpite", function () {
        var id = "q" + (++N);
        fake("channel.prediction.begin", { id: id, title: "Ganha a partida?" });
        setTimeout(function () { fake("channel.prediction.lock", { id: id, title: "Ganha a partida?" }); }, 5000);
        setTimeout(function () { fake("channel.prediction.end", { id: id, title: "Ganha a partida?", status: "resolved", winning_outcome_id: "o1",
          outcomes: [{ id: "o1", title: "Sim", users: 48 }, { id: "o2", title: "Não", users: 30 }] }); }, 10000);
      }],
      ["intervalo 20s", function () { fake("channel.ad_break.begin", { duration_seconds: 20, is_automatic: false }); }],
      ["meta batida", function () { fake("channel.goal.end", { id: "g" + (++N), type: "follower", target_amount: 500, is_achieved: true }); }],
      ["caridade", function () { fake("channel.charity_campaign.donate", { user_name: u("doador"), charity_name: "Médicos Sem Fronteiras", amount: { value: 2500, decimal_places: 2, currency: "BRL" } }); }],
      ["live começou", function () { fake("stream.online", {}); }],
      ["live acabou", function () { fake("stream.offline", {}); }],
      ["shoutout recebido", function () { fake("channel.shoutout.receive", { from_broadcaster_user_name: "Gaules", viewer_count: 3000 }); }],
      ["raid de saída", function () { fake("channel.raid", { from_broadcaster_user_id: "111", to_broadcaster_user_name: "casimiro", viewers: 120 }); }],
      ["ban", function () { fake("channel.ban", { user_name: "trollzinho", is_permanent: true }); }],
      ["limpar chat", function () { fake("channel.chat.clear", {}); }],
      ["novo VIP", function () { fake("channel.vip.add", { user_name: u("vip") }); }],
      ["recorde de público", function () { push({ type: "aviso", kind: "viewers", count: 100 }); }],
      ["categoria de filme", function () { TC.categoriasCinema = ["Watch Party"]; fake("channel.update", { category_name: "Watch Party" }); }]
    ]],
    ["Cinema (hora do filme)", [
      ["!cinema (mod)", function () { push({ type: "chat", user: "mod", text: CM + "cinema", rank: 3 }); }],
      ["estilo vidro", function () { cinemaStyle = "vidro"; if (cinemaOn) applyCinema(true); }],
      ["estilo sombra", function () { cinemaStyle = "sombra"; if (cinemaOn) applyCinema(true); }],
      ["estilo contorno", function () { cinemaStyle = "contorno"; if (cinemaOn) applyCinema(true); }],
      ["chat rindo", function () {
        ["kkkkkk", "KKKKKKK", "kkkk"].forEach(function (t, i) { setTimeout(function () { push({ type: "chat", user: u("ri"), text: t, rank: 0 }); }, i * 200); });
      }],
      ["jumpscare (gritaria)", function () {
        for (var i = 0; i < 6; i++) (function (i) { setTimeout(function () { push({ type: "chat", user: u("grita"), text: "AAAAAAH", rank: 0 }); }, i * 250); })(i);
      }]
    ]],
    ["Convivência (simula uma live)", [
      ["chat zoeiro", function () { live({ risada: 60, susto: 4, mensagem: 300 }); }],
      ["chat carinhoso", function () { live({ carinho: 50, cmdCarinho: 15, mensagem: 300 }); }],
      ["chat gamer", function () { live({ hype: 60, animado: 8, mensagem: 300 }); }],
      ["chat generoso", function () { live({ bits100: 30, sub: 20, mensagem: 300 }); }],
      ["chat que cansa", function () { live({ exausto: 5, descanso: 6, mensagem: 300 }); }],
      ["chat bravo", function () { live({ salgado: 50, grito: 20, mensagem: 300 }); }],
      ["chat nojento", function () { live({ nojeira: 30, mensagem: 300 }); }],
      ["chat devagar", function () { live({ devagar: 40, calmaria: 15, mensagem: 80 }); }],
      ["!evoluir (mod)", function () { push({ type: "chat", user: "mod", text: CM + "evoluir", rank: 3 }); }],
      ["voltar a neutro", function () { conv.reset(); applyForm("neutro"); }]
    ]]
  ];
  if (test) {
    var panel = document.createElement("div"); panel.id = "teste";
    TESTS.forEach(function (grp) {
      var h = document.createElement("div"); h.className = "grp"; h.textContent = grp[0]; panel.appendChild(h);
      grp[1].forEach(function (b) {
        var el = document.createElement("button"); el.textContent = cm(b[0]); el.onclick = b[1]; panel.appendChild(el);
      });
    });
    document.body.appendChild(panel);
  }

  /* ---------- demo: roteiro que mostra tudo em ~80s ---------- */
  function runDemo() {
    var script = [
      [1500, function () { push({ type: "chat", user: "Novata", text: "oi gente, primeira vez aqui", rank: 0, firstMsg: true }); }],
      [5500, function () { push({ type: "chat", user: "Joao", text: CM + "oi", rank: 0 }); }],
      [9000, function () { [["Pedro", 100], ["Ana", 50], ["Lia", 300], ["Rex", 10]].forEach(function (c, i) { setTimeout(function () { push({ type: "cheer", user: c[0], bits: c[1] }); }, i * 300); }); }],
      [15400, function () { push({ type: "chat", user: "Pedro7", text: petName + ", eu vou ganhar hoje?", rank: 0 }); }],
      [19200, function () { push({ type: "chat", user: "Bia", text: "kkkkkkkk", rank: 0 }); }],
      [20000, function () { push({ type: "sub", kind: "resub", user: "Carla", months: 14 }); }],
      [26500, function () { push({ type: "chat", user: "Rex", text: CM + "dance", rank: 0 }); }],
      [29200, function () { push({ type: "chat", user: "xX_DarkKiller_Xx", text: CM + "moeda", rank: 0 }); }],
      [33500, function () { gift("Generosa", 50, 2500); }],
      [42500, function () { push({ type: "chat", user: "Mod", text: CM + "susto", rank: 3 }); }],
      [50000, function () { push({ type: "raid_in", user: "CanalAmigo", viewers: 87 }); }],
      [59500, function () { engine.setFatigue(72); push({ type: "cheer", user: "Zeca", bits: 100 }); }],
      [66500, function () { push({ type: "chat", user: "Zé", text: CM + "força", rank: 0 }); }],
      [71000, function () { push({ type: "chat", user: "Mod", text: CM + "raid canalamigo", rank: 3 }); }],
      [79000, function () {
        ["kkkkkk", "KKKKKK", "hahaha", "kkkk morri", "rsrsrs"].forEach(function (t, i) {
          setTimeout(function () { push({ type: "chat", user: "fã" + i, text: t, rank: 0 }); }, i * 300);
        });
        for (var i = 0; i < 80; i++) conv.signal("risada", 1);
      }],
      [81500, function () { push({ type: "chat", user: "Mod", text: CM + "evoluir", rank: 3 }); }],
      [92000, function () { push({ type: "cheer", user: "Baleia", bits: 1000 }); }]
    ];
    var LOOP = 102000;
    function cycle() {
      conv.reset(); applyForm("neutro");
      engine.setFatigue(0);
      script.forEach(function (s) { setTimeout(s[1], s[0]); });
      setTimeout(cycle, LOOP);
    }
    cycle();
  }

  /* PROBLEMA TÉCNICO, DITO PELO PERSONAGEM: se o chat cair por mais de 20 s (e a conexão oficial não estiver cobrindo),
     ele mesmo avisa ("perdi o sinal do chat, vou falar com o meu suporte") e avisa quando volta. Nunca trava calado. */
  var caiuEm = 0, avisouQueda = false, jaConectou = false;
  function falaSistema(key, gesto) {
    if (!brain || cinemaOn || ritmo.calado() || ritmo.sumido()) return;
    var txt = brain.pick(key); if (txt) engine.push({ type: "fala", segs: [{ text: txt, gesture: gesto || "talk" }], prio: "normal" }, performance.now());
  }
  function sinalChat(s) {
    statusText = s;
    var up = /^conectado/.test(s);
    if (up) { if (avisouQueda) falaSistema("problema_voltou", "wave"); avisouQueda = false; caiuEm = 0; jaConectou = true; }
    else if (ircUp || (jaConectou && !caiuEm)) caiuEm = performance.now();
    ircUp = up;
  }
  setInterval(function () {
    if (jaConectou && !ircUp && !oficialOn && caiuEm && !avisouQueda && performance.now() - caiuEm > 20000) { avisouQueda = true; falaSistema("problema_caiu", "shrug"); }
  }, 2000);

  /* ---------- início ---------- */
  carregarHistorico();
  window.__mascote = { variacoes: variacoes, consulta: consulta, ajustes: ajustes, metas: metas, aplicarAjustes: aplicarAjustes, sinalChat: sinalChat, ordens: ordens, soPeloNome: function () { return SO_NOME; }, ritmo: ritmo, aplicarModo: aplicarModo, diario: diario, ativos: ativos, engine: engine, director: director, push: push, traits: traits, conv: conv, brain: brain, plateia: plateia, voz: voz, cuidados: cuidados, R: R,
                       setForm: function (k) { applyForm(k); },
                       form: function () { return currentForm; },
                       oficial: function () { return oficial; }, fake: fake,
                       cinema: function (on, style) { if (style) cinemaStyle = style; engine.setCinema(on); if (on && style) applyCinema(true); } };
  if (cinemaParam && cinemaParam !== "0") engine.setCinema(true);
  aplicarAjustes();                                      // interatividade, humor, som, pedir ajuda (link + painel)
  aplicarOrdem(false);                                   // silêncio/sumiço pedidos antes de a fonte recarregar
  aplicarModo();                                         // modo=filme no link, ou modo escolhido antes de a fonte recarregar
  setTimeout(function () { director.say("hello"); }, 400);
  if (demo) runDemo();
  else if (channel) {
    M.connectTwitch(channel, fromIrc, sinalChat);
  } else if (!test) {
    setTimeout(function () { say("me configure: ?canal=SEUCANAL"); }, 4500);
  }
})();
