import { describe, expect, it } from 'vitest';
import {
  acceptCareerJobOffer,
  advanceToNextSeason,
  commitInteractiveRound,
  computeStandings,
  createNewGame,
  dismissCareerOffers,
  dismissPendingCelebration,
  getReputationProjection,
  simulateRound,
  startInteractiveRound,
} from './seasonEngine';
import { getScoutedPotentialInfo } from '../data/defaultPack';
import { AVAILABLE_DATA_PACKS } from '../data/dataPacks';
import { evaluatePotentialSynergies, evaluateSynergies } from './synergy';
import { generateMatchHeadline } from './headlines';
import {
  applyMatchSubstitution,
  buildHalftimeTips,
  computeSectorStrength,
  finishLiveMatchSession,
  playSecondHalfTo75,
  runAssistantAutoSubs,
  simulateMatch,
} from './matchSimulator';
import {
  buyLoanedPlayerPermanently,
  buyPlayerFromMarket,
  getFreeAgentSigningBonus,
  getLoanBuyoutPrice,
  getMarketListings,
  getMaxRecruitableRating,
  getRivalYouthListings,
  getTransferWindowStatus,
  loanInPlayer,
  loanOutUserPlayer,
  placeAuctionBid,
  returnLoanedPlayer,
  sellUserPlayer,
  signFreeAgent,
  signPreContract,
  signRivalYouthPlayer,
  toggleScoutWatchlist,
} from './transferMarket';
import {
  assignPlayerMentor,
  getSponsorOffersForClub,
  promoteYouthPlayer,
  renewPlayerContract,
  selectSponsorDeal,
  setClubTicketPricing,
  togglePlayerNotForSale,
  upgradeClubFacility,
} from './clubManagement';
import { commitContinentalStage } from './continentalEngine';
import {
  commitInteractiveCupStage,
  getPendingCupStage,
  playCurrentCupStage,
  startInteractiveCupMatch,
} from './cupEngine';
import { maybeGenerateDilemma, resolveClubDilemma } from './dilemmas';
import {
  counterIncomingOffer,
  maybeGenerateIncomingOffer,
  resolveIncomingOffer,
  runAiWindowActivity,
} from './aiClubs';
import { buildStaffBriefing } from './staffBriefing';
import { isClassicMatch } from './rivalries';
import { DEFAULT_DATA_PACK, getSetPieceScore, pickBestStarters } from '../data/defaultPack';
import type { Club, Fixture, Player } from './types';

function makePlayer(overrides: Partial<Player> & { id: string; position: Player['position'] }): Player {
  return {
    name: overrides.id,
    rating: 75,
    age: 25,
    potential: 80,
    trait: 'DECISIVO',
    stamina: 95,
    morale: 80,
    wage: 30_000,
    value: 1_000_000,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    suspendedRounds: 0,
    injuredRounds: 0,
    ...overrides,
  };
}

describe('Liga Raiz — Motor Puro (Fase 0)', () => {
  it('gera tabela turno e returno perfeita nas 2 divisões sem jogos duplicados', () => {
    const state = createNewGame('guanabara-ac', 12345);
    expect(state.clubs).toHaveLength(32);
    expect(state.clubs.filter((c) => c.division === 1)).toHaveLength(16);
    expect(state.clubs.filter((c) => c.division === 2)).toHaveLength(16);
    expect(state.totalRounds).toBe(30);
    expect(state.fixtures).toHaveLength(480);

    for (const div of [1, 2] as const) {
      const divFixtures = state.fixtures.filter((f) => f.division === div);
      expect(divFixtures).toHaveLength(240);
      const pairCounts = new Map<string, number>();
      for (let r = 1; r <= 30; r++) {
        const roundFixtures = divFixtures.filter((f) => f.round === r);
        expect(roundFixtures).toHaveLength(8);
        const seenInRound = new Set<string>();
        for (const f of roundFixtures) {
          expect(f.homeClubId).not.toBe(f.awayClubId);
          expect(seenInRound.has(f.homeClubId)).toBe(false);
          expect(seenInRound.has(f.awayClubId)).toBe(false);
          seenInRound.add(f.homeClubId);
          seenInRound.add(f.awayClubId);

          const directedKey = `${f.homeClubId}->${f.awayClubId}`;
          pairCounts.set(directedKey, (pairCounts.get(directedKey) ?? 0) + 1);
        }
      }
      expect(pairCounts.size).toBe(240);
      for (const count of pairCounts.values()) {
        expect(count).toBe(1);
      }
    }
  });

  it('é 100% determinístico com a mesma seed', () => {
    let g1 = createNewGame('bandeirantes-ec', 9999);
    let g2 = createNewGame('bandeirantes-ec', 9999);

    for (let i = 0; i < 5; i++) {
      g1 = simulateRound(g1);
      g2 = simulateRound(g2);
    }

    expect(g1.lastRoundResults).toEqual(g2.lastRoundResults);
    expect(computeStandings(g1.clubs, g1.fixtures)).toEqual(
      computeStandings(g2.clubs, g2.fixtures)
    );
  });

  it('ativa sinergias corretas de Química de Arquétipos', () => {
    const starters: Player[] = [
      makePlayer({ id: 'g1', position: 'GOL', trait: 'PAREDAO' }),
      makePlayer({ id: 'd1', position: 'DEF', trait: 'XERIFE' }),
      makePlayer({ id: 'd2', position: 'DEF', trait: 'XERIFE' }),
      makePlayer({ id: 'm1', position: 'MEI', trait: 'MAESTRO' }),
      makePlayer({ id: 'a1', position: 'ATA', trait: 'VELOCISTA' }),
    ];

    const synergies = evaluateSynergies(starters);
    const ids = synergies.map((s) => s.id);
    expect(ids).toContain('ultimo-recurso');
    expect(ids).toContain('muralha-dupla');
    expect(ids).toContain('conexao-relampago');

    // Testa novos combos (Tridente Letal, Meio de Guerra, Faro de Gol) e dica do banco
    const richStarters: Player[] = [
      makePlayer({ id: 'm1', position: 'MEI', trait: 'VOLANTE_CAO' }),
      makePlayer({ id: 'm2', position: 'MEI', trait: 'MOTORZINHO' }),
      makePlayer({ id: 'm3', position: 'MEI', trait: 'GARCOM' }),
      makePlayer({ id: 'a1', position: 'ATA', trait: 'VELOCISTA' }),
      makePlayer({ id: 'a2', position: 'ATA', trait: 'ARTILHEIRO' }),
      makePlayer({ id: 'a3', position: 'ATA', trait: 'DECISIVO' }),
    ];
    const richIds = evaluateSynergies(richStarters).map((s) => s.id);
    expect(richIds).toContain('meio-de-guerra');
    expect(richIds).toContain('faro-de-gol');
    expect(richIds).toContain('tridente-letal');

    const hints = evaluatePotentialSynergies(
      [makePlayer({ id: 's1', position: 'MEI', trait: 'MAESTRO' })],
      [makePlayer({ id: 'b1', position: 'ATA', trait: 'VELOCISTA' })]
    );
    expect(hints.some((h) => h.id === 'conexao-relampago' && h.missingText.includes('banco'))).toBe(true);
  });

  it('pune severamente escalação exploit sem meio-campo/goleiro e gera diagnóstico de 3 linhas', () => {
    const balancedRoster: Player[] = [
      makePlayer({ id: 'b-g', position: 'GOL' }),
      makePlayer({ id: 'b-d1', position: 'DEF' }),
      makePlayer({ id: 'b-d2', position: 'DEF' }),
      makePlayer({ id: 'b-d3', position: 'DEF' }),
      makePlayer({ id: 'b-d4', position: 'DEF' }),
      makePlayer({ id: 'b-m1', position: 'MEI' }),
      makePlayer({ id: 'b-m2', position: 'MEI' }),
      makePlayer({ id: 'b-m3', position: 'MEI' }),
      makePlayer({ id: 'b-m4', position: 'MEI' }),
      makePlayer({ id: 'b-a1', position: 'ATA' }),
      makePlayer({ id: 'b-a2', position: 'ATA' }),
    ];

    // Exploit estilo 5-0-5 sem goleiro nem meio-campo
    const exploitRoster: Player[] = [
      makePlayer({ id: 'e-d1', position: 'DEF' }),
      makePlayer({ id: 'e-d2', position: 'DEF' }),
      makePlayer({ id: 'e-d3', position: 'DEF' }),
      makePlayer({ id: 'e-d4', position: 'DEF' }),
      makePlayer({ id: 'e-d5', position: 'DEF' }),
      makePlayer({ id: 'e-a1', position: 'ATA' }),
      makePlayer({ id: 'e-a2', position: 'ATA' }),
      makePlayer({ id: 'e-a3', position: 'ATA' }),
      makePlayer({ id: 'e-a4', position: 'ATA' }),
      makePlayer({ id: 'e-a5', position: 'ATA' }),
      makePlayer({ id: 'e-a6', position: 'ATA' }),
    ];

    const balancedClub: Club = {
      id: 'bal',
      name: 'Equilibrado FC',
      shortName: 'EQU',
      division: 1,
      primaryColor: '#16a34a',
      secondaryColor: '#fff',
      fanbase: 70,
      reputation: 70,
      budget: 5_000_000,
      formation: '4-4-2',
      playStyle: 'EQUILIBRADO',
      pressing: 'MEDIA',
      attackFocus: 'EQUILIBRADO',
      starterIds: balancedRoster.map((p) => p.id),
      roster: balancedRoster,
    };

    const exploitClub: Club = {
      ...balancedClub,
      id: 'exp',
      name: 'Exploit FC',
      shortName: 'EXP',
      starterIds: exploitRoster.map((p) => p.id),
      roster: exploitRoster,
    };

    const fixture: Fixture = {
      id: 'test-m1',
      round: 1,
      division: 1,
      homeClubId: exploitClub.id,
      awayClubId: balancedClub.id,
      played: false,
    };

    let balancedWins = 0;
    let exploitWins = 0;
    for (let i = 0; i < 60; i++) {
      const res = simulateMatch(fixture, exploitClub, balancedClub, 5000 + i);
      expect(res.diagnostics.length).toBeGreaterThanOrEqual(3);
      if (res.awayGoals > res.homeGoals) balancedWins++;
      else if (res.homeGoals > res.awayGoals) exploitWins++;
    }

    expect(balancedWins).toBeGreaterThan(exploitWins * 2);
  });

  it('stress test: simula 50 temporadas seguidas com média de gols realista e economia estável', () => {
    let state = createNewGame('ferroviaria-vale', 2026);
    const tier1Ids = new Set(DEFAULT_DATA_PACK.clubs.filter((c) => c.tier === 1).map((c) => c.id));
    const tier4Ids = new Set(DEFAULT_DATA_PACK.clubs.filter((c) => c.tier === 4).map((c) => c.id));

    let totalGoalsAll = 0;
    let totalMatchesAll = 0;
    let tier1Titles = 0;
    let tier4Titles = 0;

    for (let season = 1; season <= 50; season++) {
      for (let r = 1; r <= state.totalRounds; r++) {
        state = simulateRound(state);
      }
      expect(state.seasonFinished).toBe(true);
      state = advanceToNextSeason(state);

      const lastSummary = state.history[state.history.length - 1];
      totalGoalsAll += lastSummary.totalGoals;
      totalMatchesAll += 240;
      if (tier1Ids.has(lastSummary.championClubId)) tier1Titles++;
      if (tier4Ids.has(lastSummary.championClubId)) tier4Titles++;
    }

    const globalAvgGoals = totalGoalsAll / totalMatchesAll;
    expect(globalAvgGoals).toBeGreaterThanOrEqual(2.1);
    expect(globalAvgGoals).toBeLessThanOrEqual(3.0);

    // Times Tier 1 devem ganhar mais títulos que Tier 4 no longo prazo
    expect(tier1Titles).toBeGreaterThan(tier4Titles);

    // Integridade após 50 temporadas (com IA viva contratando/vendendo): nenhum clube quebrado e orçamento válido
    for (const club of state.clubs) {
      expect(club.roster.length).toBeGreaterThanOrEqual(14);
      expect(club.roster.length).toBeLessThanOrEqual(23);
      expect(Number.isFinite(club.budget)).toBe(true);
      expect(club.budget).toBeGreaterThanOrEqual(-2_000_000);
      expect(club.budget).toBeLessThanOrEqual(60_000_000);
    }

    expect(state.history).toHaveLength(50);
    expect(state.hallOfFame.biggestWin).toBeDefined();
    expect(state.hallOfFame.bestSeasonScorer).toBeDefined();
  }, 20000);

  it('executa fluxo interativo completo (1º tempo -> Intervalo -> 75\' -> Final) com estatísticas', () => {
    const state = createNewGame('guanabara-ac', 777);
    const sessionHT = startInteractiveRound(state);

    expect(sessionHT.phase).toBe('HALFTIME');
    expect(sessionHT.halftimeTips.length).toBeGreaterThanOrEqual(1);
    expect(sessionHT.otherRoundResults).toHaveLength(15);

    const home = state.clubs.find((c) => c.id === sessionHT.homeClubId)!;
    const away = state.clubs.find((c) => c.id === sessionHT.awayClubId)!;

    // Simula 2º tempo até 75' e finaliza com ordem ABAFA
    const session75 = playSecondHalfTo75(sessionHT, home, away);
    expect(session75.phase).toBe('DECISION_75');

    const finalResult = finishLiveMatchSession(session75, home, away, state.userClubId, 'ABAFA');
    expect(finalResult.diagnostics).toHaveLength(3);
    expect(finalResult.stats.homeShots).toBeGreaterThanOrEqual(finalResult.homeGoals);
    expect(finalResult.stats.awayShots).toBeGreaterThanOrEqual(finalResult.awayGoals);

    const nextState = commitInteractiveRound(state, finalResult, sessionHT.otherRoundResults);
    expect(nextState.currentRound).toBe(2);
    expect(nextState.lastRoundResults).toHaveLength(16);
  });

  it('garante taxa realista de zebras: Tier 1 vence mais, mas Tier 4 arranca pontos e vitórias reais', () => {
    const state = createNewGame('guanabara-ac', 3030);
    const giant = state.clubs.find((c) => c.id === 'guanabara-ac')!; // Tier 1
    const underdog = state.clubs.find((c) => c.id === 'pedra-azul')!; // Tier 4
    const fixture: Fixture = {
      id: 'upset-test',
      round: 1,
      division: 1,
      homeClubId: giant.id,
      awayClubId: underdog.id,
      played: false,
    };

    let giantWins = 0;
    let draws = 0;
    let underdogWins = 0;

    for (let i = 0; i < 200; i++) {
      const res = simulateMatch(fixture, giant, underdog, 80000 + i);
      if (res.homeGoals > res.awayGoals) giantWins++;
      else if (res.homeGoals < res.awayGoals) underdogWins++;
      else draws++;
    }

    // Gigante em casa vence a maioria, mas não 100% — zebra pura acontece entre 8% e 32%
    expect(giantWins).toBeGreaterThan(underdogWins * 1.5);
    expect(underdogWins).toBeGreaterThanOrEqual(16); // >= 8% vitórias puras da zebra fora de casa
    expect(underdogWins + draws).toBeGreaterThanOrEqual(50); // >= 25% tropeços do gigante
  });

  it('aplica regras reais da FIFA para substituições (máx 5, sem reentrada, sem substituir expulso)', () => {
    const state = createNewGame('guanabara-ac', 555);
    let session = startInteractiveRound(state);
    let club = state.clubs.find((c) => c.id === 'guanabara-ac')!;

    expect(session.maxSubs).toBe(5);

    const starters = [...club.starterIds];
    const bench = club.roster.filter((p) => !starters.includes(p.id)).map((p) => p.id);

    // 1ª substituição válida
    const sub1 = applyMatchSubstitution(session, club, starters[0], bench[0], 46);
    club = sub1.club;
    session = sub1.session;
    expect(session.subsUsed).toBe(1);
    expect(session.subbedOutIds).toContain(starters[0]);
    expect(session.events.some((e) => e.type === 'SUB' && e.minute === 46)).toBe(true);

    // Proibido reentrar quem já saiu
    expect(() =>
      applyMatchSubstitution(session, club, starters[1], starters[0], 46)
    ).toThrow(/retornar/i);

    // Proibido substituir jogador expulso
    const sessionWithRed = { ...session, sentOffIds: [starters[1]] };
    expect(() =>
      applyMatchSubstitution(sessionWithRed, club, starters[1], bench[1], 46)
    ).toThrow(/expulso/i);

    // Completar até 5 substituições e bloquear a 6ª
    for (let i = 1; i < 5; i++) {
      const res = applyMatchSubstitution(session, club, starters[i], bench[i], 75);
      club = res.club;
      session = res.session;
    }
    expect(session.subsUsed).toBe(5);
    expect(() =>
      applyMatchSubstitution(session, club, starters[5], bench[5], 75)
    ).toThrow(/Limite de 5/i);
  });

  it('mercado: compra com troca, venda com cláusula 20% e Leilão Relâmpago funcionam', () => {
    let state = createNewGame('guanabara-ac', 2026);
    const userBefore = state.clubs.find((c) => c.id === 'guanabara-ac')!;
    const listings = getMarketListings(state);
    expect(listings.length).toBeGreaterThan(100);

    // 1. Venda com cláusula de 20% de revenda futura
    const sellTarget = userBefore.roster.find((p) => p.position !== 'GOL')!;
    const sold = sellUserPlayer(state, sellTarget.id, true);
    state = sold.state;
    expect(sold.salePrice).toBeGreaterThan(0);
    expect(state.resaleClauses?.some((rc) => rc.playerId === sellTarget.id && rc.percentage === 20)).toBe(true);

    // 2. Compra usando jogador na troca para abater preço
    const affordable = getMarketListings(state).find((l) => l.askingPrice <= 4_000_000)!;
    const swapCandidate = state.clubs
      .find((c) => c.id === 'guanabara-ac')!
      .roster.find((p) => p.position !== 'GOL')!;
    const boughtState = buyPlayerFromMarket(state, affordable.clubId, affordable.player.id, swapCandidate.id);
    const userAfterBuy = boughtState.clubs.find((c) => c.id === 'guanabara-ac')!;
    expect(userAfterBuy.roster.some((p) => p.id === affordable.player.id)).toBe(true);
    expect(userAfterBuy.roster.some((p) => p.id === swapCandidate.id)).toBe(false);

    // 3. Leilão Relâmpago na rodada 1
    expect(state.activeAuction).toBeTruthy();
    let aucState = state;
    // Dá lances até vencer (máx 3 etapas)
    for (let i = 0; i < 3; i++) {
      if (aucState.activeAuction?.status === 'OPEN') {
        aucState = placeAuctionBid(aucState, 0.15);
      }
    }
    expect(aucState.activeAuction?.status).toBe('WON');
  });

  it('estrutura do clube: upgrade de departamentos, promoção da base e balanço de temporada', () => {
    let state = createNewGame('guanabara-ac', 8080);
    const initialClub = state.clubs.find((c) => c.id === 'guanabara-ac')!;
    const initialBudget = initialClub.budget;
    const initialAcademyLevel = initialClub.facilities!.academy;
    expect(initialClub.youthAcademy).toHaveLength(3);

    // Upgrade da Base
    state = upgradeClubFacility(state, 'academy');
    const afterUpgrade = state.clubs.find((c) => c.id === 'guanabara-ac')!;
    expect(afterUpgrade.facilities!.academy).toBe(initialAcademyLevel + 1);
    expect(afterUpgrade.budget).toBeLessThan(initialBudget);

    // Promover jovem promessa do Sub-19
    const prospect = afterUpgrade.youthAcademy![0];
    state = promoteYouthPlayer(state, prospect.id);
    const afterPromote = state.clubs.find((c) => c.id === 'guanabara-ac')!;
    expect(afterPromote.roster.some((p) => p.id === prospect.id)).toBe(true);
    expect(afterPromote.youthAcademy).toHaveLength(2);

    // Virar temporada gera relatório de evolução/aposentadoria e renova peneira com 3 jovens
    for (let r = 1; r <= state.totalRounds; r++) {
      state = simulateRound(state);
    }
    state = advanceToNextSeason(state);
    expect(state.lastTransitionReport).toBeDefined();
    expect(state.lastTransitionReport!.seasonCompleted).toBe(1);
    const clubSeason2 = state.clubs.find((c) => c.id === 'guanabara-ac')!;
    expect(clubSeason2.youthAcademy).toHaveLength(3);
  });

  it('ficha completa e pechinchas: gera 4 atributos reais e aplica descontos de Fim de Contrato e Encostado', () => {
    const state = createNewGame('ferroviaria-vale', 4242);
    const sample = state.clubs[0].roster[0];
    expect(sample.attributes).toBeDefined();
    expect(sample.attributes!.fin).toBeGreaterThanOrEqual(30);
    expect(sample.attributes!.cri).toBeGreaterThanOrEqual(30);
    expect(sample.attributes!.mar).toBeGreaterThanOrEqual(30);
    expect(sample.attributes!.fis).toBeGreaterThanOrEqual(30);
    expect(sample.preferredFoot).toBeDefined();
    expect(sample.contractYears).toBeGreaterThanOrEqual(1);

    const listings = getMarketListings(state);
    const expiring = listings.filter((l) => l.opportunityTag === 'FIM_CONTRATO');
    const benched = listings.filter((l) => l.opportunityTag === 'ENCOSTADO');

    expect(expiring.length).toBeGreaterThan(0);
    expect(benched.length).toBeGreaterThan(0);
    expect(expiring[0].discountPct).toBe(35);
    expect(expiring[0].askingPrice).toBeLessThan(expiring[0].basePrice);
    expect(benched[0].discountPct).toBe(28);
    expect(benched[0].askingPrice).toBeLessThan(benched[0].basePrice);
  });

  it('comercial: patrocínio master, ingresso e sócio-torcedor entram no extrato da rodada', () => {
    let state = createNewGame('marola-ac', 9090);
    const clubBefore = state.clubs.find((c) => c.id === 'marola-ac')!;
    const offers = getSponsorOffersForClub(clubBefore);
    expect(offers).toHaveLength(3);

    state = selectSponsorDeal(state, offers[0].id);
    state = setClubTicketPricing(state, 'POPULAR');
    state = simulateRound(state);

    const clubAfter = state.clubs.find((c) => c.id === 'marola-ac')!;
    expect(clubAfter.lastFinance).toBeDefined();
    expect(clubAfter.lastFinance!.sponsorIncome).toBeGreaterThanOrEqual(offers[0].fixedPerRound);
    expect(clubAfter.lastFinance!.membersIncome).toBeGreaterThan(0);
    expect(clubAfter.ticketPricing).toBe('POPULAR');

    // Lista do Scout: adiciona e remove alvo
    const targetId = getMarketListings(state)[0].player.id;
    state = toggleScoutWatchlist(state, targetId);
    expect(state.scoutWatchlist).toContain(targetId);
    state = toggleScoutWatchlist(state, targetId);
    expect(state.scoutWatchlist).not.toContain(targetId);

    // Agentes Livres (Sem Contrato): assina pagando R$ 0 de transferência
    expect((state.freeAgents ?? []).length).toBeGreaterThan(0);
    const freePlayer = state.freeAgents![0];
    const budgetBeforeFree = state.clubs.find((c) => c.id === 'marola-ac')!.budget;
    state = signFreeAgent(state, freePlayer.id);
    const marolaAfterFree = state.clubs.find((c) => c.id === 'marola-ac')!;
    expect(marolaAfterFree.budget).toBe(
      budgetBeforeFree - getFreeAgentSigningBonus(freePlayer)
    );
    expect(marolaAfterFree.roster.some((p) => p.id === freePlayer.id)).toBe(true);
    expect(state.freeAgents!.some((p) => p.id === freePlayer.id)).toBe(false);
  });

  it('copa nacional: simula temporada completa com Liga (30 rodadas) + Copa (Oitavas -> Final) e gera resumo', () => {
    let state = createNewGame('marola-ac', 202612);
    const offers = getSponsorOffersForClub(state.clubs.find((c) => c.id === 'marola-ac')!);
    state = selectSponsorDeal(state, offers[1].id); // Performance
    state = setClubTicketPricing(state, 'POPULAR');

    let cupStagesPlayed = 0;
    for (let r = 1; r <= state.totalRounds; r++) {
      state = simulateRound(state);
      const pending = getPendingCupStage(state);
      if (pending) {
        state = playCurrentCupStage(state);
        cupStagesPlayed++;
      }
    }

    expect(cupStagesPlayed).toBe(5);
    expect(state.cup?.currentStage).toBe('FINISHED');
    expect(state.cup?.championName).toBeDefined();
    expect(state.cup?.matches).toHaveLength(31); // 16 + 8 + 4 + 2 + 1

    const standings = computeStandings(state.clubs, state.fixtures, 1);
    const standingsB = computeStandings(state.clubs, state.fixtures, 2);
    const expectedRelegated = standings.slice(-4).map((r) => r.clubId);
    const expectedPromoted = standingsB.slice(0, 4).map((r) => r.clubId);

    const finalState = advanceToNextSeason(state);
    const summary = finalState.history[0];
    expect(summary.cupChampionName).toBe(state.cup?.championName);

    // Valida acesso e rebaixamento exatos na virada de temporada
    for (const id of expectedRelegated) {
      expect(finalState.clubs.find((c) => c.id === id)!.division).toBe(2);
    }
    for (const id of expectedPromoted) {
      expect(finalState.clubs.find((c) => c.id === id)!.division).toBe(1);
    }
    expect(finalState.lastTransitionReport!.promotedToA).toHaveLength(4);
    expect(finalState.lastTransitionReport!.relegatedToB).toHaveLength(4);

    // Log de auditoria da temporada completa
    const marolaRow = standings.findIndex((s) => s.clubId === 'marola-ac') + 1;
    const marolaClub = state.clubs.find((c) => c.id === 'marola-ac')!;
    const finalMatch = state.cup!.matches.find((m) => m.stage === 'FINAL')!;
    const cupHome = state.clubs.find((c) => c.id === finalMatch.homeClubId)!.name;
    const cupAway = state.clubs.find((c) => c.id === finalMatch.awayClubId)!.name;
    const penText =
      finalMatch.homePenalties !== undefined
        ? ` (${finalMatch.homePenalties}x${finalMatch.awayPenalties} pên.)`
        : '';

    console.log('\n=== SIMULAÇÃO COMPLETA — TEMPORADA 1 (LIGA + COPA NACIONAL) ===');
    console.log(`Campeão da Liga: ${summary.championName} (${standings[0].points} pts) | Vice: ${summary.runnerUpName} (${standings[1].points} pts)`);
    console.log(`G4: ${standings.slice(0, 4).map((s) => `${s.shortName}(${s.points})`).join(', ')}`);
    console.log(`Z4: ${standings.slice(-4).map((s) => `${s.shortName}(${s.points})`).join(', ')}`);
    console.log(`Final da Copa Nacional: ${cupHome} ${finalMatch.homeGoals}x${finalMatch.awayGoals} ${cupAway}${penText} -> Campeão: ${summary.cupChampionName}`);
    console.log(`Artilheiro: ${summary.topScorerName} (${summary.topScorerClubName}) — ${summary.topScorerGoals} gols | Média da Liga: ${summary.avgGoalsPerMatch} gols/jogo`);
    console.log(`Atlético Marola (usuário): ${marolaRow}º lugar | Caixa: R$ ${(marolaClub.budget / 1e6).toFixed(2)}M | Sócios: ${marolaClub.members}`);
    console.log(`Virada de ano (Marola): ${finalState.lastTransitionReport!.improved.length} evoluíram, ${finalState.lastTransitionReport!.declined.length} caíram, ${finalState.lastTransitionReport!.retired.length} aposentaram\n`);
  });

  it('copa nacional ao vivo: joga partida da Copa em etapas (Intervalo -> 75 -> Fim) e avança chaveamento', () => {
    let state = createNewGame('guanabara-ac', 7777);
    for (let r = 0; r < 4; r++) {
      state = simulateRound(state);
    }
    expect(getPendingCupStage(state)).toBe('PRIMEIRA_FASE');

    const cupSession = startInteractiveCupMatch(state);
    expect(cupSession).not.toBeNull();
    expect(cupSession!.cupContext?.stage).toBe('PRIMEIRA_FASE');
    expect(cupSession!.phase).toBe('HALFTIME');
    expect(cupSession!.otherRoundResults).toHaveLength(15); // 16 jogos na 1ª fase - 1 do usuário

    const home = state.clubs.find((c) => c.id === cupSession!.homeClubId)!;
    const away = state.clubs.find((c) => c.id === cupSession!.awayClubId)!;
    const session75 = playSecondHalfTo75(cupSession!, home, away);
    const finalRes = finishLiveMatchSession(session75, home, away, state.userClubId, 'ABAFA');

    const nextState = commitInteractiveCupStage(
      state,
      cupSession!.cupContext!.matchId,
      finalRes,
      cupSession!.otherRoundResults
    );

    expect(nextState.cup?.currentStage).toBe('OITAVAS');
    const playedFirstStage = nextState.cup!.matches.filter(
      (m) => m.stage === 'PRIMEIRA_FASE' && m.played
    );
    expect(playedFirstStage).toHaveLength(16);
    const userCupRes = nextState.lastRoundResults.find(
      (r) => r.homeClubId === state.userClubId || r.awayClubId === state.userClubId
    );
    expect(userCupRes).toBeDefined();
    expect(userCupRes!.cupStage).toBe('PRIMEIRA_FASE');
    expect(userCupRes!.winnerClubId).toBeDefined();
  });

  it('pacote comissão técnica: 4 modos de Escalar Melhores, Bolas Paradas/Treino com tradeoff físico e Auxiliar Auto-Subs', () => {
    const state = createNewGame('guanabara-ac', 8844);
    const club = state.clubs.find((c) => c.id === 'guanabara-ac')!;

    // 1. Escalar Melhores nos 4 critérios sempre devolve 11 jogadores únicos
    for (const mode of ['FORCA', 'FISICO', 'ENTROSAMENTO', 'BASE'] as const) {
      const ids = pickBestStarters(club.roster, club.formation, mode);
      expect(ids).toHaveLength(11);
      expect(new Set(ids).size).toBe(11);
    }

    // Físico deve priorizar titular descansado sobre titular exausto
    const tiredRoster = club.roster.map((p) =>
      p.position === 'ATA'
        ? { ...p, stamina: club.starterIds.includes(p.id) ? 45 : 99 }
        : p
    );
    const fitIds = pickBestStarters(tiredRoster, club.formation, 'FISICO');
    const avgFitStamina =
      tiredRoster
        .filter((p) => fitIds.includes(p.id) && p.position === 'ATA')
        .reduce((s, p) => s + p.stamina, 0) /
      tiredRoster.filter((p) => fitIds.includes(p.id) && p.position === 'ATA').length;
    expect(avgFitStamina).toBeGreaterThan(75);

    // 2. Treino da Semana altera setores e físico real
    const baseSec = computeSectorStrength({ ...club, weeklyTraining: 'EQUILIBRADO' });
    const bpSec = computeSectorStrength({ ...club, weeklyTraining: 'BOLAS_PARADAS' });
    const tatSec = computeSectorStrength({ ...club, weeklyTraining: 'TATICO' });
    expect(bpSec.ata).toBeGreaterThan(baseSec.ata);
    expect(tatSec.def).toBeGreaterThan(baseSec.def);
    expect(tatSec.mei).toBeGreaterThan(baseSec.mei);
    expect(getSetPieceScore(club.roster[5])).toBeGreaterThanOrEqual(30);

    // Tradeoff físico: Regenerativo termina rodada com mais físico que Bolas Paradas
    const sBP = simulateRound({
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === club.id ? { ...c, weeklyTraining: 'BOLAS_PARADAS' } : c
      ),
    });
    const sReg = simulateRound({
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === club.id ? { ...c, weeklyTraining: 'REGENERATIVO' } : c
      ),
    });
    const avgStam = (c: Club) => c.roster.reduce((a, p) => a + p.stamina, 0) / c.roster.length;
    expect(avgStam(sReg.clubs.find((c) => c.id === club.id)!)).toBeGreaterThan(
      avgStam(sBP.clubs.find((c) => c.id === club.id)!)
    );

    // 3. Auxiliar Técnico (Auto-Subs) respeita 5 subs FIFA e registra [Auxiliar]
    const fatiguedClub: Club = {
      ...club,
      autoSubs: true,
      roster: club.roster.map((p) =>
        club.starterIds.includes(p.id) && p.position !== 'GOL'
          ? { ...p, stamina: 52 }
          : { ...p, stamina: 96 }
      ),
    };
    const stateWithAuto: typeof state = {
      ...state,
      clubs: state.clubs.map((c) => (c.id === club.id ? fatiguedClub : c)),
    };
    const session = startInteractiveRound(stateWithAuto);
    const { club: afterAutoClub, session: afterAutoSession } = runAssistantAutoSubs(
      session,
      fatiguedClub,
      62,
      2
    );
    expect(afterAutoSession.subsUsed).toBeGreaterThan(0);
    expect(afterAutoSession.subsUsed).toBeLessThanOrEqual(2);
    expect(afterAutoClub.starterIds).toHaveLength(11);
    expect(afterAutoSession.events.some((e) => e.type === 'SUB' && e.detail.includes('[Auxiliar]'))).toBe(true);
  });

  it('dilemas de vestiário: gera dilema a cada 4 rodadas e aplica consequência real sem quebrar invariantes', () => {
    let state = createNewGame('guanabara-ac', 3333);
    expect(maybeGenerateDilemma(state)).toBeNull(); // Rodada 1 não dispara

    state = simulateRound(state); // -> R2
    state = simulateRound(state); // -> R3 (dispara dilema!)
    expect(state.currentRound).toBe(3);
    expect(state.activeDilemma).not.toBeNull();

    const { state: resolved, feedback } = resolveClubDilemma(state, 'A');
    expect(resolved.activeDilemma).toBeNull();
    expect(feedback.length).toBeGreaterThan(5);
    const clubAfter = resolved.clubs.find((c) => c.id === 'guanabara-ac')!;
    expect(clubAfter.roster.every((p) => p.stamina >= 40 && p.stamina <= 100)).toBe(true);
    expect(clubAfter.roster.every((p) => p.morale >= 25 && p.morale <= 100)).toBe(true);
  });

  it('mundo vivo & gala: nota por jogo/MVP, Clássicos, IA viva (estrutura + mercado), propostas surpresa e Gala de Fim de Temporada', () => {
    let state = createNewGame('guanabara-ac', 9988);
    expect(isClassicMatch('guanabara-ac', 'metropolitano-sc')).toBe(true);

    // Simula 6 rodadas e valida nota por jogo + MVP + proposta surpresa
    for (let r = 0; r < 5; r++) {
      state = simulateRound(state);
    }
    const sampleRes = state.lastRoundResults[0];
    expect(sampleRes.mvp).toBeDefined();
    expect(sampleRes.mvp!.rating).toBeGreaterThanOrEqual(4.5);
    expect(sampleRes.mvp!.rating).toBeLessThanOrEqual(10);
    expect(Object.keys(sampleRes.playerRatings ?? {}).length).toBeGreaterThanOrEqual(20);

    // Testa proposta surpresa na Rodada 6
    const stateNoDilemma = { ...state, activeDilemma: null };
    const offer = maybeGenerateIncomingOffer(stateNoDilemma);
    expect(offer).not.toBeNull();
    const budgetBefore = stateNoDilemma.clubs.find((c) => c.id === 'guanabara-ac')!.budget;
    const { state: afterAccept } = resolveIncomingOffer(
      { ...stateNoDilemma, incomingOffer: offer },
      true
    );
    expect(afterAccept.clubs.find((c) => c.id === 'guanabara-ac')!.budget).toBe(
      budgetBefore + offer!.offerAmount
    );
    expect(afterAccept.incomingOffer).toBeNull();

    // Testa IA viva na janela de mercado
    const afterAi = runAiWindowActivity(state, true);
    expect(afterAi.clubs.some((c) => c.id !== state.userClubId && Boolean(c.aiProfile))).toBe(true);
    expect((afterAi.marketNews?.length ?? 0)).toBeGreaterThan(0);

    // Completa temporada e valida Gala da Temporada + Bola de Ouro na Sala de Troféus
    while (!state.seasonFinished) {
      state = simulateRound(state);
    }
    const nextSeason = advanceToNextSeason(state);
    const awards = nextSeason.lastTransitionReport?.awards;
    expect(awards).toBeDefined();
    expect(awards!.goldenBall.playerName.length).toBeGreaterThan(2);
    expect(awards!.goldenBoot.playerName.length).toBeGreaterThan(2);
    expect(awards!.goldenGlove.position).toBe('GOL');
    expect(awards!.teamOfTheSeason).toHaveLength(11);
    expect((nextSeason.hallOfFame.goldenBalls?.length ?? 0)).toBe(1);
    expect(nextSeason.hallOfFame.clubIdols?.['Atlético Guanabara']).toBeDefined();
  });

  it('capitão, em chamas, contraproposta e relatório da comissão técnica funcionam de forma integrada', () => {
    let state = createNewGame('guanabara-ac', 4455);
    const club = state.clubs.find((c) => c.id === 'guanabara-ac')!;
    const captain = club.roster.find((p) => club.starterIds.includes(p.id) && p.position !== 'GOL')!;

    // 1. Capitão + EM CHAMAS aumentam força efetiva
    const baseSec = computeSectorStrength(club);
    const boostedClub: Club = {
      ...club,
      captainId: captain.id,
      roster: club.roster.map((p) =>
        p.id === captain.id ? { ...p, age: 30, hotStreak: 3 } : p
      ),
    };
    const boostedSec = computeSectorStrength(boostedClub);
    expect(boostedSec.def + boostedSec.mei + boostedSec.ata).toBeGreaterThan(
      baseSec.def + baseSec.mei + baseSec.ata
    );

    // 2. Vender o Capitão derruba moral (-8) e sócios (-300)
    const stateWithCap: typeof state = {
      ...state,
      clubs: state.clubs.map((c) => (c.id === club.id ? boostedClub : c)),
    };
    const avgMoraleBefore =
      boostedClub.roster.reduce((s, p) => s + p.morale, 0) / boostedClub.roster.length;
    const membersBefore = boostedClub.members ?? 10_000;
    const { state: afterCapSale } = sellUserPlayer(stateWithCap, captain.id, false);
    const clubAfterSale = afterCapSale.clubs.find((c) => c.id === club.id)!;
    const avgMoraleAfter =
      clubAfterSale.roster.reduce((s, p) => s + p.morale, 0) / clubAfterSale.roster.length;
    expect(avgMoraleAfter).toBeLessThan(avgMoraleBefore);
    expect(clubAfterSale.members!).toBeLessThan(membersBefore);
    expect(clubAfterSale.captainId).toBeUndefined();

    // 3. Relatório da Comissão Técnica gera recomendações reais (Auxiliar + Olheiro)
    const fatiguedState: typeof state = {
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === club.id
          ? {
              ...c,
              roster: c.roster.map((p, i) =>
                c.starterIds.includes(p.id) && i === 2
                  ? { ...p, stamina: 55 }
                  : !c.starterIds.includes(p.id)
                  ? { ...p, stamina: 96 }
                  : p
              ),
            }
          : c
      ),
    };
    const briefing = buildStaffBriefing(fatiguedState);
    expect(briefing.length).toBeGreaterThan(0);

    // 4. Contraproposta (+20%) sempre resolve sem quebrar invariantes
    for (let r = 0; r < 5; r++) state = simulateRound(state);
    const offer = maybeGenerateIncomingOffer({ ...state, activeDilemma: null });
    expect(offer).not.toBeNull();
    const countered = counterIncomingOffer({ ...state, incomingOffer: offer });
    expect(countered.feedback.length).toBeGreaterThan(10);
    if (countered.accepted) {
      expect(countered.state.incomingOffer!.offerAmount).toBeGreaterThan(offer!.offerAmount);
      expect(countered.state.incomingOffer!.countered).toBe(true);
    } else {
      expect(countered.state.incomingOffer).toBeNull();
    }
  });

  it('olheiro de base rival Sub-19 e análise estrutural de falhas do elenco funcionam com regra de Nv 3', () => {
    const state = createNewGame('marola-ac', 6677);
    const rivalYouth = getRivalYouthListings(state);
    expect(rivalYouth.length).toBeGreaterThan(20);

    // Clube com Olheiros Nv 1 não pode contratar base rival
    expect(() =>
      signRivalYouthPlayer(state, rivalYouth[0].clubId, rivalYouth[0].player.id)
    ).toThrow(/Nv 3/);

    // Com Olheiros Nv 3 e caixa, contrata a promessa Sub-19 com taxa de formação
    const upgraded: typeof state = {
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === 'marola-ac'
          ? {
              ...c,
              budget: 5_000_000,
              facilities: { academy: 1, medical: 1, scouting: 3, coaching: 1 },
            }
          : c
      ),
    };
    const afterSign = signRivalYouthPlayer(upgraded, rivalYouth[0].clubId, rivalYouth[0].player.id);
    const marola = afterSign.clubs.find((c) => c.id === 'marola-ac')!;
    expect(marola.roster.some((p) => p.id === rivalYouth[0].player.id)).toBe(true);
    expect(marola.budget).toBe(5_000_000 - rivalYouth[0].compensationFee);

    // Análise estrutural detecta elenco envelhecido (3+ titulares 32+ anos)
    const agedState: typeof state = {
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === 'marola-ac'
          ? {
              ...c,
              roster: c.roster.map((p) =>
                c.starterIds.includes(p.id) ? { ...p, age: 33 } : p
              ),
            }
          : c
      ),
    };
    const briefing = buildStaffBriefing(agedState);
    expect(briefing.some((b) => b.role === 'ANALISE')).toBe(true);
  });

  it('pacote v2.0 (7 mecânicas reais): estádio, clima, empréstimos, renovação/pré-contrato, janela realista, carreira e Copa Continental', () => {
    let state = createNewGame('guanabara-ac', 202699);

    // 1. Estádio Nv 1 -> 2
    state = upgradeClubFacility(state, 'stadium');
    expect(state.clubs.find((c) => c.id === 'guanabara-ac')!.facilities!.stadium).toBe(2);

    // 2. Janela Realista (Deadline Day na R8, fechada na R10)
    const r8Win = getTransferWindowStatus({ ...state, realisticTransferWindow: true, currentRound: 8 });
    expect(r8Win.open).toBe(true);
    expect(r8Win.isDeadlineDay).toBe(true);
    const r10Win = getTransferWindowStatus({ ...state, realisticTransferWindow: true, currentRound: 10 });
    expect(r10Win.open).toBe(false);

    // 3. Empréstimo IN (15% taxa) e Empréstimo OUT (jovem <= 23 anos)
    const listings = getMarketListings(state);
    const loanable = listings.find((l) => {
      const seller = state.clubs.find((c) => c.id === l.clubId)!;
      return !(seller.division === 1 && seller.starterIds.includes(l.player.id) && l.player.rating >= 78);
    })!;
    state = loanInPlayer(state, loanable.clubId, loanable.player.id);
    const guaAfterLoanIn = state.clubs.find((c) => c.id === 'guanabara-ac')!;
    expect(guaAfterLoanIn.roster.some((p) => p.id === loanable.player.id && p.loanedFromClubId)).toBe(true);

    const youngPlayer = guaAfterLoanIn.roster.find((p) => p.age <= 23 && !p.loanedFromClubId);
    if (youngPlayer) {
      const { state: afterLoanOut } = loanOutUserPlayer(state, youngPlayer.id);
      state = afterLoanOut;
      expect((state.loanedOutPlayers ?? []).length).toBe(1);
    }

    // 4. Renovação de contrato
    const expiring = state.clubs
      .find((c) => c.id === 'guanabara-ac')!
      .roster.find((p) => (p.contractYears ?? 2) <= 1 && !p.loanedFromClubId);
    if (expiring) {
      state = renewPlayerContract(state, expiring.id);
      const renewed = state.clubs
        .find((c) => c.id === 'guanabara-ac')!
        .roster.find((p) => p.id === expiring.id)!;
      expect(renewed.contractYears).toBe(3);
    }

    // 5. Clima na partida + Pré-Contrato (Lei Bosman na R20)
    for (let r = 0; r < 19; r++) state = simulateRound(state);
    expect(state.lastRoundResults[0].weather).toBeDefined();
    const bosmanTarget = getMarketListings(state).find((l) => (l.player.contractYears ?? 2) <= 1);
    if (bosmanTarget) {
      state = signPreContract(state, bosmanTarget.clubId, bosmanTarget.player.id);
      expect((state.preContracts ?? []).length).toBe(1);
    }

    // 6. Copa Continental (Quartas -> Semi -> Final)
    expect(state.continentalCup).toBeDefined();
    expect(state.continentalCup!.foreignClubs).toHaveLength(4);
    while (state.continentalCup!.currentStage !== 'FINISHED') {
      state = commitContinentalStage(state);
    }
    expect(state.continentalCup!.championName).toBeDefined();

    // 7. Troca de clube via Convite de Carreira
    const switched = acceptCareerJobOffer(state, 'ouro-preto-fc');
    expect(switched.userClubId).toBe('ouro-preto-fc');
  });

  it('Diário da Bola associa corretamente gols no fim, expulsões e artilheiros ao clube certo', () => {
    const state = createNewGame('guanabara-ac', 1234);
    const home = { ...state.clubs[0], reputation: 70 };
    const away = { ...state.clubs[1], reputation: 70 };

    // Caso do bug: mandante abre 2x0 (78', 82') e visitante desconta aos 86' (2x1)
    const consolationHeadline = generateMatchHeadline({
      homeClub: home,
      awayClub: away,
      homeGoals: 2,
      awayGoals: 1,
      events: [
        { minute: 78, type: 'GOAL', clubId: home.id, playerId: 'p1', playerName: 'Danilo Nascimento', detail: 'Gol' },
        { minute: 82, type: 'GOAL', clubId: home.id, playerId: 'p1', playerName: 'Danilo Nascimento', detail: 'Gol' },
        { minute: 86, type: 'GOAL', clubId: away.id, playerId: 'p2', playerName: 'Igor Barros', detail: 'Gol de falta' },
      ],
      seed: 42,
    });
    expect(consolationHeadline.kicker).not.toBe('HAJA CORAÇÃO');
    expect(consolationHeadline.headline).not.toContain('IGOR BARROS');
    expect(consolationHeadline.headline).not.toContain("86'");
    expect(consolationHeadline.fanComments.join(' ')).not.toContain('Igor Barros');

    // Caso válido de gol decisivo no fim: 1x1 até os 86' quando o vencedor desempata
    const decisiveHeadline = generateMatchHeadline({
      homeClub: home,
      awayClub: away,
      homeGoals: 2,
      awayGoals: 1,
      events: [
        { minute: 30, type: 'GOAL', clubId: home.id, playerId: 'p1', playerName: 'Danilo Nascimento', detail: 'Gol' },
        { minute: 65, type: 'GOAL', clubId: away.id, playerId: 'p2', playerName: 'Igor Barros', detail: 'Gol' },
        { minute: 86, type: 'GOAL', clubId: home.id, playerId: 'p3', playerName: 'Lucas Rocha', detail: 'Gol' },
      ],
      seed: 42,
    });
    expect(decisiveHeadline.kicker).toBe('HAJA CORAÇÃO');

    // Expulsão do próprio vencedor não pode dizer que ele "aproveitou vantagem numérica"
    const winnerRedHeadline = generateMatchHeadline({
      homeClub: home,
      awayClub: away,
      homeGoals: 1,
      awayGoals: 0,
      events: [
        { minute: 50, type: 'RED', clubId: home.id, playerId: 'p4', playerName: 'Zagueiro Raiz', detail: 'Expulso' },
        { minute: 60, type: 'GOAL', clubId: home.id, playerId: 'p1', playerName: 'Danilo Nascimento', detail: 'Gol' },
      ],
      seed: 7,
    });
    expect(winnerRedHeadline.kicker).toBe('SUPERAÇÃO EM CAMPO');
    expect(winnerRedHeadline.fanComments.join(' ')).not.toContain('vantagem numérica');
  });

  it('Súmula registra substituições da IA e do Auxiliar em ordem cronológica', () => {
    const state = createNewGame('guanabara-ac', 2027);
    const userClub = { ...state.clubs.find((c) => c.id === 'guanabara-ac')!, autoSubs: true };
    const opponent = state.clubs.find((c) => c.id !== 'guanabara-ac')!;
    const fixture = { id: 'sub-test', round: 1, division: userClub.division, homeClubId: userClub.id, awayClubId: opponent.id, played: false };

    const fastRes = simulateMatch(fixture, userClub, opponent, 999, userClub.id);
    const userSubs = fastRes.events.filter((e) => e.type === 'SUB' && e.clubId === userClub.id);
    const aiSubs = fastRes.events.filter((e) => e.type === 'SUB' && e.clubId === opponent.id);
    expect(userSubs.length).toBeGreaterThan(0);
    expect(userSubs[0].detail).toContain('[Auxiliar]');
    expect(aiSubs.length).toBeGreaterThan(0);
    for (let i = 1; i < fastRes.events.length; i++) {
      expect(fastRes.events[i].minute).toBeGreaterThanOrEqual(fastRes.events[i - 1].minute);
    }
  });

  it('Convites de carreira podem ser recusados e Wizard de Fim de Temporada gera celebração e metas', () => {
    let state = createNewGame('guanabara-ac', 2029);
    expect((state.boardObjectives ?? []).length).toBe(2);

    for (let r = 0; r < state.totalRounds; r++) {
      state = simulateRound(state);
    }
    expect(Object.keys(state.h2hHistory ?? {}).length).toBeGreaterThan(0);

    const next = advanceToNextSeason(state);
    expect(next.pendingCelebration).toBeTruthy();
    expect(next.pendingCelebration?.seasonCompleted).toBe(1);
    expect(next.pendingCelebration?.objectivesSummary.length).toBe(2);

    const withOffers = {
      ...next,
      careerOffers: [
        { clubId: 'bandeirantes-ec', clubName: 'EC Bandeirantes', division: 1 as const, budget: 12_000_000, reason: 'Convite' },
      ],
    };
    const refused = dismissCareerOffers(withOffers);
    expect(refused.careerOffers).toEqual([]);

    const dismissedWizard = dismissPendingCelebration(refused);
    expect(dismissedWizard.pendingCelebration).toBeNull();
    expect(dismissedWizard.lastTransitionReport).toBeNull();
  });

  it('Inegociável e Cooldown bloqueiam spam de propostas oficiais', () => {
    let state = createNewGame('guanabara-ac', 2030);
    const club = state.clubs.find((c) => c.id === state.userClubId)!;
    // Marca todos como inegociáveis
    for (const p of club.roster) {
      state = togglePlayerNotForSale(state, p.id);
    }
    const round6State = { ...state, currentRound: 6, activeDilemma: null };
    expect(maybeGenerateIncomingOffer(round6State)).toBeNull();

    // Libera 1 jogador, simula proposta e recusa -> deve registrar cooldown
    const target = club.roster[0];
    const unlocked = togglePlayerNotForSale(round6State, target.id);
    const withOffer = {
      ...unlocked,
      incomingOffer: {
        id: 'off-1',
        round: 6,
        buyerClubId: 'bandeirantes-ec',
        buyerClubName: 'EC Bandeirantes',
        playerId: target.id,
        playerName: target.name,
        playerPosition: target.position,
        playerRating: target.rating,
        offerAmount: 3_000_000,
      },
    };
    const { state: afterReject } = resolveIncomingOffer(withOffer, false);
    expect(afterReject.incomingOffer).toBeNull();
    expect(afterReject.rejectedOfferCooldowns?.[`any:${target.id}`]).toBeGreaterThan(6);
    expect(maybeGenerateIncomingOffer(afterReject)).toBeNull();
  });

  it('Base gera IV (0..31) e Olheiros estreitam a faixa de Potencial do Nv 1 ao Nv 5', () => {
    const state = createNewGame('guanabara-ac', 2031);
    const club = state.clubs.find((c) => c.id === state.userClubId)!;
    const prospect = club.youthAcademy![0];

    expect(prospect.growthIv).toBeGreaterThanOrEqual(0);
    expect(prospect.growthIv).toBeLessThanOrEqual(31);
    expect(prospect.growthCurve).toBeDefined();

    const lv1 = getScoutedPotentialInfo(prospect, 1, true);
    const lv5 = getScoutedPotentialInfo(prospect, 5, true);
    expect(lv1.exact).toBe(false);
    expect(lv1.maxPotential - lv1.minPotential).toBeGreaterThan(0);
    expect(lv5.exact).toBe(true);
    expect(lv5.minPotential).toBe(prospect.potential);
    expect(lv5.ivExact).toBe(prospect.growthIv);
  });

  it('Mentoria valida veterano (30+) na mesma posição para jovem Sub-21', () => {
    const state = createNewGame('guanabara-ac', 2032);
    const club = state.clubs.find((c) => c.id === state.userClubId)!;
    const young = { ...club.roster[0], id: 'y-test', age: 19, position: 'MEI' as const };
    const vet = { ...club.roster[1], id: 'v-test', age: 32, position: 'MEI' as const, trait: 'MAESTRO' as const };
    const wrongPos = { ...club.roster[2], id: 'w-test', age: 33, position: 'ATA' as const };

    const customState = {
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === club.id ? { ...c, roster: [young, vet, wrongPos, ...c.roster.slice(3)] } : c
      ),
    };

    expect(() => assignPlayerMentor(customState, 'y-test', 'w-test')).toThrow();
    const mentored = assignPlayerMentor(customState, 'y-test', 'v-test');
    const updatedYoung = mentored.clubs
      .find((c) => c.id === club.id)!
      .roster.find((p) => p.id === 'y-test')!;
    expect(updatedYoung.mentorId).toBe('v-test');
  });

  it('HallOfFame preserva títulos de Copa, Continental, Bolas de Ouro e Ídolos após simular rodadas e virar temporada', () => {
    let state = createNewGame('guanabara-ac', 2033);
    state = {
      ...state,
      hallOfFame: {
        ...state.hallOfFame,
        cupTitlesByClub: { 'Atlético Guanabara': 2 },
        continentalTitlesByClub: { 'Atlético Guanabara': 1 },
        goldenBalls: [{ season: 1, playerName: 'Craque Teste', clubName: 'Atlético Guanabara', avgRating: 8.1, goals: 18 }],
        clubIdols: { 'Atlético Guanabara': { playerName: 'Craque Teste', goals: 50, assists: 20, matches: 90 } },
      },
    };

    state = simulateRound(state);
    expect(state.hallOfFame.cupTitlesByClub?.['Atlético Guanabara']).toBe(2);
    expect(state.hallOfFame.continentalTitlesByClub?.['Atlético Guanabara']).toBe(1);
    expect(state.hallOfFame.goldenBalls?.length).toBe(1);
    expect(state.hallOfFame.clubIdols?.['Atlético Guanabara']?.playerName).toBe('Craque Teste');

    for (let r = 1; r < state.totalRounds; r++) {
      state = simulateRound(state);
    }
    const next = advanceToNextSeason(state);
    expect(next.hallOfFame.continentalTitlesByClub?.['Atlético Guanabara']).toBe(1);
    expect((next.managerCareer ?? []).length).toBe(1);

    // Fechar Wizard sem demissão também limpa careerOffers
    const withOffers = {
      ...next,
      careerOffers: [
        { clubId: 'bandeirantes-ec', clubName: 'EC Bandeirantes', division: 1 as const, budget: 10_000_000, reason: 'Convite' },
      ],
    };
    const closed = dismissPendingCelebration(withOffers);
    expect(closed.careerOffers).toEqual([]);
  });

  it('Data Packs de Ligas (Brasil, Britânica e Ibérica) iniciam carreira válida com 32 clubes', () => {
    expect(AVAILABLE_DATA_PACKS.length).toBe(3);
    for (const pack of AVAILABLE_DATA_PACKS) {
      expect(pack.clubs.length).toBe(32);
      const firstClub = pack.clubs[0];
      const state = createNewGame(firstClub.id, 2034, pack);
      expect(state.packId).toBe(pack.id);
      expect(state.clubs.length).toBe(32);
      const afterR1 = simulateRound(state);
      expect(afterR1.currentRound).toBe(2);
    }
  });

  it('Fadiga + Pressão Alta elevam lesões e DM Nv 5 protege significativamente mais que DM Nv 1', () => {
    const base = createNewGame('guanabara-ac', 2035);
    const homeBase = base.clubs[0];
    const awayBase = base.clubs[1];
    const fixture = {
      id: 'inj-test',
      round: 1,
      division: 1 as const,
      homeClubId: homeBase.id,
      awayClubId: awayBase.id,
      played: false,
    };

    const tiredNoDm = {
      ...homeBase,
      pressing: 'ALTA' as const,
      facilities: { academy: 1, medical: 1, scouting: 1, coaching: 1 },
      roster: homeBase.roster.map((p) => ({ ...p, stamina: 52 })),
    };
    const restedMaxDm = {
      ...homeBase,
      pressing: 'BAIXA' as const,
      facilities: { academy: 1, medical: 5, scouting: 1, coaching: 5 },
      roster: homeBase.roster.map((p) => ({ ...p, stamina: 96 })),
    };

    let tiredInjuries = 0;
    let restedInjuries = 0;
    for (let i = 0; i < 120; i++) {
      const r1 = simulateMatch(fixture, tiredNoDm, awayBase, 5000 + i);
      const r2 = simulateMatch(fixture, restedMaxDm, awayBase, 5000 + i);
      tiredInjuries += r1.events.filter((e) => e.type === 'INJURY' && e.clubId === homeBase.id).length;
      restedInjuries += r2.events.filter((e) => e.type === 'INJURY' && e.clubId === homeBase.id).length;
    }

    expect(tiredInjuries).toBeGreaterThan(restedInjuries * 2);
  });

  it('anti-exploit: bloqueia venda, troca, proposta IA e pré-contrato de emprestados e conserva dinheiro', () => {
    let state = createNewGame('guanabara-ac', 2040);
    const listings = getMarketListings(state);
    const loanTarget = listings.find((l) => {
      const seller = state.clubs.find((c) => c.id === l.clubId)!;
      return !(seller.division === 1 && seller.starterIds.includes(l.player.id) && l.player.rating >= 78);
    })!;

    // Contrata por empréstimo
    state = loanInPlayer(state, loanTarget.clubId, loanTarget.player.id);
    const loanedId = loanTarget.player.id;

    // 1. Não pode vender jogador emprestado
    expect(() => sellUserPlayer(state, loanedId, false)).toThrow(/emprestado/i);

    // 2. Não pode usar jogador emprestado em troca
    const anotherListing = getMarketListings(state).find(
      (l) => l.clubId !== loanTarget.clubId && l.player.id !== loanedId
    )!;
    expect(() =>
      buyPlayerFromMarket(state, anotherListing.clubId, anotherListing.player.id, loanedId)
    ).toThrow(/emprestado/i);

    // 3. Não pode reemprestar ou assinar pré-contrato com emprestado
    const stateR20 = { ...state, currentRound: 20 };
    expect(() => signPreContract(stateR20, 'guanabara-ac', loanedId)).toThrow(/emprestado/i);

    // 4. Proposta surpresa da IA nunca compra jogador emprestado (mesmo se forçada)
    const forcedOffer = resolveIncomingOffer(
      {
        ...state,
        incomingOffer: {
          id: 'exploit-offer',
          round: state.currentRound,
          buyerClubId: state.clubs.find((c) => c.id !== 'guanabara-ac')!.id,
          buyerClubName: 'Rival FC',
          playerId: loanedId,
          playerName: loanTarget.player.name,
          playerPosition: loanTarget.player.position,
          playerRating: loanTarget.player.rating,
          offerAmount: 5_000_000,
        },
      },
      true
    );
    expect(
      forcedOffer.state.clubs
        .find((c) => c.id === 'guanabara-ac')!
        .roster.some((p) => p.id === loanedId)
    ).toBe(true);

    // 5. Agente livre recém-contratado não pode ser revendido na mesma rodada
    const fa = state.freeAgents![0];
    const afterFa = signFreeAgent(state, fa.id);
    expect(() => sellUserPlayer(afterFa, fa.id, false)).toThrow(/recém-chegado/i);

    // 6. Venda conserva dinheiro total (comprador paga integralmente, sem criar caixa do nada)
    const sellCandidate = state.clubs
      .find((c) => c.id === 'guanabara-ac')!
      .roster.find((p) => p.position !== 'GOL' && !p.loanedFromClubId)!;
    const totalBefore = state.clubs.reduce((s, c) => s + c.budget, 0);
    const sold = sellUserPlayer(state, sellCandidate.id, false);
    const totalAfter = sold.state.clubs.reduce((s, c) => s + c.budget, 0);
    expect(totalAfter).toBe(totalBefore);
  });

  it('empréstimo: devolve ao clube de origem (R$ 0) e compra em definitivo abatendo 15% já pagos', () => {
    const base = createNewGame('guanabara-ac', 2041);
    const target = getMarketListings(base).find((l) => {
      const seller = base.clubs.find((c) => c.id === l.clubId)!;
      return !(seller.division === 1 && seller.starterIds.includes(l.player.id) && l.player.rating >= 78);
    })!;
    const withLoan = loanInPlayer(base, target.clubId, target.player.id);

    // 1. Devolução imediata volta ao clube de origem sem alterar orçamento
    const userBudgetBeforeReturn = withLoan.clubs.find((c) => c.id === 'guanabara-ac')!.budget;
    const returned = returnLoanedPlayer(withLoan, target.player.id);
    expect(
      returned.state.clubs.find((c) => c.id === 'guanabara-ac')!.budget
    ).toBe(userBudgetBeforeReturn);
    expect(
      returned.state.clubs.find((c) => c.id === target.clubId)!.roster.some((p) => p.id === target.player.id && !p.loanedFromClubId)
    ).toBe(true);

    // 2. Compra definitiva abate a taxa de 15% e remove loanedFromClubId
    const buyoutQuote = getLoanBuyoutPrice(target.player);
    const withCash = {
      ...withLoan,
      clubs: withLoan.clubs.map((c) =>
        c.id === 'guanabara-ac' ? { ...c, budget: buyoutQuote + 1_000_000 } : c
      ),
    };
    const bought = buyLoanedPlayerPermanently(withCash, target.player.id);
    const userAfter = bought.state.clubs.find((c) => c.id === 'guanabara-ac')!;
    expect(userAfter.budget).toBe(1_000_000);
    const permanent = userAfter.roster.find((p) => p.id === target.player.id)!;
    expect(permanent.loanedFromClubId).toBeUndefined();
    expect(permanent.contractYears).toBe(3);
  });

  it('anti-snowball: rival protege titular no empréstimo, luvas em livre, reputação/Fair Play e limite de 3 empréstimos OUT', () => {
    const base = createNewGame('guanabara-ac', 2042);

    // 1. Rival direto da Série A recusa emprestar titular 78+
    const keyRivalStarter = getMarketListings(base).find((l) => {
      const seller = base.clubs.find((c) => c.id === l.clubId)!;
      return seller.division === 1 && seller.starterIds.includes(l.player.id) && l.player.rating >= 78;
    });
    if (keyRivalStarter) {
      expect(() => loanInPlayer(base, keyRivalStarter.clubId, keyRivalStarter.player.id)).toThrow(
        /titular absoluto/i
      );
    }

    // 2. Fair Play bloqueia compra com caixa negativo
    const inDebt = {
      ...base,
      clubs: base.clubs.map((c) => (c.id === 'guanabara-ac' ? { ...c, budget: -100_000 } : c)),
    };
    const anyListing = getMarketListings(inDebt)[getMarketListings(inDebt).length - 1];
    expect(() => buyPlayerFromMarket(inDebt, anyListing.clubId, anyListing.player.id)).toThrow(
      /Fair Play/i
    );

    // 3. Agente livre cobra luvas de assinatura
    const fa = base.freeAgents![0];
    const bonus = getFreeAgentSigningBonus(fa);
    const budgetBeforeFa = base.clubs.find((c) => c.id === 'guanabara-ac')!.budget;
    const afterFa = signFreeAgent(base, fa.id);
    expect(afterFa.clubs.find((c) => c.id === 'guanabara-ac')!.budget).toBe(
      budgetBeforeFa - bonus
    );

    // 4. Série B não consegue contratar estrela 82+
    const div2Club = base.clubs.find((c) => c.division === 2)!;
    const starGame = createNewGame(div2Club.id, 2042);
    const richStarGame = {
      ...starGame,
      clubs: starGame.clubs.map((c) =>
        c.id === div2Club.id ? { ...c, budget: 30_000_000 } : c
      ),
    };
    const starListing = getMarketListings(richStarGame).find((l) => l.player.rating >= 82);
    if (starListing) {
      expect(() =>
        buyPlayerFromMarket(richStarGame, starListing.clubId, starListing.player.id)
      ).toThrow(/recusou/i);
    }

    // 5. Máximo de 3 jovens emprestados simultaneamente
    let loanOutState = {
      ...base,
      loanedOutPlayers: [
        { player: base.clubs[0].roster[0], toClubId: 'x', toClubName: 'X' },
        { player: base.clubs[0].roster[1], toClubId: 'y', toClubName: 'Y' },
        { player: base.clubs[0].roster[2], toClubId: 'z', toClubName: 'Z' },
      ],
    };
    const young = loanOutState.clubs
      .find((c) => c.id === 'guanabara-ac')!
      .roster.find((p) => p.age <= 23)!;
    expect(() => loanOutUserPlayer(loanOutState, young.id)).toThrow(/3 jovens/i);
  });

  it('renovação: estrela 84+ pede +28%, insatisfeito recusa e não renovado sai de graça na virada', () => {
    const base = createNewGame('guanabara-ac', 2043);
    const club = base.clubs.find((c) => c.id === 'guanabara-ac')!;
    const star = club.roster.find((p) => p.position !== 'GOL')!;

    // 1. Insatisfeito (moral < 45) recusa renovar
    const unhappyState = {
      ...base,
      clubs: base.clubs.map((c) =>
        c.id === club.id
          ? {
              ...c,
              roster: c.roster.map((p) =>
                p.id === star.id ? { ...p, rating: 85, contractYears: 1, morale: 35 } : p
              ),
            }
          : c
      ),
    };
    expect(() => renewPlayerContract(unhappyState, star.id)).toThrow(/recusou renovar/i);

    // 2. Satisfeito 85+ aceita com +28% salário
    const happyState = {
      ...base,
      clubs: base.clubs.map((c) =>
        c.id === club.id
          ? {
              ...c,
              roster: c.roster.map((p) =>
                p.id === star.id
                  ? { ...p, rating: 85, wage: 100_000, contractYears: 1, morale: 80 }
                  : p
              ),
            }
          : c
      ),
    };
    const renewed = renewPlayerContract(happyState, star.id);
    const renewedPlayer = renewed.clubs
      .find((c) => c.id === club.id)!
      .roster.find((p) => p.id === star.id)!;
    expect(renewedPlayer.wage).toBe(128_000);
    expect(renewedPlayer.contractYears).toBe(3);

    // 3. Não renovado sai de graça para agentes livres na virada de ano
    let sim = {
      ...base,
      clubs: base.clubs.map((c) =>
        c.id === club.id
          ? {
              ...c,
              roster: c.roster.map((p) =>
                p.id === star.id ? { ...p, contractYears: 1, age: 25, retiringAfterSeason: false } : p
              ),
            }
          : c
      ),
    };
    while (!sim.seasonFinished) sim = simulateRound(sim);
    const nextSeason = advanceToNextSeason(sim);
    expect(nextSeason.lastTransitionReport?.lostFreeContracts?.some((s) => s.includes(star.name))).toBe(true);
    expect(nextSeason.freeAgents?.some((fa) => fa.id === star.id)).toBe(true);
  });

  it('reputação evolui na virada de temporada e empréstimo tem margem +6 de FOR sobre compra', () => {
    const base = createNewGame('guanabara-ac', 2055);
    const div2Club = base.clubs.find((c) => c.division === 2)!;
    const rep59Club = { ...div2Club, division: 1 as const, reputation: 59 };
    expect(getMaxRecruitableRating(rep59Club, false)).toBe(80);
    expect(getMaxRecruitableRating(rep59Club, true)).toBe(86);

    const div2Rep59 = { ...div2Club, division: 2 as const, reputation: 59 };
    expect(getMaxRecruitableRating(div2Rep59, false)).toBe(80);
    expect(getMaxRecruitableRating(div2Rep59, true)).toBe(85);

    // Empréstimo aceita FOR 81 para clube Série A Rep. 59 (que compra recusa)
    const testGame = {
      ...base,
      clubs: base.clubs.map((c) =>
        c.id === 'guanabara-ac'
          ? { ...c, division: 1 as const, reputation: 59, budget: 30_000_000 }
          : c
      ),
    };
    const nonStarter81 = getMarketListings(testGame).find((l) => {
      const seller = testGame.clubs.find((c) => c.id === l.clubId)!;
      return l.player.rating === 81 && !seller.starterIds.includes(l.player.id) && seller.roster.length > 15;
    });
    if (nonStarter81) {
      expect(() =>
        buyPlayerFromMarket(testGame, nonStarter81.clubId, nonStarter81.player.id)
      ).toThrow(/Rep\. 59.*máx\. FOR 80/i);
      const loaned = loanInPlayer(testGame, nonStarter81.clubId, nonStarter81.player.id);
      expect(
        loaned.clubs.find((c) => c.id === 'guanabara-ac')!.roster.some((p) => p.id === nonStarter81.player.id)
      ).toBe(true);
    }

    // Reputação muda dinamicamente ao fim da temporada
    let sim = createNewGame('guanabara-ac', 2056);
    while (!sim.seasonFinished) sim = simulateRound(sim);
    const next = advanceToNextSeason(sim);
    const changed = next.clubs.filter((c, idx) => c.reputation !== sim.clubs[idx].reputation);
    expect(changed.length).toBeGreaterThan(0);
    for (const c of next.clubs) {
      expect(c.reputation).toBeGreaterThanOrEqual(40);
      expect(c.reputation).toBeLessThanOrEqual(95);
    }
  });

  it('jogador encostado na Série A aceita ir para Série B (empréstimo até 88 e compra +3), titular continua bloqueado', () => {
    const base = createNewGame('guanabara-ac', 2060);
    const div2Club = base.clubs.find((c) => c.division === 2)!;
    const div1Club = base.clubs.find((c) => c.division === 1)!;
    const benched = div1Club.roster.find((p) => !div1Club.starterIds.includes(p.id))!;
    const starter = div1Club.roster.find((p) => div1Club.starterIds.includes(p.id))!;

    const game = {
      ...base,
      userClubId: div2Club.id,
      clubs: base.clubs.map((c) => {
        if (c.id === div2Club.id) return { ...c, reputation: 62, budget: 30_000_000 };
        if (c.id === div1Club.id) {
          return {
            ...c,
            roster: c.roster.map((p) =>
              p.id === benched.id
                ? { ...p, rating: 86 }
                : p.id === starter.id
                ? { ...p, rating: 86 }
                : p
            ),
          };
        }
        return c;
      }),
    };

    // Titular FOR 86 na Série A continua recusando empréstimo para Série B
    expect(() => loanInPlayer(game, div1Club.id, starter.id)).toThrow(/recusou/i);
    // Encostado FOR 86 na Série A aceita empréstimo para Série B (teto 88, Rep. 62 + 31 = 93)
    const loaned = loanInPlayer(game, div1Club.id, benched.id);
    expect(
      loaned.clubs.find((c) => c.id === div2Club.id)!.roster.some((p) => p.id === benched.id)
    ).toBe(true);

    // Na compra definitiva, encostado aceita até FOR 84 (divCap 81+3), mas recusa 86
    expect(() => buyPlayerFromMarket(game, div1Club.id, benched.id)).toThrow(/recusou/i);
    const game84 = {
      ...game,
      clubs: game.clubs.map((c) =>
        c.id === div1Club.id
          ? { ...c, roster: c.roster.map((p) => (p.id === benched.id ? { ...p, rating: 84 } : p)) }
          : c
      ),
    };
    const bought = buyPlayerFromMarket(game84, div1Club.id, benched.id);
    expect(
      bought.clubs.find((c) => c.id === div2Club.id)!.roster.some((p) => p.id === benched.id)
    ).toBe(true);
  });

  it('gera dicas de intervalo conscientes da tática ativa e sugere substituição concreta como fallback', () => {
    const state = createNewGame('guanabara-ac', 909);
    const baseUser = state.clubs.find((c) => c.id === state.userClubId)!;
    const baseOpp = state.clubs.find((c) => c.id !== state.userClubId)!;

    const userClub = {
      ...baseUser,
      playStyle: 'OFENSIVO' as const,
      pressing: 'ALTA' as const,
      attackFocus: 'CENTRO' as const,
      roster: baseUser.roster.map((p) => ({ ...p, stamina: 92, injuredRounds: 0, suspendedRounds: 0 })),
    };
    const oppClub = {
      ...baseOpp,
      playStyle: 'EQUILIBRADO' as const,
    };

    // 1. Já está Ofensivo + Pressão Alta + Centro e perdendo: não repete dicas táticas já ativas
    const losingTips = buildHalftimeTips({
      userClub,
      oppClub,
      userPoss: 40,
      userGoals: 0,
      oppGoals: 1,
      events: [],
      sentOffIds: new Set(),
    });
    expect(losingTips.join(' ')).not.toMatch(/mudar para Ofensivo/i);
    expect(losingTips.join(' ')).not.toMatch(/Tente Pressão Alta/i);
    expect(losingTips.join(' ')).not.toMatch(/Foco pelo Centro/i);
    expect(losingTips.length).toBeGreaterThanOrEqual(1);

    // 2. Titular amarelado sob Pressão Alta gera sugestão concreta de substituição
    const starterField = userClub.roster.find(
      (p) => userClub.starterIds.includes(p.id) && p.position !== 'GOL'
    )!;
    const hasBenchSamePos = userClub.roster.some(
      (p) => !userClub.starterIds.includes(p.id) && p.position === starterField.position
    );
    expect(hasBenchSamePos).toBe(true);

    const yellowTips = buildHalftimeTips({
      userClub,
      oppClub,
      userPoss: 52,
      userGoals: 1,
      oppGoals: 1,
      events: [
        {
          minute: 31,
          type: 'YELLOW',
          clubId: userClub.id,
          playerId: starterField.id,
          playerName: starterField.name,
          detail: 'Cartão amarelo',
        },
      ],
      sentOffIds: new Set(),
    });
    expect(yellowTips.some((t) => t.includes(starterField.name) && /expulsão/i.test(t))).toBe(true);

    // 3. Vencendo com Contra-Ataque e sem cansaço/cartão: confirma o plano em vez de mandar mudar
    const winningTips = buildHalftimeTips({
      userClub: { ...userClub, playStyle: 'CONTRA_ATAQUE', pressing: 'MEDIA' },
      oppClub,
      userPoss: 48,
      userGoals: 2,
      oppGoals: 0,
      events: [],
      sentOffIds: new Set(),
    });
    expect(winningTips.join(' ')).not.toMatch(/segurar em Contra-Ataque/i);
    expect(winningTips.some((t) => /Plano funcionando/i.test(t))).toBe(true);
  });

  it('projeta reputação da temporada e resolve proposta europeia (+1 Rep. na venda / -10 moral na recusa)', () => {
    const state = createNewGame('guanabara-ac', 4242);
    const userClub = state.clubs.find((c) => c.id === state.userClubId)!;

    // Projeção de reputação reflete títulos de Copa e Continental
    const stateWithCups = {
      ...state,
      cup: state.cup ? { ...state.cup, championClubId: userClub.id } : undefined,
      continentalCup: state.continentalCup
        ? { ...state.continentalCup, championClubId: userClub.id }
        : undefined,
    };
    const proj = getReputationProjection(stateWithCups, userClub);
    expect(proj.current).toBe(userClub.reputation);
    if (stateWithCups.cup) {
      expect(proj.reasons.some((r) => r.includes('Copa Nacional (+3)'))).toBe(true);
    }

    // Proposta europeia: recusar derruba moral (-10) e seta cooldown
    const star = userClub.roster[0];
    const foreignOfferState = {
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              reputation: 70,
              roster: c.roster.map((p) => (p.id === star.id ? { ...p, morale: 85, rating: 86 } : p)),
            }
          : c
      ),
      incomingOffer: {
        id: 'ext-test-1',
        round: 12,
        buyerClubId: 'ext-real-iberico',
        buyerClubName: 'Real Ibérico (EUR)',
        playerId: star.id,
        playerName: star.name,
        playerPosition: star.position,
        playerRating: 86,
        offerAmount: 10_000_000,
        isForeign: true,
      },
    };

    const rejected = resolveIncomingOffer(foreignOfferState, false);
    const starAfterReject = rejected.state.clubs
      .find((c) => c.id === userClub.id)!
      .roster.find((p) => p.id === star.id)!;
    expect(starAfterReject.morale).toBe(75);
    expect(rejected.state.incomingOffer).toBeNull();
    expect(rejected.feedback).toMatch(/-10 moral/i);

    // Aceitar vende para fora sem reforçar rival doméstico e soma +1 Reputação
    const accepted = resolveIncomingOffer(foreignOfferState, true);
    const clubAfterAccept = accepted.state.clubs.find((c) => c.id === userClub.id)!;
    expect(clubAfterAccept.reputation).toBe(71);
    expect(clubAfterAccept.roster.some((p) => p.id === star.id)).toBe(false);
    expect(
      accepted.state.clubs.some(
        (c) => c.id !== userClub.id && c.roster.some((p) => p.id === star.id)
      )
    ).toBe(false);
    expect(accepted.feedback).toMatch(/\+1 Reputação/i);
  });

  it('regressão mercado: pré-contrato, compra de emprestado, listagem de emprestados e retorno de jovens emprestados', () => {
    const base = createNewGame('guanabara-ac', 2099);
    const div2Club = base.clubs.find((c) => c.division === 2)!;
    const div1Club = base.clubs.find((c) => c.division === 1)!;
    const div1Starter = div1Club.roster.find((p) => div1Club.starterIds.includes(p.id))!;

    // 1. signPreContract rejeita clube Série B tentando contratar estrela 90+ de graça na R20
    const preContractState = {
      ...base,
      currentRound: 20,
      userClubId: div2Club.id,
      clubs: base.clubs.map((c) => {
        if (c.id === div2Club.id) return { ...c, reputation: 55, budget: 5_000_000 };
        if (c.id === div1Club.id) {
          return {
            ...c,
            roster: c.roster.map((p) =>
              p.id === div1Starter.id ? { ...p, rating: 92, contractYears: 1 } : p
            ),
          };
        }
        return c;
      }),
    };
    expect(() => signPreContract(preContractState, div1Club.id, div1Starter.id)).toThrow(/recusou/i);

    // 2. buyLoanedPlayerPermanently aplica assertSportProjectAttractiveness
    const loanedSuperstar = makePlayer({
      id: 'loaned-star-90',
      position: 'ATA',
      rating: 90,
      value: 5_000_000,
      loanedFromClubId: div1Club.id,
    });
    const buyoutState = {
      ...base,
      userClubId: div2Club.id,
      clubs: base.clubs.map((c) =>
        c.id === div2Club.id
          ? {
              ...c,
              reputation: 55,
              budget: 30_000_000,
              roster: [...c.roster, loanedSuperstar],
            }
          : c
      ),
    };
    expect(() => buyLoanedPlayerPermanently(buyoutState, loanedSuperstar.id)).toThrow(/recusou/i);

    // 3. getMarketListings exclui jogadores emprestados (loanedFromClubId)
    const listings = getMarketListings(buyoutState);
    expect(listings.some((l) => l.player.id === loanedSuperstar.id)).toBe(false);

    // 4. Jovem emprestado que retorna em advanceToNextSeason reduz contractYears e zera stats da temporada
    const youthLoanee = makePlayer({
      id: 'youth-loanee-1',
      position: 'MEI',
      age: 20,
      rating: 68,
      potential: 84,
      contractYears: 3,
      goals: 7,
      assists: 4,
      matchesPlayed: 22,
      yellowCards: 3,
      suspendedRounds: 1,
      injuredRounds: 2,
      retiringAfterSeason: false,
    });
    let sim: typeof base = {
      ...base,
      loanedOutPlayers: [
        { player: youthLoanee, toClubId: div2Club.id, toClubName: div2Club.name },
      ],
    };
    while (!sim.seasonFinished) sim = simulateRound(sim);
    const nextSeason = advanceToNextSeason(sim);
    const returned = nextSeason.clubs
      .find((c) => c.id === sim.userClubId)!
      .roster.find((p) => p.id === youthLoanee.id)!;
    expect(returned).toBeDefined();
    expect(returned.contractYears).toBe(2);
    expect(returned.goals).toBe(0);
    expect(returned.assists).toBe(0);
    expect(returned.matchesPlayed).toBe(0);
    expect(returned.yellowCards).toBe(0);
    expect(returned.suspendedRounds).toBe(0);
    expect(returned.injuredRounds).toBe(0);
    expect(returned.retiringAfterSeason).toBe(false);
  });
});
