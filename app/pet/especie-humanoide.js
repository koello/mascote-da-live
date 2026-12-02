/* ==================================================================
   pet/especie-humanoide.js — a família humanoide (raça indefinida)
   Cada personalidade tem CORPO próprio, não só roupa e cor:
   proporção da cabeça, pescoço, ombro, cintura, quadril, barriga,
   postura (inclinação, ombro caído, cabeça afundada), braços e pernas.
   Regra de design: tem que dar para reconhecer cada um só pela silhueta.

   Medidas em pixels do quadro lógico (112x112, chão em y=104).
   body.head: rx/ry = raios, n = quão quadrada (2 = oval, 3 = quadradona),
              taper = >0 bochechuda embaixo, <0 queixo fino
   body.neck: >0 pescoço à mostra, <0 cabeça afundada nos ombros
   body.arms: pose padrão ('down', 'out', 'hip', 'front', 'belly', 'mug'),
              ou [esquerda, direita]
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};

  M.humanoidForms = {
    neutro: {
      nome: "Neutro", cor: "#8fa3c0", descricao: "proporção média, postura reta, sem nada que chame atenção",
      body: { head: { rx: 10, ry: 9.5 }, neck: 1, torsoH: 15, sh: 8, wa: 7, hip: 7.5, legH: 11, legW: 2.2, legGap: 3.4,
              armL: 15, armW: 2.1, arms: "down" },
      outfit: { type: "camiseta", top: "#d9dbe6", bottom: "#4b5170", shorts: true },
      face: { eyes: "normal", mouth: "reta", happyEyes: "feliz", openMouth: "sorriso" }
    },
    carinhoso: {
      nome: "Carinhoso", cor: "#ff5fa2", descricao: "pequeno e redondo, cabeção, braços sempre meio abertos para abraçar",
      body: { head: { rx: 12.5, ry: 11.5, taper: 0.12 }, neck: -2, torsoH: 11, sh: 6.5, wa: 7.5, hip: 8.5, belly: 1.5, shR: 4,
              legH: 5, legW: 2.6, legGap: 3.2, footW: 3.4, armL: 11, armW: 2.4, handR: 2.6, arms: "out", eyeY: 0.14 },
      outfit: { type: "sueter", top: "#fff1dc", bottom: "#c9567f", shorts: true, print: "#ff5fa2" },
      face: { eyes: "grande", mouth: "gato", cheeks: true, happyEyes: "feliz", openMouth: "aberta" },
      hair: { style: "coracao", color: "#ff5fa2" }
    },
    nojento: {
      nome: "Nojento", cor: "#8bc34a", descricao: "corcunda e torto, barriga, braço até o joelho, perna arqueada, pezão",
      body: { head: { rx: 12.5, ry: 9.5, n: 2.2, taper: 0.32 }, neck: -4, headX: -1.5, torsoH: 13, sh: 6.5, wa: 8.5, hip: 9.5,
              belly: 3.5, bellyY: 0.7, shR: 4, asym: 2.5, legH: 7, legW: 2.3, legGap: 4.2, knee: 2.2, footW: 5.2, footH: 2.4,
              footOut: 1.5, armL: 17, armW: 1.7, handR: 3.1, armOut: 2.5, arms: "down", eyeY: -0.1 },
      outfit: { type: "regata", top: "#d6cf9a", bottom: "#6d5a3e", shorts: true, stains: true, shoes: "#4a3b2a" },
      face: { eyes: "grande", eyesR: "miudo", mouth: "lingua", happyEyes: "grande", openMouth: "lingua" },
      extras: { baba: true, moscas: true, verrugas: true, fedor: true }
    },
    baixinho: {
      nome: "Baixinho", cor: "#ff8c3a", descricao: "atarracado, ombro largo, braço grosso, punho grande, cabeça quadrada",
      body: { head: { rx: 9, ry: 8.5, n: 2.8, taper: 0.18 }, neck: -2, torsoH: 12, sh: 11.5, wa: 9.5, hip: 8.5, shR: 4.5,
              legH: 5, legW: 3.2, legGap: 4, footW: 4.4, footH: 2.6, armL: 12, armW: 3.1, handR: 3.4, arms: "down" },
      outfit: { type: "regata", top: "#eeeef2", bottom: "#3e4a6e", shoes: "#2f2a36" },
      face: { eyes: "focado", mouth: "fechada", brows: "bravo", happyEyes: "focado", openMouth: "sorrisao" },
      extras: { faixa: "#e04848" }
    },
    alto: {
      nome: "Alto", cor: "#3aa0ff", descricao: "comprido e magro, pescoço longo, ombro caído, braço e perna compridos",
      body: { head: { rx: 8, ry: 9, taper: -0.18 }, neck: 4, torsoH: 20, sh: 6.5, wa: 5, hip: 5.5, slope: 2.5, shR: 2,
              legH: 22, legW: 1.8, legGap: 2.6, footW: 3.8, footH: 2, armL: 23, armW: 1.6, handR: 2.1, armOut: 0.6,
              arms: "down", headDrop: 1, eyeY: 0.02, eyeGap: 0.44 },
      outfit: { type: "camisa", top: "#5c6788", bottom: "#2f3450", shoes: "#24222e" },
      face: { eyes: "sono", mouth: "reta", happyEyes: "feliz", openMouth: "sorriso" },
      hair: { style: "franja", color: "#1f2b45" },
      extras: { cachecol: "#ffcf3f" }
    },
    zoeiro: {
      nome: "Zoeiro", cor: "#9146ff", descricao: "magrelo e inclinado, mão na cintura, cabeça de lado, tênis grande",
      body: { head: { rx: 10, ry: 9.5, taper: -0.05 }, torsoH: 14, sh: 7, wa: 5.5, hip: 6, legH: 13, legW: 1.9,
              legGap: 3, footW: 4.4, footH: 2.6, armL: 16, armW: 1.8, handR: 2.3, lean: 4, headX: 1.5, neck: 1, arms: ["hip", "down"] },
      outfit: { type: "camiseta", top: "#ffcf3f", print: "#e04848", bottom: "#3a4a7a", shoes: "#e04848" },
      face: { eyes: "malandro", mouth: "malandra", brows: "ergue", happyEyes: "feliz", openMouth: "sorrisao" },
      hair: { style: "espetado", color: "#2b2b38" },
      extras: { bone: "#e04848" }
    },
    gamer: {
      nome: "Gamer", cor: "#5fd4a8", descricao: "corcunda de cadeira: cabeça afundada, ombro redondo, quadril largo, controle na mão",
      body: { head: { rx: 11.5, ry: 10.5, n: 2.4, taper: 0.05 }, neck: -3.5, torsoH: 14, sh: 7, wa: 6.5, hip: 8.5, belly: 1,
              shR: 5, legH: 9, legW: 2.1, legGap: 3.2, footW: 3.6, armL: 13, armW: 1.9, arms: "front" },
      outfit: { type: "moletom", top: "#3a3854", bottom: "#25242f", shoes: "#d9dbe6" },
      face: { eyes: "focado", mouth: "reta", brows: "focado", happyEyes: "focado", openMouth: "sorrisao" },
      hair: { style: "franja", color: "#2f2a44" },
      extras: { headset: true, controle: true }
    },
    magnata: {
      nome: "Magnata", cor: "#4fbf72", descricao: "barril: barriga enorme, perninha curta, cabeça pequena com papada",
      body: { head: { rx: 9, ry: 8.5, n: 2.2, taper: 0.28 }, neck: -2, torsoH: 19, sh: 9, wa: 13.5, hip: 11, belly: 2.5,
              bellyY: 0.55, shR: 5, legH: 6, legW: 2.2, legGap: 4.2, footW: 4, armL: 13, armW: 2.3, handR: 2.5, arms: "belly",
              signHold: "peito" },
      outfit: { type: "terno", top: "#26222f", bottom: "#26222f", shoes: "#141218" },
      face: { eyes: "focado", mouth: "malandra", happyEyes: "focado", openMouth: "malandra" },
      hair: { style: "careca", color: "#5a4636" },
      extras: { monoculo: true, bigode: true, cartola: true, corrente: true }
    },
    ranzinza: {
      nome: "Ranzinza", cor: "#e06a5a", descricao: "curvado de velho: ombro despencado, cabeça baixa, joelho para dentro, chinelão",
      body: { head: { rx: 10, ry: 9.5, n: 2.1, taper: 0.1 }, neck: -3, headDrop: 1, torsoH: 14, sh: 7, wa: 7.5, hip: 8,
              belly: 2, slope: 3, shR: 3, legH: 8, legW: 1.8, legGap: 3, knee: -0.8, footW: 4.6, footH: 2.4, armL: 11.5,
              armW: 1.9, arms: ["down", "mug"] },
      outfit: { type: "roupao", top: "#7d8db8", bottom: "#5d6a93", shoes: "#e9e2f2" },
      face: { eyes: "olheira", mouth: "fechada", brows: "bravo", happyEyes: "olheira", openMouth: "fechada" },
      hair: { style: "baguncado", color: "#3a2a35" },
      extras: { cafe: true, raiva: true }
    }
  };

  M.humanoidOrder = ["neutro", "carinhoso", "nojento", "baixinho", "alto", "zoeiro", "gamer", "magnata", "ranzinza"];

  /* ---------- VISUAIS (o estilo que o streamer escolhe; vale para todas as personalidades) ----------
     A personalidade dá o CORPO, a postura, o rosto e o objeto-assinatura (cartola, headset, caneca...).
     O visual dá a ROUPA, o cabelo ou chapéu, os óculos, o tênis e a atitude (mão no bolso, olhar de lado),
     e deixa a proporção menos "fofa": cabeça um pouco menor, perna um pouco maior, ombro mais largo.
     "classico" não mexe em nada (é o desenho de antes). */
  M.humanoidLooks = {
    classico: { nome: "Clássico", descricao: "o desenho original: camiseta, short e cabeção" },
    street: {
      nome: "Street", descricao: "boné de aba reta, moletom, corrente, calça larga, tênis branco, mão no bolso",
      corpo: { arms: "bolso", lean: 1.2 },
      outfit: { type: "moletom", top: "#3b394a", hoodBaixo: true, cordao: "#f3f1f7", rib: "#4d4b5e", bottom: "#4a5c8c", baggy: true, barra: true,
                shoes: "#f3f1f7", sole: "#e04848", maoDef: true },
      extras: { boneFrente: "#3b394a", aba: "#e04848", logo: "#f3f1f7", corrente: true },
      face: { eyes: "meio", mouth: "malandra", nariz: true }
    },
    skate: {
      nome: "Skatista", descricao: "touca, camisetão, bermuda comprida, meião e tênis de skate",
      corpo: { ombro: -0.6 },
      outfit: { type: "oversized", top: "#f1ead6", print: "#e04848", bottom: "#56664a", shorts: true, shortsLong: true, socks: "#f3f1f7",
                shoes: "#34323f", sole: "#f3f1f7", maoDef: true },
      hair: { style: "franja", color: "#2b2530" },
      extras: { touca: "#e0a030" },
      face: { eyes: "meio", mouth: "malandra", nariz: true }
    },
    rock: {
      nome: "Rock", descricao: "moicano, jaqueta de couro com tachas, calça rasgada, bota",
      corpo: { ombro: 0.4 },
      outfit: { type: "jaqueta", top: "#2e2c3a", inner: "#ece9f2", innerPrint: "#d83a52", studs: true, bottom: "#2b2935", rasgado: true, barra: true,
                shoes: "#23212b", sole: "#3d3a49", maoDef: true },
      hair: { style: "moicano", color: "#ff4f8a" },
      extras: { piercing: true },
      face: { eyes: "serio", mouth: "reta", brows: "bravo", nariz: true }
    },
    neon: {
      nome: "Neon", descricao: "visor de LED no lugar dos olhos, jaqueta preta com filete de luz, cabelo de lado",
      corpo: { arms: "bolso" },
      outfit: { type: "jaqueta", top: "#2a2837", inner: "#3a384b", neon: "#ff3ad0", bottom: "#262431", baggy: true, barra: true,
                shoes: "#2a2837", sole: "#3af0ff", cadarco: "#ff3ad0", maoDef: true },
      hair: { style: "lateral", color: "#ff3ad0" },
      extras: { visor: "#3af0ff" },
      face: { eyes: "normal", mouth: "reta" }
    },
    chefe: {
      nome: "Chefe", descricao: "topete, óculos escuros, jaqueta bomber, palito no canto da boca",
      corpo: { ombro: 0.6, arms: "bolso" },
      outfit: { type: "jaqueta", top: "#62733f", inner: "#f1efe6", rib: "#d8742a", bottom: "#343b5a", barra: true, shoes: "#f3f1f7", sole: "#c9c5d6", maoDef: true },
      hair: { style: "topete", color: "#2b2530" },
      extras: { oculos: "escuro", palito: true },
      face: { eyes: "cool", mouth: "malandra", nariz: true }
    },
    cria: {
      nome: "Cria", descricao: "boné, óculos espelhado, camisa listrada, bermuda, corrente grossa, chinelo com meia",
      corpo: { arms: ["hip", "down"], lean: 1.5 },
      outfit: { type: "camiseta", top: "#f3f1f7", stripes: "#27357e", bottom: "#2b2a37", shorts: true, shortsLong: true, socks: "#f3f1f7", chinelo: "#2b2a37", maoDef: true },
      extras: { boneFrente: "#f3f1f7", aba: "#f3f1f7", logo: "#27357e", oculos: "lupa", corrente: "grossa" },
      face: { eyes: "cool", mouth: "sorrisao", nariz: true }
    },
    sombra: {
      nome: "Sombra", descricao: "capuz levantado, rosto no escuro, só os olhos acesos na cor do mascote",
      corpo: { arms: "bolso" },
      outfit: { type: "moletom", top: "#3a3752", hoodUp: true, cordao: "#cfc8ea", rib: "#4a4766", bottom: "#2b2937", baggy: true, barra: true,
                shoes: "#2b2937", sole: "#cfc8ea", maoDef: true },
      face: { eyes: "focado" }
    }
  };
  M.humanoidLookOrder = ["classico", "street", "skate", "rock", "neon", "chefe", "cria", "sombra"];

  /* veste uma personalidade com um visual. Devolve um spec novo (não mexe no original). */
  var CHAPEU_DA_FORMA = { bone: 1, cartola: 1, faixa: 1, headset: 1 }, CHAPEU_DO_VISUAL = { touca: 1, boneFrente: 1, aba: 1, logo: 1, bucket: 1 };
  M.aplicarVisual = function (f, nome) {
    var L = M.humanoidLooks[nome], k;
    if (!f || !f.body || !L || !L.outfit) return f;
    var o = {}; for (k in f) o[k] = f[k];
    var D = M.humanoidBodyDefaults || {}, c = L.corpo || {}, b = {}, fb = f.body || {};
    for (k in fb) b[k] = fb[k];
    function v(n) { return fb[n] != null ? fb[n] : D[n]; }
    /* PROPORÇÃO DE PERSONAGEM (não de bichinho): a mesma receita em cima de qualquer personalidade.
       Cabeça 20% menor e um pouco mais quadrada, com queixo; pescoço à mostra; ombro mais largo que o quadril;
       perna comprida; braço, perna, mão e pé mais grossos (tênis grande). O Neutro sai de 2,5 para 3,5 cabeças de altura. */
    var hd = {}; for (k in (fb.head || {})) hd[k] = fb.head[k];
    var kc = c.cabeca || 0.8;
    hd.rx = Math.round((hd.rx || 10) * kc * 2) / 2; hd.ry = Math.round((hd.ry || 10) * kc * 2) / 2;
    hd.n = Math.max(hd.n || 2, 2.35); hd.taper = (hd.taper || 0) - 0.07; b.head = hd;
    b.neck = v("neck") + 1; b.neckW = v("neckW") + 0.9;
    b.torsoH = Math.round(v("torsoH") * 1.08);
    b.sh = v("sh") + 1.6 + (c.ombro || 0); b.wa = v("wa") + 0.3; b.shR = Math.max(2, v("shR") - 0.8);
    b.legH = Math.round(Math.min(v("legH") + 7, v("legH") * 1.5, Math.max(v("legH"), 26))) + (c.perna || 0);
    b.legW = v("legW") + 0.5; b.legGap = v("legGap") + 0.3;
    b.armW = v("armW") + 0.5; b.armL = Math.round(v("armL") * 1.1); b.handR = v("handR") + 0.1;
    b.footW = v("footW") + 1.3; b.footH = v("footH") + 0.9;
    var armsF = fb.arms || "down";
    if (c.arms && armsF === "down") b.arms = c.arms;            // quem já tem pose própria (mão na cintura, controle, caneca) fica com a dela
    if (c.lean && !fb.lean) b.lean = c.lean;
    o.body = b;
    // roupa: a do visual (a sujeira do Nojento vai junto)
    var of = {}; for (k in L.outfit) of[k] = L.outfit[k];
    if (f.outfit && f.outfit.stains) of.stains = true;
    o.outfit = of;
    // cabeça: objeto-assinatura da personalidade ganha do chapéu do visual; cabelo: o do visual, senão o da personalidade
    var xf = f.extras || {}, x = {}, temChapeu = false;
    for (k in xf) { x[k] = xf[k]; if (CHAPEU_DA_FORMA[k]) temChapeu = true; }
    for (k in (L.extras || {})) { if (temChapeu && CHAPEU_DO_VISUAL[k]) continue; if (k === "corrente" && x.corrente) continue; x[k] = L.extras[k]; }
    o.extras = x;
    if (L.hair && !(f.hair && f.hair.style === "careca")) o.hair = L.hair; else if (L.outfit.hoodUp) o.hair = null;
    // rosto: a personalidade manda quando tem expressão própria; o Neutro (e quem não define) pega a atitude do visual
    var ff = {}, lf = L.face || {}, neutro = !f.face || (f.face.eyes === "normal" && (f.face.mouth === "reta" || !f.face.mouth));
    for (k in (f.face || {})) ff[k] = f.face[k];
    if (neutro) for (k in lf) ff[k] = lf[k];
    o.face = ff;
    o.visual = nome;
    return o;
  };

  /* ---------- traços de nascença (sorteados pelo canal, ficam em todas as formas) ---------- */
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var EARS = ["pontuda", "pontuda", "redonda", "caida", "nenhuma"];
  M.makeHumanoidTraits = function (seed) {
    var ears = "pontuda", horns = false;
    if (seed) { var r = rng(hashStr(String(seed).toLowerCase())); ears = EARS[Math.floor(r() * EARS.length)]; horns = r() < 0.3; }
    if (ears === "nenhuma" && !horns && seed) horns = true;        // sem orelha e sem chifre fica genérico demais
    return { seed: seed ? String(seed) : "", ears: ears, horns: horns,
             topo: "orelha " + ears, padrao: horns ? "chifrinhos" : "sem chifre", body: { A: 19 } };
  };

  /* ---------- a espécie, no mesmo formato que o palco já usa ----------
     A voz (falas) é a mesma da família anterior: personalidade é personalidade,
     o corpo é que mudou. */
  M.species = M.species || {};
  var G = M.species.gosma || { lines: {}, forms: {} };
  var forms = {};
  M.humanoidOrder.forEach(function (k) {
    var base = G.forms[k] || {}, f = M.humanoidForms[k], o = {};
    for (var a in base) o[a] = base[a];
    for (var b in f) o[b] = f[b];
    forms[k] = o;
  });
  M.species.humanoide = {
    id: "humanoide", nomePadrao: "Mascote", corPadrao: "#8fa3c0",
    lines: G.lines, forms: forms, order: M.humanoidOrder,
    makeTraits: function (seed) { return M.makeHumanoidTraits(seed); },
    createRenderer: function (canvas, palette, traits) { return M.createHumanoidRenderer(canvas, this, palette, traits); }
  };
})(typeof window !== "undefined" ? window : globalThis);
