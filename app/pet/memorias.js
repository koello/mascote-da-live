/* ==================================================================
   pet/memorias.js — FALAS QUE SÓ FAZEM SENTIDO NESTE CANAL
   Cada fala tem condições ("se") sobre os fatos do diário do canal
   (core/diario.js). Entre as que servem para o momento, ganha a que
   tem MAIS condições: a mais específica. Fala usada não volta por
   4 lives (ou nunca mais, com umaVez).

   quando:  abertura · chefe · jogo · marco · recorde · raid · pessoa ·
            bordao · ocioso · resumo · fim
   se:      fato: true (existe) · false (não existe) · número/texto (igual)
            · [mín, máx] (faixa; null = sem limite)
   fala:    texto, ou lista de [texto, gesto] para falar em partes
   porLive: quantas vezes no máximo a fala sai numa live (para falas sobre pessoas, que valem para várias)
   peso:    desempate a favor (um sumiço de 7 dias importa mais do que "a última live teve X mensagens")
   Marcadores: {liveN} {seguidas} {dias} {atraso} {adiantou} {horas} {msgs} {pessoas}
               {novos} {bits} {jogo} {jogoLives} {jogoSeq} {quem} {n} {antes} {bordao}
               {bordaoN} {palavra} {top} {ultHoras} {ultMsgs} {ultJogo} {ultRaidQuem}
               {ultRaidN} {ultTop} {ultPalavra} {primNick} {primSeq} {recRaid} {recRaidQuem}
               {canal} {quando} {vezes} {livesDele} {deLives} {faltasDele} {ativoTop} {ativoTopN}
               {sumiuQuem} {sumiuMin} {climaNome} {climaP} {ultClimaNome} {ultClimaP} {ultClimaSeq}
   acido: true  → a fala só existe com config.cerebro.humor = "acido" (o padrão). Como é uma condição a mais,
                  a versão ácida ganha da versão gentil quando as duas servem. Alfineta a situação, nunca a pessoa.
   clima:         o sentimento do chat na live (zoeira, hype, salgado, fofo, triste, sono, medo); ultClima = o da última.
   É só texto: dá para acrescentar à vontade.
   ================================================================== */
(function (root) {
  "use strict";
  var M = root.Mascote = root.Mascote || {};
  var N = null;
  M.memorias = [
    /* ---------- ABERTURA: a primeira coisa que ele diz quando a live começa ---------- */
    { id: "ab1", peso: 5, quando: "abertura", se: { liveN: 1 }, umaVez: true, fala: [["primeira live comigo.", "wave"], ["prometo não atrapalhar. muito.", "smug"]] },
    { id: "ab2", peso: 5, quando: "abertura", se: { liveN: 2 }, umaVez: true, fala: "segunda live. vocês voltaram. eu não esperava." , gesto: "shy" },
    { id: "ab10", peso: 5, quando: "abertura", se: { liveN: 10 }, umaVez: true, fala: [["décima live juntos.", "tada"], ["já pode chamar de relacionamento.", "smug"]] },
    { id: "ab25", peso: 5, quando: "abertura", se: { liveN: 25 }, umaVez: true, fala: "25 lives. eu já conheço esse canal melhor que o algoritmo.", gesto: "smug" },
    { id: "ab50", peso: 5, quando: "abertura", se: { liveN: 50 }, umaVez: true, fala: [["live número 50.", "tada"], ["eu era um ovo quando isso começou.", "think"]] },
    { id: "ab100", peso: 5, quando: "abertura", se: { liveN: 100 }, umaVez: true, fala: [["CEM lives.", "tada"], ["{canal}, a gente merece um bolo.", "clap"]] },
    { id: "abSumiu7", peso: 4, quando: "abertura", se: { dias: [7, N] }, espera: 1, fala: [["{dias} dias sem live.", "sad"], ["eu contei. cada um.", "facepalm"]] },
    { id: "abSumiu3", peso: 2, quando: "abertura", se: { dias: [3, 6] }, fala: "{dias} dias sumidos. tudo bem. eu só fiquei olhando a parede.", gesto: "shrug" },
    { id: "abSeg3", peso: 2, quando: "abertura", se: { seguidas: [3, 6] }, fala: "{seguidas} dias seguidos de live. alguém aqui tá focado.", gesto: "nod" },
    { id: "abSeg7", peso: 3, quando: "abertura", se: { seguidas: [7, N] }, fala: [["{seguidas} dias seguidos.", "shock"], ["isso já é rotina ou é pedido de socorro?", "think"]] },
    { id: "abAtraso", peso: 1, quando: "abertura", se: { atraso: [25, 600], liveN: [5, N] }, fala: "começou {atraso} minutos depois do costume. eu reparo.", gesto: "watch" },
    { id: "abCedo", quando: "abertura", se: { adiantou: [40, 600], liveN: [5, N] }, fala: "hoje começou cedo. o que houve? tá tudo bem?", gesto: "think" },
    { id: "abMadruga", peso: 1, quando: "abertura", se: { madrugada: true }, fala: "live de madrugada. {canal} não dorme, eu não durmo.", gesto: "yawn" },
    { id: "abRaid", quando: "abertura", se: { ultRaidQuem: true, liveN: [2, N] }, fala: "na última live {ultRaidQuem} chegou com {ultRaidN} pessoas. será que volta?", gesto: "peek" },
    { id: "abUltMsgs", quando: "abertura", se: { ultMsgs: [200, N] }, fala: "live {liveN}. a última teve {ultMsgs} mensagens. dá pra bater.", gesto: "point" },
    { id: "abUltPouco", quando: "abertura", se: { ultMsgs: [0, 40], liveN: [3, N] }, fala: "a última live foi calma: {ultMsgs} mensagens. hoje eu quero barulho.", gesto: "talk" },
    { id: "abUltTop", quando: "abertura", se: { ultTop: true, liveN: [3, N] }, fala: "quem mais falou na última live foi {ultTop}. o título tá em jogo.", gesto: "point" },
    { id: "abBordao", quando: "abertura", se: { bordao: true, liveN: [4, N] }, fala: "aposto que alguém fala \"{bordao}\" antes de dez minutos.", gesto: "smug" },
    { id: "abPalavra", quando: "abertura", se: { ultPalavra: true, liveN: [3, N] }, fala: "a palavra da última live foi \"{ultPalavra}\". vamos ver a de hoje.", gesto: "think" },
    { id: "abUltLonga", quando: "abertura", se: { ultMin: [240, N] }, fala: "a última live durou {ultHoras}. eu ainda tô cansado.", gesto: "yawn" },
    { id: "abRecs", quando: "abertura", se: { ultRecs: [1, N] }, fala: "na última live teve recorde do canal. hoje a barra tá alta.", gesto: "nod" },
    { id: "abDescuido", quando: "abertura", se: { ultCuidados: 0, liveN: [3, N] }, fala: "na última live ninguém cuidou de mim. só registrando.", gesto: "sad" },
    { id: "abGeral", quando: "abertura", se: { liveN: [3, N] }, espera: 2, fala: "live número {liveN}. eu tô aqui desde a primeira.", gesto: "salute" },
    // humor ácido: a mesma situação, com alfinetada
    { id: "abAtrasoAc1", peso: 2, quando: "abertura", se: { atraso: [10, 24], liveN: [5, N], acido: true }, fala: "nossa, atrasou hoje, hein. {atraso} minutos. eu tava contando.", gesto: "watch" },
    { id: "abAtrasoAc2", peso: 2, quando: "abertura", se: { atraso: [25, 89], liveN: [5, N], acido: true }, fala: [["{atraso} minutos de atraso.", "watch"], ["o horário da live é só sugestão, pelo visto.", "smug"]] },
    { id: "abAtrasoAc3", peso: 2, quando: "abertura", se: { atraso: [90, 600], liveN: [5, N], acido: true }, fala: [["começou {atraso} minutos depois do costume.", "watch"], ["eu já tinha desistido e arrumado outro canto.", "facepalm"]] },
    { id: "abCedoAc", quando: "abertura", se: { adiantou: [40, 600], liveN: [5, N], acido: true }, fala: "começou cedo hoje. tá fugindo de alguma coisa ou é remorso do atraso?", gesto: "think" },
    { id: "abSumiu3Ac", peso: 2, quando: "abertura", se: { dias: [3, 6], acido: true }, fala: "{dias} dias sem live. achei que o canal tinha virado lenda urbana.", gesto: "shrug" },
    { id: "abSumiu7Ac", peso: 4, quando: "abertura", se: { dias: [7, N], acido: true }, espera: 1, fala: [["{dias} dias sem live.", "sad"], ["eu mandei currículo pra outro canal. ninguém me quis.", "shrug"]] },
    { id: "abSeg5Ac", peso: 2, quando: "abertura", se: { seguidas: [5, N], acido: true }, fala: "{seguidas} dias seguidos de live. a vida lá fora mandou lembranças.", gesto: "smug" },
    { id: "abUltPoucoAc", quando: "abertura", se: { ultMsgs: [0, 40], liveN: [3, N], acido: true }, fala: "a última live teve {ultMsgs} mensagens. o chat tava de castigo?", gesto: "think" },
    { id: "abDescuidoAc", quando: "abertura", se: { ultCuidados: 0, liveN: [3, N], acido: true }, fala: "na última live ninguém me deu comida. eu anotei cada nick. brincadeira. (não é.)", gesto: "watch" },
    { id: "abUltLongaAc", quando: "abertura", se: { ultMin: [300, N], acido: true }, fala: "a última live durou {ultHoras}. isso é live ou turno dobrado?", gesto: "yawn" },
    { id: "abGeralAc", quando: "abertura", se: { liveN: [3, N], acido: true }, espera: 2, fala: "live {liveN}. vamos ver quanto tempo leva pra dar errado.", gesto: "smug" },
    // o clima que o chat deixou na última live
    { id: "abClSal", peso: 1, quando: "abertura", se: { ultClima: "salgado", liveN: [2, N] }, fala: "a última live terminou com o chat salgado. hoje com educação, hein.", gesto: "point" },
    { id: "abClSalAc", peso: 1, quando: "abertura", se: { ultClima: "salgado", liveN: [2, N], acido: true }, fala: "da última vez o medidor de sal do chat bateu {ultClimaP}%. hoje vieram dispostos ou só vieram?", gesto: "smug" },
    { id: "abClSalSeq", peso: 2, quando: "abertura", se: { ultClima: "salgado", ultClimaSeq: [3, N] }, fala: "{ultClimaSeq} lives seguidas de chat salgado. alguém aqui precisa de férias.", gesto: "facepalm" },
    { id: "abClZoe", peso: 1, quando: "abertura", se: { ultClima: "zoeira", liveN: [2, N] }, fala: "a última live foi só risada. a barra tá alta, {canal}.", gesto: "laugh" },
    { id: "abClHype", peso: 1, quando: "abertura", se: { ultClima: "hype", liveN: [2, N] }, fala: "a última live terminou no hype. vamos ver se hoje repete.", gesto: "nod" },
    { id: "abClFofo", peso: 1, quando: "abertura", se: { ultClima: "fofo", liveN: [2, N] }, fala: "a última live foi um mar de coraçãozinho. eu ainda tô me recuperando.", gesto: "shy" },
    { id: "abClSono", peso: 1, quando: "abertura", se: { ultClima: "sono", liveN: [2, N] }, fala: "a última live terminou com o chat bocejando. hoje alguém traz café.", gesto: "yawn" },
    { id: "abClSonoAc", peso: 1, quando: "abertura", se: { ultClima: "sono", liveN: [2, N], acido: true }, fala: "na última live o chat dormiu. eu não julgo. eu também dormi.", gesto: "yawn" },
    { id: "abClMedo", peso: 1, quando: "abertura", se: { ultClima: "medo", liveN: [2, N] }, fala: "a última live foi no susto. hoje eu vim preparado. mentira.", gesto: "peek" },
    // personalidade + fato = ainda mais específico (ganha das de cima)
    { id: "abSegRanz", peso: 2, quando: "abertura", se: { seguidas: [3, N], forma: "ranzinza" }, fala: "{seguidas} dias seguidos. ninguém aqui tira folga? eu queria.", gesto: "facepalm" },
    { id: "abSumiuCar", peso: 2, quando: "abertura", se: { dias: [3, N], forma: "carinhoso" }, fala: "{dias} dias sem ver vocês 🥺 eu senti saudade de verdade.", gesto: "hug" },
    { id: "abSumiuZoe", peso: 2, quando: "abertura", se: { dias: [3, N], forma: "zoeiro" }, fala: "{dias} dias sumido KKKK {canal} foi preso?", gesto: "laugh" },
    { id: "abSegGamer", peso: 2, quando: "abertura", se: { seguidas: [3, N], forma: "gamer" }, fala: "{seguidas} dias seguidos. sequência de login mantida.", gesto: "nod" },
    { id: "abMagnata", quando: "abertura", se: { liveN: [5, N], forma: "magnata" }, fala: "live {liveN}. o patrimônio do canal segue crescendo. (o meu, não.)", gesto: "smug" },

    /* ---------- O STREAMER FALOU NO CHAT ---------- */
    { id: "chefe1", quando: "chefe", se: {}, fala: "{quem} apareceu no chat. todo mundo fingindo que tá trabalhando.", gesto: "salute" },
    { id: "chefe2", quando: "chefe", se: { liveN: [3, N] }, fala: "o chefe tá lendo o chat. comportem-se por dez segundos.", gesto: "peek" },
    { id: "chefe3", quando: "chefe", se: { chefeLives: [5, N] }, fala: "{quem} no chat de novo. eu gosto quando o chefe desce do palco.", gesto: "wave" },

    { id: "chefeAc", quando: "chefe", se: { liveN: [3, N], acido: true }, fala: "{quem} digitando no próprio chat. multitarefa ou fuga?", gesto: "smug" },

    /* ---------- MUDOU O JOGO (conexão oficial) ---------- */
    { id: "jgNovo", quando: "jogo", se: { jogoNovo: true, liveN: [2, N] }, espera: 0, fala: "{jogo}? primeira vez que eu vejo isso aqui.", gesto: "peek" },
    { id: "jg5", quando: "jogo", se: { jogoLives: [5, 14] }, fala: "{jogo}. {jogoLives}ª live nesse jogo. {canal} gosta mesmo.", gesto: "nod" },
    { id: "jg15", quando: "jogo", se: { jogoLives: [15, N] }, fala: "{jogo} pela {jogoLives}ª vez. eu já sei as falas de cor.", gesto: "yawn" },
    { id: "jgSeq", quando: "jogo", se: { jogoSeq: [3, N] }, fala: "{jogo} de novo. {jogoSeq} lives seguidas. tá viciado ou tá perto de zerar?", gesto: "think" },
    { id: "jgTroca", quando: "jogo", se: { trocas: [2, N] }, espera: 1, fala: "terceiro jogo hoje. indecisão também é um estilo.", gesto: "shrug" },
    { id: "jgVolta", quando: "jogo", se: { jogoLives: [2, 4] }, fala: "{jogo} voltou. eu lembro desse.", gesto: "point" },

    { id: "jgNovoAc", quando: "jogo", se: { jogoNovo: true, liveN: [2, N], acido: true }, espera: 0, fala: "{jogo}? nunca vi. dou dez minutos até a primeira reclamação.", gesto: "smug" },
    { id: "jg15Ac", quando: "jogo", se: { jogoLives: [15, N], acido: true }, fala: "{jogo} pela {jogoLives}ª vez. o jogo já enjoou de {canal}, não o contrário.", gesto: "yawn" },
    { id: "jgSeqAc", quando: "jogo", se: { jogoSeq: [3, N], acido: true }, fala: "{jogo} de novo. {jogoSeq} lives seguidas. zerar que é bom, nada.", gesto: "smug" },
    { id: "jgTrocaAc", quando: "jogo", se: { trocas: [2, N], acido: true }, espera: 1, fala: "terceiro jogo hoje. compromisso não é o forte da casa.", gesto: "shrug" },

    /* ---------- MARCOS DE TEMPO ---------- */
    { id: "m60", quando: "marco", se: { marco: 60 }, espera: 2, fala: "uma hora de live. {msgs} mensagens. vocês não têm casa?", gesto: "watch" },
    { id: "m60b", quando: "marco", se: { marco: 60, novos: [5, N] }, fala: "uma hora de live e {novos} pessoas novas. sejam bem-vindos, tem regra não.", gesto: "wave" },
    { id: "m120", quando: "marco", se: { marco: 120 }, espera: 2, fala: "duas horas. eu tô em pé esse tempo todo, só comentando.", gesto: "yawn" },
    { id: "m180", quando: "marco", se: { marco: 180 }, espera: 2, fala: "três horas de live. {canal}, bebe água.", gesto: "point" },
    { id: "m240", quando: "marco", se: { marco: 240 }, espera: 2, fala: "quatro horas. isso aqui virou plantão.", gesto: "facepalm" },
    { id: "m360", quando: "marco", se: { marco: 360 }, espera: 2, fala: [["seis horas.", "shock"], ["alguém avisa a família de {canal}.", "think"]] },
    { id: "m60top", quando: "marco", se: { marco: [60, 120], top: true, topN: [30, N] }, fala: "{top} já mandou {topN} mensagens hoje. respira, {top}.", gesto: "point" },

    { id: "m60Ac", quando: "marco", se: { marco: 60, acido: true }, espera: 2, fala: "uma hora de live. {msgs} mensagens. nada de útil foi dito. parabéns a todos.", gesto: "clap" },
    { id: "m120Ac", quando: "marco", se: { marco: 120, acido: true }, espera: 2, fala: "duas horas. o chat já contou a mesma piada três vezes. eu contei.", gesto: "watch" },
    { id: "m180Ac", quando: "marco", se: { marco: 180, acido: true }, espera: 2, fala: "três horas. {canal}, levanta, bebe água, lembra que tem perna.", gesto: "point" },
    { id: "m240Ac", quando: "marco", se: { marco: 240, acido: true }, espera: 2, fala: [["quatro horas de live.", "watch"], ["a cadeira de {canal} já pediu demissão.", "smug"]] },
    { id: "m360Ac", quando: "marco", se: { marco: 360, acido: true }, espera: 2, fala: [["seis horas.", "shock"], ["isso não é mais live. é plantão sem hora extra.", "facepalm"]] },
    // o clima do chat a essa altura da live
    { id: "mClSal", quando: "marco", se: { marco: [60, 240], clima: "salgado" }, fala: "{horas} de live e o chat tá {climaP}% salgado. respira, gente.", gesto: "shock" },
    { id: "mClSalAc", quando: "marco", se: { marco: [60, 240], clima: "salgado", acido: true }, fala: "{horas} de live e o medidor de sal em {climaP}%. se reclamar pagasse, vocês eram ricos.", gesto: "smug" },
    { id: "mClZoe", quando: "marco", se: { marco: [60, 240], clima: "zoeira" }, fala: "{horas} de live e o medidor de risada em {climaP}%. do quê, ninguém sabe.", gesto: "laugh" },
    { id: "mClHype", quando: "marco", se: { marco: [60, 240], clima: "hype" }, fala: "{horas} de live e o chat tá {climaP}% hype. guardem um pouco pro final.", gesto: "nod" },
    { id: "mClFofo", quando: "marco", se: { marco: [60, 240], clima: "fofo" }, fala: "{horas} de live e o chat tá {climaP}% carinho. eu desconfio quando é assim.", gesto: "shy" },
    { id: "mClSono", quando: "marco", se: { marco: [60, 360], clima: "sono" }, fala: "{horas} de live e o chat tá bocejando. eu faria barulho, mas me proibiram.", gesto: "yawn" },
    { id: "mClMedo", quando: "marco", se: { marco: [60, 240], clima: "medo" }, fala: "{horas} de live e o chat tá com medo. eu também, mas disfarço melhor.", gesto: "peek" },

    /* ---------- RECORDES DO CANAL ---------- */
    { id: "rcMsgs", quando: "recorde", se: { qual: "msgs" }, espera: 0, fala: "recorde do canal: nunca teve tanta mensagem numa live. o antigo era {antes}.", gesto: "tada" },
    { id: "rcPessoas", quando: "recorde", se: { qual: "pessoas" }, espera: 0, fala: "recorde: {n} pessoas diferentes no chat hoje. o antigo era {antes}.", gesto: "tada" },
    { id: "rcBits", quando: "recorde", se: { qual: "bits" }, espera: 0, fala: "recorde de bits numa live só: passou de {antes}. eu tô emocionado. e caro.", gesto: "love" },
    { id: "rcCheer", peso: 1, quando: "recorde", se: { qual: "cheer" }, espera: 0, fala: "{quem} mandou {n} bits de uma vez. maior cheer da história do canal.", gesto: "bow" },
    { id: "rcBomba", quando: "recorde", se: { qual: "bomba" }, espera: 0, fala: "{n} subs de presente de uma vez. {quem} bateu o recorde do canal.", gesto: "bow" },
    { id: "rcDur", quando: "recorde", se: { qual: "dur" }, espera: 0, fala: "essa já é a live mais longa do canal. passou de {antesHoras}.", gesto: "watch" },

    /* ---------- RAID ---------- */
    { id: "rdVolta", quando: "raid", se: { jaVeio: true }, espera: 0, fala: "{quem} de novo! da outra vez trouxe {antesN}. hoje são {n}.", gesto: "wave" },
    { id: "rdMaior", peso: 1, quando: "raid", se: { maior: true, liveN: [3, N] }, espera: 0, fala: "maior raid que esse canal já recebeu: {n} pessoas. {quem}, eu vou lembrar disso.", gesto: "tada" },
    { id: "rdFiel", quando: "raid", se: { jaVeio: true, vezes: [3, N] }, espera: 0, fala: "{quem} já mandou raid pra cá {vezes} vezes. isso é amizade.", gesto: "hug" },

    /* ---------- ALGUÉM QUE ELE CONHECE CHEGOU ---------- */
    { id: "psSalvou", quando: "pessoa", se: { salvou: true }, espera: 2, fala: "{quem}! foi você que me tirou das cinzas. eu não esqueço.", gesto: "bow" },
    { id: "psPrim", quando: "pessoa", se: { primSeqDele: [3, N] }, espera: 1, fala: "{quem} chegou primeiro de novo. {primSeqDele} lives seguidas. não tem prêmio.", gesto: "clap" },
    { id: "psRaid", quando: "pessoa", se: { raidsDele: [1, N] }, fala: "{quem} tá aqui. da última vez veio de raid com {maiorRaidDele} pessoas.", gesto: "wave" },
    { id: "psFiel", porLive: 1, quando: "pessoa", se: { livesDele: [5, N], deLives: [6, N] }, fala: "{quem} tá em toda live: {livesDele} das últimas {deLives}. isso já é emprego.", gesto: "salute" },
    { id: "psFiel4", porLive: 1, quando: "pessoa", se: { livesDele: [4, N] }, fala: "{quem} chegou. presença em {livesDele} das últimas {deLives} lives. eu confiro a chamada.", gesto: "nod" },
    { id: "psFalta", porLive: 2, peso: 1, quando: "pessoa", se: { faltasDele: [3, N] }, fala: "{quem}! faltou {faltasDele} lives seguidas. eu anoto falta.", gesto: "watch" },
    { id: "psCheer", quando: "pessoa", se: { cheerDele: [500, N] }, fala: "{quem} chegou. dono do maior cheer que eu já vi. tratem bem.", gesto: "salute" },

    { id: "psFielAc", porLive: 1, quando: "pessoa", se: { livesDele: [5, N], deLives: [6, N], acido: true }, fala: "{quem} de novo. {livesDele} das últimas {deLives} lives. você mora aqui ou paga aluguel?", gesto: "smug" },
    { id: "psFaltaAc", porLive: 2, peso: 1, quando: "pessoa", se: { faltasDele: [3, N], acido: true }, fala: "{quem} apareceu. {faltasDele} lives de falta. trouxe atestado?", gesto: "watch" },
    { id: "psPrimAc", quando: "pessoa", se: { primSeqDele: [3, N], acido: true }, espera: 1, fala: "{quem} chegou primeiro pela {primSeqDele}ª vez seguida. a gente precisa conversar sobre isso.", gesto: "think" },

    /* ---------- O BORDÃO DO CANAL FOI DITO ---------- */
    { id: "bd1", quando: "bordao", se: {}, fala: "\"{bordao}\". eu sabia. esse canal fala isso toda live.", gesto: "smug" },
    { id: "bd2", quando: "bordao", se: { bordaoLives: [5, N] }, fala: "\"{bordao}\" de novo. já são {bordaoLives} lives com essa palavra. virou tradição.", gesto: "nod" },
    { id: "bd3", quando: "bordao", se: { bordaoN: [100, N] }, fala: "\"{bordao}\": mais de {bordaoN} vezes nesse chat. eu conto. alguém tem que contar.", gesto: "think" },

    { id: "bdAc", quando: "bordao", se: { bordaoLives: [3, N], acido: true }, fala: "\"{bordao}\". {bordaoLives} lives com essa palavra. vocabulário novo que é bom, nada.", gesto: "smug" },

    /* ---------- PENSANDO ALTO (quando não tem nada acontecendo) ---------- */
    { id: "ocBordao", quando: "ocioso", se: { bordao: true }, fala: "\"{bordao}\". vocês falam tanto isso que eu aprendi.", gesto: "think" },
    { id: "ocRaid", quando: "ocioso", se: { memRaid: true }, fala: "lembrei de quando {quem} chegou com {n} pessoas, {quando}. bons tempos.", gesto: "think" },
    { id: "ocSalvou", quando: "ocioso", se: { memSalvou: true }, fala: "eu já morri uma vez. {quem} me trouxe de volta. não gosto de falar disso. (gosto.)", gesto: "shy" },
    { id: "ocLives", quando: "ocioso", se: { liveN: [5, N] }, fala: "{liveN} lives juntos e ninguém me deu um nome do meio.", gesto: "shrug" },
    { id: "ocPalavra", quando: "ocioso", se: { palavra: true, ultPalavra: true }, fala: "a palavra da última live foi \"{ultPalavra}\". a de hoje tá sendo \"{palavra}\".", gesto: "think" },
    { id: "ocPrim", quando: "ocioso", se: { primeiro: true, min: [20, N] }, fala: "{primeiro} foi quem chegou primeiro hoje. pontualidade é um talento.", gesto: "nod" },
    { id: "ocRec", quando: "ocioso", se: { recRaid: [20, N], recRaidQuem: true }, fala: "o maior raid daqui foi de {recRaidQuem}: {recRaid} pessoas. alguém se habilita?", gesto: "peek" },
    { id: "ocJogo", quando: "ocioso", se: { jogo: true, jogoLives: [3, N] }, fala: "{jogoLives} lives de {jogo}. eu podia jogar no lugar de {canal}. (não podia.)", gesto: "smug" },
    { id: "ocNovos", quando: "ocioso", se: { novos: [3, N] }, fala: "{novos} pessoas novas hoje. finjam que a gente é sempre organizado assim.", gesto: "talk" },
    { id: "ocAtivo", quando: "ocioso", se: { ativoTop: true, ativoTopN: [12, N] }, espera: 1, fala: "na última meia hora quem mais falou foi {ativoTop}: {ativoTopN} mensagens. eu conto.", gesto: "point" },
    { id: "ocSumiu", peso: 1, quando: "ocioso", se: { sumiuQuem: true }, espera: 1, fala: "{sumiuQuem} tava falando sem parar e sumiu faz {sumiuMin} minutos. tá tudo bem aí?", gesto: "peek" },
    { id: "ocVazio", quando: "ocioso", se: { ativosAgora: [1, 2], msgs: [30, N] }, fala: "só sobrou a gente. os outros foram buscar comida. (tomara que tragam.)", gesto: "shrug" },
    { id: "ocEvoluiu", quando: "ocioso", se: { memEvoluiu: true }, fala: "eu evoluí {quando}. foi esse chat que me deixou assim. a culpa é de vocês.", gesto: "point" },

    { id: "ocVazioAc", quando: "ocioso", se: { ativosAgora: [1, 2], msgs: [30, N], acido: true }, fala: "o chat esvaziou. foi alguma coisa que {canal} disse?", gesto: "peek" },
    { id: "ocAtivoAc", quando: "ocioso", se: { ativoTop: true, ativoTopN: [20, N], acido: true }, espera: 1, fala: "{ativoTop}: {ativoTopN} mensagens em meia hora. o chat virou teu diário?", gesto: "point" },
    { id: "ocSumiuAc", peso: 1, quando: "ocioso", se: { sumiuQuem: true, acido: true }, espera: 1, fala: "{sumiuQuem} falava sem parar e sumiu faz {sumiuMin} minutos. foi comprar cigarro.", gesto: "shrug" },
    // o clima do chat hoje (e comparado com a última live)
    { id: "ocClSal", quando: "ocioso", se: { clima: "salgado" }, fala: "o chat tá {climaP}% salgado hoje. alguém toma uma água com açúcar.", gesto: "shock" },
    { id: "ocClZoe", quando: "ocioso", se: { clima: "zoeira" }, fala: "medidor de risada em {climaP}% hoje. eu ri junto sem entender. normal.", gesto: "laugh" },
    { id: "ocClHype", quando: "ocioso", se: { clima: "hype" }, fala: "o chat tá {climaP}% hype hoje. eu até fiquei em pé. eu já tava em pé.", gesto: "nod" },
    { id: "ocClFofo", quando: "ocioso", se: { clima: "fofo" }, fala: "o chat tá {climaP}% carinho hoje. eu não sei lidar.", gesto: "shy" },
    { id: "ocClSono", quando: "ocioso", se: { clima: "sono" }, fala: "o chat tá com sono. eu aguento mais que vocês. eu não tenho cama.", gesto: "yawn" },
    { id: "ocClMedo", quando: "ocioso", se: { clima: "medo" }, fala: "o chat tá tenso hoje. eu tô aqui no canto, de costas pra parede.", gesto: "peek" },
    { id: "ocClMudou", peso: 1, quando: "ocioso", se: { clima: true, climaMudou: true }, fala: "na última live o chat era só {ultClimaNome}. hoje é {climaNome}. vocês são instáveis.", gesto: "think" },
    { id: "ocClIgual", quando: "ocioso", se: { clima: true, climaIgual: true, ultClimaSeq: [2, N] }, fala: "{climaNome} de novo. é a cara desse chat. eu já decorei.", gesto: "nod" },

    /* ---------- !resumo (no meio da live) ---------- */
    { id: "rsGeral", quando: "resumo", se: {}, espera: 0, fala: "live {liveN}, {horas} no ar: {msgs} mensagens de {pessoas} pessoas.", gesto: "talk" },
    { id: "rsNovos", quando: "resumo", se: { novos: [2, N] }, espera: 0, fala: "live {liveN}, {horas} no ar: {msgs} mensagens, {pessoas} pessoas, {novos} delas novas.", gesto: "talk" },
    { id: "rsTop", quando: "resumo", se: { top: true, palavra: true }, espera: 0, fala: [["live {liveN}, {horas} no ar, {msgs} mensagens.", "talk"], ["quem mais fala: {top}. palavra do dia até agora: \"{palavra}\".", "point"]] },
    { id: "rsRec", quando: "resumo", se: { recs: [1, N] }, espera: 0, fala: "live {liveN}, {horas} no ar, {msgs} mensagens. e já teve recorde do canal hoje.", gesto: "tada" },

    { id: "rsClima", quando: "resumo", se: { clima: true }, espera: 0, fala: "live {liveN}, {horas} no ar: {msgs} mensagens. clima do chat: {climaP}% {climaNome}.", gesto: "talk" },

    /* ---------- FIM DA LIVE (aviso oficial de que a live acabou) ---------- */
    { id: "fmGeral", quando: "fim", se: {}, espera: 0, fala: [["live {liveN}: {horas}, {msgs} mensagens, {pessoas} pessoas no chat.", "talk"], ["até a próxima. eu fico aqui.", "wave"]] },
    { id: "fmNovos", quando: "fim", se: { novos: [3, N] }, espera: 0, fala: [["live {liveN}: {horas}, {msgs} mensagens.", "talk"], ["{novos} pessoas novas. voltem.", "wave"]] },
    { id: "fmTop", quando: "fim", se: { top: true, palavra: true }, espera: 0, fala: [["live {liveN}: {horas} e {msgs} mensagens.", "talk"], ["quem mais falou: {top}. palavra do dia: \"{palavra}\".", "point"]] },
    { id: "fmRec", quando: "fim", se: { recs: [1, N] }, espera: 0, fala: [["live {liveN}: {horas}, {msgs} mensagens e recorde do canal.", "tada"], ["essa eu vou guardar.", "love"]] },
    { id: "fmClima", quando: "fim", se: { clima: true }, espera: 0, fala: [["live {liveN}: {horas}, {msgs} mensagens.", "talk"], ["clima do chat: {climaP}% {climaNome}. anotado.", "nod"]] },
    { id: "fmClSalAc", quando: "fim", se: { clima: "salgado", acido: true }, espera: 0, fala: [["live {liveN}: {horas} e {msgs} mensagens.", "talk"], ["{climaP}% de sal. amanhã vocês voltam mais calmos. ou não voltam.", "smug"]] },
    { id: "fmAc", quando: "fim", se: { min: [31, N], acido: true }, espera: 0, fala: [["live {liveN}: {horas}, {msgs} mensagens, {pessoas} pessoas.", "talk"], ["sobreviveram. eu também. por pouco.", "wave"]] },
    { id: "fmCurta", quando: "fim", se: { min: [0, 30], auto: true }, espera: 0, fala: "live {liveN} acabou em {horas}. curta. eu nem esquentei.", gesto: "shrug" }
  ];
})(typeof window !== "undefined" ? window : globalThis);
