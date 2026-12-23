import { describe, expect, it } from 'vitest';
import { FORMATION_SLOTS, type Formation, type MatchEvent } from '../engine/types';
import {
  buildFormationSlots,
  colorDistance,
  computeBallTarget,
  getTacticalShift,
  resolveMatchKits,
} from './matchPitchLogic';

describe('matchPitchLogic (MatchPitch2D)', () => {
  it('gera 11 slots válidos dentro do campo para todas as 9 formações (mandante e visitante)', () => {
    const formations = Object.keys(FORMATION_SLOTS) as Formation[];
    expect(formations.length).toBe(9);

    for (const formation of formations) {
      const home = buildFormationSlots(formation, 'home');
      const away = buildFormationSlots(formation, 'away');

      expect(home).toHaveLength(11);
      expect(away).toHaveLength(11);

      expect(home[0].position).toBe('GOL');
      expect(home[0].baseX).toBeLessThan(0.15);

      expect(away[0].position).toBe('GOL');
      expect(away[0].baseX).toBeGreaterThan(0.85);

      for (const slot of [...home, ...away]) {
        expect(Number.isFinite(slot.baseX)).toBe(true);
        expect(Number.isFinite(slot.baseY)).toBe(true);
        expect(slot.baseX).toBeGreaterThanOrEqual(0.04);
        expect(slot.baseX).toBeLessThanOrEqual(0.96);
        expect(slot.baseY).toBeGreaterThanOrEqual(0.08);
        expect(slot.baseY).toBeLessThanOrEqual(0.92);
      }
    }
  });

  it('garante contraste entre uniformes quando os dois clubes têm cores primárias colidentes', () => {
    const kits = resolveMatchKits('#cc1122', '#ffffff', '#c81424', '#111111');
    expect(colorDistance(kits.home.fill, kits.away.fill)).toBeGreaterThanOrEqual(110);

    // Quando até a secundária colide, aplica fallback de alto contraste
    const fallbackKits = resolveMatchKits('#cc1122', '#dd2233', '#cc1122', '#c01020');
    expect(colorDistance(fallbackKits.home.fill, fallbackKits.away.fill)).toBeGreaterThanOrEqual(110);
  });

  it('direciona a bola para o gol correto durante a coreografia de GOAL', () => {
    const homeGoalEvent: MatchEvent = {
      minute: 37,
      type: 'GOAL',
      clubId: 'home-club',
      playerId: 'p1',
      playerName: 'Rafa Gol',
      detail: 'Gol de chapa',
    };

    const finishHome = computeBallTarget({
      minute: 37,
      phaseTimeSec: 12,
      homePossession: 50,
      seed: 42,
      homeClubId: 'home-club',
      activeEvent: homeGoalEvent,
      eventProgress: 0.9,
    });
    expect(finishHome.isShot).toBe(true);
    expect(finishHome.isGoal).toBe(true);
    expect(finishHome.x).toBeGreaterThan(0.95);

    const awayGoalEvent: MatchEvent = {
      ...homeGoalEvent,
      clubId: 'away-club',
    };
    const finishAway = computeBallTarget({
      minute: 37,
      phaseTimeSec: 12,
      homePossession: 50,
      seed: 42,
      homeClubId: 'home-club',
      activeEvent: awayGoalEvent,
      eventProgress: 0.9,
    });
    expect(finishAway.isGoal).toBe(true);
    expect(finishAway.x).toBeLessThan(0.05);
  });

  it('reflete postura tática e ordem dos 75 minutos no deslocamento do bloco', () => {
    expect(getTacticalShift('OFENSIVO', 'ABAFA')).toBeGreaterThan(0.1);
    expect(getTacticalShift('RETRANCA', 'FECHAR')).toBeLessThan(-0.1);
    expect(getTacticalShift('EQUILIBRADO', 'NORMAL')).toBe(0);
  });
});
