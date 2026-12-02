/* ==================================================================
   core/convivencia.js — MEMÓRIA E EVOLUÇÃO DO MASCOTE
   Recebe os "sinais" do motor (risada, carinho, hype, bits, subs,
   exaustão, sono...), soma afinidades conforme config.convivencia e
   decide quando e para que forma ele evolui.

   Guarda o progresso no armazenamento do navegador do OBS (localStorage),
   então a convivência continua de uma live para a outra.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  function blank(formas) {
    var af = {};
    (formas || []).forEach(function (f) { af[f] = 0; });
    return { forma: "neutro", total: 0, minutos: 0, afinidade: af, historico: [], versao: 1 };
  }

  M.createConvivencia = function (cfg, opts) {
    opts = opts || {};
    var C = cfg.convivencia || {};
    var formas = C.formas || [];
    var key = "mascote:convivencia:" + (opts.key || "local");
    var storage = opts.storage !== undefined ? opts.storage : (function () {
      try { return root.localStorage; } catch (e) { return null; }
    })();
    var st = null, dirty = false, pending = false;

    function load() {
      try {
        var raw = storage && storage.getItem(key);
        if (raw) {
          var s = JSON.parse(raw);
          var b = blank(formas);
          for (var k in b) if (s[k] == null) s[k] = b[k];
          formas.forEach(function (f) { if (s.afinidade[f] == null) s.afinidade[f] = 0; });
          return s;
        }
      } catch (e) {}
      return null;
    }
    function save() {
      if (opts.forced) return;          // forma forçada pela URL é só para teste
      try { if (storage) storage.setItem(key, JSON.stringify(st)); dirty = false; } catch (e) {}
    }

    st = load() || blank(formas);
    if (opts.forced) st.forma = opts.forced;

    function signal(name, amount) {
      if (C.ativo === false) return;
      amount = amount == null ? 1 : amount;
      if (name === "minuto") { st.minutos += amount; dirty = true; return; }
      if (name === "evoluirAgora") { pending = true; return; }
      var rule = C.pontos && C.pontos[name];
      if (rule == null) return;
      var teto = C.tetoPorEvento || 60;
      if (typeof rule === "number") {
        st.total += Math.min(teto, rule * amount);
      } else {
        for (var f in rule) {
          var v = Math.min(teto, rule[f] * amount);
          st.afinidade[f] = (st.afinidade[f] || 0) + v;
          st.total += v;
        }
      }
      dirty = true;
    }

    function choose() {
      var best = null, bv = -1;
      formas.forEach(function (f) {
        var v = st.afinidade[f] || 0;
        if (v > bv) { bv = v; best = f; }
      });
      if (bv < (C.afinidadeMinima || 15)) return C.formaPadrao || formas[0];
      return best;
    }

    function ready() {
      if (C.ativo === false || st.forma !== "neutro") return false;
      if (pending) return true;
      return st.total >= (C.pontosParaEvoluir || 400) && st.minutos >= (C.minutosMinimos || 45);
    }

    function commit(to) {
      st.historico.push({ de: st.forma, para: to, em: Date.now(), afinidade: JSON.parse(JSON.stringify(st.afinidade)), total: Math.round(st.total) });
      st.forma = to;
      st.total = 0; st.minutos = 0;                         // contadores zeram, como nos V-Pets
      formas.forEach(function (f) { st.afinidade[f] = 0; });
      pending = false;
      save();
    }

    function reset() {
      st = blank(formas);
      pending = false;
      save();
      if (opts.forced) st.forma = opts.forced;   // forma de teste continua valendo
    }

    var timer = setInterval(function () { if (dirty) save(); }, 10000);
    if (timer && timer.unref) timer.unref();

    return {
      signal: signal, ready: ready, choose: choose, commit: commit, reset: reset, save: save,
      state: function () { return st; },
      progress: function () {
        return {
          forma: st.forma,
          total: Math.round(st.total), meta: C.pontosParaEvoluir || 400,
          minutos: st.minutos, minutosMeta: C.minutosMinimos || 45,
          afinidade: st.afinidade, palpite: choose()
        };
      }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
