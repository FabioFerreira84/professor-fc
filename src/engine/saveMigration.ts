import type { GameState } from './types';
import {
  ensurePlayerDetails,
  generateFreeAgents,
  generateYouthIntake,
} from '../data/defaultPack';
import { getDataPackById } from '../data/dataPacks';
import { generateFlashAuctionForRound } from './transferMarket';
import { generateBoardObjectives } from './seasonEngine';
import { createCupBracket } from './cupEngine';
import { createContinentalBracket } from './continentalEngine';

export const CURRENT_SAVE_VERSION = 3;

export function migrateSave(raw: GameState): GameState {
  const parsed: GameState = { ...raw };
  const activePack = getDataPackById(parsed.packId);
  const packById = new Map(activePack.clubs.map((c) => [c.id, c]));

  parsed.clubs = parsed.clubs.map((c, idx) => {
    const spec = packById.get(c.id);
    const baseLvl = spec?.tier === 1 ? 3 : spec?.tier === 2 ? 2 : 1;
    const facilities = c.facilities ?? {
      academy: baseLvl,
      medical: baseLvl,
      scouting: baseLvl,
      coaching: baseLvl,
    };
    return {
      ...c,
      primaryColor: spec?.primaryColor ?? c.primaryColor,
      secondaryColor: spec?.secondaryColor ?? c.secondaryColor,
      accentColor: spec?.accentColor ?? c.accentColor,
      crestPattern: spec?.crestPattern ?? c.crestPattern ?? 'sash',
      pressing: c.pressing ?? 'MEDIA',
      attackFocus: c.attackFocus ?? 'EQUILIBRADO',
      facilities,
      roster: c.roster.map(ensurePlayerDetails),
      youthAcademy: (
        c.youthAcademy ??
        generateYouthIntake(c.id, parsed.season, facilities.academy, parsed.seed + idx * 71 + 9)
      ).map(ensurePlayerDetails),
    };
  });

  parsed.resaleClauses = parsed.resaleClauses ?? [];
  parsed.freeAgents = (
    parsed.freeAgents ?? generateFreeAgents(parsed.seed, parsed.season)
  ).map(ensurePlayerDetails);
  parsed.cup = parsed.cup ?? createCupBracket(parsed.clubs, parsed.season, parsed.seed);
  parsed.continentalCup =
    parsed.continentalCup ?? createContinentalBracket(parsed.clubs, [], parsed.season, parsed.seed);
  if (parsed.activeAuction === undefined) {
    parsed.activeAuction = generateFlashAuctionForRound(parsed);
  }
  const userClubLoaded = parsed.clubs.find((c) => c.id === parsed.userClubId);
  parsed.boardObjectives =
    parsed.boardObjectives ??
    (userClubLoaded ? generateBoardObjectives(userClubLoaded, parsed.season) : []);
  parsed.h2hHistory = parsed.h2hHistory ?? {};
  parsed.rejectedOfferCooldowns = parsed.rejectedOfferCooldowns ?? {};
  parsed.managerCareer = parsed.managerCareer ?? [];
  parsed.saveVersion = CURRENT_SAVE_VERSION;

  return parsed;
}
