import type {
  BoardObjective,
  Club,
  DataPack,
  Division,
  Fixture,
  GameState,
  H2HRecord,
  HallOfFame,
  LiveMatchSession,
  ManagerSeasonEntry,
  MatchResult,
  Player,
  Position,
  SeasonAwards,
  SeasonAwardWinner,
  SeasonCelebration,
  SeasonSummary,
  SeasonTransitionReport,
  StandingRow,
  Trait,
} from './types';
import { TRAIT_META } from './types';
import { createRng } from './rng';
import {
  buildClubsFromPack,
  calculatePlayerValue,
  calculatePlayerWage,
  DEFAULT_DATA_PACK,
  ensurePlayerDetails,
  generateFreeAgents,
  generateGrowthIv,
  generatePlayerAttributes,
  generateYouthIntake,
  pickBestStarters,
  rollGrowthCurve,
  rollInjuryProne,
  rollPreferredFoot,
} from '../data/defaultPack';
import { generateAllDivisionsSchedule } from './schedule';
import { simulateMatch, startLiveMatchSession } from './matchSimulator';
import { generateFlashAuctionForRound } from './transferMarket';
import { createCupBracket, playCurrentCupStage } from './cupEngine';
import { commitContinentalStage, createContinentalBracket } from './continentalEngine';
import { maybeGenerateDilemma } from './dilemmas';
import {
  adjustAiTacticsForStandings,
  maybeGenerateIncomingOffer,
  runAiWindowActivity,
} from './aiClubs';

const REGEN_FIRST = ['Kauã', 'Davi', 'Léo', 'Bernardo', 'Arthur', 'Heitor', 'Ruan', 'Talles', 'Yago', 'Érick'];
const REGEN_LAST = ['Souza', 'Lima', 'Mendes', 'Rocha', 'Dias', 'Vieira', 'Ramos', 'Prado', 'Borges', 'Sales'];
const TRAITS_BY_POS: Record<Position, Trait[]> = {
  GOL: ['PAREDAO', 'DECISIVO'],
  DEF: ['XERIFE', 'VOLANTE_CAO', 'MOTORZINHO', 'GARCOM', 'DECISIVO'],
  MEI: ['MAESTRO', 'MOTORZINHO', 'VOLANTE_CAO', 'GARCOM', 'VELOCISTA', 'DECISIVO'],
  ATA: ['VELOCISTA', 'PIVO', 'ARTILHEIRO', 'DECISIVO'],
};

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

function updateH2HHistory(
  prevHistory: Record<string, H2HRecord> | undefined,
  userClubId: string,
  results: MatchResult[]
): Record<string, H2HRecord> {
  const next: Record<string, H2HRecord> = { ...(prevHistory ?? {}) };
  for (const r of results) {
    if (r.homeClubId !== userClubId && r.awayClubId !== userClubId) continue;
    const isHome = r.homeClubId === userClubId;
    const oppId = isHome ? r.awayClubId : r.homeClubId;
    const gf = isHome ? r.homeGoals : r.awayGoals;
    const ga = isHome ? r.awayGoals : r.homeGoals;
    const outcome: 'V' | 'E' | 'D' = gf > ga ? 'V' : gf < ga ? 'D' : 'E';
    const cur = next[oppId] ?? { wins: 0, draws: 0, losses: 0, lastResults: [] };
    next[oppId] = {
      wins: cur.wins + (outcome === 'V' ? 1 : 0),
      draws: cur.draws + (outcome === 'E' ? 1 : 0),
      losses: cur.losses + (outcome === 'D' ? 1 : 0),
      lastResults: [...cur.lastResults, outcome].slice(-5),
    };
  }
  return next;
}

export function createNewGame(
  userClubId: string,
  seed: number = 202601,
  pack: DataPack = DEFAULT_DATA_PACK
): GameState {
  const clubs = buildClubsFromPack(pack, seed);
  const pickedClub = clubs.find((c) => c.id === userClubId);
  if (!pickedClub) {
    throw new Error(`Clube inicial inválido: ${userClubId}`);
  }
  const fixtures = generateAllDivisionsSchedule(clubs, seed + 17);
  const div1Count = clubs.filter((c) => c.division === 1).length;
  const totalRounds = (div1Count - 1) * 2;

  const baseState: GameState = {
    seed,
    season: 1,
    currentRound: 1,
    totalRounds,
    userClubId,
    clubs,
    fixtures,
    lastRoundResults: [],
    history: [],
    hallOfFame: { titlesByClub: {}, cupTitlesByClub: {} },
    seasonFinished: false,
    resaleClauses: [],
    activeAuction: null,
    scoutWatchlist: [],
    freeAgents: generateFreeAgents(seed, 1),
    cup: createCupBracket(clubs, 1, seed, userClubId),
    continentalCup: createContinentalBracket(clubs, [], 1, seed),
    loanedOutPlayers: [],
    preContracts: [],
    realisticTransferWindow: false,
    boardConfidence: 75,
    careerOffers: [],
    rejectedOfferCooldowns: {},
    h2hHistory: {},
    boardObjectives: generateBoardObjectives(pickedClub, 1),
    pendingCelebration: null,
    managerCareer: [],
    packId: pack.id,
  };

  return {
    ...baseState,
    activeAuction: generateFlashAuctionForRound(baseState),
  };
}

export function computeStandings(
  clubs: Club[],
  fixtures: Fixture[],
  division: Division = 1
): StandingRow[] {
  const map = new Map<string, StandingRow>();
  const divClubs = clubs.filter((c) => c.division === division);

  for (const club of divClubs) {
    map.set(club.id, {
      clubId: club.id,
      clubName: club.name,
      shortName: club.shortName,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      accentColor: club.accentColor,
      crestPattern: club.crestPattern,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
      form: [],
    });
  }

  for (const f of fixtures) {
    if (!f.played || !f.result || f.division !== division) continue;
    const h = map.get(f.homeClubId);
    const a = map.get(f.awayClubId);
    if (!h || !a) continue;
    const { homeGoals, awayGoals } = f.result;

    h.played++;
    a.played++;
    h.goalsFor += homeGoals;
    h.goalsAgainst += awayGoals;
    a.goalsFor += awayGoals;
    a.goalsAgainst += homeGoals;

    if (homeGoals > awayGoals) {
      h.won++;
      h.points += 3;
      h.form.push('V');
      a.lost++;
      a.form.push('D');
    } else if (homeGoals < awayGoals) {
      a.won++;
      a.points += 3;
      a.form.push('V');
      h.lost++;
      h.form.push('D');
    } else {
      h.drawn++;
      a.drawn++;
      h.points += 1;
      a.points += 1;
      h.form.push('E');
      a.form.push('E');
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    goalDiff: r.goalsFor - r.goalsAgainst,
    form: r.form.slice(-5),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubName.localeCompare(b.clubName);
  });

  return rows;
}

function updateClubAfterMatch(
  club: Club,
  result: MatchResult,
  isHome: boolean,
  isUserClub: boolean
): Club {
  const starterSet = new Set(club.starterIds);
  const goalsFor = isHome ? result.homeGoals : result.awayGoals;
  const goalsAgainst = isHome ? result.awayGoals : result.homeGoals;
  const moraleBase = goalsFor > goalsAgainst ? 4 : goalsFor < goalsAgainst ? -4 : 0;
  const moraleDelta = result.isClassic ? Math.round(moraleBase * 1.75) : moraleBase;

  const eventsByPlayer = new Map<
    string,
    {
      goals: number;
      assists: number;
      yellows: number;
      red: boolean;
      injured: boolean;
      injurySeverity?: 'LEVE' | 'MUSCULAR' | 'GRAVE';
    }
  >();
  for (const ev of result.events) {
    if (ev.clubId !== club.id) continue;
    const prev = eventsByPlayer.get(ev.playerId) ?? {
      goals: 0,
      assists: 0,
      yellows: 0,
      red: false,
      injured: false,
    };
    if (ev.type === 'GOAL') prev.goals++;
    if (ev.type === 'YELLOW') prev.yellows++;
    if (ev.type === 'RED') prev.red = true;
    if (ev.type === 'INJURY') {
      prev.injured = true;
      prev.injurySeverity = ev.injurySeverity ?? 'MUSCULAR';
    }
    eventsByPlayer.set(ev.playerId, prev);

    if (ev.type === 'GOAL' && ev.assistPlayerName) {
      const assister = club.roster.find((p) => p.name === ev.assistPlayerName);
      if (assister) {
        const aPrev = eventsByPlayer.get(assister.id) ?? {
          goals: 0,
          assists: 0,
          yellows: 0,
          red: false,
          injured: false,
        };
        aPrev.assists++;
        eventsByPlayer.set(assister.id, aPrev);
      }
    }
  }

  const medLevel = club.facilities?.medical ?? 1;
  const coachingLevel = club.facilities?.coaching ?? 1;

  if (isUserClub && coachingLevel >= 4) {
    result.diagnostics.push(
      `Comissão Técnica Nv ${coachingLevel} manteve o preparo do elenco (+${(coachingLevel - 1) * 3}% recuperação e -25% desgaste).`
    );
  }

  const updatedRoster = club.roster.map((p) => {
    const played = starterSet.has(p.id);
    const stats = eventsByPlayer.get(p.id);

    let suspendedRounds = Math.max(0, p.suspendedRounds - 1);
    let yellowCards = p.yellowCards + (stats?.yellows ?? 0);
    if (stats?.red) {
      suspendedRounds = Math.max(suspendedRounds, 1);
    }
    if (yellowCards >= 3) {
      suspendedRounds = Math.max(suspendedRounds, 1);
      yellowCards = 0;
    }

    let injuredRounds = Math.max(0, p.injuredRounds - 1);
    if (stats?.injured) {
      const sev = stats.injurySeverity ?? 'MUSCULAR';
      const baseDur =
        sev === 'GRAVE'
          ? p.injuryProne === 'VIDRO'
            ? 8
            : p.injuryProne === 'FERRO'
            ? 4
            : 7
          : sev === 'MUSCULAR'
          ? p.injuryProne === 'VIDRO'
            ? 5
            : p.injuryProne === 'FERRO'
            ? 2
            : 4
          : p.injuryProne === 'FERRO'
          ? 1
          : 2;
      const medCut = Math.floor((medLevel - 1) * 0.75); // Nv 2: -0, Nv 3: -1, Nv 4: -2, Nv 5: -3 rodadas
      injuredRounds = Math.max(1, baseDur - medCut);
      if (isUserClub && medCut > 0 && baseDur > injuredRounds) {
        result.diagnostics.push(
          `DM Nv ${medLevel} reduziu a recuperação de ${p.name} de ${baseDur} para ${injuredRounds} rodadas.`
        );
      }
    }

    // Comissão Técnica: +3% recuperação/nível (alinhado à UI) + no Nv 4-5 reduz 25% do desgaste de Pressão Alta e treinos pesados
    const coachMitigation = coachingLevel >= 4 ? 0.75 : 1.0;
    const pressingMultiplier =
      club.pressing === 'ALTA'
        ? 1 + 0.35 * coachMitigation
        : club.pressing === 'BAIXA'
        ? 0.75
        : 1;
    const baseDrain = p.trait === 'MOTORZINHO' ? 7 : 12;
    const recoveryBonus = (coachingLevel - 1) * 3 + (p.injuryProne === 'FERRO' ? 4 : 0);
    const trainingStaminaDelta =
      club.weeklyTraining === 'REGENERATIVO'
        ? 10
        : club.weeklyTraining === 'BOLAS_PARADAS'
        ? -Math.round(6 * coachMitigation)
        : club.weeklyTraining === 'TATICO'
        ? -Math.round(5 * coachMitigation)
        : 0;
    const stamina = played
      ? Math.max(
          40,
          Math.min(
            100,
            Math.round(
              p.stamina -
                baseDrain * pressingMultiplier +
                Math.floor(recoveryBonus / 2) +
                trainingStaminaDelta
            )
          )
        )
      : Math.max(45, Math.min(100, p.stamina + 20 + recoveryBonus + trainingStaminaDelta));

    const baseMorale = Math.max(25, Math.min(100, p.morale + moraleDelta));
    // Ego de vestiário: craque/titular 76+ encostado no banco (<30% dos jogos) perde moral gradualmente
    const nextMatchesCount = (p.matchesPlayed ?? 0) + (played ? 1 : 0);
    const benchEgoHit =
      isUserClub &&
      !played &&
      result.round >= 6 &&
      p.rating >= 76 &&
      p.injuredRounds === 0 &&
      p.suspendedRounds === 0 &&
      nextMatchesCount < result.round * 0.3
        ? -2
        : 0;
    const morale = Math.max(25, Math.min(100, baseMorale + benchEgoHit));
    const matchRating = result.playerRatings?.[p.id];
    const isMvp = result.mvp?.playerId === p.id;
    const gScored = stats?.goals ?? 0;
    const aMade = stats?.assists ?? 0;
    const keptCleanSheet = played && goalsAgainst === 0 && (p.position === 'GOL' || p.position === 'DEF');
    const nextHotStreak = !played
      ? p.hotStreak ?? 0
      : p.position === 'GOL'
      ? keptCleanSheet
        ? (p.hotStreak ?? 0) + 1
        : 0
      : gScored > 0
      ? (p.hotStreak ?? 0) + 1
      : 0;

    return {
      ...p,
      stamina,
      morale,
      hotStreak: nextHotStreak,
      goals: p.goals + gScored,
      assists: p.assists + aMade,
      careerGoals: (p.careerGoals ?? p.goals) + gScored,
      careerAssists: (p.careerAssists ?? p.assists) + aMade,
      matchesPlayed: (p.matchesPlayed ?? 0) + (played ? 1 : 0),
      clubMatches: (p.clubMatches ?? p.matchesPlayed ?? 0) + (played ? 1 : 0),
      ratingSum:
        Math.round(((p.ratingSum ?? 0) + (played && matchRating !== undefined ? matchRating : 0)) * 10) /
        10,
      mvpCount: (p.mvpCount ?? 0) + (isMvp ? 1 : 0),
      cleanSheets: (p.cleanSheets ?? 0) + (keptCleanSheet ? 1 : 0),
      yellowCards,
      suspendedRounds,
      injuredRounds,
    };
  });

  // Economia viva por rodada: Bilheteria (preço do ingresso) + Sócio-Torcedor + Patrocínio + TV - Folha
  const wageBill = updatedRoster.reduce((sum, p) => sum + p.wage, 0);
  const currentMembers = club.members ?? Math.round(club.fanbase * club.fanbase * 3.8);
  const pricing = club.ticketPricing ?? 'JUSTO';
  const won = goalsFor > goalsAgainst;
  const lost = goalsFor < goalsAgainst;

  // Público e bilheteria em casa (Série B ~50% da Série A)
  const divFinanceMult = club.division === 2 ? 0.48 : 1.0;
  let attendancePct: number | undefined;
  let ticketIncome = 0;
  if (isHome) {
    const baseOcc = pricing === 'POPULAR' ? 94 : pricing === 'CARO' ? 62 : 78;
    const moraleAdj = Math.round((updatedRoster.reduce((s, p) => s + p.morale, 0) / updatedRoster.length - 70) * 0.4);
    attendancePct = Math.max(35, Math.min(100, baseOcc + moraleAdj + (result.isClassic ? 15 : 0)));
    const priceMult = pricing === 'POPULAR' ? 0.72 : pricing === 'CARO' ? 1.32 : 1.0;
    const classicTicketMult = result.isClassic ? 1.2 : 1.0;
    const stadiumLv = club.facilities?.stadium ?? 1;
    const stadiumMult = 1 + (stadiumLv - 1) * 0.22;
    ticketIncome =
      Math.round(
        (club.fanbase *
          4_400 *
          divFinanceMult *
          (attendancePct / 80) *
          priceMult *
          classicTicketMult *
          stadiumMult) /
          1_000
      ) * 1_000;
  }

  // Receita de sócios-torcedores (~R$ 5.5 por sócio por rodada na A, ~R$ 3.5 na B)
  const membersIncome =
    Math.round((currentMembers * (club.division === 2 ? 3.5 : 5.5)) / 1_000) * 1_000;

  // Variação dinâmica de sócios conforme resultado e preço do ingresso
  let membersDelta = 0;
  if (won) membersDelta += Math.round(club.fanbase * (pricing === 'POPULAR' ? 5.5 : 3.8));
  else if (lost) membersDelta -= Math.round(club.fanbase * (pricing === 'CARO' ? 4.5 : 2.5));
  else membersDelta += pricing === 'POPULAR' ? Math.round(club.fanbase * 1.2) : 0;
  const nextMembers = Math.max(500, currentMembers + membersDelta);

  // Patrocínio Master
  let sponsorIncome = 0;
  if (club.sponsor) {
    sponsorIncome += club.sponsor.fixedPerRound;
    if (won) sponsorIncome += club.sponsor.winBonus;
    if (club.sponsor.u21GoalBonus > 0) {
      const u21Goals = result.events.filter((ev) => {
        if (ev.type !== 'GOAL' || ev.clubId !== club.id) return false;
        const scorer = club.roster.find((p) => p.id === ev.playerId);
        return Boolean(scorer && scorer.age <= 21);
      }).length;
      sponsorIncome += u21Goals * club.sponsor.u21GoalBonus;
    }
  }

  const tvQuota = Math.round((95_000 + club.reputation * 1_300) * divFinanceMult);
  const netBalance = ticketIncome + membersIncome + sponsorIncome + tvQuota - wageBill;
  const rawBudget = club.budget + netBalance;
  const budget = Math.max(-2_000_000, Math.min(60_000_000, Math.round(rawBudget)));

  // IA re-escala de forma inteligente (poupa exaustos quando energia média cai) e gerencia treino semanal
  const hasUnavailableStarter = club.starterIds.some((id) => {
    const p = updatedRoster.find((x) => x.id === id);
    return !p || p.suspendedRounds > 0 || p.injuredRounds > 0;
  });
  const currentStarters = updatedRoster.filter((p) => starterSet.has(p.id));
  const avgStarterStamina =
    currentStarters.length > 0
      ? currentStarters.reduce((s, p) => s + p.stamina, 0) / currentStarters.length
      : 80;

  const starterIds = !isUserClub
    ? pickBestStarters(updatedRoster, club.formation, avgStarterStamina < 72 ? 'FISICO' : 'FORCA')
    : hasUnavailableStarter
    ? pickBestStarters(updatedRoster, club.formation)
    : club.starterIds;

  const nextWeeklyTraining = !isUserClub
    ? avgStarterStamina < 74
      ? 'REGENERATIVO'
      : club.aiProfile === 'COMPRADOR'
      ? 'TATICO'
      : result.round % 2 === 0
      ? 'TATICO'
      : 'BOLAS_PARADAS'
    : club.weeklyTraining;

  const prevSeasonFin = club.seasonFinance ?? {
    roundsCounted: 0,
    totalTicket: 0,
    totalMembers: 0,
    totalSponsorAndTv: 0,
    totalWages: 0,
    netBalance: 0,
  };

  return {
    ...club,
    budget,
    members: nextMembers,
    lastFinance: {
      round: result.round,
      ticketIncome,
      membersIncome,
      sponsorIncome,
      tvQuota,
      wageBill,
      netBalance,
      membersDelta,
      attendancePct,
    },
    seasonFinance: {
      roundsCounted: prevSeasonFin.roundsCounted + 1,
      totalTicket: prevSeasonFin.totalTicket + ticketIncome,
      totalMembers: prevSeasonFin.totalMembers + membersIncome,
      totalSponsorAndTv: prevSeasonFin.totalSponsorAndTv + sponsorIncome + tvQuota,
      totalWages: prevSeasonFin.totalWages + wageBill,
      netBalance: prevSeasonFin.netBalance + netBalance,
    },
    roster: updatedRoster,
    starterIds,
    weeklyTraining: nextWeeklyTraining,
  };
}

export function simulateRound(state: GameState): GameState {
  if (state.seasonFinished) {
    return state;
  }

  const round = state.currentRound;
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const roundResults: MatchResult[] = [];
  const nextHallOfFame: HallOfFame = {
    ...state.hallOfFame,
    titlesByClub: { ...state.hallOfFame.titlesByClub },
    cupTitlesByClub: { ...(state.hallOfFame.cupTitlesByClub ?? {}) },
    continentalTitlesByClub: { ...(state.hallOfFame.continentalTitlesByClub ?? {}) },
  };

  const updatedFixtures = state.fixtures.map((f, idx) => {
    if (f.round !== round) return f;
    const home = clubMap.get(f.homeClubId)!;
    const away = clubMap.get(f.awayClubId)!;
    const matchSeed = state.seed + state.season * 10_000 + round * 100 + idx;
    const result = simulateMatch(f, home, away, matchSeed, state.userClubId);
    roundResults.push(result);

    clubMap.set(home.id, updateClubAfterMatch(home, result, true, home.id === state.userClubId));
    clubMap.set(away.id, updateClubAfterMatch(away, result, false, away.id === state.userClubId));

    const diff = Math.abs(result.homeGoals - result.awayGoals);
    if (diff > 0 && (!nextHallOfFame.biggestWin || diff > nextHallOfFame.biggestWin.diff)) {
      const homeWon = result.homeGoals > result.awayGoals;
      nextHallOfFame.biggestWin = {
        season: state.season,
        round,
        winnerName: homeWon ? home.name : away.name,
        loserName: homeWon ? away.name : home.name,
        score: `${Math.max(result.homeGoals, result.awayGoals)}x${Math.min(result.homeGoals, result.awayGoals)}`,
        diff,
      };
    }

    return {
      ...f,
      played: true,
      result,
    };
  });

  const seasonFinished = round >= state.totalRounds;
  const nextState: GameState = {
    ...state,
    currentRound: seasonFinished ? round : round + 1,
    clubs: state.clubs.map((c) => clubMap.get(c.id)!),
    fixtures: updatedFixtures,
    lastRoundResults: roundResults,
    hallOfFame: nextHallOfFame,
    seasonFinished,
    h2hHistory: updateH2HHistory(state.h2hHistory, state.userClubId, roundResults),
  };

  let enrichedState: GameState = {
    ...nextState,
    activeAuction: generateFlashAuctionForRound(nextState),
    activeDilemma: maybeGenerateDilemma(nextState) ?? state.activeDilemma ?? null,
  };
  enrichedState = {
    ...enrichedState,
    incomingOffer: maybeGenerateIncomingOffer(enrichedState) ?? state.incomingOffer ?? null,
  };
  if (enrichedState.currentRound === 15 && !enrichedState.seasonFinished) {
    enrichedState = runAiWindowActivity(enrichedState, false);
  }
  if (!enrichedState.seasonFinished && enrichedState.currentRound >= 5 && enrichedState.currentRound % 5 === 0) {
    const sA = computeStandings(enrichedState.clubs, enrichedState.fixtures, 1);
    const sB = computeStandings(enrichedState.clubs, enrichedState.fixtures, 2);
    enrichedState = adjustAiTacticsForStandings(enrichedState, sA, sB);
  }
  return enrichedState;
}

export function getNextUserFixture(state: GameState): Fixture | undefined {
  if (state.seasonFinished) return undefined;
  return state.fixtures.find(
    (f) =>
      f.round === state.currentRound &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
  );
}

export function startInteractiveRound(state: GameState): LiveMatchSession {
  if (state.seasonFinished) {
    throw new Error('Temporada já finalizada.');
  }
  const round = state.currentRound;
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const roundFixtures = state.fixtures.filter((f) => f.round === round);

  let userFixture: Fixture | undefined;
  let userFixtureIdx = 0;
  const otherResults: MatchResult[] = [];

  roundFixtures.forEach((f, idx) => {
    const isUser = f.homeClubId === state.userClubId || f.awayClubId === state.userClubId;
    if (isUser) {
      userFixture = f;
      userFixtureIdx = idx;
    } else {
      const home = clubMap.get(f.homeClubId)!;
      const away = clubMap.get(f.awayClubId)!;
      const matchSeed = state.seed + state.season * 10_000 + round * 100 + idx;
      otherResults.push(simulateMatch(f, home, away, matchSeed));
    }
  });

  if (!userFixture) {
    throw new Error('Partida do usuário não encontrada na rodada atual.');
  }

  const home = clubMap.get(userFixture.homeClubId)!;
  const away = clubMap.get(userFixture.awayClubId)!;
  const userSeed = state.seed + state.season * 10_000 + round * 100 + userFixtureIdx;

  return startLiveMatchSession(userFixture, home, away, state.userClubId, userSeed, otherResults);
}

export function commitInteractiveRound(
  state: GameState,
  userResult: MatchResult,
  otherResults: MatchResult[]
): GameState {
  const round = state.currentRound;
  const allResults = [userResult, ...otherResults];
  const resultByFixture = new Map(allResults.map((r) => [r.fixtureId, r]));
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const nextHallOfFame: HallOfFame = {
    ...state.hallOfFame,
    titlesByClub: { ...state.hallOfFame.titlesByClub },
    cupTitlesByClub: { ...(state.hallOfFame.cupTitlesByClub ?? {}) },
    continentalTitlesByClub: { ...(state.hallOfFame.continentalTitlesByClub ?? {}) },
  };

  const updatedFixtures = state.fixtures.map((f) => {
    if (f.round !== round) return f;
    const result = resultByFixture.get(f.id)!;
    const home = clubMap.get(f.homeClubId)!;
    const away = clubMap.get(f.awayClubId)!;

    clubMap.set(home.id, updateClubAfterMatch(home, result, true, home.id === state.userClubId));
    clubMap.set(away.id, updateClubAfterMatch(away, result, false, away.id === state.userClubId));

    const diff = Math.abs(result.homeGoals - result.awayGoals);
    if (diff > 0 && (!nextHallOfFame.biggestWin || diff > nextHallOfFame.biggestWin.diff)) {
      const homeWon = result.homeGoals > result.awayGoals;
      nextHallOfFame.biggestWin = {
        season: state.season,
        round,
        winnerName: homeWon ? home.name : away.name,
        loserName: homeWon ? away.name : home.name,
        score: `${Math.max(result.homeGoals, result.awayGoals)}x${Math.min(result.homeGoals, result.awayGoals)}`,
        diff,
      };
    }

    return { ...f, played: true, result };
  });

  const seasonFinished = round >= state.totalRounds;
  const nextState: GameState = {
    ...state,
    currentRound: seasonFinished ? round : round + 1,
    clubs: state.clubs.map((c) => clubMap.get(c.id)!),
    fixtures: updatedFixtures,
    lastRoundResults: allResults,
    hallOfFame: nextHallOfFame,
    seasonFinished,
    h2hHistory: updateH2HHistory(state.h2hHistory, state.userClubId, allResults),
  };

  let enrichedState: GameState = {
    ...nextState,
    activeAuction: generateFlashAuctionForRound(nextState),
    activeDilemma: maybeGenerateDilemma(nextState) ?? state.activeDilemma ?? null,
  };
  enrichedState = {
    ...enrichedState,
    incomingOffer: maybeGenerateIncomingOffer(enrichedState) ?? state.incomingOffer ?? null,
  };
  if (enrichedState.currentRound === 15 && !enrichedState.seasonFinished) {
    enrichedState = runAiWindowActivity(enrichedState, false);
  }
  if (!enrichedState.seasonFinished && enrichedState.currentRound >= 5 && enrichedState.currentRound % 5 === 0) {
    const sA = computeStandings(enrichedState.clubs, enrichedState.fixtures, 1);
    const sB = computeStandings(enrichedState.clubs, enrichedState.fixtures, 2);
    enrichedState = adjustAiTacticsForStandings(enrichedState, sA, sB);
  }
  return enrichedState;
}

function computeSeasonAwards(clubs: Club[], season: number): SeasonAwards {
  type Entry = {
    player: Player;
    club: Club;
    avgRating: number;
    matches: number;
  };
  const all: Entry[] = clubs.flatMap((club) =>
    club.roster.map((player) => {
      const matches = player.matchesPlayed ?? 0;
      const avgRating =
        matches > 0
          ? Math.round(((player.ratingSum ?? matches * 6.5) / matches) * 100) / 100
          : 6.0;
      return { player, club, avgRating, matches };
    })
  );

  const toWinner = (e: Entry, valueLabel: string): SeasonAwardWinner => ({
    playerId: e.player.id,
    playerName: e.player.name,
    clubId: e.club.id,
    clubName: e.club.name,
    clubShortName: e.club.shortName,
    position: e.player.position,
    valueLabel,
  });

  const qualified = all.filter((e) => e.matches >= 10);
  const pool = qualified.length >= 11 ? qualified : all;

  const goldenBallEntry = [...pool].sort(
    (a, b) =>
      b.avgRating + b.player.goals * 0.03 + (b.player.mvpCount ?? 0) * 0.05 -
      (a.avgRating + a.player.goals * 0.03 + (a.player.mvpCount ?? 0) * 0.05)
  )[0];

  const goldenBootEntry = [...all].sort(
    (a, b) => b.player.goals - a.player.goals || b.player.assists - a.player.assists
  )[0];

  const playmakerEntry = [...all].sort(
    (a, b) => b.player.assists - a.player.assists || b.avgRating - a.avgRating
  )[0];

  const gks = pool.filter((e) => e.player.position === 'GOL');
  const goldenGloveEntry = [...(gks.length > 0 ? gks : pool)].sort(
    (a, b) =>
      (b.player.cleanSheets ?? 0) * 0.15 + b.avgRating -
      ((a.player.cleanSheets ?? 0) * 0.15 + a.avgRating)
  )[0];

  const u21 = pool.filter((e) => e.player.age <= 21);
  const bestYoungEntry =
    u21.length > 0
      ? [...u21].sort(
          (a, b) => b.avgRating + b.player.goals * 0.04 - (a.avgRating + a.player.goals * 0.04)
        )[0]
      : undefined;

  const pickPos = (pos: Position, count: number) =>
    [...pool]
      .filter((e) => e.player.position === pos)
      .sort((a, b) => b.avgRating - a.avgRating || b.player.goals - a.player.goals)
      .slice(0, count)
      .map((e) => toWinner(e, `Nota ${e.avgRating.toFixed(2)}`));

  const teamOfTheSeason: SeasonAwardWinner[] = [
    ...pickPos('GOL', 1),
    ...pickPos('DEF', 4),
    ...pickPos('MEI', 3),
    ...pickPos('ATA', 3),
  ];

  return {
    season,
    goldenBall: toWinner(
      goldenBallEntry,
      `Nota ${goldenBallEntry.avgRating.toFixed(2)} · ${goldenBallEntry.player.goals}G`
    ),
    goldenBoot: toWinner(goldenBootEntry, `${goldenBootEntry.player.goals} gols`),
    playmaker: toWinner(playmakerEntry, `${playmakerEntry.player.assists} assist.`),
    goldenGlove: toWinner(
      goldenGloveEntry,
      `${goldenGloveEntry.player.cleanSheets ?? 0} SG · Nota ${goldenGloveEntry.avgRating.toFixed(2)}`
    ),
    bestYoungPlayer: bestYoungEntry
      ? toWinner(
          bestYoungEntry,
          `${bestYoungEntry.player.age}a · Nota ${bestYoungEntry.avgRating.toFixed(2)}`
        )
      : undefined,
    teamOfTheSeason,
  };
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

export function getReputationProjection(state: GameState, club: Club): ReputationProjection {
  const standings = computeStandings(state.clubs, state.fixtures, club.division);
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

export function advanceToNextSeason(inputState: GameState): GameState {
  if (!inputState.seasonFinished) {
    throw new Error('Não é possível virar a temporada antes de concluir todas as rodadas.');
  }

  // Se houver fases pendentes da Copa Nacional ou Continental, conclui antes da virada
  let state = inputState;
  while (state.cup && state.cup.currentStage !== 'FINISHED') {
    state = playCurrentCupStage(state);
  }
  while (state.continentalCup && state.continentalCup.currentStage !== 'FINISHED') {
    state = commitContinentalStage(state);
  }

  const rng = createRng(state.seed + state.season * 7919);
  const standingsA = computeStandings(state.clubs, state.fixtures, 1);
  const standingsB = computeStandings(state.clubs, state.fixtures, 2);
  const champion = standingsA[0];
  const runnerUp = standingsA[1];

  // Acesso e Rebaixamento real: 4 últimos da Série A caem; 4 primeiros da Série B sobem
  const relegatedRows = standingsB.length >= 4 ? standingsA.slice(-4) : [];
  const promotedRows = standingsB.length >= 4 ? standingsB.slice(0, 4) : [];
  const relegatedSet = new Set(relegatedRows.map((r) => r.clubId));
  const promotedSet = new Set(promotedRows.map((r) => r.clubId));

  let topScorer: { player: Player; clubName: string } | null = null;
  for (const club of state.clubs) {
    if (club.division !== 1) continue;
    for (const p of club.roster) {
      if (!topScorer || p.goals > topScorer.player.goals) {
        topScorer = { player: p, clubName: club.name };
      }
    }
  }

  const div1Fixtures = state.fixtures.filter((f) => f.division === 1);
  const totalGoals = div1Fixtures.reduce(
    (sum, f) => sum + (f.result ? f.result.homeGoals + f.result.awayGoals : 0),
    0
  );
  const avgGoalsPerMatch = Number((totalGoals / Math.max(1, div1Fixtures.length)).toFixed(2));

  const summary: SeasonSummary = {
    seasonNumber: state.season,
    championClubId: champion.clubId,
    championName: champion.clubName,
    runnerUpName: runnerUp.clubName,
    cupChampionName: state.cup?.championName,
    topScorerName: topScorer?.player.name ?? '-',
    topScorerClubName: topScorer?.clubName ?? '-',
    topScorerGoals: topScorer?.player.goals ?? 0,
    totalGoals,
    avgGoalsPerMatch,
  };

  const nextHallOfFame: HallOfFame = {
    ...state.hallOfFame,
    titlesByClub: {
      ...state.hallOfFame.titlesByClub,
      [champion.clubName]: (state.hallOfFame.titlesByClub[champion.clubName] ?? 0) + 1,
    },
    cupTitlesByClub: { ...(state.hallOfFame.cupTitlesByClub ?? {}) },
    continentalTitlesByClub: { ...(state.hallOfFame.continentalTitlesByClub ?? {}) },
    biggestWin: state.hallOfFame.biggestWin,
    bestSeasonScorer:
      topScorer &&
      (!state.hallOfFame.bestSeasonScorer ||
        topScorer.player.goals > state.hallOfFame.bestSeasonScorer.goals)
        ? {
            season: state.season,
            playerName: topScorer.player.name,
            clubName: topScorer.clubName,
            goals: topScorer.player.goals,
          }
        : state.hallOfFame.bestSeasonScorer,
  };

  // Premiação por posição + acesso/rebaixamento + envelhecimento + evolução + aposentadoria + regens + nova peneira Sub-19
  const rankByClub = new Map<string, number>();
  standingsA.forEach((row, idx) => rankByClub.set(row.clubId, idx + 1));
  standingsB.forEach((row, idx) => rankByClub.set(row.clubId, idx + 1));

  const seasonAwards = computeSeasonAwards(state.clubs, state.season);

  const userReport: SeasonTransitionReport = {
    seasonCompleted: state.season,
    retired: [],
    improved: [],
    declined: [],
    youthIntakeCount: 3,
    promotedToA: promotedRows.map((r) => r.clubName),
    relegatedToB: relegatedRows.map((r) => r.clubName),
    awards: seasonAwards,
    mentorshipsCompleted: [],
  };

  const userClubBeforeSeasonEnd = state.clubs.find((c) => c.id === state.userClubId);
  const userDivStandings = userClubBeforeSeasonEnd?.division === 2 ? standingsB : standingsA;
  const userStandingRow = userDivStandings.find((r) => r.clubId === state.userClubId);
  const userWonLeagueA = champion.clubId === state.userClubId;
  const userWonLeagueB = standingsB[0]?.clubId === state.userClubId;
  const userWonCup = state.cup?.championClubId === state.userClubId;
  const userWonContinental = state.continentalCup?.championClubId === state.userClubId;

  // Avalia resultado do cenário (Crise Histórica / Desafio Diário) antes de resetar a temporada
  const userFinalRankEval = userDivStandings.findIndex((s) => s.clubId === state.userClubId) + 1;
  if (state.activeScenario && userClubBeforeSeasonEnd) {
    const sc = state.activeScenario;
    const divSize = userDivStandings.length || 16;
    const topHalfLimit = Math.floor(divSize / 2);
    let succeeded = false;
    let summary = '';
    if (sc.id === 'miracle_z4') {
      succeeded = userFinalRankEval > 0 && userFinalRankEval <= Math.max(1, divSize - 4);
      summary = succeeded
        ? `Missão cumprida! ${userClubBeforeSeasonEnd.name} escapou do Z4 e fechou em ${userFinalRankEval}º lugar.`
        : `Não deu: ${userClubBeforeSeasonEnd.name} fechou em ${userFinalRankEval}º lugar e caiu para a Série B.`;
    } else if (sc.id === 'youth_only') {
      succeeded = (userFinalRankEval > 0 && userFinalRankEval <= 4) || userWonCup;
      summary = succeeded
        ? userWonCup
          ? `Taça na base! ${userClubBeforeSeasonEnd.name} conquistou a Copa e cumpriu o desafio.`
          : `A base decidiu! ${userClubBeforeSeasonEnd.name} terminou no G4 (${userFinalRankEval}º lugar).`
        : `Ficou perto: ${userClubBeforeSeasonEnd.name} terminou em ${userFinalRankEval}º lugar sem G4 nem Copa.`;
    } else if (sc.id === 'zero_budget') {
      const healthyBudget = userClubBeforeSeasonEnd.budget >= 0;
      succeeded = userFinalRankEval > 0 && userFinalRankEval <= topHalfLimit && healthyBudget;
      summary = succeeded
        ? `Gestão exemplar! ${userFinalRankEval}º lugar com o caixa positivo.`
        : !healthyBudget
        ? `O caixa fechou negativo (${userFinalRankEval}º lugar) e o desafio falhou.`
        : `Caixa equilibrado, mas o ${userFinalRankEval}º lugar ficou fora do Top ${topHalfLimit}.`;
    } else if (sc.id.startsWith('daily_')) {
      const goalLimit = userClubBeforeSeasonEnd.division === 2 ? 4 : topHalfLimit;
      succeeded = userFinalRankEval > 0 && userFinalRankEval <= goalLimit;
      summary = succeeded
        ? `Desafio Diário vencido! ${userClubBeforeSeasonEnd.name} fechou em ${userFinalRankEval}º lugar.`
        : `Desafio Diário não concluído: ${userClubBeforeSeasonEnd.name} terminou em ${userFinalRankEval}º lugar.`;
    } else {
      succeeded = userFinalRankEval > 0 && userFinalRankEval <= topHalfLimit;
      summary = `${userClubBeforeSeasonEnd.name} terminou o cenário em ${userFinalRankEval}º lugar.`;
    }
    userReport.scenarioOutcome = {
      scenarioId: sc.id,
      title: sc.title,
      targetLabel: sc.targetLabel,
      succeeded,
      summary,
    };
  }

  // Avalia objetivos da diretoria antes da virada
  const prevObjectives = state.boardObjectives ?? (userClubBeforeSeasonEnd ? generateBoardObjectives(userClubBeforeSeasonEnd, state.season) : []);
  const cupStageOrder: Record<string, number> = {
    PRIMEIRA_FASE: 1,
    OITAVAS: 2,
    QUARTAS: 3,
    SEMIFINAL: 4,
    FINAL: 5,
  };
  let bestUserCupStage = 0;
  for (const m of state.cup?.matches ?? []) {
    if (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId) {
      bestUserCupStage = Math.max(bestUserCupStage, cupStageOrder[m.stage] ?? 0);
    }
  }
  const youthWithMinutes = (userClubBeforeSeasonEnd?.roster ?? []).filter(
    (p) => p.age <= 21 && (p.matchesPlayed ?? 0) >= 8
  ).length;

  let objectivesBonusTotal = 0;
  let objectivesCompletedCount = 0;
  const objectivesSummary = prevObjectives.map((obj) => {
    let completed = false;
    if (obj.targetType === 'RANK') {
      completed = userFinalRankEval > 0 && userFinalRankEval <= obj.targetValue;
    } else if (obj.targetType === 'CUP') {
      completed = bestUserCupStage >= obj.targetValue;
    } else if (obj.targetType === 'YOUTH') {
      completed = youthWithMinutes >= obj.targetValue;
    }
    if (completed) {
      objectivesBonusTotal += obj.reward;
      objectivesCompletedCount++;
    }
    return { label: obj.label, completed, reward: obj.reward };
  });

  const lostFreeContracts: string[] = [];
  const departedFreeAgents: Player[] = [];

  const nextClubs = state.clubs.map((club, clubIdx) => {
    const isUser = club.id === state.userClubId;
    const rank = rankByClub.get(club.id) ?? 16;
    const basePrize = Math.max(300_000, (17 - rank) * 240_000);
    const prizeMoney = club.division === 2 ? Math.round(basePrize * 0.45) : basePrize;
    const nextDivision: Division = relegatedSet.has(club.id)
      ? 2
      : promotedSet.has(club.id)
      ? 1
      : club.division;
    const coachingLevel = club.facilities?.coaching ?? 1;
    const academyLevel = club.facilities?.academy ?? 1;

    const nextRoster: Player[] = [];
    let userKeptGkCount = isUser
      ? club.roster.filter((x) => x.position === 'GOL' && !x.loanedFromClubId && (x.contractYears ?? 2) > 1).length
      : 2;
    let userProjectedCount = isUser ? club.roster.length : 20;
    for (const p of club.roster) {
      const nextAge = p.age + 1;
      const retires = p.retiringAfterSeason || nextAge >= 38 || (nextAge >= 35 && rng.chance(0.45));

      if (
        isUser &&
        !retires &&
        !p.loanedFromClubId &&
        (p.contractYears ?? 2) <= 1 &&
        userProjectedCount > 14 &&
        (p.position !== 'GOL' || userKeptGkCount >= 1)
      ) {
        lostFreeContracts.push(`${p.name} (${p.position} · FOR ${p.rating})`);
        departedFreeAgents.push({
          ...ensurePlayerDetails(p),
          age: nextAge,
          contractYears: 0,
          morale: 72,
          stamina: 100,
          goals: 0,
          assists: 0,
          matchesPlayed: 0,
          yellowCards: 0,
          suspendedRounds: 0,
          injuredRounds: 0,
          formerClubIds: Array.from(new Set([...(p.formerClubIds ?? []), club.id])),
        });
        userProjectedCount--;
        continue;
      }

      if (retires) {
        if (isUser) {
          userReport.retired.push({ name: p.name, age: p.age, position: p.position });
        }
        // Gera jovem da base (regen) na mesma posição
        const rating = Math.max(
          54,
          Math.min(74, Math.round(club.reputation * 0.72 + academyLevel + rng.int(-5, 5)))
        );
        const regenIv = generateGrowthIv(rng, academyLevel, academyLevel >= 4 && rng.chance(0.2));
        const regenCurve = rollGrowthCurve(rng);
        const potential = Math.min(96, rating + rng.int(6 + academyLevel, 13 + academyLevel) + Math.round(regenIv / 4));
        const regenTrait = rng.pick(TRAITS_BY_POS[p.position]);
        nextRoster.push({
          id: `${club.id}-s${state.season + 1}-${rng.int(1000, 9999)}`,
          name: `${rng.pick(REGEN_FIRST)} ${rng.pick(REGEN_LAST)}`,
          position: p.position,
          rating,
          age: rng.int(17, 19),
          potential,
          growthIv: regenIv,
          growthCurve: regenCurve,
          trait: regenTrait,
          stamina: 100,
          morale: 75,
          wage: calculatePlayerWage(rating),
          value: calculatePlayerValue(rating, 18, potential),
          goals: 0,
          assists: 0,
          yellowCards: 0,
          suspendedRounds: 0,
          injuredRounds: 0,
          injuryProne: rollInjuryProne(rng),
          retiringAfterSeason: false,
          attributes: generatePlayerAttributes(p.position, rating, regenTrait, rng),
          preferredFoot: rollPreferredFoot(rng),
          contractYears: 3,
          clubMatches: 0,
          clubTitles: 0,
        });
      } else {
        const detailed = ensurePlayerDetails(p);
        const iv = detailed.growthIv ?? 15;
        const curve = detailed.growthCurve ?? 'CONSTANTE';
        let nextRating = p.rating;
        let nextTrait = p.trait;
        let nextAttributes = detailed.attributes ? { ...detailed.attributes } : undefined;

        // Evolução guiada por IV (0..31) + Curva + Minutos em campo + Comissão Técnica
        const canGrowAge = curve === 'TARDIO' ? nextAge <= 26 : nextAge <= 24;
        if (canGrowAge && nextRating < p.potential) {
          const ivBonus = iv >= 27 ? 3 : iv >= 22 ? 2 : iv >= 14 ? 1 : 0;
          const curveBonus =
            (curve === 'EXPLOSIVO' && nextAge <= 21) ||
            (curve === 'TARDIO' && nextAge >= 21 && nextAge <= 25)
              ? 1
              : 0;
          const coachBonus = Math.floor(coachingLevel / 2); // 0..2
          let maxGrowth = Math.max(1, 1 + ivBonus + curveBonus + coachBonus);
          let minGrowth = iv >= 22 ? 2 : 1;

          // Minutos em campo importam para o usuário: jovem encostado evolui muito menos
          const playedCount = p.matchesPlayed ?? 0;
          if (isUser && playedCount < 6) {
            maxGrowth = Math.max(1, Math.floor(maxGrowth * 0.45));
            minGrowth = playedCount === 0 ? 0 : 1;
          }

          let gain = rng.int(minGrowth, Math.max(minGrowth, maxGrowth));

          // Mentoria de veterano (30+) na mesma posição: +1 FOR e 70% de chance de herdar Trait!
          if (p.mentorId && p.age <= 21) {
            const mentor = club.roster.find((m) => m.id === p.mentorId && m.age >= 30);
            if (mentor) {
              gain += 1;
              if (mentor.trait !== p.trait && rng.chance(0.7)) {
                nextTrait = mentor.trait;
                if (isUser) {
                  userReport.mentorshipsCompleted?.push({
                    mentorName: mentor.name,
                    menteeName: p.name,
                    traitLabel: TRAIT_META[mentor.trait].label,
                  });
                }
              }
            }
          }

          nextRating = Math.min(p.potential, nextRating + gain);
          if (nextAttributes && nextRating > p.rating) {
            const delta = nextRating - p.rating;
            nextAttributes.fin = Math.min(99, nextAttributes.fin + delta);
            nextAttributes.cri = Math.min(99, nextAttributes.cri + delta);
            nextAttributes.mar = Math.min(99, nextAttributes.mar + delta);
            nextAttributes.fis = Math.min(99, nextAttributes.fis + delta);
          }
        } else if (nextAge >= 31) {
          // Anti-snowball: declínio real pós-31 anos (mais acentuado aos 33+), especialmente físico
          const drop = nextAge >= 34 ? rng.int(2, 4) : nextAge >= 32 ? rng.int(1, 3) : rng.int(1, 2);
          nextRating = Math.max(48, nextRating - drop);
          if (nextAttributes) {
            nextAttributes.fis = Math.max(35, nextAttributes.fis - (drop + 1));
            nextAttributes.fin = Math.max(35, nextAttributes.fin - Math.max(0, drop - 1));
            nextAttributes.mar = Math.max(35, nextAttributes.mar - Math.max(0, drop - 1));
          }
        }

        if (isUser && nextRating > p.rating) {
          userReport.improved.push({ name: p.name, from: p.rating, to: nextRating });
        } else if (isUser && nextRating < p.rating) {
          userReport.declined.push({ name: p.name, from: p.rating, to: nextRating });
        }

        const prevContract = p.contractYears ?? 2;
        const nextContract = prevContract <= 1 ? rng.int(2, 4) : prevContract - 1;
        const rawNextVal = calculatePlayerValue(nextRating, nextAge, p.potential);
        const isBestYoung = seasonAwards.bestYoungPlayer?.playerId === p.id;
        const nextValue = isBestYoung
          ? Math.round((rawNextVal * 1.15) / 10_000) * 10_000
          : rawNextVal;

        const clubWonTitle =
          (champion.clubId === club.id ? 1 : 0) +
          (state.cup?.championClubId === club.id ? 1 : 0) +
          (state.continentalCup?.championClubId === club.id ? 1 : 0);

        nextRoster.push({
          ...detailed,
          age: nextAge,
          rating: nextRating,
          trait: nextTrait,
          attributes: nextAttributes ?? detailed.attributes,
          stamina: 100,
          morale: 75,
          wage: calculatePlayerWage(nextRating),
          value: nextValue,
          goals: 0,
          assists: 0,
          matchesPlayed: 0,
          ratingSum: 0,
          mvpCount: 0,
          cleanSheets: 0,
          hotStreak: 0,
          yellowCards: 0,
          suspendedRounds: 0,
          injuredRounds: 0,
          retiringAfterSeason: nextAge >= 35,
          contractYears: nextContract,
          clubTitles: (p.clubTitles ?? 0) + clubWonTitle,
          mentorId: nextAge > 21 ? undefined : p.mentorId,
        });
      }
    }

    const extraObjectivePrize = isUser ? objectivesBonusTotal : 0;
    const budget = Math.min(60_000_000, Math.max(-2_000_000, club.budget + prizeMoney + extraObjectivePrize));

    // Evolução dinâmica de reputação do clube conforme desempenho esportivo
    const { delta: repDelta } = computeReputationDelta({
      division: club.division,
      rank,
      promoted: promotedSet.has(club.id),
      relegated: relegatedSet.has(club.id),
      wonNationalCup: state.cup?.championClubId === club.id,
      wonContinentalCup: state.continentalCup?.championClubId === club.id,
    });
    const nextReputation = Math.max(40, Math.min(95, club.reputation + repDelta));

    const youthAcademy = generateYouthIntake(
      club.id,
      state.season + 1,
      academyLevel,
      state.seed + (state.season + 1) * 521 + clubIdx * 17
    );

    return {
      ...club,
      division: nextDivision,
      reputation: nextReputation,
      budget,
      youthAcademy,
      seasonFinance: null,
      roster: nextRoster,
      starterIds: pickBestStarters(nextRoster, club.formation),
    };
  });

  const nextSeason = state.season + 1;
  const returnedFromLoan: Array<{ name: string; from: number; to: number }> = [];
  const arrivedPreContracts: string[] = [];

  // Processa empréstimos (devolve emprestados ao clube de origem e retorna jovens emprestados com +3..+5 FOR!)
  const returningToParent = new Map<string, Player[]>();
  let clubsPostLoans = nextClubs.map((c) => {
    const kept: Player[] = [];
    for (const p of c.roster) {
      if (p.loanedFromClubId) {
        const list = returningToParent.get(p.loanedFromClubId) ?? [];
        list.push({ ...p, loanedFromClubId: undefined });
        returningToParent.set(p.loanedFromClubId, list);
      } else {
        kept.push(p);
      }
    }
    return { ...c, roster: kept };
  });

  clubsPostLoans = clubsPostLoans.map((c) => {
    const incoming = returningToParent.get(c.id) ?? [];
    const userLoanReturns: Player[] = [];
    if (c.id === state.userClubId) {
      for (const lo of state.loanedOutPlayers ?? []) {
        const iv = lo.player.growthIv ?? 15;
        const growth =
          iv >= 25 ? rng.int(3, 4) : iv >= 15 ? rng.int(2, 3) : rng.int(1, 2);
        const newRating = Math.min(lo.player.potential, lo.player.rating + growth);
        const ratingDelta = newRating - lo.player.rating;
        const nextAttrs = lo.player.attributes
          ? {
              fin: Math.min(99, lo.player.attributes.fin + ratingDelta),
              cri: Math.min(99, lo.player.attributes.cri + ratingDelta),
              mar: Math.min(99, lo.player.attributes.mar + ratingDelta),
              fis: Math.min(99, lo.player.attributes.fis + ratingDelta),
            }
          : undefined;
        returnedFromLoan.push({ name: lo.player.name, from: lo.player.rating, to: newRating });
        const nextAge = lo.player.age + 1;
        const prevContract = lo.player.contractYears ?? 2;
        const nextContract = Math.max(1, prevContract - 1);
        userLoanReturns.push({
          ...lo.player,
          age: nextAge,
          rating: newRating,
          attributes: nextAttrs ?? lo.player.attributes,
          stamina: 100,
          morale: 85,
          value: calculatePlayerValue(newRating, nextAge, lo.player.potential),
          wage: calculatePlayerWage(newRating),
          goals: 0,
          assists: 0,
          matchesPlayed: 0,
          ratingSum: 0,
          mvpCount: 0,
          cleanSheets: 0,
          hotStreak: 0,
          yellowCards: 0,
          suspendedRounds: 0,
          injuredRounds: 0,
          retiringAfterSeason: nextAge >= 35,
          contractYears: nextContract,
        });
      }
    }
    const merged = [...c.roster, ...incoming, ...userLoanReturns];
    return {
      ...c,
      roster: merged,
      starterIds: pickBestStarters(merged, c.formation),
    };
  });

  // Processa Pré-Contratos (Lei Bosman) assinados pelo usuário
  for (const pc of state.preContracts ?? []) {
    const fromClub = clubsPostLoans.find((c) => c.id === pc.fromClubId);
    const moving = fromClub?.roster.find((p) => p.id === pc.playerId);
    if (fromClub && moving && fromClub.roster.length > 14) {
      clubsPostLoans = clubsPostLoans.map((c) => {
        if (c.id === pc.fromClubId) {
          const r = c.roster.filter((p) => p.id !== pc.playerId);
          return { ...c, roster: r, starterIds: pickBestStarters(r, c.formation) };
        }
        if (c.id === pc.toClubId && c.roster.length < 24) {
          const r = [...c.roster, { ...moving, contractYears: 3, morale: 85 }];
          arrivedPreContracts.push(`${moving.name} (${moving.position} · FOR ${moving.rating})`);
          return { ...c, roster: r, starterIds: pickBestStarters(r, c.formation) };
        }
        return c;
      });
    }
  }

  // Confiança da Diretoria + Metas + Convites de Carreira (e Demissão real se confiança < 18)
  const userFinalRank = userFinalRankEval;
  let nextConfidence = state.boardConfidence ?? 75;
  if (userFinalRank <= 4) nextConfidence = Math.min(100, nextConfidence + 15);
  else if (userFinalRank >= 13) nextConfidence = Math.max(10, nextConfidence - 22);
  if (objectivesCompletedCount === prevObjectives.length && prevObjectives.length > 0) {
    nextConfidence = Math.min(100, nextConfidence + 10);
  } else if (objectivesCompletedCount === 0 && prevObjectives.length > 0) {
    nextConfidence = Math.max(10, nextConfidence - 12);
  }
  if ((userClubBeforeSeasonEnd?.budget ?? 0) < 0) {
    nextConfidence = Math.max(10, nextConfidence - 10);
  }

  const fired = nextConfidence < 18;

  const careerOffers: Array<{
    clubId: string;
    clubName: string;
    division: Division;
    budget: number;
    reason: string;
  }> = [];
  if (fired) {
    const rebuildClubs = clubsPostLoans
      .filter((c) => c.id !== state.userClubId && c.division === 2)
      .sort((a, b) => b.budget - a.budget)
      .slice(0, 3);
    for (const rc of rebuildClubs) {
      careerOffers.push({
        clubId: rc.id,
        clubName: rc.name,
        division: rc.division,
        budget: rc.budget,
        reason: 'Projeto de reconstrução após saída do clube anterior.',
      });
    }
  } else if (userFinalRank <= 4) {
    const biggerClubs = clubsPostLoans
      .filter((c) => c.id !== state.userClubId && c.division === 1 && c.budget >= 6_000_000)
      .sort((a, b) => b.budget - a.budget)
      .slice(0, 2);
    for (const bc of biggerClubs) {
      careerOffers.push({
        clubId: bc.id,
        clubName: bc.name,
        division: bc.division,
        budget: bc.budget,
        reason: `Convite após grande campanha (${userFinalRank}º lugar)!`,
      });
    }
  }

  const nextFixtures = generateAllDivisionsSchedule(clubsPostLoans, state.seed + nextSeason * 131);

  const goldenBallPlayer = state.clubs
    .flatMap((c) => c.roster)
    .find((p) => p.id === seasonAwards.goldenBall.playerId);
  const gbAvg =
    goldenBallPlayer && (goldenBallPlayer.matchesPlayed ?? 0) > 0
      ? Math.round(((goldenBallPlayer.ratingSum ?? 0) / goldenBallPlayer.matchesPlayed!) * 100) / 100
      : 7.5;
  const nextGoldenBalls = [
    ...(nextHallOfFame.goldenBalls ?? []),
    {
      season: state.season,
      playerName: seasonAwards.goldenBall.playerName,
      clubName: seasonAwards.goldenBall.clubName,
      avgRating: gbAvg,
      goals: goldenBallPlayer?.goals ?? 0,
    },
  ];

  const userClubBefore = state.clubs.find((c) => c.id === state.userClubId);
  const nextClubIdols = { ...(nextHallOfFame.clubIdols ?? {}) };
  if (userClubBefore) {
    const topCareer = [...userClubBefore.roster].sort(
      (a, b) => (b.careerGoals ?? b.goals) - (a.careerGoals ?? a.goals)
    )[0];
    if (topCareer) {
      const prevIdol = nextClubIdols[userClubBefore.name];
      const topGoals = topCareer.careerGoals ?? topCareer.goals;
      if (!prevIdol || topGoals >= prevIdol.goals) {
        nextClubIdols[userClubBefore.name] = {
          playerName: topCareer.name,
          goals: topGoals,
          assists: topCareer.careerAssists ?? topCareer.assists,
          matches: topCareer.matchesPlayed ?? 0,
        };
      }
    }
  }

  const finalHallOfFame: HallOfFame = {
    ...nextHallOfFame,
    goldenBalls: nextGoldenBalls,
    clubIdols: nextClubIdols,
  };

  userReport.returnedFromLoan = returnedFromLoan;
  userReport.arrivedPreContracts = arrivedPreContracts;
  userReport.lostFreeContracts = lostFreeContracts;

  const g4DomesticIds = standingsA.slice(0, 4).map((s) => s.clubId);

  // Monta dados de Celebração / Desfecho da Temporada para o Wizard de Virada
  const userTopScorer = userClubBeforeSeasonEnd
    ? [...userClubBeforeSeasonEnd.roster].sort((a, b) => b.goals - a.goals)[0]
    : undefined;
  const userMvp = userClubBeforeSeasonEnd
    ? [...userClubBeforeSeasonEnd.roster]
        .filter((p) => (p.matchesPlayed ?? 0) >= 8)
        .sort(
          (a, b) =>
            (b.ratingSum ?? 0) / Math.max(1, b.matchesPlayed ?? 1) -
            (a.ratingSum ?? 0) / Math.max(1, a.matchesPlayed ?? 1)
        )[0]
    : undefined;

  const pendingCelebration: SeasonCelebration | null = userClubBeforeSeasonEnd
    ? {
        seasonCompleted: state.season,
        userClubName: userClubBeforeSeasonEnd.name,
        userClubShortName: userClubBeforeSeasonEnd.shortName,
        userClubPrimaryColor: userClubBeforeSeasonEnd.primaryColor,
        userClubSecondaryColor: userClubBeforeSeasonEnd.secondaryColor,
        userDivision: userClubBeforeSeasonEnd.division,
        userFinalRank,
        wonLeague: userWonLeagueA,
        wonDivisionB: userWonLeagueB,
        promoted: promotedSet.has(state.userClubId),
        relegated: relegatedSet.has(state.userClubId),
        wonCup: userWonCup,
        wonContinental: userWonContinental,
        campaignRecord: {
          won: userStandingRow?.won ?? 0,
          drawn: userStandingRow?.drawn ?? 0,
          lost: userStandingRow?.lost ?? 0,
          goalsFor: userStandingRow?.goalsFor ?? 0,
          goalsAgainst: userStandingRow?.goalsAgainst ?? 0,
          points: userStandingRow?.points ?? 0,
        },
        topScorer:
          userTopScorer && userTopScorer.goals > 0
            ? { name: userTopScorer.name, goals: userTopScorer.goals }
            : undefined,
        mvpPlayer: userMvp
          ? {
              name: userMvp.name,
              avgRating:
                Math.round(((userMvp.ratingSum ?? 0) / Math.max(1, userMvp.matchesPlayed ?? 1)) * 100) /
                100,
            }
          : undefined,
        totalClubLeagueTitles: finalHallOfFame.titlesByClub[userClubBeforeSeasonEnd.name] ?? 0,
        totalClubCupTitles:
          finalHallOfFame.cupTitlesByClub?.[userClubBeforeSeasonEnd.name] ?? 0,
        objectivesSummary,
        fired,
      }
    : null;

  const userClubNext = clubsPostLoans.find((c) => c.id === state.userClubId);
  const nextObjectives = userClubNext ? generateBoardObjectives(userClubNext, nextSeason) : [];
  const careerEntry: ManagerSeasonEntry | null = userClubBeforeSeasonEnd
    ? {
        season: state.season,
        clubId: userClubBeforeSeasonEnd.id,
        clubName: userClubBeforeSeasonEnd.name,
        division: userClubBeforeSeasonEnd.division,
        finalRank: userFinalRank,
        points: userStandingRow?.points ?? 0,
        wonLeague: userWonLeagueA || userWonLeagueB,
        wonCup: userWonCup,
        wonContinental: userWonContinental,
      }
    : null;
  const nextManagerCareer = careerEntry
    ? [...(state.managerCareer ?? []), careerEntry]
    : state.managerCareer ?? [];

  let nextState: GameState = {
    ...state,
    season: nextSeason,
    currentRound: 1,
    clubs: clubsPostLoans,
    fixtures: nextFixtures,
    lastRoundResults: [],
    history: [...state.history, summary],
    hallOfFame: finalHallOfFame,
    seasonFinished: false,
    lastTransitionReport: userReport,
    pendingCelebration,
    activeScenario: undefined,
    managerCareer: nextManagerCareer,
    activeDilemma: null,
    incomingOffer: null,
    rejectedOfferCooldowns: {},
    loanedOutPlayers: [],
    preContracts: [],
    boardConfidence: fired ? 50 : nextConfidence,
    boardObjectives: nextObjectives,
    careerOffers,
    freeAgents: [...generateFreeAgents(state.seed, nextSeason), ...departedFreeAgents],
    cup: createCupBracket(clubsPostLoans, nextSeason, state.seed, state.userClubId),
    continentalCup: createContinentalBracket(clubsPostLoans, g4DomesticIds, nextSeason, state.seed),
  };

  nextState = runAiWindowActivity(nextState, true);

  return {
    ...nextState,
    activeAuction: generateFlashAuctionForRound(nextState),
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
