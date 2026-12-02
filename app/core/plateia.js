/* ==================================================================
   core/plateia.js — MEMÓRIA DA PLATEIA (quem é quem no chat)
   Para cada pessoa ele lembra: quantas mensagens, em quantos dias veio,
   quando foi vista pela última vez e os pontos de AMIZADE com o mascote.
   Isso permite "sumido há 12 dias", "virou parça", !amizade e !top.

   Privacidade: guarda só o apelido público e contadores, no
   armazenamento do navegador do OBS (por canal). Nenhum texto de
   mensagem é guardado e nada sai do computador do streamer.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var DIA = 86400000;

  M.createPlateia = function (opts) {
    opts = opts || {};
    var key = "mascote:plateia:" + (opts.key || "local");
    var storage = opts.storage !== undefined ? opts.storage : (function () { try { return root.localStorage; } catch (e) { return null; } })();
    var max = opts.max || 400;
    var niveis = opts.niveis || [0, 5, 25, 80, 250];          // pontos para: desconhecido, conhecido, da casa, parça, lenda
    var now = opts.now || function () { return Date.now(); };
    var db = {}, extra = {}, dirty = false;

    function load() {
      try {
        var raw = storage && storage.getItem(key);
        if (raw) { var j = JSON.parse(raw); if (j && j.m) extra = j.m; if (j && j.u) return j.u; }
      } catch (e) { /* armazenamento bloqueado ou corrompido: começa do zero */ }
      return {};
    }
    function save() {
      if (!storage) return;
      var ids = Object.keys(db);
      if (ids.length > max) {                                  // esquece quem não aparece há mais tempo
        ids.sort(function (a, b) { return db[b].v - db[a].v; });
        ids.slice(max).forEach(function (id) { delete db[id]; });
      }
      try { storage.setItem(key, JSON.stringify({ v: 1, u: db, m: extra })); dirty = false; } catch (e) { /* cheio */ }
    }
    db = load();

    function id(user) { return String(user || "").toLowerCase(); }
    function dayOf(ms) { var d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
    function levelOf(p) { var l = 0; for (var i = 0; i < niveis.length; i++) if (p >= niveis[i]) l = i; return l; }

    /* registra que a pessoa falou agora; devolve o que mudou */
    function touch(user) {
      var k = id(user); if (!k) return null;
      var t = now(), r = db[k], isNew = !r;
      if (!r) r = db[k] = { n: String(user), m: 0, d: 0, v: 0, p: 0, f: t, k: 0 };
      var away = r.v ? t - r.v : Infinity;
      var newDay = dayOf(t) !== r.k;
      if (newDay) { r.d++; r.k = dayOf(t); }
      r.n = String(user); r.m++; r.v = t;
      dirty = true;
      return { rec: r, isNew: isNew, awayMs: away, daysAway: away === Infinity ? 0 : Math.floor(away / DIA),
               firstToday: newDay, level: levelOf(r.p) };
    }

    /* soma pontos de amizade; devolve {from,to} se subiu de nível */
    function add(user, pts) {
      var k = id(user), r = db[k];
      if (!r || !pts) return null;
      var before = levelOf(r.p);
      r.p = Math.max(0, Math.round((r.p + pts) * 10) / 10);
      dirty = true;
      var after = levelOf(r.p);
      return after > before ? { from: before, to: after } : null;
    }

    function info(user) {
      var r = db[id(user)];
      if (!r) return null;
      var l = levelOf(r.p), next = niveis[l + 1];
      return { name: r.n, pts: Math.floor(r.p), level: l, msgs: r.m, days: r.d,
               next: next == null ? null : l + 1, falta: next == null ? 0 : Math.max(1, Math.ceil(next - r.p)) };
    }

    function top(n) {
      return Object.keys(db).map(function (k) { return db[k]; })
        .filter(function (r) { return r.p > 0; })
        .sort(function (a, b) { return b.p - a.p; }).slice(0, n || 3)
        .map(function (r) { return { name: r.n, pts: Math.floor(r.p), level: levelOf(r.p) }; });
    }

    var timer = setInterval(function () { if (dirty) save(); }, 15000);
    if (timer && timer.unref) timer.unref();

    return {
      touch: touch, add: add, info: info, top: top, save: save,
      flag: function (user, name, set) {                       // marcadores simples (ex.: "já zoei o nome dessa pessoa")
        var r = db[id(user)]; if (!r) return false;
        r.g = r.g || {};
        if (set) { r.g[name] = 1; dirty = true; }
        return !!r.g[name];
      },
      /* só para testes: finge que a pessoa foi vista pela última vez há N ms (e dá pontos, se quiser) */
      backdate: function (user, ms, pts) {
        var k = id(user), t = now();
        if (!db[k]) db[k] = { n: String(user), m: 5, d: 1, v: t, p: 0, f: t - ms, k: 0 };
        db[k].v = t - ms; db[k].k = dayOf(t - ms); if (pts != null) db[k].p = pts;
        dirty = true;
      },
      /* anotações do canal que não são de uma pessoa (ex.: comandos que outro bot já responde) */
      meta: function (k, v) { if (v !== undefined) { extra[k] = v; dirty = true; save(); } return extra[k]; },
      count: function () { return Object.keys(db).length; },
      friends: function () { return Object.keys(db).filter(function (k) { return levelOf(db[k].p) >= 2; }).length; },
      reset: function () { db = {}; extra = {}; save(); },
      levels: niveis
    };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { createPlateia: M.createPlateia };
})(typeof window !== "undefined" ? window : globalThis);
