/* ==================================================================
   core/diario.js — O DIÁRIO DO CANAL
   O que faz o mascote deixar de ser genérico: ele lembra do que
   acontece NAQUELE canal e usa isso depois.

   Guarda (no armazenamento da fonte do OBS, por canal):
   - as lives: quantas, dias seguidos, quanto tempo sem live, horário
     de costume, a última (duração, mensagens, gente nova, jogo...);
   - recordes do canal (mensagens, bits, maior raid, maior cheer...);
   - jogos (com a conexão oficial): quantas lives em cada um;
   - o vocabulário do canal: palavras que AQUELE chat repete em várias
     lives (o "bordão"), só contagem, nunca a mensagem;
   - lembranças: coisas marcantes, com nome e data, para citar depois.

   E escolhe a fala pelo método do "a regra mais específica ganha"
   (Valve, Left 4 Dead: docs/PESQUISA.md): cada fala tem condições
   sobre os fatos do canal; entre as que servem, ganha a que tem mais
   condições; fala usada não volta por algumas lives.

   Sem tela, sem rede: testável com relógio falso.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var DIA = 86400000, MIN = 60000;

  /* palavras que todo chat brasileiro fala: não servem para "bordão do canal" */
  var COMUNS = ("que nao não sim com para pra por uma uns umas um dos das nos nas the and you ele ela eles elas isso isso esse essa este esta aqui ali tem ter foi vai vou era ser " +
    "mais muito muita pouco como quando onde quem qual porque pq mas tambem também tbm ainda agora hoje ontem amanha amanhã depois antes sempre nunca tudo nada todo toda " +
    "jogo jogar live chat gente galera pessoal mano cara velho mina meu minha seu sua dele dela nosso nossa bom boa bem mal dia noite tarde oi ola olá eae salve fala tchau " +
    "obrigado obrigada valeu vlw brigado nossa caramba serio sério verdade mentira acho sei sabe fazer faz fez feito ver viu vendo olha olhar ta tá to tô tava estava estou " +
    "kkk haha rsrs kkkk jaja lol sim nao bora vamos vamo vem vai pode quer quero queria tipo assim entao então coisa coisas vez vezes ate até sobre entre sem tem têm " +
    "streamer stream twitch canal sub subs bits follow raid mod mods emote clip clipe video vídeo musica música som tela camera câmera audio áudio primeiro primeira ultimo última " +
    "deus meu minha pai mae mãe irmao irmão amigo amiga cada outro outra mesmo mesma melhor pior grande pequeno novo nova velho velha lindo linda top demais").split(/\s+/);
  var COMUM = {}; COMUNS.forEach(function (w) { COMUM[w] = 1; });

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function diaDe(ms) { var d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function meiaNoite(ms) { var d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function horas(min) { var h = Math.floor(min / 60), m = Math.round(min % 60); return h ? h + "h" + (m < 10 ? "0" : "") + m : m + " min"; }

  /* palavras de uma mensagem que podem virar bordão */
  function palavras(texto) {
    var out = [], seen = {};
    String(texto || "").toLowerCase().split(/[^a-zà-ÿ]+/).forEach(function (w) {
      if (w.length < 4 || w.length > 14 || COMUM[w] || seen[w]) return;
      if (/^(k+|(ha)+h?|(rs)+|(ks)+|(he)+|a+h*|o+h*|e+h*|u+h*|n+a+o+|s+i+m+)$/.test(w)) return;      // risada e grito não contam
      if (/(.)\1{3,}/.test(w)) return;                                                              // "naaaaao"
      seen[w] = 1; out.push(w);
    });
    return out;
  }

  M.createDiario = function (o) {
    o = o || {};
    var C = (o.cfg && o.cfg.diario) || {};
    var key = "mascote:diario:" + (o.key || "local");
    var storage = o.storage !== undefined ? o.storage : (function () { try { return root.localStorage; } catch (e) { return null; } })();
    var nowReal = o.now || function () { return Date.now(); };
    var relogio = null;                                  // durante a importação de lives passadas, "agora" é a hora de cada mensagem antiga
    var now = function () { return relogio != null ? relogio : nowReal(); };
    var limpo = o.limpo || function (w) { return !M.nameCheck || M.nameCheck(w) == null; };       // filtro de palavrão (o mesmo dos nomes)
    var GAP = C.novaLiveAposMs || 3 * 3600000;       // sem conexão oficial: 3 h sem chat = a próxima mensagem abre outra live
    var D, dirty = false;

    function blank() { return { v: 1, n: 0, seguidas: 0, ultima: null, atual: null, rec: {}, jogos: {}, horas: [], voc: {}, mem: [], usadas: {}, prim: { nick: "", n: 0 }, chefe: 0 }; }
    function load() {
      try { var raw = storage && storage.getItem(key); if (raw) { var j = JSON.parse(raw), b = blank(); for (var k in b) if (j[k] == null) j[k] = b[k]; return j; } } catch (e) { /* corrompido */ }
      return null;
    }
    function save() { if (!storage) return; try { storage.setItem(key, JSON.stringify(D)); dirty = false; } catch (e) { /* cheio */ } }
    D = load() || blank();
    // a fonte recarregou no meio da live? continua a mesma. passou muito tempo? a anterior acabou.
    if (D.atual && now() - D.atual.ult > GAP) fechar(D.atual.ult);

    function lembrar(tipo, d) {                          // coisa marcante: fica guardada para ele citar depois
      var m = { t: now(), live: D.n, tipo: tipo }; for (var k in d) m[k] = d[k];
      D.mem.push(m); if (D.mem.length > (C.maxLembrancas || 60)) D.mem.shift();
      dirty = true;
    }

    /* ---------- começo e fim de live ---------- */
    /* CLIMA: o "sentimento" que o chat passou na live (zoeira, hype, salgado, fofo, triste, sono, medo).
       cl = contagem por tipo. Só vale se teve amostra (minimo) e um tipo claramente na frente (40% ou mais). */
    /* Risada pesa menos: em 15 canais brasileiros medidos, "kkk" foi de 45% a 93% das mensagens com sentimento.
       Sem o peso, todo chat seria "zoeira" toda live; com ele (0,3), aparece o que foge do normal daquele chat. */
    var PESO = C.pesoClima || { zoeira: 0.3 };
    function climaDe(cl, minimo) {
      var tot = 0, soma = 0, top = "", tn = 0, k, v;
      for (k in (cl || {})) { tot += cl[k]; v = cl[k] * (PESO[k] != null ? PESO[k] : 1); soma += v; if (v > tn) { tn = v; top = k; } }
      if (!top || tot < (minimo || 12) || tn / soma < 0.4) return null;
      return { c: top, p: Math.round(tn * 100 / soma), n: tot };
    }
    function sequencia(t) {                               // dias desde a última live e quantos dias seguidos com live
      var ult = D.ultima, sem = ult ? Math.floor((meiaNoite(t) - meiaNoite(ult.inicio)) / DIA) : null;
      return { sem: sem, seguidas: sem == null ? 1 : sem === 0 ? (D.seguidas || 1) : sem === 1 ? (D.seguidas || 1) + 1 : 1 };
    }
    function comecar(t) {
      var sq = sequencia(t), sem = sq.sem;
      D.n++;
      D.seguidas = sq.seguidas;
      var h = new Date(t).getHours() + new Date(t).getMinutes() / 60;
      D.atual = { inicio: t, ult: t, hora: h, diasSem: sem, msgs: 0, p: {}, np: 0, novos: 0, bits: 0, subs: 0, raids: 0, cuidados: 0, sustos: 0, risadas: 0, jogo: "", trocas: 0,
                  primeiro: "", w: {}, pico: 0, marcos: {}, recs: 0, maiorRaid: null };
      if (D.jogoPend) { D.atual.jogo = D.jogoPend; D.jogoPend = ""; }
      dirty = true;
      return { tipo: "abertura" };
    }
    function fechar(t) {
      var a = D.atual; if (!a) return null;
      var min = Math.max(1, Math.round(((t || a.ult) - a.inicio) / MIN));
      // vocabulário: só entra o que pelo menos 3 pessoas disseram, 4 vezes ou mais
      var palavraDoDia = "", melhor = 0;
      for (var w in a.w) {
        var e = a.w[w], nu = Object.keys(e.u).length;
        if (e.n >= 4 && nu >= 3) {
          var v = D.voc[w] || (D.voc[w] = { n: 0, l: 0 }); v.n += e.n; v.l++; v.ult = D.n;
          if (e.n * nu > melhor) { melhor = e.n * nu; palavraDoDia = w; }
        }
      }
      var vk = Object.keys(D.voc);
      if (vk.length > 300) vk.sort(function (x, y) { return (D.voc[x].l - D.voc[y].l) || (D.voc[x].n - D.voc[y].n); }).slice(0, vk.length - 300).forEach(function (x) { delete D.voc[x]; });
      var top = "", tn = 0; for (var id in a.p) if (a.p[id].n > tn) { tn = a.p[id].n; top = a.p[id].nick; }
      if (a.primeiro) { if (D.prim.nick === a.primeiro) D.prim.n++; else D.prim = { nick: a.primeiro, n: 1 }; }
      // frequentadores: em quais das últimas lives cada pessoa falou (2+ mensagens)
      D.gente = D.gente || {};
      for (var gid in a.p) if (a.p[gid].n >= 2) { var g = D.gente[gid] || (D.gente[gid] = { k: a.p[gid].nick, l: [] }); g.k = a.p[gid].nick || g.k; g.l.push(D.n); if (g.l.length > 12) g.l.shift(); }
      var gk = Object.keys(D.gente);
      if (gk.length > 500) gk.sort(function (x, y) { var lx = D.gente[x].l, ly = D.gente[y].l; return lx[lx.length - 1] - ly[ly.length - 1]; }).slice(0, gk.length - 500).forEach(function (x) { delete D.gente[x]; });
      var uk = Object.keys(D.usadas);
      if (uk.length > 400) uk.forEach(function (x) { if (D.n - D.usadas[x] > 30) delete D.usadas[x]; });
      if (a.jogo) { var j = D.jogos[a.jogo] || (D.jogos[a.jogo] = { lives: 0, min: 0 }); j.lives++; j.min += min; j.ult = D.n; }
      D.horas.push(Math.round(a.hora * 100) / 100); if (D.horas.length > 20) D.horas.shift();
      recorde("dur", min, {});
      var jseq = a.jogo ? (D.ultima && D.ultima.jogo === a.jogo ? (D.ultima.jogoSeq || 1) + 1 : 1) : 0;
      var cli = climaDe(a.cl, 12), cseq = cli ? (D.ultima && D.ultima.clima === cli.c ? (D.ultima.climaSeq || 1) + 1 : 1) : 0;
      D.ultima = { inicio: a.inicio, fim: t || a.ult, min: min, jogoSeq: jseq, msgs: a.msgs, pessoas: a.np, novos: a.novos, bits: a.bits, subs: a.subs, raids: a.raids, jogo: a.jogo, top: top, palavra: palavraDoDia,
                   raidQuem: a.maiorRaid ? a.maiorRaid.quem : "", raidN: a.maiorRaid ? a.maiorRaid.n : 0, recs: a.recs, cuidados: a.cuidados,
                   clima: cli ? cli.c : "", climaP: cli ? cli.p : 0, climaSeq: cseq };
      D.atual = null; dirty = true; save();
      return D.ultima;
    }

    /* recorde do canal: devolve { antes } se bateu (só vale a partir da 3ª live, para o "recorde" significar alguma coisa) */
    function recorde(qual, v, d) {
      var r = D.rec[qual];
      if (r && v <= r.v) return null;
      var antes = r ? r.v : 0, vale = D.n >= 3 && antes > 0;
      D.rec[qual] = { v: v, dia: diaDe(now()), live: D.n }; for (var k in d) D.rec[qual][k] = d[k];
      dirty = true;
      return vale ? { antes: antes } : null;
    }

    /* ---------- o que acontece na live ---------- */
    /* e: evento do palco (chat, cheer, sub, raid_in, category, aviso online/offline, cuidar, susto...).
       x: { id, nick, novo (1ª vez no canal), seguro, viewers }
       Devolve as "notícias": coisas que acabaram de acontecer e merecem uma fala. */
    function evento(e, x) {
      var t = now(), out = [], a = D.atual;
      x = x || {};
      if (e.type === "stream" && e.phase === "offline") {         // fim de live (conexão oficial): fecha e conta como foi
        if (!a) return out;
        var fim = { tipo: "fim", auto: true }, rs = resumoAtual(); for (var kf in rs) fim[kf] = rs[kf];
        fechar(t); out.push(fim); return out;
      }
      var conta = e.type === "chat" || e.type === "cheer" || e.type === "sub" || e.type === "raid_in" || e.type === "follow" || (e.type === "stream" && e.phase === "online");
      if (!conta && !a) { if (e.type === "category" && e.name) { D.jogoPend = String(e.name).trim(); dirty = true; } return out; }     // jogo definido antes de a live começar
      if (a && t - a.ult > GAP) { fechar(a.ult); a = null; }
      if (!a) { out.push(comecar(t)); a = D.atual; }
      a.ult = t;
      if (x.viewers > a.pico) { a.pico = x.viewers; }

      if (e.type === "chat") {
        a.msgs++;
        if (x.id) {
          var p = a.p[x.id];
          if (!p) { p = a.p[x.id] = { n: 0, nick: x.nick || "" }; a.np++; if (x.novo) a.novos++; if (!a.primeiro && x.seguro && (e.rank || 0) < 4) a.primeiro = x.nick; }
          p.n++;
        }
        if (x.clima) { a.cl = a.cl || {}; a.cl[x.clima] = (a.cl[x.clima] || 0) + 1; }
        if ((e.rank || 0) >= 4 && !a.chefeFalou) { a.chefeFalou = true; D.chefe++; out.push({ tipo: "chefe", quem: x.nick }); }
        if (String(e.text || "").charAt(0) !== "!" && x.id) palavras(e.text).forEach(function (w) {
          var en = a.w[w];
          if (!en) { if (Object.keys(a.w).length >= 500 || !limpo(w)) return; en = a.w[w] = { n: 0, u: {} }; }
          en.n++; en.u[x.id] = 1;
        });
        var rm = recordeAoVivo("msgs", a.msgs, 50); if (rm) out.push(rm);
        var rp = recordeAoVivo("pessoas", a.np, 10); if (rp) out.push(rp);
      } else if (e.type === "cheer") {
        a.bits += e.bits | 0;
        var rc = recorde("cheer", e.bits | 0, { quem: x.nick || "" });
        if (rc) { a.recs++; lembrar("cheer", { quem: x.nick, n: e.bits | 0 }); out.push({ tipo: "recorde", qual: "cheer", n: e.bits | 0, antes: rc.antes, quem: x.nick }); }
        var rb = recordeAoVivo("bits", a.bits, 100); if (rb) out.push(rb);
      } else if (e.type === "sub") {
        var q = e.kind === "giftbomb" ? (e.count | 0) || 1 : 1;
        a.subs += q;
        if (e.kind === "giftbomb" && q >= 5) { var rbo = recorde("bomba", q, { quem: x.nick || "" }); lembrar("bomba", { quem: x.nick, n: q }); if (rbo) { a.recs++; out.push({ tipo: "recorde", qual: "bomba", n: q, antes: rbo.antes, quem: x.nick }); } }
      } else if (e.type === "raid_in") {
        a.raids++;
        var n = e.viewers | 0, antes = null;
        for (var i = D.mem.length - 1; i >= 0; i--) if (D.mem[i].tipo === "raid" && D.mem[i].quem === x.nick && D.mem[i].live !== D.n) { antes = D.mem[i]; break; }
        if (!a.maiorRaid || n > a.maiorRaid.n) a.maiorRaid = { quem: x.nick, n: n };
        var rr = recorde("raid", n, { quem: x.nick || "" });
        lembrar("raid", { quem: x.nick, n: n });
        if (rr) a.recs++;
        out.push({ tipo: "raid", quem: x.nick, n: n, jaVeio: !!antes, antesN: antes ? antes.n : 0, maior: !!rr, vezes: D.mem.filter(function (m) { return m.tipo === "raid" && m.quem === x.nick; }).length });
      } else if (e.type === "category") {
        var nome = String(e.name || "").trim();
        if (nome && nome !== a.jogo) {
          var jaTinha = !!a.jogo; a.jogo = nome; if (jaTinha) a.trocas++;
          var jg = D.jogos[nome];
          out.push({ tipo: "jogo", jogo: nome, jogoNovo: !jg, jogoLives: (jg ? jg.lives : 0) + 1, trocas: a.trocas, jogoSeq: seqJogo(nome) });
        }
      } else if (e.type === "cuidar" && e.ok) { a.cuidados += e.n || 1; if (e.empanturrou) lembrar("empanturrou", { quem: (e.users || [])[0] }); }
      else if (e.type === "susto") a.sustos++;
      else if (e.type === "renascer") lembrar("renasceu", { quem: e.user || "" });
      else if (e.type === "evolve") lembrar("evoluiu", { forma: e.to || "" });
      dirty = true;
      return out;
    }
    function resumoAtual() {
      var a = D.atual; if (!a) return {};
      var min = Math.max(1, Math.round((now() - a.inicio) / MIN)), top = "", tn = 0;
      for (var id in a.p) if (a.p[id].n > tn) { tn = a.p[id].n; top = a.p[id].nick; }
      var r = { liveN: D.n, min: min, horas: horas(min), msgs: a.msgs, pessoas: a.np, novos: a.novos, bits: a.bits, subs: a.subs, raids: a.raids, recs: a.recs };
      if (top && tn >= 5) r.top = top;
      var ph = palavraDeHoje(); if (ph) r.palavra = ph;
      var cl = climaDe(a.cl, 12); if (cl) { r.clima = cl.c; r.climaP = cl.p; }
      return r;
    }
    function seqJogo(nome) { return D.ultima && D.ultima.jogo === nome ? ((D.ultima.jogoSeq || 1) + 1) : 1; }
    /* recorde de contador (mensagens, pessoas, bits numa live): avisa uma vez, no instante em que passa o recorde de outra live.
       minimo = o recorde antigo precisa ser pelo menos isso (bater "12 mensagens" não é notícia) */
    function recordeAoVivo(qual, v, minimo) {
      var a = D.atual, r = D.rec[qual];
      if (!r) { D.rec[qual] = { v: v, live: D.n, dia: diaDe(now()) }; return null; }
      if (v <= r.v) return null;
      if (r.parcial) { D.rec[qual] = { v: v, live: D.n, dia: diaDe(now()) }; return null; }      // o recorde antigo era de uma live vista pela metade: troca sem anunciar
      var passouAgora = r.live !== D.n, antes = passouAgora ? r.v : r.antes;
      D.rec[qual] = { v: v, live: D.n, dia: diaDe(now()), antes: antes };
      if (!passouAgora || D.n < 3 || !(antes >= minimo)) return null;
      a.recs++;
      return { tipo: "recorde", qual: qual, n: v, antes: antes };
    }

    /* HISTÓRICO RECENTE: mensagens escritas antes de a fonte do OBS abrir (core/ativos.js, buscarRecentes).
       Só entram se a conversa ainda está viva (última mensagem há menos de 30 min) e só o trecho contínuo
       (sem buraco de 30 min). Se já existe uma live em andamento (a fonte recarregou), não conta de novo.
       lista: [{ id, nick, text, ts, seguro, novo }] em ordem. Devolve as notícias (a abertura, se abriu). */
    function absorver(lista) {
      var t = now(), FURO = 30 * MIN, out = [];
      if (D.atual || !lista || !lista.length) return out;
      var ult = lista[lista.length - 1].ts;
      if (t - ult > FURO || ult > t + MIN) return out;
      var i = lista.length - 1;
      while (i > 0 && lista[i].ts - lista[i - 1].ts <= FURO && t - lista[i - 1].ts <= GAP) i--;
      var trecho = lista.slice(i);
      out.push(comecar(trecho[0].ts));
      var a = D.atual;
      trecho.forEach(function (m) {
        a.msgs++; a.ult = m.ts;
        if (m.clima) { a.cl = a.cl || {}; a.cl[m.clima] = (a.cl[m.clima] || 0) + 1; }
        if (!m.id) return;
        var p = a.p[m.id];
        if (!p) { p = a.p[m.id] = { n: 0, nick: m.nick || "" }; a.np++; if (m.novo) a.novos++; if (!a.primeiro && m.seguro) a.primeiro = m.nick; }
        p.n++;
        if (String(m.text || "").charAt(0) !== "!") palavras(m.text).forEach(function (w) {
          var en = a.w[w];
          if (!en) { if (Object.keys(a.w).length >= 500 || !limpo(w)) return; en = a.w[w] = { n: 0, u: {} }; }
          en.n++; en.u[m.id] = 1;
        });
      });
      if (D.rec.msgs && D.rec.msgs.live === D.n) D.rec.msgs.v = Math.max(D.rec.msgs.v, a.msgs);
      dirty = true;
      return out;
    }
    /* LIVES PASSADAS: o chat de dias anteriores, lido dos arquivos públicos (core/ativos.js, buscarHistorico).
       Passa cada live antiga pelo diário como se ele estivesse lá (com a hora de cada mensagem), para o mascote
       já chegar conhecendo o canal: quantas lives, recordes, raids, bordão, frequentadores. Não guarda mensagem.
       Só entram lives mais novas que a última que o diário já conhece e que já acabaram.
       evts: eventos em ordem, cada um com .ts; info(e) devolve { id, nick, seguro, novo } (ou null para robô).
       Devolve { lives } (quantas entraram). */
    function importar(evts, info, porDia) {
      var corte = D.ultima ? D.ultima.fim : 0, cur = D.atual, curN = D.n, n = 0;
      var teto = cur ? cur.inicio - MIN : nowReal() - 30 * MIN;
      var lista = (evts || []).filter(function (e) { return e.ts > corte && e.ts < teto; });
      if (!lista.length) return { lives: 0 };
      if (cur) { D.atual = null; D.n = curN - 1; }          // tira a live de agora do caminho; volta no fim, renumerada
      var blocos = [], b = [];
      lista.forEach(function (e, i) { if (i && e.ts - lista[i - 1].ts > GAP) { blocos.push(b); b = []; } b.push(e); });
      blocos.push(b);
      if (!cur && nowReal() - lista[lista.length - 1].ts < GAP) blocos.pop();      // o último bloco ainda pode ser a live de agora: fica para o absorver()
      blocos.forEach(function (bl) {
        if (bl.filter(function (e) { return e.type === "chat"; }).length < 8) return;         // meia dúzia de mensagens soltas não é live
        bl.forEach(function (e) { relogio = e.ts; var x = info ? info(e) : {}; if (x) evento(e, x); });
        relogio = bl[bl.length - 1].ts; fechar(relogio); n++;
        // dia cortado no limite (canal grande: só veio o fim da live): as contagens dessa live são parciais,
        // então não servem de "recorde a bater" nem de "a última teve X mensagens"
        if (porDia && bl.filter(function (e) { return e.type === "chat"; }).length >= porDia * 0.95) {
          ["msgs", "pessoas", "bits"].forEach(function (q) { if (D.rec[q] && D.rec[q].live === D.n) D.rec[q].parcial = true; });
          if (D.ultima) D.ultima.parcial = true;
        }
      });
      relogio = null;
      if (cur) {
        var sq = sequencia(cur.inicio);
        D.n++; D.seguidas = sq.seguidas; cur.diasSem = sq.sem; D.atual = cur;
        for (var q in D.rec) if (D.rec[q].live === curN && D.n !== curN) D.rec[q].live = D.n;
      }
      if (n) { D.importadas = (D.importadas || 0) + n; dirty = true; save(); }
      return { lives: n };
    }

    /* quem pediu para não ser citado (!naocitar): vale para o "quem disse isso?" e para as lembranças com nome */
    function naoCitar(id, set) {
      D.naoCitar = D.naoCitar || {};
      if (set === true) { D.naoCitar[id] = 1; dirty = true; } else if (set === false) { delete D.naoCitar[id]; dirty = true; }
      return !!D.naoCitar[id];
    }

    /* relógio (o palco chama de vez em quando): marcos de tempo. Devolve notícias. */
    function tick() {
      var a = D.atual, out = [], t = now();
      if (!a) return out;
      if (t - a.ult > GAP) { fechar(a.ult); return out; }
      var min = Math.floor((t - a.inicio) / MIN);
      [60, 120, 180, 240, 360].forEach(function (m) {
        if (min >= m && !a.marcos[m] && t - a.ult < 5 * MIN) { a.marcos[m] = 1; dirty = true; out.push({ tipo: "marco", marco: m }); }
      });
      var rd = D.rec.dur;
      if (rd && D.n >= 3 && min > rd.v && !a.marcos.recDur && rd.v >= 30 && t - a.ult < 5 * MIN) { a.marcos.recDur = 1; a.recs++; out.push({ tipo: "recorde", qual: "dur", n: min, antes: rd.v }); }
      return out;
    }

    /* ---------- fatos para as regras ---------- */
    function costume() {                                  // horário em que a live costuma começar (mediana), se já houve 4 ou mais
      if (D.horas.length < 4) return null;
      var s = D.horas.slice().sort(function (x, y) { return x - y; });
      return s[Math.floor(s.length / 2)];
    }
    function bordoes(k) {
      return Object.keys(D.voc).filter(function (w) { return D.voc[w].l >= 2; })
        .sort(function (x, y) { return (D.voc[y].l - D.voc[x].l) || (D.voc[y].n - D.voc[x].n); }).slice(0, k || 3);
    }
    function palavraDeHoje() {
      var a = D.atual, best = "", sc = 0; if (!a) return "";
      for (var w in a.w) { var nu = Object.keys(a.w[w].u).length, s = a.w[w].n * nu; if (a.w[w].n >= 4 && nu >= 3 && s > sc) { sc = s; best = w; } }
      return best;
    }
    function fatos() {
      var a = D.atual, u = D.ultima, t = now(), f = { liveN: D.n, seguidas: D.seguidas, chefeLives: D.chefe };
      var bd = bordoes(1)[0]; if (bd) { f.bordao = bd; f.bordaoN = D.voc[bd].n; f.bordaoLives = D.voc[bd].l; }
      if (u) { f.ultMin = u.min; f.ultHoras = horas(u.min); if (!u.parcial) f.ultMsgs = u.msgs; f.ultNovos = u.novos; f.ultJogo = u.jogo || ""; f.ultTop = u.top || ""; f.ultPalavra = u.palavra || "";
               if (u.raidQuem) { f.ultRaidQuem = u.raidQuem; f.ultRaidN = u.raidN; } f.ultRecs = u.recs || 0; f.ultCuidados = u.cuidados || 0;
               if (u.clima) { f.ultClima = u.clima; f.ultClimaP = u.climaP; f.ultClimaSeq = u.climaSeq || 1; } }
      if (D.prim.nick) { f.primNick = D.prim.nick; f.primSeq = D.prim.n; }
      if (D.rec.raid) { f.recRaid = D.rec.raid.v; f.recRaidQuem = D.rec.raid.quem || ""; }
      if (D.rec.msgs) f.recMsgs = D.rec.msgs.v;
      if (a) {
        var min = Math.floor((t - a.inicio) / MIN), c = costume();
        f.min = min; f.horas = horas(min); f.msgs = a.msgs; f.pessoas = a.np; f.novos = a.novos; f.bits = a.bits; f.subs = a.subs; f.raids = a.raids; f.recs = a.recs; f.cuidados = a.cuidados;
        f.hora = Math.floor(a.hora); f.madrugada = a.hora < 5; f.manha = a.hora >= 5 && a.hora < 12;
        if (a.diasSem != null) f.dias = a.diasSem;
        if (c != null) { var dif = Math.round((a.hora - c) * 60); if (dif > 720) dif -= 1440; if (dif < -720) dif += 1440; if (dif >= 0) f.atraso = dif; else f.adiantou = -dif; }
        if (a.jogo) { f.jogo = a.jogo; var jg = D.jogos[a.jogo]; f.jogoLives = (jg ? jg.lives : 0) + 1; f.jogoNovo = !jg; f.trocas = a.trocas; }
        if (a.primeiro) f.primeiro = a.primeiro;
        var ph = palavraDeHoje(); if (ph) f.palavra = ph;
        var top = "", tn = 0; for (var id in a.p) if (a.p[id].n > tn) { tn = a.p[id].n; top = a.p[id].nick; }
        if (top && tn >= 5) { f.top = top; f.topN = tn; }
        var cl = climaDe(a.cl, 15);
        if (cl) { f.clima = cl.c; f.climaP = cl.p; if (u && u.clima === cl.c) f.climaIgual = true; else if (u && u.clima) f.climaMudou = true; }
      }
      return f;
    }

    /* ---------- escolher a fala: a regra mais específica ganha ---------- */
    function serve(cond, v) {
      if (cond === true) return !!v;
      if (cond === false) return !v;
      if (Array.isArray(cond)) return typeof v === "number" && (cond[0] == null || v >= cond[0]) && (cond[1] == null || v <= cond[1]);
      return v === cond;
    }
    /* regras: [{ id, quando, se: {fato: condição}, fala, gesto, umaVez, espera (lives até poder repetir; padrão 4) }]
       Devolve a regra escolhida (e marca como usada) ou null. */
    function escolher(regras, quando, f, rng, chave) {
      rng = rng || Math.random;
      var best = [], top = -1, suf = chave ? ":" + chave : "";      // chave: a fala foi "gasta" só para aquela pessoa
      regras.forEach(function (r) {
        if (r.quando !== quando) return;
        var u = D.usadas[r.id + suf];
        if (r.porLive && D.atual && (D.atual.rg || {})[r.id] >= r.porLive) return;       // essa fala já saiu o bastante nesta live (para outras pessoas)
        if (u != null && (r.umaVez || D.n - u < (r.espera != null ? r.espera : 4))) return;
        var n = 0, okk = true;
        for (var k in (r.se || {})) { if (!serve(r.se[k], f[k])) { okk = false; break; } n += k === "acido" ? 0.5 : 1; }     // "acido" é tom, não fato: ganha da versão gentil, perde de quem sabe um fato a mais
        if (!okk) return;
        var sc = n + (r.peso || 0);
        if (sc > top) { top = sc; best = [r]; } else if (sc === top) best.push(r);
      });
      if (!best.length) return null;
      var r = best[Math.floor(rng() * best.length)];
      D.usadas[r.id + suf] = D.n; dirty = true;
      if (D.atual) { D.atual.rg = D.atual.rg || {}; D.atual.rg[r.id] = (D.atual.rg[r.id] || 0) + 1; }
      return r;
    }

    var timer = setInterval(function () { if (dirty) save(); }, 20000);
    if (timer && timer.unref) timer.unref();

    return {
      evento: evento, tick: tick, fatos: fatos, escolher: escolher, absorver: absorver, naoCitar: naoCitar, importar: importar,
      /* retrato do canal: médias das lives e quem mais aparece (para o !canal) */
      perfil: function () {
        var G = D.gente || {}, ate = D.atual ? D.n - 1 : D.n, fre = [];
        for (var id in G) { var c = 0; G[id].l.forEach(function (ln) { if (ln > ate - 6 && ln <= ate) c++; }); if (c >= 3) fre.push({ id: id, nick: G[id].k, lives: c }); }
        fre.sort(function (a, b) { return b.lives - a.lives; });
        return { lives: D.n, importadas: D.importadas || 0, frequentadores: fre, bordoes: bordoes(3), recMsgs: D.rec.msgs ? D.rec.msgs.v : 0, ultMsgs: D.ultima ? D.ultima.msgs : 0, ultPessoas: D.ultima ? D.ultima.pessoas : 0 };
      }, fechar: function () { return fechar(now()); }, save: save, lembrar: lembrar,
      bordoes: bordoes, horas: horas,
      aoVivo: function () { return !!D.atual; },
      /* o clima do chat nesta live até agora: { c, p, n } ou null (pouca amostra, ou nada na frente) */
      clima: function (minimo) { return D.atual ? climaDe(D.atual.cl, minimo == null ? 15 : minimo) : null; },
      resumo: function () {                                // a live de agora (ou a última, se já acabou)
        var f = fatos(), a = D.atual, u = D.ultima;
        if (a) return { aoVivo: true, liveN: D.n, horas: f.horas, min: f.min, msgs: a.msgs, pessoas: a.np, novos: a.novos, bits: a.bits, subs: a.subs, raids: a.raids, top: f.top || "", palavra: f.palavra || "", recs: a.recs, clima: f.clima || "", climaP: f.climaP || 0 };
        if (u) return { aoVivo: false, liveN: D.n, horas: horas(u.min), min: u.min, msgs: u.msgs, pessoas: u.pessoas, novos: u.novos, bits: u.bits, subs: u.subs, raids: u.raids, top: u.top, palavra: u.palavra, recs: u.recs, clima: u.clima || "", climaP: u.climaP || 0 };
        return null;
      },
      recordes: function () { return JSON.parse(JSON.stringify(D.rec)); },
      /* uma lembrança para citar (de outra live). filtro opcional: função(m) */
      lembranca: function (rng, filtro) {
        var c = D.mem.filter(function (m) { return m.live !== D.n && (!filtro || filtro(m)); });
        return c.length ? c[Math.floor((rng || Math.random)() * c.length)] : null;
      },
      /* o que eu sei dessa pessoa? { salvou (me renasceu), raids, maiorRaid, primSeq } */
      sobre: function (nick) {
        var r = { salvou: false, raids: 0, maiorRaid: 0, primSeq: D.prim.nick === nick ? D.prim.n : 0, cheer: 0, lives: 0, de: 0, faltas: 0 };
        // frequência: em quantas das últimas 6 lives (sem contar a de agora) ela falou, e quantas faltou em seguida
        var ate = D.atual ? D.n - 1 : D.n, G = D.gente || {}, low = String(nick || "").toLowerCase(), g = null;
        for (var gi in G) if (gi === low || String(G[gi].k).toLowerCase() === low) { g = G[gi]; break; }
        r.de = Math.min(6, ate);
        if (g && ate > 0) {
          g.l.forEach(function (ln) { if (ln <= ate && ln > ate - 6) r.lives++; });
          var ultL = 0; g.l.forEach(function (ln) { if (ln <= ate) ultL = Math.max(ultL, ln); });
          r.faltas = ultL ? ate - ultL : 0; r.total = g.l.length;
        }
        D.mem.forEach(function (m) {
          if (m.quem !== nick) return;
          if (m.tipo === "renasceu") r.salvou = true;
          if (m.tipo === "raid") { r.raids++; r.maiorRaid = Math.max(r.maiorRaid, m.n || 0); }
          if (m.tipo === "cheer") r.cheer = Math.max(r.cheer, m.n || 0);
        });
        return r;
      },
      quando: function (ms) {                              // "hoje", "ontem", "há 5 dias", "há 3 semanas"
        var d = Math.floor((meiaNoite(now()) - meiaNoite(ms)) / DIA);
        return d <= 0 ? "hoje" : d === 1 ? "ontem" : d < 14 ? "há " + d + " dias" : d < 60 ? "há " + Math.round(d / 7) + " semanas" : "há " + Math.round(d / 30) + " meses";
      },
      reset: function () { D = blank(); save(); },
      _d: function () { return D; }
    };
  };
  M.diarioPalavras = palavras;
  if (typeof module !== "undefined" && module.exports) module.exports = { createDiario: M.createDiario, palavras: palavras };
})(typeof window !== "undefined" ? window : globalThis);
