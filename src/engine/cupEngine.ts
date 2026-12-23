import type {
  Club,
  CupBracket,
  CupMatch,
  CupStage,
  Fixture,
  GameState,
  LiveMatchSession,
  MatchResult,
} from './types';
import { createRng } from './rng';
import { simulateMatch, startLiveMatchSession } from './matchSimulator';
import { getSetPieceScore } from '../data/defaultPack';

export const CUP_STAGE_ROUND_TRIGGER: Record<CupStage, number> = {
  PRIMEIRA_FASE: 5, // libera após completar Rodada 4
  OITAVAS: 11, // libera após completar Rodada 10
  QUARTAS: 17, // libera após completar Rodada 16
  SEMIFINAL: 23, // libera após completar Rodada 22
  FINAL: 28, // libera após completar Rodada 27
};

export const CUP_STAGE_LABEL: Record<CupStage, string> = {
  PRIMEIRA_FASE: '1ª Fase (32 Clubes)',
  OITAVAS: 'Oitavas de Final',
  QUARTAS: 'Quartas de Final',
  SEMIFINAL: 'Semifinal',
  FINAL: 'Grande Final',
};

const CUP_STAGE_PRIZE: Record<CupStage, number> = {
  PRIMEIRA_FASE: 200_000,
  OITAVAS: 400_000,
  QUARTAS: 750_000,
  SEMIFINAL: 1_200_000,
  FINAL: 2_500_000,
};

const NEXT_STAGE: Record<CupStage, CupStage | 'FINISHED'> = {
  PRIMEIRA_FASE: 'OITAVAS',
  OITAVAS: 'QUARTAS',
  QUARTAS: 'SEMIFINAL',
  SEMIFINAL: 'FINAL',
  FINAL: 'FINISHED',
};

export function createCupBracket(
  clubs: Club[],
  season: number,
  seed: number,
  _userClubId?: string
): CupBracket {
  const rng = createRng(seed + season * 3137 + 19);
  // Todos os clubes (Série A + Série B) participam da Copa Nacional
  const ids = clubs.map((c) => c.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }

  const initialStage: CupStage = ids.length > 16 ? 'PRIMEIRA_FASE' : 'OITAVAS';
  const matches: CupMatch[] = [];
  for (let i = 0; i < ids.length; i += 2) {
    matches.push({
      id: `cup-s${season}-${initialStage.toLowerCase()}-${i / 2 + 1}`,
      stage: initialStage,
      homeClubId: ids[i],
      awayClubId: ids[i + 1],
      played: false,
    });
  }

  return {
    season,
    matches,
    currentStage: initialStage,
  };
}

export function getPendingCupStage(state: GameState): CupStage | null {
  const cup = state.cup;
  if (!cup || cup.currentStage === 'FINISHED') return null;
  const requiredRound = CUP_STAGE_ROUND_TRIGGER[cup.currentStage];
  if (state.currentRound >= requiredRound || state.seasonFinished) {
    return cup.currentStage;
  }
  return null;
}

function getPenaltyBonus(club: Club): number {
  const trainBonus = club.weeklyTraining === 'BOLAS_PARADAS' ? 0.06 : 0;
  const starters = club.roster.filter((p) => club.starterIds.includes(p.id) && p.position !== 'GOL');
  const taker =
    starters.find((p) => p.id === club.setPieceTakerId) ??
    [...starters].sort((a, b) => getSetPieceScore(b) - getSetPieceScore(a))[0];
  const takerBonus = taker ? Math.max(0, (getSetPieceScore(taker) - 74) * 0.0025) : 0;
  return Math.min(0.11, trainBonus + takerBonus);
}

function runPenaltyShootout(
  seed: number,
  homeBonus = 0,
  awayBonus = 0
): { homePen: number; awayPen: number; homeKicks: boolean[]; awayKicks: boolean[] } {
  const rng = createRng(seed + 8887);
  let homePen = 0;
  let awayPen = 0;
  const homeKicks: boolean[] = [];
  const awayKicks: boolean[] = [];
  const hProb = Math.min(0.92, 0.75 + homeBonus);
  const aProb = Math.min(0.92, 0.75 + awayBonus);

  // 5 cobranças padrão
  for (let k = 0; k < 5; k++) {
    const h = rng.chance(hProb);
    const a = rng.chance(aProb);
    homeKicks.push(h);
    awayKicks.push(a);
    if (h) homePen++;
    if (a) awayPen++;
  }

  // Alternadas se empatar
  let safety = 0;
  while (homePen === awayPen && safety < 15) {
    const h = rng.chance(Math.max(0.65, hProb - 0.02));
    const a = rng.chance(Math.max(0.65, aProb - 0.02));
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

export function playCurrentCupStage(state: GameState): GameState {
  const cup = state.cup;
  if (!cup || cup.currentStage === 'FINISHED') {
    return state;
  }

  const stage = cup.currentStage;
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const winners: string[] = [];
  const prizeByClub = new Map<string, number>();

  const updatedMatches = cup.matches.map((m, idx) => {
    if (m.stage !== stage || m.played) return m;

    const home = clubMap.get(m.homeClubId)!;
    const away = clubMap.get(m.awayClubId)!;
    const matchSeed = state.seed + state.season * 20_000 + idx * 173 + stage.length * 31;
    const fakeFixture: Fixture = {
      id: m.id,
      round: state.currentRound,
      division: 1,
      homeClubId: home.id,
      awayClubId: away.id,
      played: false,
    };

    const res = simulateMatch(fakeFixture, home, away, matchSeed);
    let homePenalties: number | undefined;
    let awayPenalties: number | undefined;
    let winnerClubId: string;

    if (res.homeGoals > res.awayGoals) {
      winnerClubId = home.id;
    } else if (res.awayGoals > res.homeGoals) {
      winnerClubId = away.id;
    } else {
      const pen = runPenaltyShootout(matchSeed, getPenaltyBonus(home), getPenaltyBonus(away));
      homePenalties = pen.homePen;
      awayPenalties = pen.awayPen;
      winnerClubId = pen.homePen > pen.awayPen ? home.id : away.id;
    }

    winners.push(winnerClubId);
    prizeByClub.set(winnerClubId, (prizeByClub.get(winnerClubId) ?? 0) + CUP_STAGE_PRIZE[stage]);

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

  const nextStage = NEXT_STAGE[stage];
  const nextStageMatches: CupMatch[] = [];
  if (nextStage !== 'FINISHED') {
    for (let i = 0; i < winners.length; i += 2) {
      nextStageMatches.push({
        id: `cup-s${state.season}-${nextStage.toLowerCase()}-${i / 2 + 1}`,
        stage: nextStage,
        homeClubId: winners[i],
        awayClubId: winners[i + 1],
        played: false,
      });
    }
  }

  const championClubId = nextStage === 'FINISHED' ? winners[0] : undefined;
  const championName = championClubId ? clubMap.get(championClubId)?.name : undefined;

  // Aplica premiações em caixa
  const updatedClubs = state.clubs.map((c) => {
    const prize = prizeByClub.get(c.id) ?? 0;
    if (prize === 0) return c;
    return {
      ...c,
      budget: Math.min(60_000_000, c.budget + prize),
    };
  });

  const nextCupTitles = { ...(state.hallOfFame.cupTitlesByClub ?? {}) };
  if (championName) {
    nextCupTitles[championName] = (nextCupTitles[championName] ?? 0) + 1;
  }

  return {
    ...state,
    clubs: updatedClubs,
    cup: {
      ...cup,
      matches: [...updatedMatches, ...nextStageMatches],
      currentStage: nextStage,
      championClubId: championClubId ?? cup.championClubId,
      championName: championName ?? cup.championName,
    },
    hallOfFame: {
      ...state.hallOfFame,
      cupTitlesByClub: nextCupTitles,
    },
  };
}

/**
 * Inicia a partida do usuário na fase atual da Copa Nacional em modo AO VIVO
 * (1º Tempo -> Intervalo c/ 5 subs -> 75' -> Fim + Pênaltis se empatar).
 * Retorna null se o usuário já foi eliminado da Copa (caso em que a fase é simulada direto).
 */
export function startInteractiveCupMatch(state: GameState): LiveMatchSession | null {
  const cup = state.cup;
  if (!cup || cup.currentStage === 'FINISHED') return null;

  const stage = cup.currentStage;
  const matchIdx = cup.matches.findIndex(
    (m) =>
      m.stage === stage &&
      !m.played &&
      (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)
  );
  if (matchIdx === -1) return null;

  const userMatch = cup.matches[matchIdx];
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const home = clubMap.get(userMatch.homeClubId)!;
  const away = clubMap.get(userMatch.awayClubId)!;

  const matchSeed = state.seed + state.season * 20_000 + matchIdx * 173 + stage.length * 31;
  const fakeFixture: Fixture = {
    id: userMatch.id,
    round: state.currentRound,
    division: 1,
    homeClubId: home.id,
    awayClubId: away.id,
    played: false,
  };

  // Simula os outros jogos da mesma fase da Copa para aparecerem em "Outros Jogos"
  const otherCupResults: MatchResult[] = [];
  cup.matches.forEach((m, idx) => {
    if (m.stage !== stage || m.played || m.id === userMatch.id) return;
    const h = clubMap.get(m.homeClubId)!;
    const a = clubMap.get(m.awayClubId)!;
    const otherSeed = state.seed + state.season * 20_000 + idx * 173 + stage.length * 31;
    const f: Fixture = {
      id: m.id,
      round: state.currentRound,
      division: 1,
      homeClubId: h.id,
      awayClubId: a.id,
      played: false,
    };
    const res = simulateMatch(f, h, a, otherSeed);
    otherCupResults.push({ ...res, cupStage: stage });
  });

  const session = startLiveMatchSession(
    fakeFixture,
    home,
    away,
    state.userClubId,
    matchSeed,
    otherCupResults
  );

  return {
    ...session,
    cupContext: {
      stage,
      matchId: userMatch.id,
    },
  };
}

/**
 * Consolida a partida AO VIVO do usuário na Copa Nacional, decide pênaltis se empatou,
 * simula os demais jogos da fase, distribui premiações e avança o chaveamento.
 */
export function commitInteractiveCupStage(
  state: GameState,
  userCupMatchId: string,
  userMatchResult: MatchResult,
  otherCupResults: MatchResult[] = []
): GameState {
  const cup = state.cup;
  if (!cup || cup.currentStage === 'FINISHED') {
    return state;
  }

  const stage = cup.currentStage;
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const otherResMap = new Map(otherCupResults.map((r) => [r.fixtureId, r]));
  const winners: string[] = [];
  const prizeByClub = new Map<string, number>();
  let enrichedUserResult: MatchResult = { ...userMatchResult, cupStage: stage };
  const allStageResults: MatchResult[] = [];

  const updatedMatches = cup.matches.map((m, idx) => {
    if (m.stage !== stage || m.played) return m;

    const home = clubMap.get(m.homeClubId)!;
    const away = clubMap.get(m.awayClubId)!;
    const matchSeed = state.seed + state.season * 20_000 + idx * 173 + stage.length * 31;

    let res: MatchResult;
    if (m.id === userCupMatchId) {
      res = userMatchResult;
    } else if (otherResMap.has(m.id)) {
      res = otherResMap.get(m.id)!;
    } else {
      const fakeFixture: Fixture = {
        id: m.id,
        round: state.currentRound,
        division: 1,
        homeClubId: home.id,
        awayClubId: away.id,
        played: false,
      };
      res = simulateMatch(fakeFixture, home, away, matchSeed);
    }

    let homePenalties: number | undefined;
    let awayPenalties: number | undefined;
    let penaltySequence: { homeKicks: boolean[]; awayKicks: boolean[] } | undefined;
    let winnerClubId: string;

    if (res.homeGoals > res.awayGoals) {
      winnerClubId = home.id;
    } else if (res.awayGoals > res.homeGoals) {
      winnerClubId = away.id;
    } else {
      const pen = runPenaltyShootout(matchSeed, getPenaltyBonus(home), getPenaltyBonus(away));
      homePenalties = pen.homePen;
      awayPenalties = pen.awayPen;
      penaltySequence = { homeKicks: pen.homeKicks, awayKicks: pen.awayKicks };
      winnerClubId = pen.homePen > pen.awayPen ? home.id : away.id;
    }

    const stagePrize = CUP_STAGE_PRIZE[stage];
    winners.push(winnerClubId);
    prizeByClub.set(winnerClubId, (prizeByClub.get(winnerClubId) ?? 0) + stagePrize);

    const enriched: MatchResult = {
      ...res,
      cupStage: stage,
      homePenalties,
      awayPenalties,
      penaltySequence,
      winnerClubId,
      cupPrizeEarned: winnerClubId === state.userClubId ? stagePrize : 0,
    };

    if (m.id === userCupMatchId) {
      const extraDiagnostics = [...enriched.diagnostics];
      const winnerName = clubMap.get(winnerClubId)?.name ?? '';
      if (homePenalties !== undefined && awayPenalties !== undefined) {
        extraDiagnostics.unshift(
          `Disputa de pênaltis (${CUP_STAGE_LABEL[stage]}): ${home.shortName} ${homePenalties} x ${awayPenalties} ${away.shortName} — ${winnerName} classificado!`
        );
      }
      if (winnerClubId === state.userClubId) {
        const prizeFmt =
          stagePrize >= 1_000_000
            ? `R$ ${(stagePrize / 1_000_000).toFixed(2)}M`
            : `R$ ${Math.round(stagePrize / 1_000)}k`;
        extraDiagnostics.unshift(
          stage === 'FINAL'
            ? `CAMPEÃO DA COPA NACIONAL! Prêmio de ${prizeFmt} creditado em caixa.`
            : `Classificado na Copa Nacional (${CUP_STAGE_LABEL[stage]})! Prêmio de ${prizeFmt} creditado em caixa.`
        );
      } else {
        extraDiagnostics.unshift(
          `Eliminado da Copa Nacional na ${CUP_STAGE_LABEL[stage]} por ${winnerName}.`
        );
      }
      enrichedUserResult = {
        ...enriched,
        diagnostics: extraDiagnostics,
      };
      allStageResults.push(enrichedUserResult);
    } else {
      allStageResults.push(enriched);
    }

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

  const nextStage = NEXT_STAGE[stage];
  const nextStageMatches: CupMatch[] = [];
  if (nextStage !== 'FINISHED') {
    for (let i = 0; i < winners.length; i += 2) {
      nextStageMatches.push({
        id: `cup-s${state.season}-${nextStage.toLowerCase()}-${i / 2 + 1}`,
        stage: nextStage,
        homeClubId: winners[i],
        awayClubId: winners[i + 1],
        played: false,
      });
    }
  }

  const championClubId = nextStage === 'FINISHED' ? winners[0] : undefined;
  const championName = championClubId ? clubMap.get(championClubId)?.name : undefined;

  // Aplica premiações em caixa
  const updatedClubs = state.clubs.map((c) => {
    const prize = prizeByClub.get(c.id) ?? 0;
    if (prize === 0) return c;
    return {
      ...c,
      budget: Math.min(60_000_000, c.budget + prize),
    };
  });

  const nextCupTitles = { ...(state.hallOfFame.cupTitlesByClub ?? {}) };
  if (championName) {
    nextCupTitles[championName] = (nextCupTitles[championName] ?? 0) + 1;
  }

  return {
    ...state,
    clubs: updatedClubs,
    lastRoundResults: allStageResults,
    cup: {
      ...cup,
      matches: [...updatedMatches, ...nextStageMatches],
      currentStage: nextStage,
      championClubId: championClubId ?? cup.championClubId,
      championName: championName ?? cup.championName,
    },
    hallOfFame: {
      ...state.hallOfFame,
      cupTitlesByClub: nextCupTitles,
    },
  };
}
