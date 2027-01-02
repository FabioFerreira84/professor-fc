import { getDataPackById } from '../data/dataPacks';
import type { Club, GameState } from './types';
import {
  createDailyChallengeGame,
  createScenarioGame,
  hashDateSeed,
} from './scenarios';
import { createNewGame } from './seasonEngine';

export interface PromoRedeemResult {
  ok: true;
  normalizedCode: string;
  campaignKind: 'preset_scenario' | 'daily_challenge' | 'dynamic_short';
  badgeLabel: string;
  perkSummary: string;
  state: GameState;
}

export interface PromoRedeemError {
  ok: false;
  error: string;
}

const DYNAMIC_PREFIXES = ['SHORT-', 'TTK-', 'REELS-', 'YT-', 'PFC-'] as const;

export function normalizePromoCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function extractPromoCodeFromSearch(search: string): string {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('code') ?? params.get('cupom') ?? '';
    const norm = normalizePromoCode(raw);
    return /^[A-Z0-9_-]{3,24}$/.test(norm) ? norm : '';
  } catch {
    return '';
  }
}

function boostUserClub(
  state: GameState,
  transform: (club: Club) => Club
): GameState {
  return {
    ...state,
    clubs: state.clubs.map((c) => (c.id === state.userClubId ? transform(c) : c)),
  };
}

export function redeemPromoCode(
  rawCode: string,
  packId?: string
): PromoRedeemResult | PromoRedeemError {
  const code = normalizePromoCode(rawCode);
  if (!code || !/^[A-Z0-9_-]{3,24}$/.test(code)) {
    return {
      ok: false,
      error: 'Código inválido. Use códigos de vídeo como MILAGRE27, BASE27, FALIDO27 ou TTK-01.',
    };
  }

  if (code === 'MILAGRE27' || code === 'Z4RAIZ') {
    const base = createScenarioGame('miracle_z4', packId);
    const boosted = boostUserClub(base, (club) => ({
      ...club,
      budget: club.budget + 350_000,
      roster: club.roster.map((p) => ({ ...p, morale: Math.min(99, p.morale + 8) })),
    }));
    return {
      ok: true,
      normalizedCode: code,
      campaignKind: 'preset_scenario',
      badgeLabel: 'Milagre no Z4 · Mobilização Total',
      perkSummary: '+R$ 350 mil de bilheteria emergencial e +8 de moral no elenco!',
      state: boosted,
    };
  }

  if (code === 'BASE27' || code === 'SUB19') {
    const base = createScenarioGame('youth_only', packId);
    const boosted = boostUserClub(base, (club) => {
      const baseFacilities = club.facilities ?? {
        academy: 1,
        medical: 1,
        scouting: 1,
        coaching: 1,
      };
      return {
        ...club,
        facilities: {
          ...baseFacilities,
          scouting: Math.max(baseFacilities.scouting, 2),
        },
        roster: club.roster.map((p) =>
          p.age <= 22 ? { ...p, morale: Math.min(99, p.morale + 5) } : p
        ),
      };
    });
    return {
      ok: true,
      normalizedCode: code,
      campaignKind: 'preset_scenario',
      badgeLabel: 'Geração de Ouro · Olheiro Nv. 2',
      perkSummary: 'Departamento de Olheiros Nv. 2 liberado + moral extra nos jovens Sub-22!',
      state: boosted,
    };
  }

  if (code === 'FALIDO27' || code === 'COFRE0') {
    const base = createScenarioGame('zero_budget', packId);
    const boosted = boostUserClub(base, (club) => ({
      ...club,
      roster: club.roster.map((p) => ({ ...p, morale: Math.min(99, p.morale + 7) })),
    }));
    return {
      ok: true,
      normalizedCode: code,
      campaignKind: 'preset_scenario',
      badgeLabel: 'Cofre Zerado · Pacto de Vestiário',
      perkSummary: 'Caixa R$ 0 mantido, mas elenco fechado com você (+7 de moral)!',
      state: boosted,
    };
  }

  if (code === 'DIARIO27') {
    const base = createDailyChallengeGame(undefined, packId);
    const boosted = boostUserClub(base, (club) => ({
      ...club,
      roster: club.roster.map((p) => ({ ...p, morale: Math.min(99, p.morale + 5) })),
    }));
    return {
      ok: true,
      normalizedCode: code,
      campaignKind: 'daily_challenge',
      badgeLabel: 'Desafio Diário · Bônus de Estreia',
      perkSummary: 'Desafio Diário iniciado com +5 de moral de vestiário!',
      state: boosted,
    };
  }

  if (DYNAMIC_PREFIXES.some((prefix) => code.startsWith(prefix)) && code.length >= 5) {
    const pack = getDataPackById(packId);
    const seed = hashDateSeed(`pfc-short:${code}`);
    const div2 = pack.clubs.filter((c) => c.division === 2);
    const pool = div2.length > 0 ? div2 : pack.clubs;
    const picked = pool[seed % pool.length];
    const base = createNewGame(picked.id, seed, pack);
    const boosted = boostUserClub(base, (club) => ({
      ...club,
      budget: club.budget + 250_000,
      roster: club.roster.map((p) => ({ ...p, morale: Math.min(99, p.morale + 5) })),
    }));
    return {
      ok: true,
      normalizedCode: code,
      campaignKind: 'dynamic_short',
      badgeLabel: `Desafio do Vídeo · ${code}`,
      perkSummary: `Assumiu o ${picked.name} com +R$ 250 mil de patrocínio comunitário e +5 de moral!`,
      state: {
        ...boosted,
        activeScenario: {
          id: `promo_${code.toLowerCase()}`,
          title: `Desafio ${code}`,
          targetLabel:
            picked.division === 2
              ? 'Conquistar o acesso (G4 da Série B)'
              : 'Terminar na metade de cima (Top 8)',
          startRound: 1,
        },
      },
    };
  }

  return {
    ok: false,
    error: 'Código não reconhecido. Tente MILAGRE27, BASE27, FALIDO27, DIARIO27 ou o código do vídeo (ex: TTK-01).',
  };
}
