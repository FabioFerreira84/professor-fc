import type {
  Club,
  Fixture,
  LateGameOrder,
  LiveMatchSession,
  MatchEvent,
  MatchResult,
  MatchStats,
  MatchWeather,
  Player,
  PlayStyle,
  SynergyBonus,
} from './types';
import { createRng } from './rng';
import { evaluateSynergies } from './synergy';
import { generateMatchHeadline } from './headlines';
import { getSetPieceScore, pickBestStarters } from '../data/defaultPack';
import { getClassicName, isClassicMatch } from './rivalries';

export interface SectorStrength {
  gol: number;
  def: number;
  mei: number;
  ata: number;
  avgStamina: number;
  staminaMitigation: number;
  lateGameBonus: number;
  synergies: SynergyBonus[];
  starters: Player[];
}

function getStarters(club: Club): Player[] {
  const byId = new Map(club.roster.map((p) => [p.id, p]));
  const starters = club.starterIds
    .map((id) => byId.get(id))
    .filter((p): p is Player => Boolean(p && p.suspendedRounds === 0 && p.injuredRounds === 0));

  if (starters.length === 11) {
    return starters;
  }
  const fallbackIds = pickBestStarters(club.roster, club.formation);
  return fallbackIds
    .map((id) => byId.get(id))
    .filter((p): p is Player => Boolean(p));
}

function avg(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function computeSectorStrength(club: Club): SectorStrength {
  const starters = getStarters(club);
  const synergies = evaluateSynergies(starters);

  const effectiveRating = (p: Player) => {
    const staminaFactor = 0.82 + (p.stamina / 100) * 0.18;
    const moraleFactor = 0.94 + (p.morale / 100) * 0.12;
    let skill = p.rating;
    if (p.attributes) {
      if (p.position === 'GOL') {
        skill = p.rating * 0.65 + p.attributes.mar * 0.35;
      } else if (p.position === 'DEF') {
        skill = p.rating * 0.55 + p.attributes.mar * 0.3 + p.attributes.fis * 0.15;
      } else if (p.position === 'MEI') {
        skill = p.rating * 0.5 + p.attributes.cri * 0.35 + p.attributes.fis * 0.15;
      } else {
        skill = p.rating * 0.5 + p.attributes.fin * 0.35 + p.attributes.fis * 0.15;
      }
    }
    const hotBonus = (p.hotStreak ?? 0) >= 2 ? 2.2 : 0;
    return (skill + hotBonus) * staminaFactor * moraleFactor;
  };

  const gols = starters.filter((p) => p.position === 'GOL').map(effectiveRating);
  const defs = starters.filter((p) => p.position === 'DEF').map(effectiveRating);
  const meis = starters.filter((p) => p.position === 'MEI').map(effectiveRating);
  const atas = starters.filter((p) => p.position === 'ATA').map(effectiveRating);

  // Anti-exploit: penalidade severa se faltar goleiro, defesa (<3) ou meio-campo (<2; 4-2-4 é válido)
  const golBase = gols.length > 0 ? avg(gols, 50) : 32;
  const defBase = defs.length >= 3 ? avg(defs, 50) : avg(defs, 45) - (3 - defs.length) * 10;
  const meiBase = meis.length >= 2 ? avg(meis, 50) : avg(meis, 42) - (2 - meis.length) * 14;
  const ataBase = atas.length >= 1 ? avg(atas, 50) : 40;

  const synDef = synergies.reduce((sum, s) => sum + s.defBonus, 0);
  const synMei = synergies.reduce((sum, s) => sum + s.meiBonus, 0);
  const synAta = synergies.reduce((sum, s) => sum + s.ataBonus, 0);
  const staminaMitigation = Math.min(
    0.7,
    synergies.reduce((sum, s) => sum + s.staminaMitigation, 0)
  );
  const lateGameBonus = synergies.reduce((sum, s) => sum + s.lateGameBonus, 0);

  // Estilo de jogo
  let styleDef = 0;
  let styleMei = 0;
  let styleAta = 0;
  if (club.playStyle === 'OFENSIVO') {
    styleAta += 3.2;
    styleDef -= 2.4;
  } else if (club.playStyle === 'RETRANCA') {
    styleDef += 3.5;
    styleAta -= 2.8;
  } else if (club.playStyle === 'CONTRA_ATAQUE') {
    styleAta += 1.6;
    styleMei -= 1.8;
    styleDef += 1.0;
  }

  // Pressão / Marcação
  const pressing = club.pressing ?? 'MEDIA';
  if (pressing === 'ALTA') {
    styleMei += 2.6;
    styleAta += 1.4;
    styleDef -= 1.4;
  } else if (pressing === 'BAIXA') {
    styleDef += 1.6;
    styleMei -= 1.4;
  }

  // Foco Ofensivo (interage com Arquétipos!)
  const focus = club.attackFocus ?? 'EQUILIBRADO';
  if (focus === 'PONTAS') {
    const hasWingTrait = starters.some((p) => p.trait === 'VELOCISTA' || p.trait === 'PIVO');
    styleAta += hasWingTrait ? 2.4 : 0.6;
    styleMei -= 0.8;
  } else if (focus === 'CENTRO') {
    const hasMaestro = starters.some((p) => p.trait === 'MAESTRO');
    styleMei += hasMaestro ? 2.6 : 0.8;
    styleAta += hasMaestro ? 0.8 : -0.4;
  }

  // Treino da Semana (tradeoff real: Bolas Paradas e Tático dão bônus em campo, mas desgastam físico; Regenerativo poupa)
  const training = club.weeklyTraining ?? 'EQUILIBRADO';
  let extraStaminaMitigation = 0;
  if (training === 'TATICO') {
    styleDef += 2.2;
    styleMei += 2.2;
  } else if (training === 'BOLAS_PARADAS') {
    styleAta += 1.6;
  } else if (training === 'REGENERATIVO') {
    extraStaminaMitigation += 0.15;
  }

  // Liderança do Capitão em campo
  const captain = starters.find((p) => p.id === club.captainId);
  if (
    captain &&
    (captain.age >= 28 ||
      captain.trait === 'XERIFE' ||
      captain.trait === 'MAESTRO' ||
      captain.trait === 'PAREDAO' ||
      captain.trait === 'DECISIVO')
  ) {
    styleDef += 1.0;
    styleMei += 1.0;
  }

  return {
    gol: golBase,
    def: defBase + synDef + styleDef,
    mei: meiBase + synMei + styleMei,
    ata: ataBase + synAta + styleAta,
    avgStamina: avg(
      starters.map((p) => p.stamina),
      80
    ),
    staminaMitigation: Math.min(0.8, staminaMitigation + extraStaminaMitigation),
    lateGameBonus,
    synergies,
    starters,
  };
}

export function getStyleMatchupBonus(
  own: PlayStyle,
  opponent: PlayStyle
): { bonus: number; reason?: string } {
  if (own === 'CONTRA_ATAQUE' && opponent === 'OFENSIVO') {
    return { bonus: 3.0, reason: 'encaixou contra-ataques nas costas da marcação alta' };
  }
  if (own === 'RETRANCA' && opponent === 'CONTRA_ATAQUE') {
    return { bonus: 2.5, reason: 'fechou os espaços e anulou a velocidade adversária' };
  }
  if (own === 'OFENSIVO' && opponent === 'RETRANCA') {
    return { bonus: 1.5, reason: 'empurrou o adversário para trás com volume ofensivo' };
  }
  return { bonus: 0 };
}

function pickWeightedPlayer(
  players: Player[],
  weightFn: (p: Player) => number,
  rng: ReturnType<typeof createRng>
): Player {
  const weights = players.map((p) => Math.max(0.1, weightFn(p)));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng.next() * total;
  for (let i = 0; i < players.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return players[i];
  }
  return players[players.length - 1];
}

function buildDiagnostics(
  homeClub: Club,
  awayClub: Club,
  home: SectorStrength,
  away: SectorStrength,
  homePossession: number,
  awayPossession: number,
  homeGoals: number,
  awayGoals: number,
  stats: MatchStats,
  events: MatchEvent[],
  lateOrder?: LateGameOrder,
  userClubId?: string
): string[] {
  const diagnostics: string[] = [];
  const homeMatchup = getStyleMatchupBonus(homeClub.playStyle, awayClub.playStyle);
  const awayMatchup = getStyleMatchupBonus(awayClub.playStyle, homeClub.playStyle);

  if (homePossession >= 56) {
    diagnostics.push(
      `${homeClub.shortName} dominou o meio-campo com ${homePossession}% de posse (${stats.homeShots} finalizações).`
    );
  } else if (awayPossession >= 56) {
    diagnostics.push(
      `${awayClub.shortName} controlou o meio-campo fora de casa (${awayPossession}% posse, ${stats.awayShots} finalizações).`
    );
  } else {
    diagnostics.push(
      `Duelo equilibrado no meio (${homePossession}% x ${awayPossession}%) — chutes: ${stats.homeShots} x ${stats.awayShots}.`
    );
  }

  if (homeMatchup.reason) {
    diagnostics.push(`Vantagem tática: ${homeClub.shortName} ${homeMatchup.reason}.`);
  } else if (awayMatchup.reason) {
    diagnostics.push(`Vantagem tática: ${awayClub.shortName} ${awayMatchup.reason}.`);
  } else if (home.synergies.length > away.synergies.length) {
    diagnostics.push(
      `Química pesou: ${homeClub.shortName} ativou ${home.synergies.map((s) => s.name).slice(0, 2).join(' + ')}.`
    );
  } else if (away.synergies.length > home.synergies.length) {
    diagnostics.push(
      `Química pesou: ${awayClub.shortName} ativou ${away.synergies.map((s) => s.name).slice(0, 2).join(' + ')}.`
    );
  } else {
    diagnostics.push(
      `Equilíbrio tático entre ${homeClub.playStyle.toLowerCase()} e ${awayClub.playStyle.toLowerCase()}.`
    );
  }

  const redEvent = events.find((e) => e.type === 'RED');
  const sortedGoals = events
    .filter((e) => e.type === 'GOAL')
    .sort((a, b) => a.minute - b.minute);
  let rHome = 0;
  let rAway = 0;
  let decisiveLateGoal: MatchEvent | undefined;
  let lastLateGoal: MatchEvent | undefined;
  for (const g of sortedGoals) {
    const wasTied = rHome === rAway;
    if (g.clubId === homeClub.id) rHome++;
    else if (g.clubId === awayClub.id) rAway++;
    const isNowTied = rHome === rAway;
    if (g.minute >= 76) {
      lastLateGoal = g;
      if (wasTied || isNowTied) {
        decisiveLateGoal = g;
      }
    }
  }

  if (lateOrder && lateOrder !== 'NORMAL' && userClubId) {
    const label = lateOrder === 'ABAFA' ? 'Abafa Total' : 'Fechar a Casinha';
    const userTag = homeClub.id === userClubId ? homeClub.shortName : awayClub.shortName;
    diagnostics.push(`Ordem aos 75' (${label}) moldou a reta final do ${userTag}.`);
  } else if (redEvent) {
    const redTag = redEvent.clubId === homeClub.id ? homeClub.shortName : awayClub.shortName;
    diagnostics.push(`Expulsão de ${redEvent.playerName} (${redTag}) aos ${redEvent.minute}' mexeu com o confronto.`);
  } else if (decisiveLateGoal) {
    const scorerTag = decisiveLateGoal.clubId === homeClub.id ? homeClub.shortName : awayClub.shortName;
    diagnostics.push(`Decisão no fim: gol de ${decisiveLateGoal.playerName} (${scorerTag}) aos ${decisiveLateGoal.minute}' mexeu no resultado.`);
  } else if (lastLateGoal) {
    const scorerTag = lastLateGoal.clubId === homeClub.id ? homeClub.shortName : awayClub.shortName;
    const winnerId = homeGoals > awayGoals ? homeClub.id : awayGoals > homeGoals ? awayClub.id : null;
    if (winnerId && lastLateGoal.clubId !== winnerId) {
      diagnostics.push(`${scorerTag} ainda descontou com ${lastLateGoal.playerName} aos ${lastLateGoal.minute}', sem mudar o vencedor.`);
    } else {
      diagnostics.push(`${scorerTag} matou o jogo na reta final com ${lastLateGoal.playerName} aos ${lastLateGoal.minute}'.`);
    }
  } else if (home.avgStamina + 8 < away.avgStamina) {
    diagnostics.push(`${homeClub.shortName} sentiu o desgaste físico no 2º tempo.`);
  } else if (away.avgStamina + 8 < home.avgStamina) {
    diagnostics.push(`${awayClub.shortName} caiu de rendimento físico na etapa final.`);
  } else {
    diagnostics.push(
      homeGoals === awayGoals
        ? `Defesas e goleiros levaram a melhor na maior parte das investidas.`
        : `${homeGoals > awayGoals ? homeClub.shortName : awayClub.shortName} teve mais pontaria (${stats.homeShotsOnTarget} x ${stats.awayShotsOnTarget} no gol).`
    );
  }

  return diagnostics.slice(0, 3);
}

interface SegmentParams {
  startBlock: number;
  endBlock: number;
  homeClub: Club;
  awayClub: Club;
  seed: number;
  homeGoals: number;
  awayGoals: number;
  stats: MatchStats;
  events: MatchEvent[];
  sentOffIds: Set<string>;
  homeRedPenalty: number;
  awayRedPenalty: number;
  userClubId?: string;
  lateOrder?: LateGameOrder;
}

function simulateBlocks(params: SegmentParams) {
  const {
    startBlock,
    endBlock,
    homeClub,
    awayClub,
    seed,
    stats,
    events,
    sentOffIds,
    userClubId,
    lateOrder,
  } = params;

  const rng = createRng(seed + startBlock * 97);
  const dayRng = createRng(seed + 4099); // Fator de dia do jogo (constante na partida inteira)
  const home = computeSectorStrength(homeClub);
  const away = computeSectorStrength(awayClub);

  // Imprevisibilidade realista do futebol:
  // 1) Dia de vestiário (-3.5 a +3.5 por time)
  // 2) Noite inspirada do goleiro (~9% de chance -> +7.5 de muralha defensiva, causa clássica de zebra)
  const homeMatchdayForm = (dayRng.next() - 0.5) * 7.0;
  const awayMatchdayForm = (dayRng.next() - 0.5) * 7.0;
  const homeKeeperHeroic = dayRng.chance(0.09);
  const awayKeeperHeroic = dayRng.chance(0.09);
  const homeKeeperBonus = homeKeeperHeroic ? 7.5 : 0;
  const awayKeeperBonus = awayKeeperHeroic ? 7.5 : 0;

  // Ingresso Popular lota o estádio (+1.4 de força extra no mando); Caro pode esfriar a arquibancada
  // Estádio ampliado reforça o mando de campo (+0.45 por nível acima do Nv 1, até +1.8 no Nv 5)
  const ticketBoost =
    homeClub.ticketPricing === 'POPULAR' ? 1.4 : homeClub.ticketPricing === 'CARO' ? -0.6 : 0;
  const stadiumLv = homeClub.facilities?.stadium ?? 1;
  const stadiumBoost = (stadiumLv - 1) * 0.45;
  const homeAdvantage = 2.6 + ticketBoost + stadiumBoost;
  const homeMatchup = getStyleMatchupBonus(homeClub.playStyle, awayClub.playStyle);
  const awayMatchup = getStyleMatchupBonus(awayClub.playStyle, homeClub.playStyle);

  let homeGoals = params.homeGoals;
  let awayGoals = params.awayGoals;
  let homeRedPenalty = params.homeRedPenalty;
  let awayRedPenalty = params.awayRedPenalty;

  const homeMeiTotal = home.mei + homeAdvantage * 0.5 + homeMatchdayForm * 0.4;
  const awayMeiTotal = away.mei + awayMatchdayForm * 0.4;
  const homePossession = Math.max(
    32,
    Math.min(68, Math.round(50 + (homeMeiTotal - awayMeiTotal) * 0.72 + rng.int(-3, 3)))
  );
  const awayPossession = 100 - homePossession;

  for (let block = startBlock; block <= endBlock; block++) {
    const minuteStart = block * 5 + 1;
    const minuteEnd = Math.min(90, minuteStart + 4);
    const isLateGame = minuteStart >= 71;

    const homePressingDrain = homeClub.pressing === 'ALTA' ? 2.4 : 0;
    const awayPressingDrain = awayClub.pressing === 'ALTA' ? 2.4 : 0;

    const homeFatigueDrop = isLateGame
      ? ((100 - home.avgStamina) * 0.08 + 2.5 + homePressingDrain) * (1 - home.staminaMitigation)
      : 0;
    const awayFatigueDrop = isLateGame
      ? ((100 - away.avgStamina) * 0.08 + 2.5 + awayPressingDrain) * (1 - away.staminaMitigation)
      : 0;

    // Ordem tática aos 75' (blocos 15..17)
    let homeOrderAta = 0;
    let homeOrderDef = 0;
    let awayOrderAta = 0;
    let awayOrderDef = 0;

    if (block >= 15 && lateOrder && userClubId) {
      const isUserHome = homeClub.id === userClubId;
      if (lateOrder === 'ABAFA') {
        if (isUserHome) {
          homeOrderAta += 5.5;
          homeOrderDef -= 3.8;
        } else {
          awayOrderAta += 5.5;
          awayOrderDef -= 3.8;
        }
      } else if (lateOrder === 'FECHAR') {
        if (isUserHome) {
          homeOrderDef += 5.5;
          homeOrderAta -= 3.8;
        } else {
          awayOrderDef += 5.5;
          awayOrderAta -= 3.8;
        }
      }
    }

    // Jogador lesionado que continuou em campo sem substituição joga no sacrifício (-25% rendimento)
    const injuredIds = new Set(events.filter((e) => e.type === 'INJURY').map((e) => e.playerId));
    const homeInjuredOnPitch = home.starters.filter((p) => injuredIds.has(p.id)).length;
    const awayInjuredOnPitch = away.starters.filter((p) => injuredIds.has(p.id)).length;
    const homeInjuryPenalty = homeInjuredOnPitch * 2.2;
    const awayInjuryPenalty = awayInjuredOnPitch * 2.2;

    // Comissão Técnica Nv 4-5 reduz queda física no 2º tempo em 25%
    const effHomeFatigue =
      (homeClub.facilities?.coaching ?? 1) >= 4 ? homeFatigueDrop * 0.75 : homeFatigueDrop;
    const effAwayFatigue =
      (awayClub.facilities?.coaching ?? 1) >= 4 ? awayFatigueDrop * 0.75 : awayFatigueDrop;

    const homeAttackPower =
      home.ata * 0.65 +
      home.mei * 0.35 +
      homeAdvantage +
      homeMatchup.bonus +
      homeMatchdayForm +
      homeOrderAta +
      (isLateGame ? home.lateGameBonus : 0) -
      effHomeFatigue -
      homeRedPenalty -
      homeInjuryPenalty;

    const awayDefensePower =
      away.def * 0.68 +
      away.gol * 0.32 +
      awayKeeperBonus +
      awayMatchdayForm * 0.5 +
      awayOrderDef -
      effAwayFatigue -
      awayRedPenalty -
      awayInjuryPenalty;

    const awayAttackPower =
      away.ata * 0.65 +
      away.mei * 0.35 +
      awayMatchup.bonus +
      awayMatchdayForm +
      awayOrderAta +
      (isLateGame ? away.lateGameBonus : 0) -
      effAwayFatigue -
      awayRedPenalty -
      awayInjuryPenalty;

    const homeDefensePower =
      home.def * 0.68 +
      home.gol * 0.32 +
      homeAdvantage * 0.4 +
      homeKeeperBonus +
      homeMatchdayForm * 0.5 +
      homeOrderDef -
      effHomeFatigue -
      homeRedPenalty -
      homeInjuryPenalty;

    // Curva com saturação suave (tanh): melhor time vence a maioria, mas zebras acontecem ~10-20% mesmo contra super-elencos
    const homeDelta = Math.tanh((homeAttackPower - awayDefensePower) / 22) * 15.5;
    const awayDelta = Math.tanh((awayAttackPower - homeDefensePower) / 22) * 15.5;
    const homeGoalProb = Math.max(0.030, Math.min(0.19, 0.068 + homeDelta * 0.0027));
    const awayGoalProb = Math.max(0.027, Math.min(0.18, 0.061 + awayDelta * 0.0027));

    // Finalizações realistas (~9-15 por time/jogo)
    if (rng.chance(Math.min(0.9, homeGoalProb * 7.8))) {
      stats.homeShots++;
      if (rng.chance(0.42)) stats.homeShotsOnTarget++;
    }
    if (rng.chance(Math.min(0.9, awayGoalProb * 7.8))) {
      stats.awayShots++;
      if (rng.chance(0.42)) stats.awayShotsOnTarget++;
    }

    if (rng.chance(homeGoalProb)) {
      const eligible = home.starters.filter((p) => !sentOffIds.has(p.id) && p.position !== 'GOL');
      if (eligible.length > 0) {
        const taker =
          eligible.find((p) => p.id === homeClub.setPieceTakerId) ??
          [...eligible].sort((a, b) => getSetPieceScore(b) - getSetPieceScore(a))[0];
        const takerSkill = getSetPieceScore(taker);
        const setPieceRate =
          (homeClub.weeklyTraining === 'BOLAS_PARADAS' ? 0.34 : 0.16) +
          Math.max(0, (takerSkill - 75) * 0.004);

        let scorer: Player;
        let assister: Player | undefined;
        let detail: string;

        if (rng.chance(setPieceRate)) {
          const spRoll = rng.next();
          if (spRoll < 0.36) {
            scorer = taker;
            detail = `Gol de FALTA de ${scorer.name}!`;
          } else if (spRoll < 0.66) {
            scorer = taker;
            detail = `Gol de PÊNALTI de ${scorer.name}!`;
          } else {
            const headers = eligible.filter((p) => p.id !== taker.id);
            scorer =
              headers.length > 0
                ? pickWeightedPlayer(
                    headers,
                    (p) =>
                      (p.position === 'DEF' || p.position === 'ATA' ? 3.5 : 1.0) *
                      (p.trait === 'PIVO' || p.trait === 'XERIFE' ? 1.8 : 1),
                    rng
                  )
                : taker;
            assister = scorer.id !== taker.id ? taker : undefined;
            detail = assister
              ? `Gol de ESCANTEIO de ${scorer.name} (cobrança de ${assister.name})`
              : `Gol de bola parada de ${scorer.name}`;
          }
        } else {
          scorer = pickWeightedPlayer(
            eligible,
            (p) => (p.position === 'ATA' ? 5 : p.position === 'MEI' ? 2.2 : 0.6) * (p.rating / 70),
            rng
          );
          const assistPool = eligible.filter((p) => p.id !== scorer.id);
          assister =
            assistPool.length > 0 && rng.chance(0.75)
              ? pickWeightedPlayer(
                  assistPool,
                  (p) =>
                    (p.position === 'MEI' ? 4 : p.position === 'ATA' ? 2.5 : 1.0) *
                    (p.trait === 'MAESTRO' ? 1.5 : 1),
                  rng
                )
              : undefined;
          detail = assister
            ? `Gol de ${scorer.name} (assist. ${assister.name})`
            : `Gol de ${scorer.name}`;
        }

        const isLeiDoEx = Boolean(scorer.formerClubIds?.includes(awayClub.id));
        const finalDetail = isLeiDoEx ? `LEI DO EX! ${detail}` : detail;

        homeGoals++;
        stats.homeShots++;
        stats.homeShotsOnTarget++;
        events.push({
          minute: rng.int(minuteStart, minuteEnd),
          type: 'GOAL',
          clubId: homeClub.id,
          playerId: scorer.id,
          playerName: scorer.name,
          assistPlayerName: assister?.name,
          detail: finalDetail,
        });
      }
    }

    if (rng.chance(awayGoalProb)) {
      const eligible = away.starters.filter((p) => !sentOffIds.has(p.id) && p.position !== 'GOL');
      if (eligible.length > 0) {
        const taker =
          eligible.find((p) => p.id === awayClub.setPieceTakerId) ??
          [...eligible].sort((a, b) => getSetPieceScore(b) - getSetPieceScore(a))[0];
        const takerSkill = getSetPieceScore(taker);
        const setPieceRate =
          (awayClub.weeklyTraining === 'BOLAS_PARADAS' ? 0.34 : 0.16) +
          Math.max(0, (takerSkill - 75) * 0.004);

        let scorer: Player;
        let assister: Player | undefined;
        let detail: string;

        if (rng.chance(setPieceRate)) {
          const spRoll = rng.next();
          if (spRoll < 0.36) {
            scorer = taker;
            detail = `Gol de FALTA de ${scorer.name}!`;
          } else if (spRoll < 0.66) {
            scorer = taker;
            detail = `Gol de PÊNALTI de ${scorer.name}!`;
          } else {
            const headers = eligible.filter((p) => p.id !== taker.id);
            scorer =
              headers.length > 0
                ? pickWeightedPlayer(
                    headers,
                    (p) =>
                      (p.position === 'DEF' || p.position === 'ATA' ? 3.5 : 1.0) *
                      (p.trait === 'PIVO' || p.trait === 'XERIFE' ? 1.8 : 1),
                    rng
                  )
                : taker;
            assister = scorer.id !== taker.id ? taker : undefined;
            detail = assister
              ? `Gol de ESCANTEIO de ${scorer.name} (cobrança de ${assister.name})`
              : `Gol de bola parada de ${scorer.name}`;
          }
        } else {
          scorer = pickWeightedPlayer(
            eligible,
            (p) => (p.position === 'ATA' ? 5 : p.position === 'MEI' ? 2.2 : 0.6) * (p.rating / 70),
            rng
          );
          const assistPool = eligible.filter((p) => p.id !== scorer.id);
          assister =
            assistPool.length > 0 && rng.chance(0.75)
              ? pickWeightedPlayer(
                  assistPool,
                  (p) =>
                    (p.position === 'MEI' ? 4 : p.position === 'ATA' ? 2.5 : 1.0) *
                    (p.trait === 'MAESTRO' ? 1.5 : 1),
                  rng
                )
              : undefined;
          detail = assister
            ? `Gol de ${scorer.name} (assist. ${assister.name})`
            : `Gol de ${scorer.name}`;
        }

        const isLeiDoEx = Boolean(scorer.formerClubIds?.includes(homeClub.id));
        const finalDetail = isLeiDoEx ? `LEI DO EX! ${detail}` : detail;

        awayGoals++;
        stats.awayShots++;
        stats.awayShotsOnTarget++;
        events.push({
          minute: rng.int(minuteStart, minuteEnd),
          type: 'GOAL',
          clubId: awayClub.id,
          playerId: scorer.id,
          playerName: scorer.name,
          assistPlayerName: assister?.name,
          detail: finalDetail,
        });
      }
    }

    if (rng.chance(0.06)) {
      const isHomeCard = rng.chance(0.48);
      const pool = (isHomeCard ? home.starters : away.starters).filter((p) => !sentOffIds.has(p.id));
      if (pool.length > 0) {
        const booked = pickWeightedPlayer(
          pool,
          (p) => (p.position === 'DEF' ? 3 : p.position === 'MEI' ? 2.2 : 1),
          rng
        );
        const isRed = rng.chance(0.06);
        if (isRed) {
          sentOffIds.add(booked.id);
          if (isHomeCard) homeRedPenalty += 7.5;
          else awayRedPenalty += 7.5;
        }
        events.push({
          minute: rng.int(minuteStart, minuteEnd),
          type: isRed ? 'RED' : 'YELLOW',
          clubId: isHomeCard ? homeClub.id : awayClub.id,
          playerId: booked.id,
          playerName: booked.name,
          detail: isRed ? `Expulsão direta de ${booked.name}` : `Cartão amarelo para ${booked.name}`,
        });
      }
    }

    // Lesões reais em campo (escalam com Fadiga, Pressão Alta, Ferro/Vidro e são mitigadas em -14%/nv pelo DM)
    const isHomeInj = rng.chance(0.5);
    const targetClub = isHomeInj ? homeClub : awayClub;
    const medLevel = targetClub.facilities?.medical ?? 1;
    const medProtection = Math.max(0.4, 1 - (medLevel - 1) * 0.14); // até -56% no Nv 5 (alinhado à UI)
    const pool = (isHomeInj ? home.starters : away.starters).filter(
      (p) => !sentOffIds.has(p.id) && p.position !== 'GOL'
    );
    if (pool.length > 0) {
      const avgStam = pool.reduce((s, p) => s + p.stamina, 0) / pool.length;
      const fatigueRiskMult =
        avgStam < 62 ? 2.15 : avgStam < 74 ? 1.45 : avgStam < 85 ? 1.0 : 0.72;
      const pressingRiskMult =
        targetClub.pressing === 'ALTA' ? 1.45 : targetClub.pressing === 'BAIXA' ? 0.8 : 1.0;
      const injuryChance = 0.011 * fatigueRiskMult * pressingRiskMult * medProtection;

      if (rng.chance(injuryChance)) {
        const victim = pickWeightedPlayer(
          pool,
          (p) => {
            const proneWeight =
              p.injuryProne === 'VIDRO' ? 2.8 : p.injuryProne === 'FERRO' ? 0.2 : 1.0;
            const fatigueWeight = p.stamina < 65 ? 2.6 : p.stamina < 76 ? 1.5 : 0.75;
            return proneWeight * fatigueWeight;
          },
          rng
        );
        const alreadyInjured = events.some((e) => e.type === 'INJURY' && e.playerId === victim.id);
        if (!alreadyInjured) {
          // Gravidade: Leve (1-2r), Muscular (3-4r), Grave (6-8r — rara e fortemente reduzida por DM Nv 4-5)
          const graveBase =
            (victim.stamina < 65 ? 0.18 : 0.08) *
            (victim.injuryProne === 'VIDRO' ? 1.5 : victim.injuryProne === 'FERRO' ? 0.3 : 1.0) *
            (medLevel >= 4 ? 0.3 : medLevel >= 2 ? 0.65 : 1.0);
          const muscularBase = 0.45 * (medLevel >= 4 ? 0.75 : 1.0);
          const sevRoll = rng.next();
          const severity: 'LEVE' | 'MUSCULAR' | 'GRAVE' =
            sevRoll < graveBase
              ? 'GRAVE'
              : sevRoll < graveBase + muscularBase
              ? 'MUSCULAR'
              : 'LEVE';

          const sevLabel =
            severity === 'GRAVE'
              ? 'Lesão grave'
              : severity === 'MUSCULAR'
              ? 'Lesão muscular'
              : 'Pancada / lesão leve';

          events.push({
            minute: rng.int(minuteStart, minuteEnd),
            type: 'INJURY',
            clubId: targetClub.id,
            playerId: victim.id,
            playerName: victim.name,
            injurySeverity: severity,
            detail: `${sevLabel} de ${victim.name} (encaminhado ao DM)`,
          });
        }
      }
    }
  }

  events.sort((a, b) => a.minute - b.minute);

  return {
    home,
    away,
    homeGoals,
    awayGoals,
    homePossession,
    awayPossession,
    homeRedPenalty,
    awayRedPenalty,
  };
}

function computeMatchRatingsAndMvp(
  homeClub: Club,
  awayClub: Club,
  homeGoals: number,
  awayGoals: number,
  events: MatchEvent[],
  seed: number
): {
  playerRatings: Record<string, number>;
  mvp: MatchResult['mvp'];
} {
  const rng = createRng(seed + 5151);
  const playerRatings: Record<string, number> = {};

  const goalsByPlayer = new Map<string, number>();
  const assistsByName = new Map<string, number>();
  const yellowsByPlayer = new Map<string, number>();
  const redsByPlayer = new Set<string>();

  for (const ev of events) {
    if (ev.type === 'GOAL') {
      goalsByPlayer.set(ev.playerId, (goalsByPlayer.get(ev.playerId) ?? 0) + 1);
      if (ev.assistPlayerName) {
        assistsByName.set(ev.assistPlayerName, (assistsByName.get(ev.assistPlayerName) ?? 0) + 1);
      }
    } else if (ev.type === 'YELLOW') {
      yellowsByPlayer.set(ev.playerId, (yellowsByPlayer.get(ev.playerId) ?? 0) + 1);
    } else if (ev.type === 'RED') {
      redsByPlayer.add(ev.playerId);
    }
  }

  let best:
    | {
        player: Player;
        club: Club;
        score: number;
        goals: number;
        assists: number;
        cleanSheet: boolean;
      }
    | undefined;

  const evalSide = (club: Club, goalsFor: number, goalsAgainst: number) => {
    const starters = getStarters(club);
    const won = goalsFor > goalsAgainst;
    const lost = goalsFor < goalsAgainst;
    const cleanSheet = goalsAgainst === 0;

    for (const p of starters) {
      const g = goalsByPlayer.get(p.id) ?? 0;
      const a = assistsByName.get(p.name) ?? 0;
      const y = yellowsByPlayer.get(p.id) ?? 0;
      const red = redsByPlayer.has(p.id);

      let score = 6.2 + (p.rating - 72) * 0.018 + (rng.next() - 0.5) * 0.55;
      if (won) score += 0.45;
      else if (lost) score -= 0.35;

      score += g * 1.15;
      score += a * 0.65;
      if (cleanSheet && (p.position === 'GOL' || p.position === 'DEF')) {
        score += p.position === 'GOL' ? 0.9 : 0.55;
      }
      if (goalsAgainst >= 3 && (p.position === 'GOL' || p.position === 'DEF')) {
        score -= 0.65;
      }
      score -= y * 0.25;
      if (red) score -= 1.6;

      const clamped = Math.round(Math.max(4.5, Math.min(10.0, score)) * 10) / 10;
      playerRatings[p.id] = clamped;

      if (!best || clamped > best.score || (clamped === best.score && g > best.goals)) {
        best = { player: p, club, score: clamped, goals: g, assists: a, cleanSheet };
      }
    }
  };

  evalSide(homeClub, homeGoals, awayGoals);
  evalSide(awayClub, awayGoals, homeGoals);

  let mvp: MatchResult['mvp'];
  if (best) {
    const parts: string[] = [];
    if (best.goals > 0) parts.push(`${best.goals} ${best.goals === 1 ? 'gol' : 'gols'}`);
    if (best.assists > 0) parts.push(`${best.assists} assist.`);
    if (parts.length === 0) {
      if (best.cleanSheet && (best.player.position === 'GOL' || best.player.position === 'DEF')) {
        parts.push('Muralha sem sofrer gols');
      } else {
        parts.push('Dominou o jogo');
      }
    }
    mvp = {
      playerId: best.player.id,
      playerName: best.player.name,
      clubId: best.club.id,
      clubShortName: best.club.shortName,
      rating: best.score,
      summary: parts.join(' · '),
    };
  }

  return { playerRatings, mvp };
}

function rollMatchWeather(homeClub: Club, awayClub: Club, seed: number): MatchWeather {
  const rng = createRng(seed + 4242);
  const stadiumLv = homeClub.facilities?.stadium ?? 1;
  if (isClassicMatch(homeClub.id, awayClub.id) || (stadiumLv >= 4 && rng.chance(0.28))) {
    return 'CALDEIRAO';
  }
  if (rng.chance(0.18)) {
    return 'CHUVA';
  }
  return 'SOL';
}

function appendSimulatedSubstitutions(
  club: Club,
  events: MatchEvent[],
  sentOffIds: Set<string>,
  seed: number,
  minMinute: number,
  maxMinute: number,
  maxNewSubs: number,
  maxTotalClubSubs = 3,
  labelPrefix = ''
) {
  const existingClubSubs = events.filter((e) => e.type === 'SUB' && e.clubId === club.id);
  const remaining = Math.min(maxNewSubs, Math.max(0, maxTotalClubSubs - existingClubSubs.length));
  if (remaining <= 0) return;

  const rng = createRng(seed);
  const starterSet = new Set(club.starterIds);
  const yellowIds = new Set(
    events.filter((e) => e.type === 'YELLOW' && e.clubId === club.id).map((e) => e.playerId)
  );
  const alreadySubbedInIds = new Set(existingClubSubs.map((e) => e.playerId));
  const alreadySubbedOutNames = new Set(
    existingClubSubs
      .map((e) => {
        const m = e.detail.match(/sai ([^()]+?)(?:\s*\(|$)/i);
        return m ? m[1].trim() : '';
      })
      .filter(Boolean)
  );

  const candidatesOut = club.roster
    .filter(
      (p) =>
        starterSet.has(p.id) &&
        !sentOffIds.has(p.id) &&
        !alreadySubbedOutNames.has(p.name) &&
        p.position !== 'GOL'
    )
    .map((p) => ({
      player: p,
      score:
        (yellowIds.has(p.id) ? 35 : 0) +
        Math.max(0, 95 - p.stamina) +
        rng.next() * 14,
      reason: yellowIds.has(p.id) ? 'amarelado' : p.stamina < 76 ? 'cansado' : '',
    }))
    .sort((a, b) => b.score - a.score);

  const usedBenchIds = new Set(alreadySubbedInIds);
  let made = 0;

  for (const cand of candidatesOut) {
    if (made >= remaining) break;
    const bench = club.roster
      .filter(
        (b) =>
          !starterSet.has(b.id) &&
          !usedBenchIds.has(b.id) &&
          b.suspendedRounds === 0 &&
          b.injuredRounds === 0 &&
          b.position === cand.player.position
      )
      .sort((a, b) => b.rating + b.stamina * 0.25 - (a.rating + a.stamina * 0.25));

    if (bench.length === 0) continue;
    const subIn = bench[0];
    usedBenchIds.add(subIn.id);
    const span = Math.max(1, maxMinute - minMinute);
    const minute = Math.min(
      maxMinute,
      minMinute + Math.floor(((made + rng.next() * 0.8) / Math.max(1, remaining)) * span)
    );
    const reasonSuffix = labelPrefix && cand.reason ? ` (${cand.reason})` : '';
    events.push({
      minute,
      type: 'SUB',
      clubId: club.id,
      playerId: subIn.id,
      playerName: subIn.name,
      detail: `${labelPrefix}Entra ${subIn.name}, sai ${cand.player.name}${reasonSuffix}`,
    });
    made++;
  }
}

export function simulateMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  seed: number,
  userClubId?: string
): MatchResult {
  const stats: MatchStats = {
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
  };
  const events: MatchEvent[] = [];
  const sentOffIds = new Set<string>();

  const res = simulateBlocks({
    startBlock: 0,
    endBlock: 17,
    homeClub,
    awayClub,
    seed,
    homeGoals: 0,
    awayGoals: 0,
    stats,
    events,
    sentOffIds,
    homeRedPenalty: 0,
    awayRedPenalty: 0,
  });

  // Substituições de 2º tempo registradas na súmula (IA sempre; usuário quando Auxiliar Auto-Subs estiver ativo)
  if (homeClub.id !== userClubId) {
    appendSimulatedSubstitutions(homeClub, events, sentOffIds, seed + 4101, 59, 84, 2, 3);
  } else if (homeClub.autoSubs) {
    appendSimulatedSubstitutions(homeClub, events, sentOffIds, seed + 4101, 60, 82, 3, 3, '[Auxiliar] ');
  }
  if (awayClub.id !== userClubId) {
    appendSimulatedSubstitutions(awayClub, events, sentOffIds, seed + 4207, 59, 84, 2, 3);
  } else if (awayClub.autoSubs) {
    appendSimulatedSubstitutions(awayClub, events, sentOffIds, seed + 4207, 60, 82, 3, 3, '[Auxiliar] ');
  }
  events.sort((a, b) => a.minute - b.minute);

  const { playerRatings, mvp } = computeMatchRatingsAndMvp(
    homeClub,
    awayClub,
    res.homeGoals,
    res.awayGoals,
    events,
    seed
  );
  const classicName = getClassicName(homeClub.id, awayClub.id);
  const leiDoExTriggered = events.some((e) => e.type === 'GOAL' && e.detail.startsWith('LEI DO EX!'));
  const diagnostics = buildDiagnostics(
    homeClub,
    awayClub,
    res.home,
    res.away,
    res.homePossession,
    res.awayPossession,
    res.homeGoals,
    res.awayGoals,
    stats,
    events
  );
  if (leiDoExTriggered) {
    diagnostics.unshift('Lei do Ex não falhou! Ex-jogador deixou a sua marca contra o antigo clube.');
  } else if (classicName) {
    diagnostics.unshift(`${classicName}: clima de decisão e arquibancada lotada!`);
  }

  const weather = rollMatchWeather(homeClub, awayClub, seed);
  if (weather === 'CHUVA') {
    diagnostics.push('Chuva pesada deixou o gramado rápido e favoreceu bolas paradas e jogo físico.');
  } else if (weather === 'CALDEIRAO') {
    diagnostics.push(`Caldeirão lotado! A torcida do ${homeClub.shortName} empurrou o time os 90 minutos.`);
  }

  return {
    fixtureId: fixture.id,
    round: fixture.round,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals: res.homeGoals,
    awayGoals: res.awayGoals,
    homePossession: res.homePossession,
    awayPossession: res.awayPossession,
    stats,
    events,
    diagnostics,
    headline: generateMatchHeadline({
      homeClub,
      awayClub,
      homeGoals: res.homeGoals,
      awayGoals: res.awayGoals,
      events,
      seed,
    }),
    homeSynergies: res.home.synergies,
    awaySynergies: res.away.synergies,
    playerRatings,
    mvp,
    isClassic: isClassicMatch(homeClub.id, awayClub.id),
    leiDoExTriggered,
    weather,
  };
}

const PLAY_STYLE_LABELS: Record<PlayStyle, string> = {
  EQUILIBRADO: 'Equilibrado',
  OFENSIVO: 'Ofensivo',
  CONTRA_ATAQUE: 'Contra-Ataque',
  RETRANCA: 'Retranca',
};

const COUNTER_STYLE_BY_OPP: Partial<Record<PlayStyle, PlayStyle>> = {
  OFENSIVO: 'CONTRA_ATAQUE',
  CONTRA_ATAQUE: 'RETRANCA',
  RETRANCA: 'OFENSIVO',
};

function findBenchReplacement(
  userClub: Club,
  starter: Player,
  excludedIds: Set<string>
): Player | null {
  const starterSet = new Set(userClub.starterIds);
  const candidates = userClub.roster
    .filter(
      (p) =>
        p.position === starter.position &&
        !starterSet.has(p.id) &&
        !excludedIds.has(p.id) &&
        p.injuredRounds === 0 &&
        p.suspendedRounds === 0
    )
    .sort((a, b) => b.stamina * 0.5 + b.rating - (a.stamina * 0.5 + a.rating));
  return candidates[0] ?? null;
}

export function buildHalftimeTips(params: {
  userClub: Club;
  oppClub: Club;
  userPoss: number;
  userGoals: number;
  oppGoals: number;
  events: MatchEvent[];
  sentOffIds: Set<string>;
}): string[] {
  const { userClub, oppClub, userPoss, userGoals, oppGoals, events, sentOffIds } = params;
  const tips: string[] = [];
  const pressing = userClub.pressing ?? 'MEDIA';
  const focus = userClub.attackFocus ?? 'EQUILIBRADO';
  const starterSet = new Set(userClub.starterIds);
  const activeStarters = userClub.roster.filter(
    (p) => starterSet.has(p.id) && !sentOffIds.has(p.id)
  );
  const flaggedPlayerIds = new Set<string>(sentOffIds);

  // 1. Alertas críticos (DM / lesão no 1º tempo)
  const userInjuredFirstHalf = events.filter(
    (e) => e.type === 'INJURY' && e.clubId === userClub.id
  );
  for (const inj of userInjuredFirstHalf) {
    flaggedPlayerIds.add(inj.playerId);
    tips.push(
      `ALERTA DM: ${inj.playerName} se lesionou no 1º tempo — substitua agora ou jogará no sacrifício (-25% rendimento)!`
    );
  }

  let tacticalTipAdded = false;

  // 2. Leitura tática consciente do estado atual (nunca sugere o que já está ativo)
  const oppMatchup = getStyleMatchupBonus(oppClub.playStyle, userClub.playStyle);
  if (oppMatchup.reason) {
    const counter = COUNTER_STYLE_BY_OPP[oppClub.playStyle];
    const counterHint =
      counter && counter !== userClub.playStyle
        ? ` Considere mudar para ${PLAY_STYLE_LABELS[counter]}.`
        : '';
    tips.push(
      `Alerta tático: ${oppClub.shortName} (${PLAY_STYLE_LABELS[oppClub.playStyle]}) está encaixando contra seu ${PLAY_STYLE_LABELS[userClub.playStyle]}.${counterHint}`
    );
    tacticalTipAdded = true;
  } else if (userGoals < oppGoals) {
    if (userClub.playStyle !== 'OFENSIVO') {
      tips.push(
        `Atrás no placar: mudar para Ofensivo aumenta seu volume para buscar a virada.`
      );
      tacticalTipAdded = true;
    } else if (pressing !== 'ALTA') {
      tips.push(
        `Atrás no placar: você já está Ofensivo — subir a Pressão para Alta ajuda a recuperar a bola lá na frente.`
      );
      tacticalTipAdded = true;
    }
  } else if (userGoals > oppGoals) {
    if (userClub.playStyle !== 'CONTRA_ATAQUE' && userClub.playStyle !== 'RETRANCA') {
      tips.push(
        `Vantagem no placar: segurar em Contra-Ataque ou Retranca protege o resultado.`
      );
      tacticalTipAdded = true;
    }
  }

  if (!tacticalTipAdded) {
    if (userPoss < 45) {
      const suggestions: string[] = [];
      if (pressing !== 'ALTA') suggestions.push('Pressão Alta');
      if (focus !== 'CENTRO') suggestions.push('Foco pelo Centro');
      if (suggestions.length > 0) {
        tips.push(
          `Você perdeu o meio-campo no 1º tempo (${userPoss}% posse). Tente ${suggestions.join(' ou ')}.`
        );
        tacticalTipAdded = true;
      }
    } else if (userPoss > 55 && userGoals <= oppGoals && userClub.playStyle !== 'OFENSIVO') {
      tips.push(
        `Você domina a posse (${userPoss}%), mas ainda não abriu vantagem. Mudar para Ofensivo pode acelerar o gol.`
      );
      tacticalTipAdded = true;
    }
  }

  // 3. Fallback de substituição concreta (cartão, fadiga ou sangue novo no banco)
  const yellowCardIds = new Set(
    events
      .filter((e) => e.type === 'YELLOW' && e.clubId === userClub.id)
      .map((e) => e.playerId)
  );

  // 3a. Risco de expulsão (amarelado com pressão alta, ou qualquer amarelado fora o goleiro)
  const cardedStarter = activeStarters.find(
    (p) =>
      p.position !== 'GOL' &&
      yellowCardIds.has(p.id) &&
      !flaggedPlayerIds.has(p.id) &&
      (pressing === 'ALTA' || userGoals >= oppGoals)
  );
  if (cardedStarter) {
    const sub = findBenchReplacement(userClub, cardedStarter, flaggedPlayerIds);
    if (sub) {
      flaggedPlayerIds.add(cardedStarter.id);
      const riskReason =
        pressing === 'ALTA'
          ? 'amarelado sob Pressão Alta (risco de expulsão)'
          : 'amarelado e vale evitar risco desnecessário';
      tips.push(
        `Substituição sugerida: ${cardedStarter.name} está ${riskReason}. Considere colocar ${sub.name} (${sub.rating} FOR · ${sub.stamina}% fôlego).`
      );
    }
  }

  // 3b. Fadiga real com reserva mais descansado
  if (!tacticalTipAdded || tips.length < 2) {
    const tiredCandidates = activeStarters
      .filter(
        (p) =>
          p.position !== 'GOL' &&
          !flaggedPlayerIds.has(p.id) &&
          p.stamina < 78
      )
      .sort((a, b) => a.stamina - b.stamina);

    for (const tired of tiredCandidates) {
      const sub = findBenchReplacement(userClub, tired, flaggedPlayerIds);
      if (sub && sub.stamina >= tired.stamina + 8) {
        flaggedPlayerIds.add(tired.id);
        tips.push(
          `Substituição sugerida: ${tired.name} (${tired.stamina}% fôlego) está caindo de ritmo — ${sub.name} (${sub.rating} FOR · ${sub.stamina}% fôlego) entra descansado.`
        );
        break;
      }
    }
  }

  // 3c. Se a tática já está no cenário ideal e precisa de gol, sugere oxigenar o ataque/meio
  if (!tacticalTipAdded && userGoals <= oppGoals && tips.length === 0) {
    const impactCandidates = activeStarters
      .filter(
        (p) =>
          (p.position === 'ATA' || p.position === 'MEI') &&
          !flaggedPlayerIds.has(p.id)
      )
      .sort((a, b) => a.stamina - b.stamina || a.rating - b.rating);

    for (const starter of impactCandidates) {
      const sub = findBenchReplacement(userClub, starter, flaggedPlayerIds);
      if (sub && sub.rating >= starter.rating - 4 && sub.stamina > starter.stamina) {
        tips.push(
          `Tática ajustada (${PLAY_STYLE_LABELS[userClub.playStyle]} · Pressão ${pressing}). Para mudar o jogo, vale renovar com ${sub.name} (${sub.rating} FOR · ${sub.stamina}% fôlego) no lugar de ${starter.name}.`
        );
        break;
      }
    }
  }

  // 4. Confirmação curta quando não há problema real nem troca necessária
  if (tips.length === 0) {
    const posture = `${PLAY_STYLE_LABELS[userClub.playStyle]} · Pressão ${pressing}`;
    if (userGoals > oppGoals) {
      tips.push(`Plano funcionando (${posture}) e placar favorável. Mantenha o ritmo e gerencie o fôlego.`);
    } else if (userPoss > 55) {
      tips.push(`Leitura tática certa (${posture}) com domínio de posse (${userPoss}%). Mantenha a pressão.`);
    } else {
      tips.push(`Leitura tática certa no momento (${posture}). Sem ajuste urgente — observe o desgaste no 2º tempo.`);
    }
  }

  return tips;
}

export function startLiveMatchSession(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  userClubId: string,
  seed: number,
  otherRoundResults: MatchResult[]
): LiveMatchSession {
  const stats: MatchStats = {
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
  };
  const events: MatchEvent[] = [];
  const sentOffIds = new Set<string>();

  const firstHalf = simulateBlocks({
    startBlock: 0,
    endBlock: 8, // 1' a 45'
    homeClub,
    awayClub,
    seed,
    homeGoals: 0,
    awayGoals: 0,
    stats,
    events,
    sentOffIds,
    homeRedPenalty: 0,
    awayRedPenalty: 0,
  });

  const isUserHome = homeClub.id === userClubId;
  const userPoss = isUserHome ? firstHalf.homePossession : firstHalf.awayPossession;
  const userGoals = isUserHome ? firstHalf.homeGoals : firstHalf.awayGoals;
  const oppGoals = isUserHome ? firstHalf.awayGoals : firstHalf.homeGoals;
  const userClub = isUserHome ? homeClub : awayClub;
  const oppClub = isUserHome ? awayClub : homeClub;

  const halftimeTips = buildHalftimeTips({
    userClub,
    oppClub,
    userPoss,
    userGoals,
    oppGoals,
    events,
    sentOffIds,
  });

  return {
    fixture,
    phase: 'HALFTIME',
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals: firstHalf.homeGoals,
    awayGoals: firstHalf.awayGoals,
    homePossession: firstHalf.homePossession,
    awayPossession: firstHalf.awayPossession,
    stats,
    events,
    sentOffIds: Array.from(sentOffIds),
    homeRedPenalty: firstHalf.homeRedPenalty,
    awayRedPenalty: firstHalf.awayRedPenalty,
    subsUsed: 0,
    maxSubs: 5,
    subbedOutIds: [],
    lateOrder: 'NORMAL',
    halftimeTips,
    seed,
    otherRoundResults,
  };
}

export function playSecondHalfTo75(
  session: LiveMatchSession,
  homeClub: Club,
  awayClub: Club,
  userClubId?: string
): LiveMatchSession {
  const stats = { ...session.stats };
  const events = [...session.events];
  const sentOffIds = new Set(session.sentOffIds);

  const mid = simulateBlocks({
    startBlock: 9,
    endBlock: 14, // 46' a 75'
    homeClub,
    awayClub,
    seed: session.seed,
    homeGoals: session.homeGoals,
    awayGoals: session.awayGoals,
    stats,
    events,
    sentOffIds,
    homeRedPenalty: session.homeRedPenalty,
    awayRedPenalty: session.awayRedPenalty,
  });

  if (userClubId) {
    const aiClub = homeClub.id === userClubId ? awayClub : homeClub;
    appendSimulatedSubstitutions(aiClub, events, sentOffIds, session.seed + 5103, 58, 74, 2, 3);
  }
  events.sort((a, b) => a.minute - b.minute);

  const avgHomePoss = Math.round((session.homePossession + mid.homePossession) / 2);

  return {
    ...session,
    phase: 'DECISION_75',
    homeGoals: mid.homeGoals,
    awayGoals: mid.awayGoals,
    homePossession: avgHomePoss,
    awayPossession: 100 - avgHomePoss,
    stats,
    events,
    sentOffIds: Array.from(sentOffIds),
    homeRedPenalty: mid.homeRedPenalty,
    awayRedPenalty: mid.awayRedPenalty,
  };
}

export function finishLiveMatchSession(
  session: LiveMatchSession,
  homeClub: Club,
  awayClub: Club,
  userClubId: string,
  lateOrder: LateGameOrder
): MatchResult {
  const stats = { ...session.stats };
  const events = [...session.events];
  const sentOffIds = new Set(session.sentOffIds);

  const finalSeg = simulateBlocks({
    startBlock: 15,
    endBlock: 17, // 76' a 90'
    homeClub,
    awayClub,
    seed: session.seed,
    homeGoals: session.homeGoals,
    awayGoals: session.awayGoals,
    stats,
    events,
    sentOffIds,
    homeRedPenalty: session.homeRedPenalty,
    awayRedPenalty: session.awayRedPenalty,
    userClubId,
    lateOrder,
  });

  const aiClub = homeClub.id === userClubId ? awayClub : homeClub;
  appendSimulatedSubstitutions(aiClub, events, sentOffIds, session.seed + 6109, 77, 86, 1, 3);
  events.sort((a, b) => a.minute - b.minute);

  const avgHomePoss = Math.round((session.homePossession * 2 + finalSeg.homePossession) / 3);
  const { playerRatings, mvp } = computeMatchRatingsAndMvp(
    homeClub,
    awayClub,
    finalSeg.homeGoals,
    finalSeg.awayGoals,
    events,
    session.seed
  );
  const classicName = getClassicName(homeClub.id, awayClub.id);
  const leiDoExTriggered = events.some((e) => e.type === 'GOAL' && e.detail.startsWith('LEI DO EX!'));
  const diagnostics = buildDiagnostics(
    homeClub,
    awayClub,
    finalSeg.home,
    finalSeg.away,
    avgHomePoss,
    100 - avgHomePoss,
    finalSeg.homeGoals,
    finalSeg.awayGoals,
    stats,
    events,
    lateOrder,
    userClubId
  );
  if (leiDoExTriggered) {
    diagnostics.unshift('Lei do Ex não falhou! Ex-jogador deixou a sua marca contra o antigo clube.');
  } else if (classicName) {
    diagnostics.unshift(`${classicName}: clima de decisão e arquibancada lotada!`);
  }

  const weather = rollMatchWeather(homeClub, awayClub, session.seed);
  if (weather === 'CHUVA') {
    diagnostics.push('Chuva pesada deixou o gramado rápido e favoreceu bolas paradas e jogo físico.');
  } else if (weather === 'CALDEIRAO') {
    diagnostics.push(`Caldeirão lotado! A torcida do ${homeClub.shortName} empurrou o time os 90 minutos.`);
  }

  return {
    fixtureId: session.fixture.id,
    round: session.fixture.round,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals: finalSeg.homeGoals,
    awayGoals: finalSeg.awayGoals,
    homePossession: avgHomePoss,
    awayPossession: 100 - avgHomePoss,
    stats,
    events,
    diagnostics,
    headline: generateMatchHeadline({
      homeClub,
      awayClub,
      homeGoals: finalSeg.homeGoals,
      awayGoals: finalSeg.awayGoals,
      events,
      seed: session.seed,
    }),
    homeSynergies: finalSeg.home.synergies,
    awaySynergies: finalSeg.away.synergies,
    playerRatings,
    mvp,
    isClassic: isClassicMatch(homeClub.id, awayClub.id),
    leiDoExTriggered,
    weather,
  };
}

/**
 * Aplica substituição seguindo regras oficiais FIFA/IFAB:
 * - Limite de 5 substituições por jogo
 * - Jogador expulso não pode ser substituído
 * - Jogador que já saiu não pode retornar na mesma partida
 * - Registra a troca na súmula oficial
 */
export function applyMatchSubstitution(
  session: LiveMatchSession,
  club: Club,
  outPlayerId: string,
  inPlayerId: string,
  minute: number
): { club: Club; session: LiveMatchSession } {
  if (session.subsUsed >= session.maxSubs) {
    throw new Error(`Limite de ${session.maxSubs} substituições atingido.`);
  }
  if (!club.starterIds.includes(outPlayerId)) {
    throw new Error('Jogador selecionado para sair não está em campo.');
  }
  if (session.sentOffIds.includes(outPlayerId)) {
    throw new Error('Jogador expulso não pode ser substituído.');
  }
  if (club.starterIds.includes(inPlayerId)) {
    throw new Error('Jogador selecionado para entrar já está em campo.');
  }
  if (session.subbedOutIds.includes(inPlayerId)) {
    throw new Error('Jogador substituído não pode retornar na mesma partida.');
  }

  const outPlayer = club.roster.find((p) => p.id === outPlayerId);
  const inPlayer = club.roster.find((p) => p.id === inPlayerId);
  if (!outPlayer || !inPlayer) {
    throw new Error('Jogador não encontrado no elenco.');
  }
  if (inPlayer.suspendedRounds > 0 || inPlayer.injuredRounds > 0) {
    throw new Error('Jogador indisponível para entrar em campo.');
  }

  const nextClub: Club = {
    ...club,
    starterIds: club.starterIds.map((id) => (id === outPlayerId ? inPlayerId : id)),
  };

  const subEvent: MatchEvent = {
    minute,
    type: 'SUB',
    clubId: club.id,
    playerId: inPlayer.id,
    playerName: inPlayer.name,
    detail: `Entra ${inPlayer.name}, sai ${outPlayer.name}`,
  };

  const nextSession: LiveMatchSession = {
    ...session,
    subsUsed: session.subsUsed + 1,
    subbedOutIds: [...session.subbedOutIds, outPlayerId],
    events: [...session.events, subEvent].sort((a, b) => a.minute - b.minute),
  };

  return { club: nextClub, session: nextSession };
}

/**
 * Auxiliar Técnico: faz substituições automáticas durante o 2º tempo
 * priorizando titulares amarelados ou desgastados, respeitando 100% as 5 trocas FIFA.
 */
export function runAssistantAutoSubs(
  session: LiveMatchSession,
  club: Club,
  minute: number,
  maxChangesThisCall = 2
): { club: Club; session: LiveMatchSession } {
  if (!club.autoSubs || session.subsUsed >= session.maxSubs) {
    return { club, session };
  }

  let curClub = club;
  let curSession = session;
  let made = 0;

  const yellowIds = new Set(
    curSession.events
      .filter((e) => e.type === 'YELLOW' && e.clubId === club.id)
      .map((e) => e.playerId)
  );

  while (made < maxChangesThisCall && curSession.subsUsed < curSession.maxSubs) {
    const starterSet = new Set(curClub.starterIds);
    const sentOffSet = new Set(curSession.sentOffIds);
    const subbedOutSet = new Set(curSession.subbedOutIds);

    const candidatesOut = curClub.roster
      .filter((p) => starterSet.has(p.id) && !sentOffSet.has(p.id) && p.position !== 'GOL')
      .map((p) => ({
        player: p,
        urgency: (yellowIds.has(p.id) ? 35 : 0) + Math.max(0, 82 - p.stamina),
        reason: yellowIds.has(p.id) ? 'amarelado' : 'cansado',
      }))
      .filter((c) => c.urgency >= 10)
      .sort((a, b) => b.urgency - a.urgency);

    let swapped = false;
    for (const cand of candidatesOut) {
      const bench = curClub.roster
        .filter(
          (b) =>
            !starterSet.has(b.id) &&
            !subbedOutSet.has(b.id) &&
            b.suspendedRounds === 0 &&
            b.injuredRounds === 0 &&
            b.position === cand.player.position &&
            b.stamina >= Math.min(72, cand.player.stamina + 8)
        )
        .sort((a, b) => b.rating + b.stamina * 0.25 - (a.rating + a.stamina * 0.25));

      if (bench.length > 0) {
        const subIn = bench[0];
        const applied = applyMatchSubstitution(curSession, curClub, cand.player.id, subIn.id, minute);
        // Marca claramente na súmula que foi ação do Auxiliar Técnico
        const lastEvents = applied.session.events.map((ev) =>
          ev.type === 'SUB' &&
          ev.playerId === subIn.id &&
          ev.minute === minute &&
          !ev.detail.startsWith('[Auxiliar]')
            ? { ...ev, detail: `[Auxiliar] Entra ${subIn.name}, sai ${cand.player.name} (${cand.reason})` }
            : ev
        );
        curClub = applied.club;
        curSession = { ...applied.session, events: lastEvents };
        made++;
        swapped = true;
        break;
      }
    }
    if (!swapped) break;
  }

  return { club: curClub, session: curSession };
}
