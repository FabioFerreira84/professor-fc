import type {
  Club,
  ContinentalBracket,
  CupMatch,
  Fixture,
  GameState,
  LiveMatchSession,
  MatchResult,
  Player,
  Position,
  Trait,
} from './types';
import { createRng } from './rng';
import { simulateMatch, startLiveMatchSession } from './matchSimulator';
import {
  calculatePlayerValue,
  calculatePlayerWage,
  generatePlayerAttributes,
  getSetPieceScore,
  pickBestStarters,
  rollInjuryProne,
  rollPreferredFoot,
} from '../data/defaultPack';

export type ContinentalStage = 'QUARTAS' | 'SEMIFINAL' | 'FINAL';

export const CONTINENTAL_ROUND_TRIGGER: Record<ContinentalStage, number> = {
  QUARTAS: 14, // libera após Rodada 13
  SEMIFINAL: 21, // libera após Rodada 20
  FINAL: 29, // libera após Rodada 28
};

export const CONTINENTAL_PRIZE: Record<ContinentalStage, number> = {
  QUARTAS: 1_000_000,
  SEMIFINAL: 1_800_000,
  FINAL: 4_000_000,
};

const NEXT_CONT_STAGE: Record<ContinentalStage, ContinentalStage | 'FINISHED'> = {
  QUARTAS: 'SEMIFINAL',
  SEMIFINAL: 'FINAL',
  FINAL: 'FINISHED',
};

const FOREIGN_CLUB_SPECS = [
  {
    id: 'ext-prata-real',
    name: 'CA Prata Real (ARG)',
    shortName: 'PRA',
    primaryColor: '#ffffff',
    secondaryColor: '#c8102e',
    accentColor: '#111111',
    crestPattern: 'sash' as const,
    baseRating: 82,
  },
  {
    id: 'ext-montevideu',
    name: 'Montevidéu Celeste (URU)',
    shortName: 'MVD',
    primaryColor: '#0ea5e9',
    secondaryColor: '#111111',
    accentColor: '#f5c542',
    crestPattern: 'stripes-v' as const,
    baseRating: 80,
  },
  {
    id: 'ext-cordilheira',
    name: 'Atlético Cordilheira (COL)',
    shortName: 'COR',
    primaryColor: '#15803d',
    secondaryColor: '#ffffff',
    accentColor: '#f5c542',
    crestPattern: 'stripes-v' as const,
    baseRating: 79,
  },
  {
    id: 'ext-andes-quito',
    name: 'Andes de Quito (EQU)',
    shortName: 'AND',
    primaryColor: '#f8fafc',
    secondaryColor: '#1d4ed8',
    accentColor: '#dc2626',
    crestPattern: 'diamond' as const,
    baseRating: 78,
  },
];

const SPANISH_FIRST = [
  'Mateo', 'Santiago', 'Lautaro', 'Facundo', 'Nicolás', 'Julián', 'Tomás',
  'Martín', 'Enzo', 'Emiliano', 'Diego', 'Sebastián', 'Lucas', 'Agustín',
];
const SPANISH_LAST = [
  'Fernández', 'González', 'Rodríguez', 'Álvarez', 'Romero', 'Díaz', 'Silva',
  'Suárez', 'Gómez', 'Acuña', 'Molina', 'Castro', 'Vargas', 'Salazar',
];

const TRAITS_BY_POS: Record<Position, Trait[]> = {
  GOL: ['PAREDAO', 'DECISIVO'],
  DEF: ['XERIFE', 'VOLANTE_CAO', 'MOTORZINHO'],
  MEI: ['MAESTRO', 'GARCOM', 'MOTORZINHO', 'VOLANTE_CAO'],
  ATA: ['ARTILHEIRO', 'VELOCISTA', 'PIVO', 'DECISIVO'],
};

function buildForeignClubs(season: number, seed: number): Club[] {
  const rng = createRng(seed + season * 19_301);
  const templatePos: Position[] = [
    'GOL', 'GOL',
    'DEF', 'DEF', 'DEF', 'DEF', 'DEF',
    'MEI', 'MEI', 'MEI', 'MEI', 'MEI', 'MEI',
    'ATA', 'ATA', 'ATA', 'ATA', 'ATA',
  ];

  return FOREIGN_CLUB_SPECS.map((spec, idx) => {
    const roster: Player[] = templatePos.map((pos, pIdx) => {
      const rating = Math.max(68, Math.min(89, spec.baseRating + rng.int(-5, 5)));
      const age = rng.int(20, 32);
      const potential = Math.min(93, rating + rng.int(1, 7));
      const trait = rng.pick(TRAITS_BY_POS[pos]);
      return {
        id: `${spec.id}-s${season}-p${pIdx + 1}`,
        name: `${rng.pick(SPANISH_FIRST)} ${rng.pick(SPANISH_LAST)}`,
        position: pos,
        rating,
        age,
        potential,
        trait,
        stamina: 95,
        morale: 82,
        wage: calculatePlayerWage(rating),
        value: calculatePlayerValue(rating, age, potential),
        goals: 0,
        assists: 0,
        yellowCards: 0,
        suspendedRounds: 0,
        injuredRounds: 0,
        injuryProne: rollInjuryProne(rng),
        attributes: generatePlayerAttributes(pos, rating, trait, rng),
        preferredFoot: rollPreferredFoot(rng),
        contractYears: 3,
      };
    });

    const formation = idx % 2 === 0 ? '4-3-3' : '4-4-2';
    return {
      id: spec.id,
      name: spec.name,
      shortName: spec.shortName,
      division: 1,
      primaryColor: spec.primaryColor,
      secondaryColor: spec.secondaryColor,
      accentColor: spec.accentColor,
      crestPattern: spec.crestPattern,
      fanbase: 88,
      reputation: spec.baseRating + 5,
      budget: 20_000_000,
      formation,
      playStyle: idx % 2 === 0 ? 'OFENSIVO' : 'CONTRA_ATAQUE',
      pressing: 'MEDIA',
      attackFocus: 'EQUILIBRADO',
      facilities: { academy: 3, medical: 3, scouting: 3, coaching: 3, stadium: 4 },
      starterIds: pickBestStarters(roster, formation),
      roster,
    };
  });
}

export function createContinentalBracket(
  clubs: Club[],
  qualifiedDomesticIds: string[],
  season: number,
  seed: number
): ContinentalBracket {
  const foreignClubs = buildForeignClubs(season, seed);
  // Garante exatamente 4 representantes nacionais (G4 da Série A ou top 4 por reputação na Temp 1)
  const domestic = qualifiedDomesticIds.slice(0, 4);
  if (domestic.length < 4) {
    const fallback = [...clubs]
      .filter((c) => c.division === 1 && !domestic.includes(c.id))
      .sort((a, b) => b.reputation - a.reputation)
      .slice(0, 4 - domestic.length)
      .map((c) => c.id);
    domestic.push(...fallback);
  }

  // Quartas: sempre 4 confrontos Brasil vs Estrangeiros!
  const matches: CupMatch[] = domestic.map((domId, idx) => ({
    id: `cont-s${season}-quartas-${idx + 1}`,
    stage: 'QUARTAS',
    homeClubId: idx % 2 === 0 ? domId : foreignClubs[idx].id,
    awayClubId: idx % 2 === 0 ? foreignClubs[idx].id : domId,
    played: false,
  }));

  return {
    season,
    foreignClubs,
    matches,
    currentStage: 'QUARTAS',
  };
}

export function getPendingContinentalStage(state: GameState): ContinentalStage | null {
  const cont = state.continentalCup;
  if (!cont || cont.currentStage === 'FINISHED') return null;
  const trigger = CONTINENTAL_ROUND_TRIGGER[cont.currentStage];
  if (state.currentRound >= trigger || state.seasonFinished) {
    return cont.currentStage;
  }
  return null;
}

function getAllContinentalClubsMap(state: GameState): Map<string, Club> {
  const map = new Map<string, Club>();
  for (const c of state.clubs) map.set(c.id, c);
  for (const fc of state.continentalCup?.foreignClubs ?? []) map.set(fc.id, fc);
  return map;
}

function runContinentalPenalties(seed: number, home: Club, away: Club) {
  const rng = createRng(seed + 9191);
  const bonus = (c: Club) => {
    const starters = c.roster.filter((p) => c.starterIds.includes(p.id) && p.position !== 'GOL');
    const taker = [...starters].sort((a, b) => getSetPieceScore(b) - getSetPieceScore(a))[0];
    return (c.weeklyTraining === 'BOLAS_PARADAS' ? 0.06 : 0) + (taker ? Math.max(0, (getSetPieceScore(taker) - 74) * 0.0025) : 0);
  };
  const hProb = Math.min(0.92, 0.75 + bonus(home));
  const aProb = Math.min(0.92, 0.75 + bonus(away));
  let homePen = 0;
  let awayPen = 0;
  const homeKicks: boolean[] = [];
  const awayKicks: boolean[] = [];
  for (let k = 0; k < 5; k++) {
    const h = rng.chance(hProb);
    const a = rng.chance(aProb);
    homeKicks.push(h);
    awayKicks.push(a);
    if (h) homePen++;
    if (a) awayPen++;
  }
  let safety = 0;
  while (homePen === awayPen && safety < 15) {
    const h = rng.chance(hProb - 0.02);
    const a = rng.chance(aProb - 0.02);
    homeKicks.push(h);
    awayKicks.push(a);
    if (h) homePen++;
    if (a) awayPen++;
    safety++;
  }
  if (homePen === awayPen) {
    homeKicks.push(true);
    awayKicks.push(false);
    homePen++;
  }
  return { homePen, awayPen, homeKicks, awayKicks };
}

export function startInteractiveContinentalMatch(state: GameState): LiveMatchSession | null {
  const cont = state.continentalCup;
  if (!cont || cont.currentStage === 'FINISHED') return null;

  const stage = cont.currentStage;
  const matchIdx = cont.matches.findIndex(
    (m) =>
      m.stage === stage &&
      !m.played &&
      (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)
  );
  if (matchIdx === -1) return null;

  const userMatch = cont.matches[matchIdx];
  const clubMap = getAllContinentalClubsMap(state);
  const home = clubMap.get(userMatch.homeClubId)!;
  const away = clubMap.get(userMatch.awayClubId)!;
  const matchSeed = state.seed + state.season * 33_000 + matchIdx * 211 + stage.length * 41;

  const fakeFixture: Fixture = {
    id: userMatch.id,
    round: state.currentRound,
    division: 1,
    homeClubId: home.id,
    awayClubId: away.id,
    played: false,
  };

  const session = startLiveMatchSession(fakeFixture, home, away, state.userClubId, matchSeed, []);
  return {
    ...session,
    cupContext: {
      stage,
      matchId: userMatch.id,
      isContinental: true,
    },
  };
}

export function commitContinentalStage(
  state: GameState,
  userMatchId?: string,
  userResult?: MatchResult
): GameState {
  const cont = state.continentalCup;
  if (!cont || cont.currentStage === 'FINISHED') return state;

  const stage = cont.currentStage;
  const clubMap = getAllContinentalClubsMap(state);
  const winners: string[] = [];
  const prizeByClub = new Map<string, number>();
  const allResults: MatchResult[] = [];

  const updatedMatches = cont.matches.map((m, idx) => {
    if (m.stage !== stage || m.played) return m;
    const home = clubMap.get(m.homeClubId)!;
    const away = clubMap.get(m.awayClubId)!;
    const matchSeed = state.seed + state.season * 33_000 + idx * 211 + stage.length * 41;

    const res =
      userMatchId && m.id === userMatchId && userResult
        ? userResult
        : simulateMatch(
            {
              id: m.id,
              round: state.currentRound,
              division: 1,
              homeClubId: home.id,
              awayClubId: away.id,
              played: false,
            },
            home,
            away,
            matchSeed
          );

    let homePenalties: number | undefined;
    let awayPenalties: number | undefined;
    let penaltySequence: { homeKicks: boolean[]; awayKicks: boolean[] } | undefined;
    let winnerClubId: string;

    if (res.homeGoals > res.awayGoals) {
      winnerClubId = home.id;
    } else if (res.awayGoals > res.homeGoals) {
      winnerClubId = away.id;
    } else {
      const pen = runContinentalPenalties(matchSeed, home, away);
      homePenalties = pen.homePen;
      awayPenalties = pen.awayPen;
      penaltySequence = { homeKicks: pen.homeKicks, awayKicks: pen.awayKicks };
      winnerClubId = pen.homePen > pen.awayPen ? home.id : away.id;
    }

    winners.push(winnerClubId);
    const stagePrize = CONTINENTAL_PRIZE[stage];
    prizeByClub.set(winnerClubId, (prizeByClub.get(winnerClubId) ?? 0) + stagePrize);

    const enriched: MatchResult = {
      ...res,
      cupStage: stage,
      isContinental: true,
      homePenalties,
      awayPenalties,
      penaltySequence,
      winnerClubId,
    };
    if (userMatchId && m.id === userMatchId) {
      const winName = clubMap.get(winnerClubId)?.name ?? '';
      enriched.diagnostics = [
        winnerClubId === state.userClubId
          ? stage === 'FINAL'
            ? `CAMPEÃO DA COPA CONTINENTAL! Prêmio histórico de R$ 4.00M em caixa!`
            : `Avançou na Copa Continental! Prêmio de R$ ${(stagePrize / 1_000_000).toFixed(2)}M em caixa.`
          : `Eliminado da Copa Continental por ${winName}.`,
        ...enriched.diagnostics,
      ];
    }
    allResults.push(enriched);

    return {
      ...m,
      played: true,
      homeGoals: res.homeGoals,
      awayGoals: res.awayGoals,
      homePenalties,
      awayPenalties,
      winnerClubId,
    };
  });

  const nextStage = NEXT_CONT_STAGE[stage];
  const nextStageMatches: CupMatch[] = [];
  if (nextStage !== 'FINISHED') {
    for (let i = 0; i < winners.length; i += 2) {
      nextStageMatches.push({
        id: `cont-s${state.season}-${nextStage.toLowerCase()}-${i / 2 + 1}`,
        stage: nextStage,
        homeClubId: winners[i],
        awayClubId: winners[i + 1],
        played: false,
      });
    }
  }

  const championClubId = nextStage === 'FINISHED' ? winners[0] : undefined;
  const championName = championClubId ? clubMap.get(championClubId)?.name : undefined;

  const updatedClubs = state.clubs.map((c) => {
    const prize = prizeByClub.get(c.id) ?? 0;
    if (prize === 0) return c;
    return { ...c, budget: Math.min(60_000_000, c.budget + prize) };
  });

  const nextContTitles = { ...(state.hallOfFame.continentalTitlesByClub ?? {}) };
  if (championName) {
    nextContTitles[championName] = (nextContTitles[championName] ?? 0) + 1;
  }

  return {
    ...state,
    clubs: updatedClubs,
    lastRoundResults: userMatchId ? allResults : state.lastRoundResults,
    continentalCup: {
      ...cont,
      matches: [...updatedMatches, ...nextStageMatches],
      currentStage: nextStage,
      championClubId: championClubId ?? cont.championClubId,
      championName: championName ?? cont.championName,
    },
    hallOfFame: {
      ...state.hallOfFame,
      continentalTitlesByClub: nextContTitles,
    },
  };
}
