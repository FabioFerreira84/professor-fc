import type {
  Club,
  ClubAiProfile,
  GameState,
  IncomingTransferOffer,
  Player,
  Position,
  StandingRow,
} from './types';
import { createRng } from './rng';
import { pickBestStarters } from '../data/defaultPack';

const PROFILES: ClubAiProfile[] = ['FORMADOR', 'COMPRADOR', 'OPORTUNISTA', 'CONSERVADOR'];

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(2)}M`;
  return `R$ ${Math.round(v / 1_000)}k`;
}

export function ensureClubAiProfile(club: Club, seed: number, season: number): ClubAiProfile {
  if (club.aiProfile && season % 3 !== 0) {
    return club.aiProfile;
  }
  const rng = createRng(`${seed}-${club.id}-${Math.floor((season - 1) / 3)}`);
  return rng.pick(PROFILES);
}

function weakestPosition(club: Club): Position {
  const starterSet = new Set(club.starterIds);
  const starters = club.roster.filter((p) => starterSet.has(p.id));
  const positions: Position[] = ['GOL', 'DEF', 'MEI', 'ATA'];
  let worstPos: Position = 'ATA';
  let worstAvg = 999;

  for (const pos of positions) {
    const group = starters.filter((p) => p.position === pos);
    const avg =
      group.length > 0 ? group.reduce((s, p) => s + p.rating, 0) / group.length : 45;
    if (avg < worstAvg) {
      worstAvg = avg;
      worstPos = pos;
    }
  }
  return worstPos;
}

/**
 * Executa a janela viva dos clubes IA (Rodada 15 e Virada de Temporada):
 * - Evolução de estrutura (Base, Comissão Técnica, DM, Olheiros) conforme perfil de diretoria
 * - Contratação de Agentes Livres
 * - Transferências reais IA x IA preenchendo posição mais carente (com Lei do Ex registrada!)
 */
export function runAiWindowActivity(
  state: GameState,
  isOffseason: boolean
): GameState {
  const rng = createRng(state.seed + state.season * 13_001 + state.currentRound * 97 + (isOffseason ? 500 : 0));
  const news: string[] = [];

  let clubs = state.clubs.map((c) => {
    if (c.id === state.userClubId) return c;
    const aiProfile = ensureClubAiProfile(c, state.seed, state.season);
    const fac = c.facilities ?? { academy: 1, medical: 1, scouting: 1, coaching: 1 };
    let budget = c.budget;
    const nextFac = { ...fac };

    // 1. Evolução de estrutura conforme personalidade e caixa (inclui estádio para gerar mais bilheteria)
    const upgradeThreshold = c.division === 1 ? 4_500_000 : 2_200_000;
    if (budget > upgradeThreshold) {
      const priority: Array<keyof typeof nextFac> =
        aiProfile === 'FORMADOR'
          ? ['academy', 'stadium', 'coaching', 'scouting', 'medical']
          : aiProfile === 'COMPRADOR'
          ? ['stadium', 'coaching', 'medical', 'scouting', 'academy']
          : aiProfile === 'OPORTUNISTA'
          ? ['scouting', 'stadium', 'coaching', 'medical', 'academy']
          : ['medical', 'stadium', 'coaching', 'academy', 'scouting'];

      const maxUpgrades = state.season >= 3 ? 2 : 1;
      let upgraded = 0;
      for (const key of priority) {
        if (upgraded >= maxUpgrades) break;
        const lv = nextFac[key] ?? 1;
        if (lv >= 5) continue;
        const cost = lv * 1_500_000;
        if (budget - cost >= (c.division === 1 ? 2_000_000 : 900_000)) {
          budget -= cost;
          nextFac[key] = lv + 1;
          upgraded++;
        }
      }
    }

    // 1b. Promove a melhor joia da base Sub-19 quando elenco está curto ou tem promessa pronta
    let nextRoster = c.roster;
    let nextAcademy = c.youthAcademy ?? [];
    if (nextRoster.length < 21 && nextAcademy.length > 0) {
      const bestYouth = [...nextAcademy].sort((a, b) => b.rating - a.rating || b.potential - a.potential)[0];
      if (bestYouth && (bestYouth.rating >= 64 || bestYouth.potential >= 80)) {
        nextAcademy = nextAcademy.filter((y) => y.id !== bestYouth.id);
        nextRoster = [...nextRoster, { ...bestYouth, contractYears: 4, morale: 82 }];
      }
    }

    return {
      ...c,
      aiProfile,
      budget,
      facilities: nextFac,
      youthAcademy: nextAcademy,
      roster: nextRoster,
    };
  });

  // 2. Clubes IA contratam Agentes Livres (até 2 por janela)
  let freeAgents = [...(state.freeAgents ?? [])];
  if (freeAgents.length > 2) {
    const aiBuyers = clubs
      .filter((c) => c.id !== state.userClubId && c.roster.length < 22)
      .sort((a, b) => b.budget - a.budget);

    let signedCount = 0;
    for (const buyer of aiBuyers) {
      if (signedCount >= (isOffseason ? 3 : 2) || freeAgents.length === 0) break;
      if (buyer.aiProfile === 'CONSERVADOR' && !rng.chance(0.35)) continue;
      const needPos = weakestPosition(buyer);
      const matchIdx = freeAgents.findIndex((fa) => fa.position === needPos && fa.rating >= 66);
      if (matchIdx === -1) continue;

      const signed = freeAgents[matchIdx];
      freeAgents = freeAgents.filter((_, i) => i !== matchIdx);
      const updatedRoster = [...buyer.roster, { ...signed, contractYears: 2, morale: 80 }];
      clubs = clubs.map((c) =>
        c.id === buyer.id
          ? {
              ...c,
              roster: updatedRoster,
              starterIds: pickBestStarters(updatedRoster, c.formation),
            }
          : c
      );
      news.push(`${buyer.shortName} assinou de graça com ${signed.name} (${signed.position} · FOR ${signed.rating}).`);
      signedCount++;
    }
  }

  // 3. Transferências reais IA x IA priorizando clubes mais ricos e ambiciosos (não só sorteio puro)
  const targetDeals = isOffseason ? (state.season >= 3 ? 8 : 4) : 2;
  let dealsDone = 0;
  const rankedAiIds = clubs
    .filter((c) => c.id !== state.userClubId)
    .sort((a, b) => (b.division === 1 ? 1 : 0) - (a.division === 1 ? 1 : 0) || b.budget - a.budget)
    .map((c) => c.id);

  for (let attempt = 0; attempt < targetDeals * 4 && dealsDone < targetDeals; attempt++) {
    const buyerId =
      attempt < rankedAiIds.length && attempt < targetDeals
        ? rankedAiIds[attempt]
        : rng.pick(rankedAiIds);
    const buyer = clubs.find((c) => c.id === buyerId);
    if (!buyer || buyer.roster.length >= 22 || buyer.budget < 1_200_000) continue;
    if (buyer.aiProfile === 'CONSERVADOR' && !rng.chance(0.3)) continue;

    const needPos = weakestPosition(buyer);
    const maxSpend = Math.round(buyer.budget * (buyer.aiProfile === 'COMPRADOR' ? 0.65 : 0.45));

    // Busca alvo em outro clube IA (priorizando times da Série B ou clubes com sobra)
    let bestTarget: { seller: Club; player: Player; price: number } | null = null;
    for (const seller of clubs) {
      if (seller.id === buyer.id || seller.id === state.userClubId) continue;
      if (seller.roster.length <= 15) continue;
      for (const p of seller.roster) {
        if (p.position !== needPos) continue;
        if (p.retiringAfterSeason || p.injuredRounds > 0) continue;
        const price = Math.round((p.value * 1.1) / 10_000) * 10_000;
        if (price > maxSpend) continue;
        if (!bestTarget || p.rating > bestTarget.player.rating) {
          bestTarget = { seller, player: p, price };
        }
      }
    }

    if (!bestTarget) continue;
    const { seller, player, price } = bestTarget;

    const movedPlayer: Player = {
      ...player,
      morale: 82,
      contractYears: 3,
      formerClubIds: Array.from(new Set([...(player.formerClubIds ?? []), seller.id])),
    };

    clubs = clubs.map((c) => {
      if (c.id === buyer.id) {
        const nextRoster = [...c.roster, movedPlayer];
        return {
          ...c,
          budget: c.budget - price,
          roster: nextRoster,
          starterIds: pickBestStarters(nextRoster, c.formation),
        };
      }
      if (c.id === seller.id) {
        const nextRoster = c.roster.filter((p) => p.id !== player.id);
        return {
          ...c,
          budget: Math.min(60_000_000, c.budget + price),
          roster: nextRoster,
          starterIds: pickBestStarters(nextRoster, c.formation),
        };
      }
      return c;
    });

    news.push(
      `MERCADO: ${buyer.name} contratou ${player.name} (${player.position} · FOR ${player.rating}) do ${seller.shortName} por ${fmtMoney(price)}.`
    );
    dealsDone++;
  }

  const prevNews = state.marketNews ?? [];
  const mergedNews = [...news, ...prevNews].slice(0, 8);

  return {
    ...state,
    clubs,
    freeAgents,
    marketNews: mergedNews,
  };
}

/**
 * Ajusta postura tática dos clubes IA de acordo com a classificação:
 * - Brigando por título/G4: postura ofensiva e marcação alta (se fisicamente inteiro)
 * - Brigando contra o Z4: contra-ataque e bloco baixo
 */
export function adjustAiTacticsForStandings(
  state: GameState,
  standingsA: StandingRow[],
  standingsB: StandingRow[]
): GameState {
  const rankMap = new Map<string, number>();
  standingsA.forEach((r, idx) => rankMap.set(r.clubId, idx + 1));
  standingsB.forEach((r, idx) => rankMap.set(r.clubId, idx + 1));

  return {
    ...state,
    clubs: state.clubs.map((c) => {
      if (c.id === state.userClubId) return c;
      const rank = rankMap.get(c.id) ?? 8;
      const starterSet = new Set(c.starterIds);
      const starters = c.roster.filter((p) => starterSet.has(p.id));
      const avgStamina =
        starters.length > 0
          ? starters.reduce((s, p) => s + p.stamina, 0) / starters.length
          : 80;

      if (rank <= 5) {
        return {
          ...c,
          playStyle: 'OFENSIVO',
          pressing: avgStamina >= 76 ? 'ALTA' : 'MEDIA',
        };
      }
      if (rank >= 13) {
        return {
          ...c,
          playStyle: 'CONTRA_ATAQUE',
          pressing: 'BAIXA',
        };
      }
      return {
        ...c,
        playStyle: c.aiProfile === 'COMPRADOR' ? 'OFENSIVO' : 'EQUILIBRADO',
        pressing: 'MEDIA',
      };
    }),
  };
}

/**
 * Gera proposta surpresa de um clube rico IA por um jogador em alta do usuário
 * a cada ~6 rodadas (R6, R12, R18, R24) quando não há dilema ativo.
 */
export function maybeGenerateIncomingOffer(state: GameState): IncomingTransferOffer | null {
  if (state.seasonFinished || state.activeDilemma) return null;
  if (state.currentRound < 6 || state.currentRound % 6 !== 0) return null;

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub || userClub.roster.length <= 15) return null;

  const rng = createRng(state.seed + state.season * 613 + state.currentRound * 41);
  const cooldowns = state.rejectedOfferCooldowns ?? {};

  // Escolhe um jogador atrativo do usuário (ignora lesionados, aposentando, Inegociáveis e em cooldown)
  const attractive = [...userClub.roster]
    .filter((p) => {
      if (p.retiringAfterSeason || p.injuredRounds > 0) return false;
      if (p.notForSale || p.loanedFromClubId) return false;
      const playerCd = cooldowns[`any:${p.id}`] ?? 0;
      if (playerCd >= state.currentRound) return false;
      return true;
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  if (attractive.length === 0) return null;

  const target = rng.pick(attractive);
  const multiplier = 1.18 + rng.next() * 0.22; // proposta generosa: +18% a +40% acima do valor!
  const offerAmount = Math.max(250_000, Math.round((target.value * multiplier) / 10_000) * 10_000);

  const buyers = state.clubs.filter(
    (c) =>
      c.id !== state.userClubId &&
      c.budget >= offerAmount * 0.7 &&
      c.roster.length < 23 &&
      (cooldowns[`${c.id}:${target.id}`] ?? 0) < state.currentRound
  );
  if (buyers.length === 0) return null;

  const buyer = rng.pick(buyers);
  return {
    id: `offer-s${state.season}-r${state.currentRound}-${target.id}`,
    round: state.currentRound,
    buyerClubId: buyer.id,
    buyerClubName: buyer.name,
    playerId: target.id,
    playerName: target.name,
    playerPosition: target.position,
    playerRating: target.rating,
    offerAmount,
  };
}

export function resolveIncomingOffer(
  state: GameState,
  accept: boolean
): { state: GameState; feedback: string } {
  const offer = state.incomingOffer;
  if (!offer) return { state, feedback: '' };

  if (!accept) {
    const nextCooldowns: Record<string, number> = {
      ...(state.rejectedOfferCooldowns ?? {}),
      [`${offer.buyerClubId}:${offer.playerId}`]: state.currentRound + 15,
      [`any:${offer.playerId}`]: state.currentRound + 6,
    };
    return {
      state: {
        ...state,
        incomingOffer: null,
        rejectedOfferCooldowns: nextCooldowns,
      },
      feedback: `Proposta de ${fmtMoney(offer.offerAmount)} do ${offer.buyerClubName} por ${offer.playerName} recusada (clube em espera).`,
    };
  }

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const player = userClub?.roster.find((p) => p.id === offer.playerId);
  if (!userClub || !player || player.loanedFromClubId || userClub.roster.length <= 13) {
    return {
      state: { ...state, incomingOffer: null },
      feedback: player?.loanedFromClubId
        ? 'Negociação cancelada: jogador emprestado não pode ser vendido.'
        : 'Não foi possível concluir a venda (elenco no limite mínimo).',
    };
  }

  const movedPlayer: Player = {
    ...player,
    morale: 84,
    contractYears: 3,
    formerClubIds: Array.from(new Set([...(player.formerClubIds ?? []), userClub.id])),
  };

  const isCaptain = userClub.captainId === player.id;

  const updatedClubs = state.clubs.map((c) => {
    if (c.id === userClub.id) {
      const nextRoster = c.roster
        .filter((p) => p.id !== player.id)
        .map((p) => (isCaptain ? { ...p, morale: Math.max(25, p.morale - 8) } : p));
      const nextStarters = c.starterIds.includes(player.id)
        ? pickBestStarters(nextRoster, c.formation)
        : c.starterIds;
      return {
        ...c,
        budget: Math.min(60_000_000, c.budget + offer.offerAmount),
        members: isCaptain ? Math.max(500, (c.members ?? 10_000) - 300) : c.members,
        captainId: isCaptain ? undefined : c.captainId,
        roster: nextRoster,
        starterIds: nextStarters,
      };
    }
    if (c.id === offer.buyerClubId) {
      const nextRoster = [...c.roster, movedPlayer];
      return {
        ...c,
        budget: Math.max(200_000, c.budget - offer.offerAmount),
        roster: nextRoster,
        starterIds: pickBestStarters(nextRoster, c.formation),
      };
    }
    return c;
  });

  const newsLine = `VENDA: ${userClub.shortName} aceitou ${fmtMoney(offer.offerAmount)} do ${offer.buyerClubName} por ${player.name}.`;

  return {
    state: {
      ...state,
      clubs: updatedClubs,
      incomingOffer: null,
      marketNews: [newsLine, ...(state.marketNews ?? [])].slice(0, 8),
    },
    feedback: isCaptain
      ? `${player.name} (CAPITÃO!) vendido ao ${offer.buyerClubName} por ${fmtMoney(offer.offerAmount)}. Vestiário sentiu o baque (-8 moral, -300 sócios)!`
      : `${player.name} vendido ao ${offer.buyerClubName} por ${fmtMoney(offer.offerAmount)}!`,
  };
}

/**
 * Contraproposta (+20%) na Proposta Oficial:
 * Clubes COMPRADOR têm alta chance de topar; CONSERVADOR pode encerrar a conversa!
 */
export function counterIncomingOffer(
  state: GameState
): { state: GameState; accepted: boolean; feedback: string } {
  const offer = state.incomingOffer;
  if (!offer || offer.countered) {
    return { state, accepted: false, feedback: 'Contraproposta indisponível.' };
  }

  const buyer = state.clubs.find((c) => c.id === offer.buyerClubId);
  const profile = buyer?.aiProfile ?? 'OPORTUNISTA';
  const acceptChance =
    profile === 'COMPRADOR' ? 0.68 : profile === 'OPORTUNISTA' ? 0.45 : 0.30;

  const rng = createRng(state.seed + state.season * 919 + state.currentRound * 67 + offer.offerAmount);
  const raised = Math.round((offer.offerAmount * 1.2) / 10_000) * 10_000;

  if (rng.chance(acceptChance) && (!buyer || buyer.budget >= raised * 0.6)) {
    return {
      state: {
        ...state,
        incomingOffer: {
          ...offer,
          offerAmount: raised,
          countered: true,
        },
      },
      accepted: true,
      feedback: `${offer.buyerClubName} topou sua contraproposta e subiu a oferta para ${fmtMoney(raised)}!`,
    };
  }

  return {
    state: {
      ...state,
      incomingOffer: null,
    },
    accepted: false,
    feedback: `${offer.buyerClubName} achou caro (${fmtMoney(raised)}) e retirou a proposta da mesa.`,
  };
}
