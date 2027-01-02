import { describe, expect, it } from 'vitest';
import {
  createDailyChallengeGame,
  createScenarioGame,
  evaluateScenarioOutcome,
} from './scenarios';
import { extractPromoCodeFromSearch, redeemPromoCode } from './promoCodes';
import { advanceToNextSeason, computeStandings, simulateRound } from './seasonEngine';
import { buildSeasonNarrative } from './narrative';

describe('Crise Histórica, Desafio Diário & Narrativa', () => {
  it('resgata códigos fixos e códigos dinâmicos de Shorts (TTK-*, SHORT-*) com bônus FTUE', () => {
    expect(extractPromoCodeFromSearch('?code= ttk-ep01 ')).toBe('TTK-EP01');
    expect(extractPromoCodeFromSearch('?code=bad$code')).toBe('');

    const z4 = redeemPromoCode('milagre27');
    expect(z4.ok).toBe(true);
    if (z4.ok) {
      expect(z4.normalizedCode).toBe('MILAGRE27');
      expect(z4.state.activeScenario?.id).toBe('miracle_z4');
    }

    const base = redeemPromoCode('BASE27');
    expect(base.ok).toBe(true);
    if (base.ok) {
      const club = base.state.clubs.find((c) => c.id === base.state.userClubId)!;
      expect(club.facilities?.scouting).toBeGreaterThanOrEqual(2);
    }

    const dynA = redeemPromoCode('TTK-EP01');
    const dynB = redeemPromoCode('ttk-ep01');
    expect(dynA.ok && dynB.ok).toBe(true);
    if (dynA.ok && dynB.ok) {
      expect(dynA.campaignKind).toBe('dynamic_short');
      expect(dynA.state.userClubId).toBe(dynB.state.userClubId);
      expect(dynA.state.activeScenario?.id).toBe('promo_ttk-ep01');
    }

    const invalid = redeemPromoCode('INVALIDO999');
    expect(invalid.ok).toBe(false);
  });

  it('gera os 3 cenários de Crise Histórica válidos na reta final correta', () => {
    const z4 = createScenarioGame('miracle_z4');
    expect(z4.activeScenario?.id).toBe('miracle_z4');
    expect(z4.currentRound).toBe(z4.totalRounds - 9); // 10 rodadas restantes
    const z4Standings = computeStandings(z4.clubs, z4.fixtures, 1);
    expect(z4.userClubId).toBe(z4Standings[z4Standings.length - 1].clubId);
    expect(z4.seasonFinished).toBe(false);
    expect(simulateRound(z4).currentRound).toBe(z4.currentRound + 1);

    const youth = createScenarioGame('youth_only');
    expect(youth.activeScenario?.id).toBe('youth_only');
    expect(youth.currentRound).toBe(youth.totalRounds - 7); // 8 rodadas restantes
    expect(youth.clubs.some((c) => c.id === youth.userClubId)).toBe(true);
    expect(simulateRound(youth).currentRound).toBe(youth.currentRound + 1);

    const zero = createScenarioGame('zero_budget');
    expect(zero.activeScenario?.id).toBe('zero_budget');
    expect(zero.currentRound).toBe(zero.totalRounds - 7); // 8 rodadas restantes
    const zeroClub = zero.clubs.find((c) => c.id === zero.userClubId)!;
    expect(zeroClub.budget).toBe(0);
    expect(simulateRound(zero).currentRound).toBe(zero.currentRound + 1);
  });

  it('Desafio Diário é determinístico por data e varia entre dias diferentes', () => {
    const d1a = createDailyChallengeGame('2026-12-25');
    const d1b = createDailyChallengeGame('2026-12-25');
    const d2 = createDailyChallengeGame('2026-12-26');

    expect(d1a.seed).toBe(d1b.seed);
    expect(d1a.userClubId).toBe(d1b.userClubId);
    expect(d1a.activeScenario?.id).toBe('daily_2026-12-25');
    expect(d2.activeScenario?.id).toBe('daily_2026-12-26');
    expect(d1a.seed).not.toBe(d2.seed);
    expect(d1a.userClubId).not.toBe(d2.userClubId);
  });

  it('avalia desfecho do cenário e gera narrativa grounded com dados reais', () => {
    let state = createScenarioGame('zero_budget');
    const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
    while (!state.seasonFinished) {
      state = simulateRound(state);
    }

    const liveOutcome = evaluateScenarioOutcome(state);
    expect(liveOutcome?.scenarioId).toBe('zero_budget');
    expect(liveOutcome?.summary.length).toBeGreaterThan(10);

    const liveNarrative = buildSeasonNarrative(state);
    expect(liveNarrative).toContain(userClub.name);
    expect(liveNarrative).toContain('pontos');

    const nextSeason = advanceToNextSeason(state);
    expect(nextSeason.activeScenario).toBeUndefined();
    expect(nextSeason.lastTransitionReport?.scenarioOutcome?.scenarioId).toBe('zero_budget');

    const postNarrative = buildSeasonNarrative(nextSeason, nextSeason.lastTransitionReport);
    expect(postNarrative).toContain(userClub.name);
    expect(postNarrative).toContain('Cofre Zerado');
    expect(postNarrative.length).toBeGreaterThan(40);
  });
});
