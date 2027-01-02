import type { BoardObjective, Club, GameState, StandingRow } from './types';

/** Gera 2 metas claras da diretoria para o clube do usuário no início de cada temporada */
export function generateBoardObjectives(club: Club, season: number): BoardObjective[] {
  const rankTarget =
    club.division === 2
      ? club.reputation >= 56
        ? 4
        : 8
      : club.reputation >= 84
      ? 4
      : club.reputation >= 70
      ? 8
      : 12;

  const rankLabel =
    club.division === 2
      ? rankTarget <= 4
        ? 'Subir para a Série A (G4 da Série B)'
        : `Terminar no Top ${rankTarget} da Série B`
      : rankTarget <= 4
      ? 'Terminar no G4 da Série A (vaga Continental)'
      : rankTarget <= 8
      ? 'Terminar na metade de cima (Top 8 da Série A)'
      : 'Escapar do rebaixamento (Top 12 da Série A)';

  const rankReward = club.division === 2 ? 900_000 : rankTarget <= 4 ? 2_200_000 : 1_400_000;

  const secondary: BoardObjective =
    season % 2 === 1
      ? {
          id: `obj-youth-s${season}`,
          label: 'Dar rodagem (8+ jogos) a pelo menos 2 jogadores Sub-21',
          targetType: 'YOUTH',
          targetValue: 2,
          reward: club.division === 2 ? 500_000 : 1_100_000,
        }
      : {
          id: `obj-cup-s${season}`,
          label: 'Chegar pelo menos às Quartas de Final da Copa Nacional',
          targetType: 'CUP',
          targetValue: 3,
          reward: club.division === 2 ? 600_000 : 1_300_000,
        };

  return [
    {
      id: `obj-rank-s${season}`,
      label: rankLabel,
      targetType: 'RANK',
      targetValue: rankTarget,
      reward: rankReward,
    },
    secondary,
  ];
}

export interface ReputationProjection {
  current: number;
  delta: number;
  projected: number;
  reasons: string[];
}

export function computeReputationDelta(params: {
  division: 1 | 2;
  rank: number;
  promoted: boolean;
  relegated: boolean;
  wonNationalCup: boolean;
  wonContinentalCup: boolean;
}): { delta: number; reasons: string[] } {
  const { division, rank, promoted, relegated, wonNationalCup, wonContinentalCup } = params;
  let delta = 0;
  const reasons: string[] = [];

  if (division === 1) {
    if (rank === 1) {
      delta += 6;
      reasons.push('Título Série A (+6)');
    } else if (rank <= 4) {
      delta += 3;
      reasons.push('G4 Série A (+3)');
    } else if (rank <= 8) {
      delta += 1;
      reasons.push('G8 Série A (+1)');
    }
    if (relegated) {
      delta -= 4;
      reasons.push('Rebaixamento (-4)');
    }
  } else {
    if (rank === 1) {
      delta += 7;
      reasons.push('Título Série B (+7)');
    } else if (promoted) {
      delta += 5;
      reasons.push('Acesso (+5)');
    } else if (rank <= 8) {
      delta += 1;
      reasons.push('G8 Série B (+1)');
    }
  }

  if (wonNationalCup) {
    delta += 3;
    reasons.push('Copa Nacional (+3)');
  }
  if (wonContinentalCup) {
    delta += 4;
    reasons.push('Continental (+4)');
  }

  return { delta, reasons };
}

export function buildReputationProjection(
  state: GameState,
  club: Club,
  standings: StandingRow[]
): ReputationProjection {
  const rank = standings.findIndex((s) => s.clubId === club.id) + 1;
  const { delta, reasons } = computeReputationDelta({
    division: club.division,
    rank: rank > 0 ? rank : 16,
    promoted: club.division === 2 && rank > 0 && rank <= 4,
    relegated: club.division === 1 && rank >= 13,
    wonNationalCup: state.cup?.championClubId === club.id,
    wonContinentalCup: state.continentalCup?.championClubId === club.id,
  });
  const projected = Math.max(40, Math.min(95, club.reputation + delta));
  return {
    current: club.reputation,
    delta: projected - club.reputation,
    projected,
    reasons,
  };
}

/** Aceita convite de carreira para assumir um novo clube na virada de temporada */
export function acceptCareerJobOffer(state: GameState, targetClubId: string): GameState {
  const targetClub = state.clubs.find((c) => c.id === targetClubId);
  if (!targetClub) throw new Error('Clube convidante não encontrado.');
  return {
    ...state,
    userClubId: targetClubId,
    boardConfidence: 80,
    boardObjectives: generateBoardObjectives(targetClub, state.season),
    careerOffers: [],
    pendingCelebration: null,
    lastTransitionReport: null,
    activeDilemma: null,
    incomingOffer: null,
    scoutWatchlist: [],
  };
}

/** Recusa todos os convites de carreira e segue no clube atual */
export function dismissCareerOffers(state: GameState): GameState {
  return {
    ...state,
    careerOffers: [],
  };
}

/** Encerra o Wizard de Fim de Temporada / Celebração (e limpa convites se não houve demissão) */
export function dismissPendingCelebration(state: GameState): GameState {
  const wasFired = Boolean(state.pendingCelebration?.fired);
  return {
    ...state,
    pendingCelebration: null,
    lastTransitionReport: null,
    careerOffers: wasFired ? state.careerOffers : [],
  };
}
