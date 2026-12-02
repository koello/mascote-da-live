/* ==================================================================
   core/twitch-map.js — TRADUZ EVENTOS OFICIAIS PARA O MOTOR
   Entrada: (tipo do EventSub, objeto "event" que a Twitch mandou, contexto)
   Saída: lista de eventos normalizados (os mesmos que o chat anônimo gera,
   mais os novos). Função pura: dá para testar sem rede.

   Novos eventos do motor:
     { type:"follow", user }
     { type:"redeem", user, title, cost, input, action? }   action = recompensa do mascote
     { type:"powerup", user, bits, kind:"celebration"|"gigantify_an_emote"|"message_effect"|"custom", title? }
     { type:"raid_out", target, viewers }
     { type:"adbreak", seconds, automatic }
     { type:"stream", phase:"online"|"offline" }
     { type:"category", name, title, labels }
     { type:"ban", user, permanent }   { type:"clear" }
     { type:"aviso", kind, top?, low?, cd?, dedup?, signal?, ...dados }   placa genérica
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  function name(o, prefix) {
    prefix = prefix || "user";
    return (o && (o[prefix + "_name"] || o[prefix + "_login"])) || "alguém";
  }
  function rankFromBadges(badges) {
    var r = 0;
    (badges || []).forEach(function (b) {
      var id = b.set_id;
      if (id === "broadcaster") r = Math.max(r, 4);
      else if (id === "moderator" || id === "lead_moderator") r = Math.max(r, 3);
      else if (id === "vip") r = Math.max(r, 2);
      else if (id === "subscriber" || id === "founder") r = Math.max(r, 1);
    });
    return r;
  }
  function money(a) {
    if (!a) return "";
    var v = a.value / Math.pow(10, a.decimal_places != null ? a.decimal_places : (a.decimal_place || 0));
    var cur = a.currency || "";
    var sym = { BRL: "R$ ", USD: "US$ ", EUR: "€ " }[cur] || (cur ? cur + " " : "");
    return sym + v.toFixed(v % 1 ? 2 : 0).replace(".", ",");
  }
  function tierName(t) { return t === "3000" ? " (nível 3)" : t === "2000" ? " (nível 2)" : ""; }

  M.eventSubToEvents = function (type, ev, ctx) {
    ctx = ctx || {};
    ev = ev || {};
    var bid = ctx.broadcasterId;
    switch (type) {

      /* ---------- chat ---------- */
      case "channel.chat.message":
        if (ev.source_broadcaster_user_id && ev.source_broadcaster_user_id !== bid) return [];   // chat compartilhado: veio de outro canal
        if (ev.cheer && ev.cheer.bits) return [];                 // bits chegam por channel.bits.use (sem contar duas vezes)
        return [{ type: "chat", user: name(ev, "chatter"), text: (ev.message && ev.message.text) || "",
                  rank: rankFromBadges(ev.badges), firstMsg: ev.message_type === "user_intro", oficial: true }];

      case "channel.chat.notification":
        if (/^shared_chat_/.test(ev.notice_type || "")) return [];
        var who = ev.chatter_is_anonymous ? "Anônimo" : name(ev, "chatter");
        switch (ev.notice_type) {
          case "sub": return [{ type: "sub", user: who, kind: "sub", tier: ev.sub && ev.sub.sub_tier }];
          case "resub": return [{ type: "sub", user: who, kind: "resub", months: ev.resub && ev.resub.cumulative_months }];
          case "sub_gift":
            if (ev.sub_gift && ev.sub_gift.community_gift_id) return [];   // parte de uma bomba: a bomba já conta
            return [{ type: "sub", user: who, kind: "gift", count: 1 }];
          case "community_sub_gift":
            return [{ type: "sub", user: who, kind: "giftbomb", count: (ev.community_sub_gift && ev.community_sub_gift.total) || 1 }];
          case "gift_paid_upgrade": case "prime_paid_upgrade": case "pay_it_forward":
            return [{ type: "sub", user: who, kind: "sub" }];
          case "bits_badge_tier":
            return [{ type: "aviso", kind: "bitsBadge", user: who, tier: ev.bits_badge_tier && ev.bits_badge_tier.tier, cd: "bitsBadge" }];
          case "watch_streak":
            return [{ type: "aviso", kind: "watchStreak", user: who, count: ev.watch_streak && ev.watch_streak.streak_count, low: true, cd: "watchStreak" }];
          default: return [];   // raid e caridade chegam pelos eventos próprios; anúncio não precisa reação
        }

      case "channel.chat.clear":
        return [{ type: "clear" }];

      /* ---------- bits e Power-ups ---------- */
      case "channel.bits.use":
        var bu = ev.is_anonymous ? "Anônimo" : name(ev);
        if (ev.type === "cheer") return [{ type: "cheer", user: bu, bits: ev.bits | 0, text: (ev.message && ev.message.text) || "" }];
        if (ev.type === "power_up") return [{ type: "powerup", user: bu, bits: ev.bits | 0, kind: (ev.power_up && ev.power_up.type) || "message_effect" }];
        if (ev.type === "custom_power_up") return [{ type: "powerup", user: bu, bits: ev.bits | 0, kind: "custom", title: (ev.custom_power_up && ev.custom_power_up.title) || "Power-up" }];
        return [{ type: "cheer", user: bu, bits: ev.bits | 0 }];

      /* ---------- comunidade ---------- */
      case "channel.follow":
        return [{ type: "follow", user: name(ev) }];

      case "channel.raid":
        if (ev.from_broadcaster_user_id && ev.from_broadcaster_user_id === bid)
          return [{ type: "raid_out", target: name(ev, "to_broadcaster_user"), viewers: ev.viewers | 0 }];
        return [{ type: "raid_in", user: name(ev, "from_broadcaster_user"), viewers: ev.viewers | 0 }];

      case "channel.channel_points_custom_reward_redemption.add":
        var rw = ev.reward || {};
        return [{ type: "redeem", user: name(ev), title: rw.title || "recompensa", cost: rw.cost | 0, input: ev.user_input || "",
                  action: (ctx.rewardActions || {})[rw.id] || (ctx.rewardTitles || {})[String(rw.title || "").toLowerCase()] || null }];

      case "channel.vip.add":
        return [{ type: "aviso", kind: "vip", user: name(ev) }];
      case "channel.moderator.add":
        return [{ type: "aviso", kind: "mod", user: name(ev) }];

      case "channel.ban":
        return [{ type: "ban", user: name(ev), permanent: !!ev.is_permanent }];

      /* ---------- momentos da live ---------- */
      case "channel.hype_train.begin":
        return [{ type: "aviso", kind: "hypeBegin", level: ev.level || 1, golden: ev.type === "golden_kappa", shared: !!ev.is_shared_train,
                  progress: ev.progress | 0, goal: ev.goal | 0, top: true, dedup: "hype:" + ev.id + ":begin", signal: "hype", hypeLevel: ev.level || 1 }];
      case "channel.hype_train.progress":
        return [{ type: "aviso", kind: "hypeLevel", level: ev.level || 1, golden: ev.type === "golden_kappa", progress: ev.progress | 0, goal: ev.goal | 0,
                  dedup: "hype:" + ev.id + ":lvl" + (ev.level || 1), hypeLevel: ev.level || 1 }];
      case "channel.hype_train.end":
        return [{ type: "aviso", kind: "hypeEnd", level: ev.level || 1, top: true, dedup: "hype:" + ev.id + ":end", signal: "hype" }];

      case "channel.poll.begin":
        return [{ type: "aviso", kind: "pollBegin", title: ev.title || "", dedup: "poll:" + ev.id + ":b" }];
      case "channel.poll.end":
        if (ev.status === "archived") return [];
        var ch = (ev.choices || []).slice(), tot = 0;
        ch.forEach(function (c) { tot += (c.votes | 0); });
        ch.sort(function (a, b) { return (b.votes | 0) - (a.votes | 0); });
        var win = ch[0];
        return [{ type: "aviso", kind: "pollEnd", title: ev.title || "", winner: win ? win.title : "",
                  pct: win && tot ? Math.round(100 * (win.votes | 0) / tot) : 0, total: tot, dedup: "poll:" + ev.id + ":e" }];

      case "channel.prediction.begin":
        return [{ type: "aviso", kind: "predBegin", title: ev.title || "", dedup: "pred:" + ev.id + ":b" }];
      case "channel.prediction.lock":
        return [{ type: "aviso", kind: "predLock", title: ev.title || "", low: true, dedup: "pred:" + ev.id + ":l" }];
      case "channel.prediction.end":
        if (ev.status !== "resolved") return [{ type: "aviso", kind: "predCancel", title: ev.title || "", low: true, dedup: "pred:" + ev.id + ":e" }];
        var wo = (ev.outcomes || []).filter(function (x) { return x.id === ev.winning_outcome_id; })[0] || {};
        return [{ type: "aviso", kind: "predEnd", title: ev.title || "", winner: wo.title || "", users: wo.users | 0, dedup: "pred:" + ev.id + ":e" }];

      case "channel.ad_break.begin":
        return [{ type: "adbreak", seconds: ev.duration_seconds | 0, automatic: !!ev.is_automatic }];

      case "channel.goal.begin":
        return [{ type: "aviso", kind: "goalBegin", goalId: ev.id, goalType: ev.type, description: ev.description || "", current: ev.current_amount | 0, target: ev.target_amount | 0, dedup: "goal:" + ev.id + ":b" }];
      case "channel.goal.progress":                         // só para ele saber quanto falta (não vira placa)
        return [{ type: "aviso", kind: "goalProgress", goalId: ev.id, goalType: ev.type, description: ev.description || "", current: ev.current_amount | 0, target: ev.target_amount | 0, mudo: true }];
      case "channel.goal.end":
        if (!ev.is_achieved) return [{ type: "aviso", kind: "goalEnd", goalId: ev.id, mudo: true }];
        return [{ type: "aviso", kind: "goalDone", goalType: ev.type, description: ev.description || "", target: ev.target_amount | 0,
                  top: true, dedup: "goal:" + ev.id + ":e", signal: "hype" }];

      case "channel.charity_campaign.donate":
        return [{ type: "aviso", kind: "charity", user: name(ev), amount: money(ev.amount), charity: ev.charity_name || "", top: true }];

      case "stream.online":
        return [{ type: "stream", phase: "online" }];
      case "stream.offline":
        return [{ type: "stream", phase: "offline" }];

      case "channel.update":
        return [{ type: "category", name: ev.category_name || "", title: ev.title || "", labels: ev.content_classification_labels || [] }];

      case "channel.shoutout.create":
        return [{ type: "aviso", kind: "shoutoutOut", channel: name(ev, "to_broadcaster_user"), viewers: ev.viewer_count | 0 }];
      case "channel.shoutout.receive":
        return [{ type: "aviso", kind: "shoutoutIn", channel: name(ev, "from_broadcaster_user"), viewers: ev.viewer_count | 0 }];

      case "channel.shared_chat.begin":
        var others = (ev.participants || []).filter(function (p) { return p.broadcaster_user_id !== bid; })
          .map(function (p) { return p.broadcaster_user_name || p.broadcaster_user_login; });
        return [{ type: "aviso", kind: "sharedBegin", channels: others }];
      case "channel.shared_chat.end":
        return [{ type: "aviso", kind: "sharedEnd", low: true }];
    }
    return [];
  };

  M._twitchMapUtil = { rankFromBadges: rankFromBadges, money: money, tierName: tierName };
})(typeof window !== "undefined" ? window : globalThis);
