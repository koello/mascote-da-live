/* ==================================================================
   core/twitch.js — CONEXÃO ANÔNIMA COM O CHAT DA TWITCH
   Só leitura. Sem senha, sem OAuth, sem API: entra no IRC público
   do chat como "justinfanNNNN" e traduz o que chega em eventos
   normalizados para o motor (chat, cheer, sub, raid_in).
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  function unescapeTag(v) {
    return String(v || "").replace(/\\s/g, " ").replace(/\\:/g, ";").replace(/\\\\/g, "\\").replace(/\\r/g, "").replace(/\\n/g, "");
  }

  function parseLine(line) {
    var tags = {};
    if (line.charAt(0) === "@") {
      var sp = line.indexOf(" ");
      line.slice(1, sp).split(";").forEach(function (p) {
        var eq = p.indexOf("=");
        tags[p.slice(0, eq)] = unescapeTag(p.slice(eq + 1));
      });
      line = line.slice(sp + 1);
    }
    var prefix = "";
    if (line.charAt(0) === ":") {
      var sp2 = line.indexOf(" ");
      prefix = line.slice(1, sp2);
      line = line.slice(sp2 + 1);
    }
    var trail = "";
    var ti = line.indexOf(" :");
    if (ti >= 0) { trail = line.slice(ti + 2); line = line.slice(0, ti); }
    var parts = line.split(" ");
    return { tags: tags, prefix: prefix, command: parts[0], params: parts.slice(1), trail: trail };
  }

  function rankOf(tags) {
    var b = tags.badges || "";
    if (/(^|,)broadcaster\//.test(b)) return 4;
    if (tags.mod === "1" || /(^|,)(lead_)?moderator\//.test(b)) return 3;      // lead_moderator: cargo novo de jan/2026
    if (/(^|,)vip\//.test(b)) return 2;
    if (tags.subscriber === "1" || /(^|,)(subscriber|founder)\//.test(b)) return 1;
    return 0;
  }

  function userOf(m) {
    return m.tags["display-name"] || m.tags.login || (m.prefix.split("!")[0]) || "alguém";
  }

  /* Converte uma linha do IRC em evento do motor (ou null) */
  M.ircToEvent = function (raw) {
    var m = parseLine(raw);
    if (m.command === "PRIVMSG") {
      var user = userOf(m);
      if (m.tags.bits) return { type: "cheer", user: user, bits: parseInt(m.tags.bits, 10) || 0, text: m.trail || "" };
      return { type: "chat", user: user, text: m.trail, rank: rankOf(m.tags), firstMsg: m.tags["first-msg"] === "1", ts: parseInt(m.tags["tmi-sent-ts"], 10) || 0 };
    }
    if (m.command === "USERNOTICE") {
      var id = m.tags["msg-id"], u = userOf(m);
      if (id === "sub") return { type: "sub", kind: "sub", user: u };
      if (id === "resub") return { type: "sub", kind: "resub", user: u, months: parseInt(m.tags["msg-param-cumulative-months"], 10) || 0 };
      if (id === "subgift") return { type: "sub", kind: "gift", user: u };
      if (id === "submysterygift") return { type: "sub", kind: "giftbomb", user: u, count: parseInt(m.tags["msg-param-mass-gift-count"], 10) || 1 };
      if (id === "raid") return { type: "raid_in", user: m.tags["msg-param-displayName"] || u, viewers: parseInt(m.tags["msg-param-viewerCount"], 10) || 0 };
    }
    return null;
  };

  /* Conecta e chama onEvent(e) para cada evento; onStatus(texto) para estado. */
  M.connectTwitch = function (channel, onEvent, onStatus) {
    var ws = null, closed = false, retry = 0;
    var status = onStatus || function () {};
    function open() {
      status("conectando");
      ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443");
      ws.onopen = function () {
        retry = 0;
        ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
        ws.send("PASS SCHMOOPIIE");
        ws.send("NICK justinfan" + Math.floor(10000 + Math.random() * 80000));
        ws.send("JOIN #" + channel);
      };
      ws.onmessage = function (ev) {
        String(ev.data).split("\r\n").forEach(function (line) {
          if (!line) return;
          if (line.indexOf("PING") === 0) { ws.send("PONG :tmi.twitch.tv"); return; }
          if (line.indexOf(" JOIN #") >= 0) status("conectado em #" + channel);
          var e = M.ircToEvent(line);
          if (e) onEvent(e);
        });
      };
      ws.onclose = function () {
        if (closed) return;
        retry = Math.min(retry + 1, 6);
        status("reconectando");
        setTimeout(open, 1000 * retry * 2);
      };
      ws.onerror = function () { try { ws.close(); } catch (e) {} };
    }
    open();
    return { close: function () { closed = true; try { ws.close(); } catch (e) {} } };
  };
})(typeof window !== "undefined" ? window : globalThis);
