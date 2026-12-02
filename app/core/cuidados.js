/* ==================================================================
   core/cuidados.js — AS NECESSIDADES DELE (lógica pura, sem DOM)
   Quatro medidores de 0 a 100: barriga, limpeza, diversão e carinho.
   Caem devagar enquanto a live tem chat; o chat repõe com comandos
   (!alimentar, !banho, !brincar, !carinho) ou pontos do canal.

   Regras da casa (ver docs/PESQUISA.md):
   - ninguém morre e nada se perde: necessidade baixa só muda o humor
     dele e faz ele PEDIR (primeiro com um ícone, depois falando);
   - só cai com chat vivo; entre uma live e outra ele "se vira" e
     volta com tudo pelo menos pela metade;
   - quem cuida junto conta junto (um cuidado, vários nomes);
   - o jeito de cuidar entra na evolução: comida demais e sujeira
     puxam o Nojento, carinho em dia puxa o Carinhoso, brincadeira
     puxa Zoeiro/Gamer, fome ignorada puxa o Ranzinza.

   BICHINHO VIRTUAL (v14):
   - cada medidor tem ESTÁGIOS: 0 em dia · 1 começando a faltar (<50)
     · 2 precisando (<25) · 3 crítico (<10). Quem desce de estágio
     avisa uma vez (avisos()): falando, ou só com careta e pensamento
     se ele estiver mudo;
   - DOAÇÃO também cuida (doacao()): bits enchem o que mais falta (ou o
     que a pessoa escreveu junto: "cheer100 banho"); sub é dia de spa,
     sobe tudo.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var NEEDS = ["barriga", "limpeza", "diversao", "carinho"];

  /* cardápio: valor = quanto enche a barriga; tipo decide quem ama e quem odeia */
  var CARDAPIO = [
    { id: "maca",       nome: "maçã",       valor: 14, tipo: "saudavel", nomes: ["maca", "maça", "apple", "fruta"] },
    { id: "banana",     nome: "banana",     valor: 14, tipo: "saudavel", nomes: ["banana"] },
    { id: "salada",     nome: "salada",     valor: 12, tipo: "saudavel", nomes: ["salada", "alface"] },
    { id: "pizza",      nome: "pizza",      valor: 24, tipo: "salgado",  nomes: ["pizza"] },
    { id: "hamburguer", nome: "hambúrguer", valor: 26, tipo: "salgado",  nomes: ["hamburguer", "burger", "lanche", "xis"] },
    { id: "sushi",      nome: "sushi",      valor: 18, tipo: "chique",   nomes: ["sushi", "temaki"] },
    { id: "miojo",      nome: "miojo",      valor: 16, tipo: "rapido",   nomes: ["miojo", "lamen"] },
    { id: "pipoca",     nome: "pipoca",     valor: 10, tipo: "rapido",   nomes: ["pipoca"], diversao: 4 },
    { id: "brigadeiro", nome: "brigadeiro", valor: 12, tipo: "doce",     nomes: ["brigadeiro", "doce", "chocolate"], carinho: 4 },
    { id: "sorvete",    nome: "sorvete",    valor: 12, tipo: "doce",     nomes: ["sorvete", "picole"], carinho: 3 },
    { id: "cafe",       nome: "café",       valor: 4,  tipo: "bebida",   nomes: ["cafe", "cafezinho"], folego: 12 },
    { id: "agua",       nome: "água",       valor: 3,  tipo: "bebida",   nomes: ["agua", "water"], folego: 8 },
    { id: "pimenta",    nome: "pimenta",    valor: 6,  tipo: "ardido",   nomes: ["pimenta"], diversao: 8 },
    { id: "jilo",       nome: "jiló",       valor: 10, tipo: "estranho", nomes: ["jilo", "quiabo"] }
  ];
  /* gosto de cada personalidade: por id do prato ou por tipo */
  var GOSTO = {
    neutro:    { ama: ["cafe"],                    odeia: ["jilo"] },
    carinhoso: { ama: ["doce"],                    odeia: ["ardido"] },
    nojento:   { ama: ["estranho", "miojo"],       odeia: ["saudavel"] },
    baixinho:  { ama: ["hamburguer", "banana"],    odeia: ["doce"] },
    alto:      { ama: ["banana", "sushi"],         odeia: ["ardido"] },
    zoeiro:    { ama: ["ardido", "pizza"],         odeia: ["salada"] },
    gamer:     { ama: ["rapido", "pizza"],         odeia: ["salada"] },
    magnata:   { ama: ["chique", "cafe"],          odeia: ["miojo"] },
    ranzinza:  { ama: ["cafe"],                    odeia: ["doce"] }
  };
  function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  M.cardapio = CARDAPIO;
  M.findComida = function (txt) {
    var n = norm(txt).replace(/[^a-z]/g, "");
    if (!n) return null;
    for (var i = 0; i < CARDAPIO.length; i++) if (CARDAPIO[i].id === n || CARDAPIO[i].nomes.indexOf(n) >= 0) return CARDAPIO[i];
    return null;
  };
  M.gostoDe = function (forma, item) {
    var g = GOSTO[forma] || GOSTO.neutro;
    if (g.ama.indexOf(item.id) >= 0 || g.ama.indexOf(item.tipo) >= 0) return "ama";
    if (g.odeia.indexOf(item.id) >= 0 || g.odeia.indexOf(item.tipo) >= 0) return "odeia";
    return null;
  };

  M.createCuidados = function (o) {
    o = o || {};
    var C = (o.cfg && o.cfg.cuidados) || {};
    var Q = C.quedaPorMinuto || {};
    var RATE = { barriga: Q.barriga != null ? Q.barriga : 1.4, limpeza: Q.limpeza != null ? Q.limpeza : 0.5,
                 diversao: Q.diversao != null ? Q.diversao : 1.5, carinho: Q.carinho != null ? Q.carinho : 1.1 };
    var key = "mascote:cuidados:" + (o.key || "local");
    var storage = o.storage !== undefined ? o.storage : (function () { try { return root.localStorage; } catch (e) { return null; } })();
    var now = o.now || function () { return Date.now(); };
    var signal = o.signal || function () {};
    var S, dirty = false, minuteMs = 0;
    /* MORTE E FÊNIX: muito tempo sem live e ele morre (vira fantasma em cima das cinzas).
       Renasce quando o chat junta os bits pedidos (ou alguém dá sub). Decisão do Gabriel (10/11). */
    var MO = (o.cfg && o.cfg.morte) || {};
    var DIA = 86400000, LIMITE = (MO.diasSemLive != null ? MO.diasSemLive : 10) * DIA, BITS = MO.bitsParaRenascer || 100;

    function blank() { return { v: { barriga: 70, limpeza: 85, diversao: 65, carinho: 65 }, cheio: 0, cheioAte: 0, sonecaEm: 0, t: now(), dia: 0, cuidadores: {}, feitos: {},
                                live: now(), morto: false, brasa: 0, renasc: 0, salvador: "", bio: { peso: 0, pique: 0, afeto: 0 } }; }
    function dayOf(ms) { var d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
    function load() {
      try {
        var raw = storage && storage.getItem(key);
        if (raw) { var j = JSON.parse(raw), b = blank(); for (var k in b) if (j[k] == null) j[k] = b[k]; NEEDS.forEach(function (n) { if (typeof j.v[n] !== "number") j.v[n] = b.v[n]; }); return j; }
      } catch (e) { /* corrompido ou bloqueado: começa do zero */ }
      return null;
    }
    function save() { if (!storage) return; S.t = now(); try { storage.setItem(key, JSON.stringify(S)); dirty = false; } catch (e) { /* cheio */ } }

    S = load() || blank();
    if (!S.bio) S.bio = { peso: 0, pique: 0, afeto: 0 };
    if (!S.live) S.live = S.t || now();
    // quanto tempo sem live? do 5º dia em diante emagrece 0,1 por dia (uma vez por sumiço); passou do limite, morreu
    var parado = now() - S.live, diasMagro = Math.floor(parado / DIA) - 4;
    if (diasMagro > 0 && S.descontado !== S.live) { S.bio.peso = clamp(S.bio.peso - 0.1 * diasMagro, -1, 1); S.descontado = S.live; }
    if (MO.ativo !== false && !S.morto && parado > LIMITE) { S.morto = true; S.brasa = 0; S.morreuEm = now(); }
    // ficou horas fechado: ele "se virou sozinho" e volta com tudo pelo menos pela metade
    if (now() - S.t > (C.horasParaReporMs || 3 * 3600000)) { NEEDS.forEach(function (n) { S.v[n] = Math.max(S.v[n], 50); }); S.cheio = 0; S.cheioAte = 0; }
    if (dayOf(now()) !== S.dia) { S.dia = dayOf(now()); S.cuidadores = {}; S.feitos = {}; }

    function add(n, d) { S.v[n] = clamp(S.v[n] + d, 0, 100); dirty = true; }
    function flags() {
      var v = S.v, t = now();
      if (S.morto) return { morto: true };
      return { faminto: v.barriga < 25, sujo: v.limpeza < 25, entediado: v.diversao < 25, carente: v.carinho < 25,
               drama: v.barriga < 8, empanturrado: t < S.cheioAte, limpinho: v.limpeza > 92 };
    }
    function wellbeing() {
      var s = 0, pen = 0;
      NEEDS.forEach(function (n) { s += S.v[n]; if (S.v[n] < 20) pen += 8; });
      return clamp(Math.round(s / NEEDS.length - pen), 0, 100);
    }
    function worst() { var w = NEEDS[0]; NEEDS.forEach(function (n) { if (S.v[n] < S.v[w]) w = n; }); return w; }

    /* o tempo passa. ctx: { vivo: chat ativo, dormindo } */
    function tick(dtMs, ctx) {
      ctx = ctx || {};
      if (C.ativo === false) return;
      if (S.morto) return;                                       // morto não sente fome
      if (!ctx.vivo) {                                           // OBS aberto sem ninguém: o relógio da morte continua correndo
        if (MO.ativo !== false && now() - S.live > LIMITE) { S.morto = true; S.brasa = 0; S.morreuEm = now(); dirty = true; }
        return;
      }
      S.live = now();
      var m = dtMs / 60000, sl = ctx.dormindo ? 0.4 : 1;
      add("barriga", -RATE.barriga * m * sl);
      add("limpeza", -RATE.limpeza * m);
      if (!ctx.dormindo) { add("diversao", -RATE.diversao * m); add("carinho", -RATE.carinho * m); }
      minuteMs += dtMs;
      if (minuteMs >= 60000) {                       // uma vez por minuto: o que entra na evolução
        minuteMs -= 60000;
        if (S.v.limpeza < 20) signal("sujeira", 1);
        if (S.v.barriga < 15) signal("fomeIgnorada", 1);
        if (wellbeing() >= 75) signal("bemCuidado", 1);
        biotipo();
      }
    }

    /* BIOTIPO: o corpo muda devagar conforme o chat cuida (uma vez por minuto de live).
       peso  -1 magro .. +1 gordo   (barriga sempre cheia engorda; fome emagrece)
       pique  0 .. 1 atlético       (brincar dá; parado perde)
       afeto -1 cabisbaixo .. +1 radiante (carinho em dia sobe; carente desce) */
    function biotipo() {
      var b = S.bio, v = S.v;
      // devagar de propósito: é coisa de várias lives, não de uma tarde (3 h sempre cheio = gordo; 4 h de fome = magro)
      if (v.barriga >= 88) b.peso += 0.006; else if (v.barriga < 25) b.peso -= 0.004; else b.peso -= Math.sign(b.peso) * Math.min(Math.abs(b.peso), 0.001);
      b.pique -= 0.002;
      if (v.carinho >= 70) b.afeto += 0.005; else if (v.carinho < 25) b.afeto -= 0.005; else b.afeto -= Math.sign(b.afeto) * Math.min(Math.abs(b.afeto), 0.001);
      b.peso = clamp(b.peso, -1, 1); b.pique = clamp(b.pique, 0, 1); b.afeto = clamp(b.afeto, -1, 1);
      dirty = true;
    }
    function bioAdd(k, d, lo) { S.bio[k] = clamp(S.bio[k] + d, lo, 1); dirty = true; }

    /* morte e fênix */
    function falta() { return Math.max(0, BITS - S.brasa); }
    function reviver(quem, como) {
      if (!S.morto) return false;
      S.morto = false; S.brasa = 0; S.renasc = (S.renasc || 0) + 1; S.salvador = quem || ""; S.live = now();
      NEEDS.forEach(function (n) { S.v[n] = 80; });
      S.cheio = 0; S.cheioAte = 0; S.bio.peso = Math.max(S.bio.peso, -0.2);
      signal("renasceu", 1); dirty = true; save();
      return true;
    }
    /* bits chegando com ele morto: viram brasa. Devolve { renasceu, total, falta } */
    function brasa(bits, quem) {
      if (!S.morto) return { renasceu: false, total: 0, falta: 0 };
      S.brasa += Math.max(0, bits | 0); dirty = true;
      if (S.brasa >= BITS) { var tot = S.brasa; reviver(quem, "bits"); return { renasceu: true, total: tot, falta: 0 }; }
      return { renasceu: false, total: S.brasa, falta: falta() };
    }

    /* ESTÁGIOS: 0 em dia · 1 começando a faltar · 2 precisando · 3 crítico */
    var EST = C.estagios || [50, 25, 10];
    function estagio(n) { var x = S.v[n]; return x < EST[2] ? 3 : x < EST[1] ? 2 : x < EST[0] ? 1 : 0; }
    function estagios() { var e = {}; NEEDS.forEach(function (n) { e[n] = estagio(n); }); return e; }
    /* quem PIOROU de estágio desde a última olhada: [{ need, est, v }]. Cada descida avisa uma vez; só volta a avisar
       depois de melhorar com folga (8 pontos acima da linha), para não ficar repetindo na beirada. */
    var avisado = estagios();          // o que já estava baixo quando abriu não é novidade
    function avisos() {
      var out = [];
      if (S.morto || C.ativo === false) return out;
      NEEDS.forEach(function (n) {
        var e = estagio(n), a = avisado[n] || 0;
        if (e > a) { avisado[n] = e; out.push({ need: n, est: e, v: Math.round(S.v[n]) }); }
        else if (e < a && S.v[n] >= EST[a - 1] + 8) avisado[n] = e;
      });
      return out;
    }

    /* DOAÇÃO QUE CUIDA. tipo "bits": valor = quantos bits; opt.alvo = necessidade que a pessoa pediu (ou nada).
       tipo "sub": valor = peso (1 sub = 1; tier 2 = 1,5; tier 3 = 2,5; bomba = quantos subs).
       Não tem recusa nem "barriga cheia": o que sobra de uma necessidade escorre para a próxima que mais falta. */
    function doacao(tipo, valor, opt) {
      opt = opt || {};
      var DC = C.doacoes || {}, r = { tipo: tipo, ok: false, alvo: null, ganhos: {}, total: 0, antes: {}, depois: {} };
      NEEDS.forEach(function (k) { r.antes[k] = Math.round(S.v[k]); });
      if (C.ativo === false || DC.ativo === false || S.morto) return fim(r);
      function da(n, d) { d = Math.min(100 - S.v[n], d); if (d > 0.5) { add(n, d); r.ganhos[n] = (r.ganhos[n] || 0) + d; r.total += d; } return d > 0 ? d : 0; }
      if (tipo === "bits") {
        var pts = Math.max(0, valor | 0) * (DC.pontosPorBit != null ? DC.pontosPorBit : 0.5);
        if (pts < 1) return fim(r);
        var ordem = NEEDS.slice().sort(function (a, b) { return S.v[a] - S.v[b]; });
        if (opt.alvo && NEEDS.indexOf(opt.alvo) >= 0) { ordem.splice(ordem.indexOf(opt.alvo), 1); ordem.unshift(opt.alvo); }
        ordem.forEach(function (n) { if (pts < 0.5) return; var d = da(n, pts); pts -= d; if (d > 0.5 && !r.alvo) r.alvo = n; });
      } else if (tipo === "sub") {
        var q = (DC.sub != null ? DC.sub : 35) * Math.max(1, +valor || 1);
        NEEDS.forEach(function (n) { da(n, q); });
        r.alvo = "tudo";
      } else return fim(r);
      r.ok = r.total >= 1;
      if (r.ok) { S.cheio = 0; signal("doacaoCuidou", 1); }
      for (var g in r.ganhos) r.ganhos[g] = Math.round(r.ganhos[g]);
      r.total = Math.round(r.total);
      return fim(r);
    }

    /* coisas que acontecem com ele e mexem nos medidores */
    function evento(nome) {
      if (C.ativo === false) return;
      if (nome === "susto") add("limpeza", -6);
      else if (nome === "risada") add("diversao", 0.6);
      else if (nome === "elogio") add("carinho", 1.5);
      else if (nome === "piada" || nome === "desafio") add("diversao", 6);
      else if (nome === "danca") { add("diversao", 8); add("barriga", -1); }
      else if (nome === "placa") add("diversao", 2);
      else if (nome === "conversa") { add("carinho", 2); add("diversao", 1.5); }
    }

    /* um cuidado do chat. n = quantas pessoas fizeram juntas. Devolve o que aconteceu. */
    function apply(acao, opt) {
      opt = opt || {};
      var n = Math.max(1, opt.n || 1), mult = Math.min(2, 1 + 0.5 * (n - 1)), forma = opt.forma || "neutro", t = now();
      var r = { acao: acao, ok: true, recusa: null, n: n, antes: {}, depois: {} };
      NEEDS.forEach(function (k) { r.antes[k] = Math.round(S.v[k]); });
      if (C.ativo === false) { r.ok = false; r.recusa = "desligado"; return r; }
      if (S.morto) { r.ok = false; r.recusa = "morto"; r.falta = falta(); return fim(r); }
      if (acao === "alimentar") {
        var item = opt.item || CARDAPIO[0];
        r.item = item; r.gosto = M.gostoDe(forma, item);
        var bebida = item.tipo === "bebida";
        if (!bebida && S.v.barriga >= 96) {                 // não cabe mais: conta como exagero
          S.cheio++; r.ok = false; r.recusa = "cheio";
          if (S.cheio >= 3 && t >= S.cheioAte) { S.cheioAte = t + (C.empanturradoMs || 240000); S.cheio = 0; r.empanturrou = true; signal("comeuDemais", 1); bioAdd("peso", 0.12, -1); }
          dirty = true; return fim(r);
        }
        if (!bebida && S.v.barriga >= 88) S.cheio++;         // comendo de barriga cheia
        else if (S.v.barriga < 70) S.cheio = 0;
        add("barriga", item.valor * mult * (r.gosto === "ama" ? 1.25 : 1));
        if (!bebida && S.bio.peso < 0) bioAdd("peso", 0.03, -1);        // magro de fome recupera comendo
        if (item.diversao) add("diversao", item.diversao);
        if (item.carinho) add("carinho", item.carinho);
        if (r.gosto === "ama") add("carinho", 5);
        if (r.gosto === "odeia") add("carinho", -3);
        if (!bebida) add("limpeza", -2);                    // farelo
        r.folego = item.folego || 0;
        signal("cuidadoComida", 1);
      } else if (acao === "banho") {
        if (S.v.limpeza >= 90) { r.ok = false; r.recusa = "limpo"; return fim(r); }
        var precisa = forma === "nojento" ? (C.banhoDoNojento || 3) : 1;
        if (n < precisa) { r.ok = false; r.recusa = "foge"; r.falta = precisa - n; return fim(r); }
        add("limpeza", 100);
        if (forma === "nojento" || forma === "ranzinza") add("carinho", -4); else add("carinho", 3);
        signal("cuidadoBanho", 1);
      } else if (acao === "brincar") {
        if (t < S.cheioAte) { r.ok = false; r.recusa = "cheio"; return fim(r); }
        if (opt.exausto) { r.ok = false; r.recusa = "cansado"; return fim(r); }
        add("diversao", 34 * mult); add("barriga", -4); add("limpeza", -5); add("carinho", 4);
        bioAdd("pique", 0.07 * mult, 0); bioAdd("peso", -0.02, -1);
        signal("cuidadoBrincar", 1);
      } else if (acao === "carinho") {
        add("carinho", 22 * mult); add("diversao", 3); bioAdd("afeto", 0.03 * mult, -1);
        signal("cuidadoCarinho", 1);
      } else if (acao === "ninar") {
        if (!opt.comSono && t - S.sonecaEm < (C.sonecaACadaMs || 20 * 60000)) { r.ok = false; r.recusa = "semSono"; return fim(r); }
        S.sonecaEm = t; add("carinho", 6);
      } else { r.ok = false; r.recusa = "desconhecido"; }
      S.feitos[acao] = (S.feitos[acao] || 0) + n;
      return fim(r);
    }
    function fim(r) { NEEDS.forEach(function (k) { r.depois[k] = Math.round(S.v[k]); }); r.flags = flags(); r.bem = wellbeing(); return r; }

    function credit(nick, pts) { if (!nick) return; S.cuidadores[nick] = (S.cuidadores[nick] || 0) + (pts || 1); dirty = true; }

    var timer = setInterval(function () { if (dirty) save(); }, 15000);
    if (timer && timer.unref) timer.unref();

    return {
      tick: tick, apply: apply, evento: evento, credit: credit, save: save, doacao: doacao, avisos: avisos, estagio: estagio,
      valores: function () { var o2 = {}; NEEDS.forEach(function (n) { o2[n] = Math.round(S.v[n]); }); return o2; },
      estado: function () { var f = flags(); return { v: this.valores(), est: estagios(), bem: wellbeing(), pior: worst(), flags: f, morto: !!S.morto, brasa: S.brasa, falta: falta(), bitsParaRenascer: BITS,
                                                      renascimentos: S.renasc || 0, salvador: S.salvador || "", bio: { peso: S.bio.peso, pique: S.bio.pique, afeto: S.bio.afeto } }; },
      morto: function () { return !!S.morto; }, brasa: brasa, reviver: reviver, subRenasce: MO.subRenasce !== false,
      matar: function () { S.morto = true; S.brasa = 0; S.morreuEm = now(); dirty = true; },                 // testes e painel
      setBio: function (k, v) { if (k in S.bio) { S.bio[k] = clamp(v, k === "pique" ? 0 : -1, 1); dirty = true; } },
      set: function (n, v) { if (n in S.v) { S.v[n] = clamp(v, 0, 100); dirty = true; } },       // testes e painel
      topCuidadores: function (k) { return Object.keys(S.cuidadores).map(function (n) { return { nick: n, n: S.cuidadores[n] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, k || 3); },
      reset: function () { S = blank(); S.dia = dayOf(now()); avisado = estagios(); save(); },
      needs: NEEDS
    };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createCuidados: M.createCuidados };
})(typeof window !== "undefined" ? window : globalThis);
