import type { ActiveScenario, Club, GameState, ScenarioOutcome } from './types';
import { getDataPackById } from '../data/dataPacks';
import { pickBestStarters } from '../data/defaultPack';
import {
  computeStandings,
  createNewGame,
  generateBoardObjectives,
  simulateRound,
} from './seasonEngine';

export type ScenarioId = 'miracle_z4' | 'youth_only' | 'zero_budget';

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  subtitle: string;
  targetLabel: string;
  roundsLeft: number;
  difficulty: 'DIFÍCIL' | 'MÉDIO' | 'EXTREMO';
}

export const SCENARIO_DEFINITIONS: ScenarioDefinition[] = [
  {
    id: 'miracle_z4',
    title: 'Milagre no Z4',
    subtitle: 'Assuma o lanterna da Série A na reta final e evite a queda.',
    targetLabel: 'Escapar do rebaixamento (terminar fora dos 4 últimos)',
    roundsLeft: 10,
    difficulty: 'EXTREMO',
  },
  {
    id: 'youth_only',
    title: 'Geração de Ouro',
    subtitle: 'Clube com base jovem forte nas últimas 8 rodadas.',
    targetLabel: 'Terminar no G4 ou conquistar a Copa',
    roundsLeft: 8,
    difficulty: 'DIFÍCIL',
  },
  {
    id: 'zero_budget',
    title: 'Cofre Zerado',
    subtitle: 'Caixa em R$ 0 na reta final. Resultado sem estourar o orçamento.',
    targetLabel: 'Terminar na metade de cima (Top 8) sem fechar no vermelho',
    roundsLeft: 8,
    difficulty: 'DIFÍCIL',
  },
];

export function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Hash determinístico FNV-1a 32-bit para gerar seed estável a partir da data */
export function hashDateSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 900_000 + 100_000;
}

function fastForwardToRound(state: GameState, targetStartRound: number): GameState {
  let cur = state;
  while (cur.currentRound < targetStartRound && !cur.seasonFinished) {
    cur = simulateRound(cur);
  }
  return {
    ...cur,
    activeDilemma: null,
    incomingOffer: null,
  };
}

function attachUserClub(
  state: GameState,
  userClubId: string,
  activeScenario: ActiveScenario,
  clubTransform?: (club: Club) => Club
): GameState {
  const nextClubs = state.clubs.map((c) => {
    if (c.id !== userClubId) return c;
    return clubTransform ? clubTransform(c) : c;
  });
  const picked = nextClubs.find((c) => c.id === userClubId);
  return {
    ...state,
    userClubId,
    clubs: nextClubs,
    boardObjectives: picked ? generateBoardObjectives(picked, state.season) : state.boardObjectives,
    activeScenario,
  };
}

export function createScenarioGame(scenarioId: ScenarioId, packId?: string): GameState {
  const pack = getDataPackById(packId);
  const def = SCENARIO_DEFINITIONS.find((s) => s.id === scenarioId)!;
  const seed =
    scenarioId === 'miracle_z4'
      ? 401901
      : scenarioId === 'youth_only'
      ? 502802
      : 603703;

  const fallbackClub = pack.clubs.find((c) => c.division === 1) ?? pack.clubs[0];
  const base = createNewGame(fallbackClub.id, seed, pack);
  const startRound = Math.max(1, base.totalRounds - (def.roundsLeft - 1));
  const sim = fastForwardToRound(base, startRound);

  const standingsA = computeStandings(sim.clubs, sim.fixtures, 1);
  const standingsB = computeStandings(sim.clubs, sim.fixtures, 2);

  if (scenarioId === 'miracle_z4') {
    const bottomClubId = standingsA[standingsA.length - 1]?.clubId ?? fallbackClub.id;
    return attachUserClub(sim, bottomClubId, {
      id: def.id,
      title: def.title,
      targetLabel: def.targetLabel,
      startRound,
    });
  }

  if (scenarioId === 'youth_only') {
    // Escolhe um clube da Série B (ou A se não houver B) com forte potencial jovem
    const pool = sim.clubs.filter((c) => c.division === 2);
    const candidates = pool.length > 0 ? pool : sim.clubs;
    const youngScore = (c: Club) => {
      const youngsters = c.roster.filter((p) => p.age <= 22);
      const basePts = youngsters.reduce((sum, p) => sum + p.potential, 0);
      const academyPts = (c.youthAcademy ?? []).reduce((sum, p) => sum + p.potential, 0);
      return basePts + academyPts * 0.5;
    };
    const picked = [...candidates].sort((a, b) => youngScore(b) - youngScore(a))[0] ?? fallbackClub;

    return attachUserClub(
      sim,
      picked.id,
      {
        id: def.id,
        title: def.title,
        targetLabel: def.targetLabel,
        startRound,
      },
      (club) => {
        // Reforça jovens da base/elenco <= 22 para destacar a identidade "Geração de Ouro"
        const nextRoster = club.roster.map((p) =>
          p.age <= 22
            ? {
                ...p,
                rating: Math.min(82, p.rating + 3),
                potential: Math.min(92, p.potential + 3),
                morale: Math.max(p.morale, 85),
              }
            : p
        );
        return {
          ...club,
          roster: nextRoster,
          starterIds: pickBestStarters(nextRoster, club.formation, 'BASE'),
        };
      }
    );
  }

  // zero_budget: clube da Série A no meio/baixo da tabela com caixa zerado
  const midBottomIds = new Set(
    standingsA.slice(Math.floor(standingsA.length * 0.4), standingsA.length - 1).map((r) => r.clubId)
  );
  const tightClub =
    sim.clubs
      .filter((c) => c.division === 1 && midBottomIds.has(c.id))
      .sort((a, b) => a.budget - b.budget)[0] ??
    sim.clubs.filter((c) => c.division === 1).sort((a, b) => a.budget - b.budget)[0] ??
    fallbackClub;

  // Se não há jogos no B, ainda garante standingsB sem warning de unused
  void standingsB;

  return attachUserClub(
    sim,
    tightClub.id,
    {
      id: def.id,
      title: def.title,
      targetLabel: def.targetLabel,
      startRound,
    },
    (club) => ({
      ...club,
      budget: 0,
    })
  );
}

export function createDailyChallengeGame(dateStr?: string, packId?: string): GameState {
  const effectiveDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayDateStr();
  const seed = hashDateSeed(`professor-fc-daily:${effectiveDate}`);
  const pack = getDataPackById(packId);

  const midOrLower = pack.clubs.filter((c) => c.tier >= 2);
  const candidates = midOrLower.length > 0 ? midOrLower : pack.clubs;
  const pickedClub = candidates[seed % candidates.length];

  const base = createNewGame(pickedClub.id, seed, pack);
  const targetLabel =
    pickedClub.division === 2
      ? 'Conquistar o acesso (G4 da Série B)'
      : 'Terminar na metade de cima (Top 8 da Série A)';

  return {
    ...base,
    activeScenario: {
      id: `daily_${effectiveDate}`,
      title: `Desafio Diário · ${effectiveDate}`,
      targetLabel,
      startRound: 1,
    },
  };
}

export function evaluateScenarioOutcome(state: GameState): ScenarioOutcome | undefined {
  const scenario = state.activeScenario;
  if (!scenario) return undefined;

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return undefined;

  const standings = computeStandings(state.clubs, state.fixtures, userClub.division);
  const rank = standings.findIndex((r) => r.clubId === userClub.id) + 1;
  const divSize = standings.length || 16;
  const wonCup = state.cup?.championClubId === userClub.id;
  const topHalfLimit = Math.floor(divSize / 2);

  let succeeded = false;
  let summary = '';

  if (scenario.id === 'miracle_z4') {
    const safeLimit = Math.max(1, divSize - 4);
    succeeded = rank > 0 && rank <= safeLimit;
    summary = succeeded
      ? `Missão cumprida! ${userClub.name} escapou do Z4 e fechou em ${rank}º lugar.`
      : `Não deu: ${userClub.name} fechou em ${rank}º lugar e caiu para a Série B.`;
  } else if (scenario.id === 'youth_only') {
    succeeded = (rank > 0 && rank <= 4) || wonCup;
    summary = succeeded
      ? wonCup
        ? `Taça na base! ${userClub.name} conquistou a Copa e cumpriu o desafio.`
        : `A base decidiu! ${userClub.name} terminou no G4 (${rank}º lugar).`
      : `Ficou perto: ${userClub.name} terminou em ${rank}º lugar sem vaga no G4 nem Copa.`;
  } else if (scenario.id === 'zero_budget') {
    const healthyBudget = userClub.budget >= 0;
    succeeded = rank > 0 && rank <= topHalfLimit && healthyBudget;
    summary = succeeded
      ? `Gestão exemplar! ${rank}º lugar com o caixa positivo.`
      : !healthyBudget
      ? `O caixa fechou negativo (${rank}º lugar) e o desafio falhou.`
      : `Caixa equilibrado, mas o ${rank}º lugar ficou fora do Top ${topHalfLimit}.`;
  } else if (scenario.id.startsWith('daily_')) {
    const goalLimit = userClub.division === 2 ? 4 : topHalfLimit;
    succeeded = rank > 0 && rank <= goalLimit;
    summary = succeeded
      ? `Desafio Diário vencido! ${userClub.name} fechou em ${rank}º lugar.`
      : `Desafio Diário não concluído: ${userClub.name} terminou em ${rank}º lugar.`;
  } else {
    succeeded = rank > 0 && rank <= topHalfLimit;
    summary = `${userClub.name} terminou o cenário em ${rank}º lugar.`;
  }

  return {
    scenarioId: scenario.id,
    title: scenario.title,
    targetLabel: scenario.targetLabel,
    succeeded,
    summary,
  };
}
