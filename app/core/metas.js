/* ==================================================================
   core/metas.js — "VAMOS BATER A META, CHAT"
   O streamer tem metas (seguidores, subs, uma meta em reais para um
   microfone novo...). O mascote LÊ a meta e lembra o chat de ajudar,
   na dose que o streamer escolher. Ele não recebe, não cobra e não
   repassa nada: só fala. Quem recebe é o streamer, pelos meios dele.

   De onde vem a meta:
   - Twitch (conexão oficial): metas de seguidores e de subs, com o
     progresso avisado pela própria Twitch;
   - na mão: o streamer/mod diz "Bolota meta 500 reais microfone novo"
     e atualiza com "Bolota meta 320" (ou põe no painel). É o caminho
     para metas em dinheiro (Pix, LivePix...), que a Twitch não enxerga;
   - Hype Train: quanto falta para o próximo nível.

   NÍVEL DE "PEDIR AJUDA" (ajuste do streamer; 0 desliga tudo):
     0 nunca · 1 só na reta final · 2 de vez em quando · 3 bastante
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var MIN = 60000;
  /* por nível: de quanto em quanto tempo ele lembra (longe da meta / na reta final) e quais marcos comemora */
  var NIVEIS = [
    null,
    { longe: 0,  perto: 20, marcos: [90] },
    { longe: 40, perto: 15, marcos: [50, 75, 90] },
    { longe: 20, perto: 8,  marcos: [25, 50, 75, 90] }
  ];
  var UN = { follower: ["seguidor", "seguidores"], subscription: ["sub", "subs"], new_subscription: ["sub novo", "subs novos"],
             subscription_count: ["sub", "subs"], new_subscription_count: ["sub novo", "subs novos"], new_bit: ["bit", "bits"], new_cheerer: ["pessoa mandando bits", "pessoas mandando bits"] };
  function dinheiro(un) { return /^(r\$|reais|real|brl|conto|contos|pila|pilas)$/i.test(un || ""); }
  function fmt(n) { n = Math.round(n * 100) / 100; return String(n).replace(".", ","); }
  /* "faltam só 50 reais" / "falta 1 sub" / "faltam 12 seguidores" */
  function quanto(n, un) {
    if (dinheiro(un)) return "R$ " + fmt(n);
    var p = Array.isArray(un) ? un : [un || "", un || ""];
    return fmt(n) + (p[0] ? " " + (n === 1 ? p[0] : p[1]) : "");
  }

  M.createMetas = function (o) {
    o = o || {};
    var cfg = (o.cfg || {}).metas || {};
    var now = o.now || function () { return Date.now(); };
    var storage = o.storage !== undefined ? o.storage : (function () { try { return root.localStorage; } catch (e) { return null; } })();
    var key = "mascote:meta:" + (o.key || "local");
    var S = { nivel: cfg.pedir != null ? cfg.pedir : 1, twitch: null, manual: null, hype: null, ultimo: 0, marcos: {}, inicio: now() };
    (function () { if (!storage) return; try { var g = JSON.parse(storage.getItem(key) || "null"); if (g && g.manual) S.manual = g.manual; if (g && g.marcos) S.marcos = g.marcos; } catch (e) { /* ignora */ } })();
    function guardar() { if (!storage) return; try { storage.setItem(key, JSON.stringify({ manual: S.manual, marcos: S.marcos })); } catch (e) { /* cheio */ } }

    /* a meta de que ele fala agora: a que o streamer definiu na mão ganha; depois a da Twitch */
    function atual() {
      var g = S.manual || S.twitch;
      if (!g || !(g.alvo > 0)) return null;
      var falta = Math.max(0, g.alvo - g.atual), pct = Math.max(0, Math.min(100, Math.floor(g.atual * 100 / g.alvo)));
      return { id: g.id, desc: g.desc || "", atual: g.atual, alvo: g.alvo, falta: falta, pct: pct, un: g.un, origem: g === S.manual ? "manual" : "twitch",
               faltaTxt: quanto(falta, g.un), alvoTxt: quanto(g.alvo, g.un), atualTxt: quanto(g.atual, g.un), batida: falta <= 0 };
    }
    function dados(g) { return { falta: g.faltaTxt, alvo: g.alvoTxt, atual: g.atualTxt, pct: g.pct, desc: g.desc, n: g.falta }; }
    /* cruzou algum marco (50%, 75%...) que ele ainda não comentou? devolve o maior. Só fica marcado quando ele fala (disse).
       Meta que ele vê pela primeira vez já no meio do caminho: o que já passou não é novidade. */
    var TODOS = [25, 50, 75, 90];
    function marcoNovo(g) {
      var nv = NIVEIS[S.nivel]; if (!nv) return 0;
      if (!S.marcos[g.id + ":visto"]) { S.marcos[g.id + ":visto"] = 1; TODOS.forEach(function (x) { if (g.pct >= x) S.marcos[g.id + ":" + x] = 1; }); guardar(); return 0; }
      var m = 0; nv.marcos.forEach(function (x) { if (g.pct >= x && !S.marcos[g.id + ":" + x]) m = x; });
      return m;
    }

    var api = {
      nivel: function (n) { if (n != null) S.nivel = Math.max(0, Math.min(3, n | 0)); return S.nivel; },
      atual: atual,
      /* eventos da Twitch (já traduzidos por twitch-map): metas e Hype Train */
      evento: function (e) {
        if (!e || e.type !== "aviso") return;
        if (e.kind === "goalBegin" || e.kind === "goalProgress") {
          var id = "tw:" + (e.goalId || e.description || e.goalType);
          if (!S.twitch || S.twitch.id !== id) S.twitch = { id: id, desc: e.description || "", atual: e.current | 0, alvo: e.target | 0, un: UN[e.goalType] || ["", ""] };
          else { S.twitch.atual = e.current != null ? e.current | 0 : S.twitch.atual; S.twitch.alvo = e.target | 0 || S.twitch.alvo; }
        } else if (e.kind === "goalDone" || e.kind === "goalEnd") S.twitch = null;
        else if (e.kind === "hypeBegin" || e.kind === "hypeLevel") { if (e.goal > 0) S.hype = { nivel: e.level || 1, atual: e.progress | 0, alvo: e.goal | 0 }; }
        else if (e.kind === "hypeEnd") S.hype = null;
      },
      /* META NA MÃO. texto: "500 reais microfone novo" (cria) · "320" ou "+50" (atualiza) · "fim" (encerra)
         Devolve { chave, dados } para ele responder, ou null se não entendeu. */
      definir: function (texto) {
        var t = String(texto || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
        if (!t) return null;
        if (/^(fim|acabou|encerra|encerrar|cancela|cancelar|tira|remove|zerar|off)$/.test(t)) { var tinha = !!S.manual; S.manual = null; guardar(); return { chave: tinha ? "metaFim" : "metaSem", dados: {} }; }
        var m = /^(\+)?\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(.*)$/.exec(t);
        if (!m) return null;
        var v = parseFloat(m[2].replace(",", ".")), resto = m[3].trim();
        if (S.manual && (m[1] || !resto || /^(reais|real|r\$)$/.test(resto))) {                 // só um número: atualiza o progresso
          S.manual.atual = m[1] ? S.manual.atual + v : v; guardar();
          var g = atual();
          return { chave: g.batida ? "metaBateu" : "metaAtualizou", dados: dados(g), bateu: g.batida };
        }
        if (!resto && !S.manual) return null;                                                 // "meta 320" sem meta criada
        var pal = resto.split(/\s+/), un = "";
        if (/^(reais|real|r\$|subs?|seguidores|seguidor|bits|pontos|likes|inscritos)$/.test(pal[0])) { un = pal.shift(); }
        if (/r\$/.test(t)) un = un || "reais";
        var par = { sub: ["sub", "subs"], subs: ["sub", "subs"], seguidor: ["seguidor", "seguidores"], seguidores: ["seguidor", "seguidores"], inscritos: ["inscrito", "inscritos"] }[un];
        var desc = pal.join(" ").replace(/^(para|pra|pro|de|do|da)\s+(o |a |um |uma )?/, "").slice(0, 40);
        if (desc && M.fraseLimpa && !M.fraseLimpa(desc)) desc = "";                           // o texto da meta vai para a tela: palavrão não entra
        S.manual = { id: "m:" + now(), desc: desc, atual: 0, alvo: v, un: par || (un === "real" || un === "r$" ? "reais" : un) };
        guardar();
        return { chave: "metaCriada", dados: dados(atual()) };
      },
      /* o painel define tudo de uma vez: { desc, atual, alvo, un } ou null */
      manual: function (g) {
        if (g === undefined) return S.manual;
        if (!g || !(g.alvo > 0)) { S.manual = null; guardar(); return null; }
        var id = S.manual && S.manual.desc === (g.desc || "") && S.manual.alvo === +g.alvo ? S.manual.id : "m:" + now();
        S.manual = { id: id, desc: M.fraseLimpa && !M.fraseLimpa(g.desc || "") ? "" : String(g.desc || "").slice(0, 40), atual: Math.max(0, +g.atual || 0), alvo: +g.alvo, un: g.un || "reais" };
        guardar(); return S.manual;
      },
      /* como está a meta (para "Bolota meta") */
      situacao: function () { var g = atual(); return g ? { chave: g.batida ? "metaBateu" : "metaComo", dados: dados(g) } : { chave: "metaSem", dados: {} }; },
      /* É hora de lembrar o chat? Devolve { chave, dados, tipo } ou null. Quem chama decide se pode falar agora
         (chat ativo, sem filme, sem silêncio) e confirma com disse(). */
      lembrar: function () {
        var nv = NIVEIS[S.nivel], t = now();
        if (!nv) return null;
        var g = atual();
        if (g && g.batida && g.origem === "manual" && !S.marcos[g.id + ":100"]) return { chave: "metaBateu", dados: dados(g), tipo: "bateu", id: g.id };
        if (g && !g.batida) {
          var m = marcoNovo(g);
          if (m) return { chave: m >= 90 ? "metaQuase" : "metaMarco", dados: Object.assign(dados(g), { marco: m }), tipo: "marco", id: g.id, marco: m };
          var perto = g.pct >= 80, cada = perto ? nv.perto : nv.longe;
          if (cada && t - S.ultimo >= cada * MIN && t - S.inicio >= 5 * MIN) return { chave: perto ? "metaQuase" : (g.desc ? "metaPedirDesc" : "metaPedir"), dados: dados(g), tipo: "pedir", id: g.id };
        }
        if (S.hype && S.hype.alvo > 0 && S.nivel >= 2) {       // Hype Train: empurra para o próximo nível (uma vez por nível)
          var hp = Math.floor(S.hype.atual * 100 / S.hype.alvo), hk = "hype:" + S.hype.nivel;
          if (hp >= 60 && hp < 100 && !S.marcos[hk]) return { chave: "hypeEmpurra", dados: { nivel: S.hype.nivel + 1, pct: hp }, tipo: "hype", id: hk };
        }
        return null;
      },
      /* ele falou: marca a hora (e o que não se repete) */
      disse: function (l) {
        if (!l) return;
        S.ultimo = now();
        if (l.tipo === "bateu") { S.marcos[l.id + ":100"] = 1; guardar(); }
        if (l.tipo === "marco") { TODOS.forEach(function (x) { if (x <= l.marco) S.marcos[l.id + ":" + x] = 1; }); guardar(); }
        if (l.tipo === "hype") S.marcos[l.id] = 1;
      },
      estado: function () { var g = atual(); return { nivel: S.nivel, meta: g, hype: S.hype, ultimoMin: S.ultimo ? Math.round((now() - S.ultimo) / MIN) : null }; }
    };
    return api;
  };
  M.metaQuanto = quanto;
  if (typeof module !== "undefined" && module.exports) module.exports = { createMetas: M.createMetas, quanto: quanto };
})(typeof window !== "undefined" ? window : globalThis);
