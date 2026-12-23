import type { Club, HeadlineNews, MatchEvent } from './types';
import { createRng } from './rng';

interface HeadlineInput {
  homeClub: Club;
  awayClub: Club;
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
  seed: number;
}

const FAN_SIGNATURES_WIN = [
  'Sócio da Geral',
  'Torcedor na saída do estádio',
  'Bar da Esquina',
  'Arquibancada Norte',
  'Dona Nair, torcedora raiz',
  'Grupo da Família',
  'Zé da Camisa 10',
  'Setor Popular',
];

const FAN_SIGNATURES_LOSS = [
  'Torcedor revoltado na grade',
  'Sócio cancelando o plano',
  'Corneteiro de plantão',
  'Voltando no ônibus lotado',
  'Rádio Corneta',
  'Mesa do bar às 23h',
  'Torcedor sem paciência',
  'Arquibancada Sul',
];

const PUNDIT_SIGNATURES = [
  'Rádio Arquibancada FM',
  'Mesa Redonda da Madrugada',
  'Coluna do Velho Cronista',
  'Plantão da Bola',
  'Tática de Boteco',
];

export function generateMatchHeadline({
  homeClub,
  awayClub,
  homeGoals,
  awayGoals,
  events,
  seed,
}: HeadlineInput): HeadlineNews {
  const rng = createRng(seed + 1337);
  const diff = Math.abs(homeGoals - awayGoals);
  const totalGoals = homeGoals + awayGoals;
  const winner = homeGoals > awayGoals ? homeClub : awayGoals > homeGoals ? awayClub : null;
  const loser = homeGoals > awayGoals ? awayClub : awayGoals > homeGoals ? homeClub : null;
  const scoreStr = `${homeGoals}x${awayGoals}`;

  // Detecta artilheiro da partida (hat-trick ou doblete)
  const goalsByPlayer = new Map<string, { name: string; clubId: string; count: number }>();
  for (const ev of events) {
    if (ev.type === 'GOAL') {
      const prev = goalsByPlayer.get(ev.playerId) ?? {
        name: ev.playerName,
        clubId: ev.clubId,
        count: 0,
      };
      prev.count++;
      goalsByPlayer.set(ev.playerId, prev);
    }
  }
  const starScorer = [...goalsByPlayer.values()].sort((a, b) => b.count - a.count)[0];
  const winnerStarScorer = winner
    ? [...goalsByPlayer.values()]
        .filter((g) => g.clubId === winner.id)
        .sort((a, b) => b.count - a.count)[0]
    : undefined;

  // Gol decisivo no fim: gol do vencedor aos 80'+ que desempatou a partida
  let runningHome = 0;
  let runningAway = 0;
  let lateGoal: MatchEvent | undefined;
  const sortedGoals = events
    .filter((e) => e.type === 'GOAL')
    .sort((a, b) => a.minute - b.minute);
  for (const g of sortedGoals) {
    const wasTied = runningHome === runningAway;
    if (g.clubId === homeClub.id) runningHome++;
    else if (g.clubId === awayClub.id) runningAway++;
    if (winner && g.clubId === winner.id && g.minute >= 80 && wasTied) {
      lateGoal = g;
    }
  }
  const redCard = events.find((e) => e.type === 'RED');

  const isUpset =
    winner !== null && loser !== null && loser.reputation - winner.reputation >= 12;

  const winSig = () => `${rng.pick(FAN_SIGNATURES_WIN)} (${winner?.shortName ?? homeClub.shortName})`;
  const lossSig = () => `${rng.pick(FAN_SIGNATURES_LOSS)} (${loser?.shortName ?? awayClub.shortName})`;
  const punditSig = () => rng.pick(PUNDIT_SIGNATURES);

  // 1. ZEBRA HISTÓRICA
  if (isUpset && winner && loser) {
    const headlines = [
      `ZEBRAÇA! ${winner.name.toUpperCase()} CHOCA O PAÍS E DERRUBA ${loser.shortName} (${scoreStr})!`,
      `DAVI DERRUBA GOLIAS: ${winner.shortName} CALA O ${loser.name.toUpperCase()} POR ${scoreStr}!`,
      `NINGUÉM ACREDITAVA! ${winner.name.toUpperCase()} FAZ HISTÓRIA DIANTE DO ${loser.shortName}!`,
      `QUEBRARAM A BANCA! ${winner.shortName} VENCE O FAVORITO ${loser.shortName} NA RAÇA!`,
    ];
    const winQuotes = [
      `"Amanhã eu vou trabalhar com a camisa do ${winner.shortName} por cima do terno! Que dia!"`,
      `"Disseram que a gente ia tomar de cinco... futebol se ganha no campo, não no papel!"`,
      `"Chora quem riu do nosso elenco! Pode fazer estátua pro treinador na porta do CT!"`,
      `"Hoje o bairro inteiro não dorme! O ${winner.shortName} é gigante demais!"`,
    ];
    const lossQuotes = [
      `"Folha milionária pra passar essa vergonha contra o ${winner.shortName}?! Acabou a paz!"`,
      `"Se eu fosse o presidente, voltava o elenco inteiro de ônibus comum!"`,
      `"Entraram de salto alto e tomaram um choque de realidade. Inaceitável!"`,
      `"Perder assim estraga a semana inteira. Não quero nem abrir o celular amanhã!"`,
    ];
    const extraQuotes = [
      `"É por noites assim que o futebol é o esporte mais imprevisível do planeta."`,
      `"A prancheta do ${winner.shortName} deu nó tático no favorito do começo ao fim."`,
    ];
    return {
      kicker: 'ZEBRA HISTÓRICA',
      headline: rng.pick(headlines),
      fanComments: [
        `${rng.pick(winQuotes)} — ${winSig()}`,
        `${rng.pick(lossQuotes)} — ${lossSig()}`,
        `${rng.pick(extraQuotes)} — ${punditSig()}`,
      ],
    };
  }

  // 2. HAT-TRICK / SHOW INDIVIDUAL (3+ gols)
  if (starScorer && starScorer.count >= 3) {
    const scorerClub = starScorer.clubId === homeClub.id ? homeClub : awayClub;
    const otherClub = starScorer.clubId === homeClub.id ? awayClub : homeClub;
    const scorerFanSig = `${rng.pick(FAN_SIGNATURES_WIN)} (${scorerClub.shortName})`;
    const otherFanSig = `${rng.pick(FAN_SIGNATURES_LOSS)} (${otherClub.shortName})`;
    const headlines = [
      `PEDE MÚSICA! ${starScorer.name.toUpperCase()} FAZ ${starScorer.count} E DESTRÓI O JOGO (${scoreStr})!`,
      `NOITE DE GALA! ${starScorer.name.toUpperCase()} LEVA A BOLA PRA CASA PELO ${scorerClub.shortName}!`,
      `IMPARÁVEL! ${starScorer.name.toUpperCase()} COMANDA SHOW DO ${scorerClub.name.toUpperCase()}!`,
    ];
    return {
      kicker: 'SHOW INDIVIDUAL',
      headline: rng.pick(headlines),
      fanComments: [
        `"Alguém renova o contrato do ${starScorer.name} hoje antes que a Europa leve!" — ${scorerFanSig}`,
        `"Deixaram o ${starScorer.name} jogar sozinho o tempo inteiro, parecia treino!" — ${otherFanSig}`,
        `"Atuação nota 10 com louvor — vai ficar na memória da rodada." — ${punditSig()}`,
      ],
    };
  }

  // 3. GOLEADA (diff >= 3)
  if (diff >= 3 && winner && loser) {
    const headlines = [
      `ATROPELO! ${winner.name.toUpperCase()} MASSACRA O ${loser.shortName} POR ${scoreStr}!`,
      `PASSEIO NO GRAMADO: ${winner.shortName} NÃO TOMA CONHECIMENTO DO ${loser.shortName} (${scoreStr})!`,
      `BAILE COMPLETO! ${winner.name.toUpperCase()} APLICA GOLEADA HISTÓRICA!`,
      `VIROU PASSEIO! TORCIDA DO ${winner.shortName} GRITA "OLÉ" NO ${scoreStr}!`,
    ];
    const winQuotes = [
      `"Futebol de almanaque! Quando esse time encaixa, ninguém segura!"`,
      `"Deu até pena no segundo tempo... que atropelo bonito de ver!"`,
      `"Pode entregar as taças? Calma, pé no chão... mas que time, meus amigos!"`,
      `"Ingresso mais bem pago do ano! Volto pra casa rouco de tanto gritar gol!"`,
    ];
    const lossQuotes = [
      `"Apagão total! O time simplesmente não entrou em campo hoje."`,
      `"Alguém precisa dar um chacoalhão nesse vestiário antes que o ano acabe!"`,
      `"Desliguei a TV no terceiro gol pra preservar minha saúde mental."`,
      `"Defesa aberta desse jeito não segura nem time de casados contra solteiros!"`,
    ];
    return {
      kicker: 'PASSEIO EM CAMPO',
      headline: rng.pick(headlines),
      fanComments: [
        `${rng.pick(winQuotes)} — ${winSig()}`,
        `${rng.pick(lossQuotes)} — ${lossSig()}`,
      ],
    };
  }

  // 4. GOL DECISIVO NO FIM (80'+)
  if (lateGoal && winner && loser) {
    const headlines = [
      `NO APAGAR DAS LUZES! ${lateGoal.playerName.toUpperCase()} DECIDE AOS ${lateGoal.minute}' E ${winner.shortName} VENCE!`,
      `EXPLODE A ARQUIBANCADA! GOL AOS ${lateGoal.minute}' DÁ VITÓRIA DRAMÁTICA AO ${winner.name.toUpperCase()}!`,
      `HAJA CORAÇÃO! ${lateGoal.playerName.toUpperCase()} TIRA O GRITO DA GARGANTA NOS MINUTOS FINAIS!`,
      `NÃO É PRA CARDÍACO! ${winner.shortName} ARRANCA 3 PONTOS AOS ${lateGoal.minute}'!`,
    ];
    const winQuotes = [
      `"Gritei tanto aos ${lateGoal.minute}' que o vizinho veio bater na porta! É ${winner.shortName}!"`,
      `"Pulei no sofá, derrubei o copo e nem liguei! Gol no final tem outro sabor!"`,
      `"Time que luta até os ${lateGoal.minute}' merece ser campeão! Que raça!"`,
      `"Já estava conformado com o empate e o ${lateGoal.playerName} me aparece igual um raio!"`,
    ];
    const lossQuotes = [
      `"Perder ponto aos ${lateGoal.minute}' dói na alma... não pode desligar no fim!"`,
      `"Faltavam poucos minutos pra segurar o resultado, que castigo cruel."`,
      `"Todo jogo a gente toma gol no abafa final, meu coração não aguenta!"`,
      `"O empate estava na mão e escapou pelos dedos no último suspiro."`,
    ];
    return {
      kicker: 'HAJA CORAÇÃO',
      headline: rng.pick(headlines),
      fanComments: [
        `${rng.pick(winQuotes)} — ${winSig()}`,
        `${rng.pick(lossQuotes)} — ${lossSig()}`,
      ],
    };
  }

  // 5. CHUVA DE GOLS (5+ gols)
  if (totalGoals >= 5) {
    const headlines = [
      `CHUVA DE GOLS! ${homeClub.shortName} E ${awayClub.shortName} FAZEM JOGAÇO DE ${totalGoals} GOLS (${scoreStr})!`,
      `LOUCURA TOTAL! ${homeClub.name.toUpperCase()} ${scoreStr} ${awayClub.shortName} EM DUELO ELETRIZANTE!`,
      `DEFESAS DE FÉRIAS! ${totalGoals} BOLAS NA REDE EM NOITE INESQUECÍVEL!`,
    ];
    return {
      kicker: 'CHUVA DE GOLS',
      headline: rng.pick(headlines),
      fanComments: [
        `"Quem pagou ingresso saiu com a alma lavada, jogaço lá e cá!" — ${winSig()}`,
        `"Meu coração quase parou umas quatro vezes, mas que espetáculo!" — ${lossSig()}`,
        `"Trocação franca sem freio — o futebol ofensivo agradece." — ${punditSig()}`,
      ],
    };
  }

  // 6. EXPULSÃO POLÊMICA
  if (redCard && winner && loser) {
    if (redCard.clubId === winner.id) {
      return {
        kicker: 'SUPERAÇÃO EM CAMPO',
        headline: `COM UM A MENOS! MESMO APÓS EXPULSÃO DE ${redCard.playerName.toUpperCase()} AOS ${redCard.minute}', ${winner.shortName} VENCE (${scoreStr})!`,
        fanComments: [
          `"Com um a menos desde os ${redCard.minute}' e ainda levamos os 3 pontos! Time guerreiro!" — ${winSig()}`,
          `"Perder jogando com um a mais é pra cobrar forte nesse vestiário!" — ${lossSig()}`,
        ],
      };
    }
    return {
      kicker: 'CLIMA QUENTE',
      headline: `EXPULSÃO DE ${redCard.playerName.toUpperCase()} AOS ${redCard.minute}' MARCA VITÓRIA DO ${winner.shortName} (${scoreStr})!`,
      fanComments: [
        `"Soubemos aproveitar a vantagem numérica com inteligência e sangue frio." — ${winSig()}`,
        `"O ${redCard.playerName} perdeu a cabeça aos ${redCard.minute}' e complicou o time inteiro!" — ${lossSig()}`,
      ],
    };
  }

  // 7. EMPATES (0x0 ou com gols)
  if (!winner) {
    if (totalGoals === 0) {
      const headlines = [
        `TUDO IGUAL SEM GOLS: ${homeClub.shortName} E ${awayClub.shortName} TRAVAM DUELO AMARRADO (0x0)`,
        `GOLEIROS BRILHAM E ${homeClub.name.toUpperCase()} FICA NO 0x0 COM ${awayClub.shortName}`,
        `MUITA LUTA, POUCA PONTARIA: 0x0 ENTRE ${homeClub.shortName} E ${awayClub.shortName}`,
      ];
      return {
        kicker: 'PLACAR ZERADO',
        headline: rng.pick(headlines),
        fanComments: [
          `"Faltou caprichar no último passe, era jogo pra ter saído com os 3 pontos em casa." — ${winSig()}`,
          `"Pontinho fora de casa no campeonato longo vale ouro, sistema defensivo seguro!" — ${lossSig()}`,
        ],
      };
    }

    const headlines = [
      `EMPATOU NA RAÇA! ${homeClub.shortName} E ${awayClub.shortName} DIVIDEM OS PONTOS (${scoreStr})`,
      `DUELO EQUILIBRADO TERMINA ${scoreStr} ENTRE ${homeClub.name.toUpperCase()} E ${awayClub.shortName}`,
      `NINGUÉM ARREDOU O PÉ: ${homeClub.shortName} ${scoreStr} ${awayClub.shortName} EM JOGO TENSO`,
    ];
    return {
      kicker: 'TUDO IGUAL',
      headline: rng.pick(headlines),
      fanComments: [
        `"Ficou aquele gostinho de que dava pra ter vencido, mas o time lutou até o fim." — ${winSig()}`,
        `"Jogo duríssimo, sair sem derrota aqui mostra que o elenco tem casca." — ${lossSig()}`,
      ],
    };
  }

  // 8. VITÓRIA NORMAL / NA RAÇA (1 ou 2 gols de diferença)
  const isHomeWin = winner.id === homeClub.id;
  const headlines = isHomeWin
    ? [
        `DEVER DE CASA FEITO! ${winner.name.toUpperCase()} BATE O ${loser!.shortName} POR ${scoreStr}!`,
        `FORÇA DA ARQUIBANCADA: ${winner.shortName} FAZ ${scoreStr} E SOMA 3 PONTOS IMPORTANTES!`,
        `${winnerStarScorer ? `${winnerStarScorer.name.toUpperCase()} BRILHA E ` : ''}${winner.name.toUpperCase()} VENCE O ${loser!.shortName} (${scoreStr})!`,
        `CONTROLE E EFICIÊNCIA: ${winner.shortName} SUPERA ${loser!.shortName} EM CASA!`,
      ]
    : [
        `VITÓRIA DE PESO FORA! ${winner.name.toUpperCase()} BUSCA 3 PONTOS CONTRA O ${loser!.shortName} (${scoreStr})!`,
        `VISITANTE INDIGESTO! ${winner.shortName} CALA O ESTÁDIO E VENCE POR ${scoreStr}!`,
        `MATURIDADE FORA DE CASA: ${winner.name.toUpperCase()} BATE ${loser!.shortName}!`,
      ];

  const winQuotes = [
    `"Três pontos na conta e moral lá em cima! Assim que se constrói campanha de título."`,
    `"Time organizado, sabendo sofrer quando precisou e letal lá na frente!"`,
    `"Semana tranquila pela frente — agora é encher o estádio na próxima rodada!"`,
    `"O treinador mexeu bem no segundo tempo, o time mudou de cara!"`,
    `"Vitória com a cara da nossa torcida: raça, entrega e bola na rede!"`,
  ];
  const lossQuotes = [
    `"Tivemos chance de empatar e desperdiçamos... no futebol quem não faz, leva."`,
    `"Precisa contratar reforço nessa janela, o elenco sentiu demais o segundo tempo!"`,
    `"Cabeça erguida, campeonato é longo, mas não dá pra bobear assim de novo."`,
    `"Hoje o time pareceu desligado na marcação, precisa cobrar no vestiário!"`,
  ];

  return {
    kicker: isHomeWin ? 'MANDO DE CAMPO' : 'GOLPE FORA DE CASA',
    headline: rng.pick(headlines),
    fanComments: [
      `${rng.pick(winQuotes)} — ${winSig()}`,
      `${rng.pick(lossQuotes)} — ${lossSig()}`,
    ],
  };
}
