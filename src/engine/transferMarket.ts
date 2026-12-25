import type { Club, FlashAuction, GameState, Player, ResaleClause } from './types';
import { createRng } from './rng';
import { ensurePlayerDetails, pickBestStarters } from '../data/defaultPack';

export type OpportunityTag = 'FIM_CONTRATO' | 'ENCOSTADO' | 'JOIA_SUB21';

export interface MarketListing {
  player: Player;
  clubId: string;
  clubName: string;
  clubShortName: string;
  basePrice: number;
  askingPrice: number;
  discountPct: number;
  opportunityTag?: OpportunityTag;
}

export function getFreeAgentSigningBonus(player: Player): number {
  return Math.max(40_000, Math.round((player.value * 0.15) / 10_000) * 10_000);
}

export function getMaxRecruitableRating(userClub: Club, isLoan = false): number {
  const repCap = userClub.reputation + (isLoan ? 27 : 21);
  const divCap = userClub.division === 2 ? (isLoan ? 85 : 81) : 99;
  return Math.min(divCap, repCap);
}

function assertSportProjectAttractiveness(
  userClub: Club,
  target: Player,
  isLoan = false,
  sellerClub?: Club
): void {
  const isBenchedDiv1 =
    Boolean(sellerClub) &&
    sellerClub!.division === 1 &&
    !sellerClub!.starterIds.includes(target.id);

  const repBonus = isBenchedDiv1 ? (isLoan ? 4 : 3) : 0;
  const repCap = userClub.reputation + (isLoan ? 27 : 21) + repBonus;
  const divCap =
    userClub.division === 2
      ? isBenchedDiv1
        ? isLoan
          ? 88
          : 84
        : isLoan
        ? 85
        : 81
      : 99;
  const maxFor = Math.min(divCap, repCap);
  const action = isLoan ? 'emprestado' : 'contratado';

  if (target.rating > maxFor) {
    if (userClub.division === 2 && divCap <= repCap) {
      throw new Error(
        `${target.name} (FOR ${target.rating}) recusou atuar na Série B — limite atual: FOR ${maxFor} (suba para a Série A para ampliar).`
      );
    }
    throw new Error(
      `${target.name} (FOR ${target.rating}) recusou o projeto esportivo (Rep. ${userClub.reputation} · máx. FOR ${maxFor} para ser ${action}). Suba de divisão, vença títulos ou vá ao G4 para evoluir.`
    );
  }
}

export function getMarketListings(state: GameState): MarketListing[] {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const scoutingLv = userClub?.facilities?.scouting ?? 1;
  const scoutDiscountPct = scoutingLv >= 5 ? 10 : scoutingLv >= 4 ? 5 : 0;
  const listings: MarketListing[] = [];
  for (const club of state.clubs) {
    if (club.id === state.userClubId) continue;
    const starterSet = new Set(club.starterIds);
    const sameDivision = Boolean(userClub && club.division === userClub.division);

    for (const player of club.roster) {
      if (player.loanedFromClubId) continue;
      const isDirectRivalKeyStarter =
        sameDivision && starterSet.has(player.id) && player.rating >= 78;
      const rivalPremium = isDirectRivalKeyStarter ? 1.25 : 1.0;
      const multiplier = (1.05 + (club.reputation / 100) * 0.15) * rivalPremium;
      const basePrice = Math.round((player.value * multiplier) / 10_000) * 10_000;

      let discountPct = 0;
      let opportunityTag: OpportunityTag | undefined;

      if ((player.contractYears ?? 3) <= 1) {
        discountPct = 35;
        opportunityTag = 'FIM_CONTRATO';
      } else if (!starterSet.has(player.id) && club.reputation >= 74 && player.rating >= 66) {
        discountPct = 28;
        opportunityTag = 'ENCOSTADO';
      } else if (player.age <= 21 && player.potential >= 82) {
        opportunityTag = 'JOIA_SUB21';
      }

      const effectiveDiscount = Math.min(45, discountPct + scoutDiscountPct);
      const askingPrice = Math.max(
        40_000,
        Math.round((basePrice * (1 - effectiveDiscount / 100)) / 10_000) * 10_000
      );

      listings.push({
        player,
        clubId: club.id,
        clubName: club.name,
        clubShortName: club.shortName,
        basePrice,
        askingPrice,
        discountPct: effectiveDiscount,
        opportunityTag,
      });
    }
  }
  return listings.sort((a, b) => b.player.rating - a.player.rating);
}

/** Calcula o valor realista de venda de um jogador (desconta fim de contrato e cláusula de revenda). */
export function getPlayerSaleQuote(player: Player, withResaleClause: boolean): number {
  const contractFactor = (player.contractYears ?? 3) <= 1 ? 0.65 : 1.0;
  const resaleFactor = withResaleClause ? 0.88 : 1.0;
  return Math.max(
    50_000,
    Math.round((player.value * contractFactor * resaleFactor) / 10_000) * 10_000
  );
}

export function buyPlayerFromMarket(
  state: GameState,
  sellerClubId: string,
  playerId: string,
  swapUserPlayerId?: string
): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const sellerClub = state.clubs.find((c) => c.id === sellerClubId);
  if (!userClub || !sellerClub || sellerClub.id === userClub.id) {
    throw new Error('Clube vendedor inválido.');
  }

  const target = sellerClub.roster.find((p) => p.id === playerId);
  if (!target) {
    throw new Error('Jogador não encontrado no clube vendedor.');
  }
  if (userClub.budget < 0) {
    throw new Error('Fair Play Financeiro: regularize o caixa negativo antes de contratar.');
  }
  assertSportProjectAttractiveness(userClub, target, false, sellerClub);
  if (target.loanedFromClubId) {
    throw new Error('Este jogador está emprestado e não pertence ao clube vendedor.');
  }
  if (sellerClub.roster.length <= 14 && !swapUserPlayerId) {
    throw new Error(`${sellerClub.name} não pode vender sem reposição (elenco mínimo).`);
  }
  if (userClub.roster.length >= 24 && !swapUserPlayerId) {
    throw new Error('Seu elenco atingiu o limite máximo de 24 jogadores.');
  }

  const listing = getMarketListings(state).find(
    (l) => l.clubId === sellerClubId && l.player.id === playerId
  );
  const basePrice = listing?.askingPrice ?? target.value;

  let swapPlayer: Player | undefined;
  let cashNeeded = basePrice;

  if (swapUserPlayerId) {
    swapPlayer = userClub.roster.find((p) => p.id === swapUserPlayerId);
    if (!swapPlayer) {
      throw new Error('Jogador oferecido na troca não encontrado no seu elenco.');
    }
    if (swapPlayer.loanedFromClubId) {
      throw new Error('Jogador emprestado não pode ser usado como moeda de troca.');
    }
    // Clube vendedor avalia o jogador da troca a ~85% do valor de mercado (com desconto de fim de contrato)
    const swapContractFactor = (swapPlayer.contractYears ?? 3) <= 1 ? 0.65 : 1.0;
    const swapCredit = Math.round((swapPlayer.value * swapContractFactor * 0.85) / 10_000) * 10_000;
    cashNeeded = Math.max(0, basePrice - swapCredit);
  }

  if (userClub.budget < cashNeeded) {
    throw new Error('Caixa insuficiente para concluir a transferência.');
  }

  // Verifica cláusula de revenda existente
  const existingClauses = state.resaleClauses ?? [];
  const matchingClause = existingClauses.find((rc) => rc.playerId === target.id);
  const resalePayout = matchingClause
    ? Math.round((cashNeeded * (matchingClause.percentage / 100)) / 10_000) * 10_000
    : 0;

  const updatedClubs: Club[] = state.clubs.map((c) => {
    if (c.id === userClub.id) {
      const signedPlayer: Player = {
        ...target,
        contractYears: 3,
        signedSeason: state.season,
        signedRound: state.currentRound,
      };
      const avgRosterRating =
        c.roster.reduce((sum, p) => sum + p.rating, 0) / Math.max(1, c.roster.length);
      // Contratação de estrela acima da média do elenco empolga a torcida e puxa sócios!
      const memberBoost =
        target.rating >= avgRosterRating + 4 ? Math.round((target.rating - avgRosterRating) * 95) : 0;
      const nextRoster = [
        ...c.roster.filter((p) => p.id !== swapPlayer?.id),
        signedPlayer,
      ];
      const nextStarters = c.starterIds.filter((id) => id !== swapPlayer?.id);
      return {
        ...c,
        budget: c.budget - cashNeeded,
        members: (c.members ?? Math.round(c.fanbase * c.fanbase * 3.8)) + memberBoost,
        roster: nextRoster,
        starterIds:
          nextStarters.length === 11
            ? nextStarters
            : pickBestStarters(nextRoster, c.formation),
      };
    }

    if (c.id === sellerClub.id) {
      const movedSwap = swapPlayer
        ? {
            ...swapPlayer,
            formerClubIds: Array.from(new Set([...(swapPlayer.formerClubIds ?? []), userClub.id])),
          }
        : undefined;
      const nextRoster = [
        ...c.roster.filter((p) => p.id !== target.id),
        ...(movedSwap ? [movedSwap] : []),
      ];
      return {
        ...c,
        budget: c.budget + Math.max(0, cashNeeded - resalePayout),
        roster: nextRoster,
        starterIds: pickBestStarters(nextRoster, c.formation),
      };
    }

    if (matchingClause && c.id === matchingClause.beneficiaryClubId) {
      return {
        ...c,
        budget: c.budget + resalePayout,
      };
    }

    return c;
  });

  return {
    ...state,
    clubs: updatedClubs,
    resaleClauses: matchingClause
      ? existingClauses.filter((rc) => rc.playerId !== target.id)
      : existingClauses,
  };
}

export function sellUserPlayer(
  state: GameState,
  playerId: string,
  withResaleClause: boolean
): { state: GameState; buyerName: string; salePrice: number } {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube do usuário não encontrado.');

  const player = userClub.roster.find((p) => p.id === playerId);
  if (!player) throw new Error('Jogador não encontrado no seu elenco.');
  if (player.loanedFromClubId) {
    throw new Error('Jogador emprestado não pode ser vendido — ele pertence a outro clube.');
  }
  if (
    player.signedSeason === state.season &&
    state.currentRound - (player.signedRound ?? state.currentRound) < 5
  ) {
    throw new Error(
      'Jogador recém-chegado não pode ser revendido imediatamente (aguarde 5 rodadas).'
    );
  }
  if (userClub.roster.length <= 14) {
    throw new Error('Você precisa manter pelo menos 14 jogadores no elenco.');
  }
  if (player.position === 'GOL' && userClub.roster.filter((p) => p.position === 'GOL').length <= 1) {
    throw new Error('Você não pode vender seu único goleiro.');
  }

  // Com cláusula de 20% de revenda futura, o valor à vista cai 12%; fim de contrato cai 35%
  const salePrice = getPlayerSaleQuote(player, withResaleClause);

  // Encontra comprador da IA com caixa real suficiente para pagar a venda
  const buyer = [...state.clubs]
    .filter((c) => c.id !== userClub.id && c.roster.length < 23 && c.budget >= salePrice)
    .sort((a, b) => b.budget - a.budget)[0];

  if (!buyer) {
    throw new Error('Nenhum clube com caixa suficiente para pagar por este jogador no momento.');
  }

  const isCaptain = userClub.captainId === player.id;

  const updatedClubs = state.clubs.map((c) => {
    if (c.id === userClub.id) {
      const nextRoster = c.roster
        .filter((p) => p.id !== player.id)
        .map((p) => (isCaptain ? { ...p, morale: Math.max(25, p.morale - 8) } : p));
      const nextStarters = c.starterIds.filter((id) => id !== player.id);
      return {
        ...c,
        budget: c.budget + salePrice,
        members: isCaptain ? Math.max(500, (c.members ?? 10_000) - 300) : c.members,
        captainId: isCaptain ? undefined : c.captainId,
        roster: nextRoster,
        starterIds:
          nextStarters.length === 11
            ? nextStarters
            : pickBestStarters(nextRoster, c.formation),
      };
    }
    if (c.id === buyer.id) {
      const movedPlayer: Player = {
        ...player,
        signedSeason: state.season,
        signedRound: state.currentRound,
        formerClubIds: Array.from(new Set([...(player.formerClubIds ?? []), userClub.id])),
      };
      const nextRoster = [...c.roster, movedPlayer];
      return {
        ...c,
        budget: c.budget - salePrice,
        roster: nextRoster,
        starterIds: pickBestStarters(nextRoster, c.formation),
      };
    }
    return c;
  });

  const nextClauses: ResaleClause[] = [...(state.resaleClauses ?? [])];
  if (withResaleClause) {
    nextClauses.push({
      playerId: player.id,
      playerName: player.name,
      percentage: 20,
      beneficiaryClubId: userClub.id,
    });
  }

  return {
    state: {
      ...state,
      clubs: updatedClubs,
      resaleClauses: nextClauses,
    },
    buyerName: buyer.name,
    salePrice,
  };
}

export function generateFlashAuctionForRound(state: GameState): FlashAuction | null {
  // Leilão relâmpago abre a cada 4 rodadas (1, 5, 9, 13, 17, 21, 25, 29)
  if (state.seasonFinished || (state.currentRound - 1) % 4 !== 0) {
    return null;
  }

  const rng = createRng(state.seed + state.season * 1009 + state.currentRound * 37);
  const candidates = getMarketListings(state).filter(
    (l) => l.player.rating >= 72 || (l.player.age <= 22 && l.player.potential >= 82)
  );
  if (candidates.length === 0) return null;

  const chosen = rng.pick(candidates.slice(0, Math.min(25, candidates.length)));
  const rivalClubs = state.clubs.filter(
    (c) => c.id !== state.userClubId && c.id !== chosen.clubId
  );
  const rival = rng.pick(rivalClubs);

  const openingBid = Math.round((chosen.player.value * 0.92) / 10_000) * 10_000;
  const aiMaxBid = Math.round((chosen.player.value * (1.15 + rng.next() * 0.25)) / 10_000) * 10_000;

  return {
    id: `auc-s${state.season}-r${state.currentRound}`,
    round: state.currentRound,
    player: chosen.player,
    sellerClubId: chosen.clubId,
    sellerClubName: chosen.clubName,
    currentBid: openingBid,
    highestBidderClubId: rival.id,
    highestBidderName: rival.name,
    step: 1,
    aiMaxBid,
    status: 'OPEN',
  };
}

export function placeAuctionBid(state: GameState, incrementPct: number = 0.1): GameState {
  const auction = state.activeAuction;
  if (!auction || auction.status !== 'OPEN') {
    throw new Error('Nenhum leilão aberto no momento.');
  }

  const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
  if (auction.player.loanedFromClubId) {
    throw new Error('Jogador emprestado não pode ser adquirido em leilão.');
  }
  if (userClub.budget < 0) {
    throw new Error('Fair Play Financeiro: regularize o caixa negativo antes de dar lances.');
  }
  const sellerClubForCheck = state.clubs.find((c) => c.id === auction.sellerClubId);
  assertSportProjectAttractiveness(userClub, auction.player, false, sellerClubForCheck);
  if (userClub.roster.length >= 24) {
    throw new Error('Seu elenco já atingiu o limite máximo de 24 jogadores.');
  }
  const userBid = Math.round((auction.currentBid * (1 + incrementPct)) / 10_000) * 10_000;

  if (userClub.budget < userBid) {
    throw new Error('Caixa insuficiente para cobrir esse lance.');
  }

  // Se chegou no lance 3 ou superou o teto da IA, usuário vence o leilão!
  if (auction.step >= 3 || userBid >= auction.aiMaxBid) {
    const sellerClub = state.clubs.find((c) => c.id === auction.sellerClubId);
    const updatedClubs = state.clubs.map((c) => {
      if (c.id === userClub.id) {
        const wonPlayer: Player = {
          ...auction.player,
          contractYears: 3,
          signedSeason: state.season,
          signedRound: state.currentRound,
        };
        const nextRoster = [...c.roster, wonPlayer];
        return {
          ...c,
          budget: c.budget - userBid,
          roster: nextRoster,
        };
      }
      if (sellerClub && c.id === sellerClub.id) {
        const nextRoster = c.roster.filter((p) => p.id !== auction.player.id);
        return {
          ...c,
          budget: c.budget + userBid,
          roster: nextRoster,
          starterIds: pickBestStarters(nextRoster, c.formation),
        };
      }
      return c;
    });

    return {
      ...state,
      clubs: updatedClubs,
      activeAuction: {
        ...auction,
        currentBid: userBid,
        highestBidderClubId: userClub.id,
        highestBidderName: userClub.name,
        status: 'WON',
      },
    };
  }

  // IA cobre o lance e avança para a próxima etapa (2 ou 3)
  const aiCounter = Math.min(
    auction.aiMaxBid,
    Math.round((userBid * 1.08) / 10_000) * 10_000
  );

  return {
    ...state,
    activeAuction: {
      ...auction,
      currentBid: aiCounter,
      step: (auction.step + 1) as 1 | 2 | 3,
    },
  };
}

export function withdrawFromAuction(state: GameState): GameState {
  if (!state.activeAuction) return state;
  return {
    ...state,
    activeAuction: {
      ...state.activeAuction,
      status: 'LOST',
    },
  };
}

export function toggleScoutWatchlist(state: GameState, playerId: string): GameState {
  const current = state.scoutWatchlist ?? [];
  const exists = current.includes(playerId);
  return {
    ...state,
    scoutWatchlist: exists
      ? current.filter((id) => id !== playerId)
      : [...current, playerId],
  };
}

export function signFreeAgent(state: GameState, playerId: string): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube do usuário não encontrado.');

  const pool = state.freeAgents ?? [];
  const target = pool.find((p) => p.id === playerId);
  if (!target) throw new Error('Jogador livre não encontrado.');

  if (userClub.roster.length >= 24) {
    throw new Error('Seu elenco já atingiu o limite máximo de 24 jogadores.');
  }
  assertSportProjectAttractiveness(userClub, target);
  const signingBonus = getFreeAgentSigningBonus(target);
  if (userClub.budget < signingBonus) {
    throw new Error(
      `Caixa insuficiente para luvas de assinatura (R$ ${(signingBonus / 1_000).toFixed(0)}k).`
    );
  }

  const signed: Player = {
    ...target,
    contractYears: 2,
    signedSeason: state.season,
    signedRound: state.currentRound,
  };
  const avgRosterRating =
    userClub.roster.reduce((s, p) => s + p.rating, 0) / Math.max(1, userClub.roster.length);
  const memberBoost =
    target.rating >= avgRosterRating + 4 ? Math.round((target.rating - avgRosterRating) * 95) : 0;

  return {
    ...state,
    freeAgents: pool.filter((p) => p.id !== playerId),
    clubs: state.clubs.map((c) =>
      c.id === userClub.id
        ? {
            ...c,
            budget: c.budget - signingBonus,
            members: (c.members ?? Math.round(c.fanbase * c.fanbase * 3.8)) + memberBoost,
            roster: [...c.roster, signed],
          }
        : c
    ),
  };
}

export interface RivalYouthListing {
  clubId: string;
  clubName: string;
  clubShortName: string;
  player: Player;
  compensationFee: number;
}

/**
 * Lista promessas Sub-19 ainda nas categorias de base dos clubes rivais.
 * Disponível no Mercado a partir de Rede de Olheiros Nv 3+.
 */
export function getRivalYouthListings(state: GameState): RivalYouthListing[] {
  const list: RivalYouthListing[] = [];
  for (const club of state.clubs) {
    if (club.id === state.userClubId) continue;
    for (const y of club.youthAcademy ?? []) {
      const potFactor = Math.max(0, y.potential - 72) * 22_000;
      const ratingFactor = Math.max(0, y.rating - 52) * 14_000;
      const compensationFee = Math.max(
        120_000,
        Math.min(850_000, Math.round((140_000 + potFactor + ratingFactor) / 10_000) * 10_000)
      );
      list.push({
        clubId: club.id,
        clubName: club.name,
        clubShortName: club.shortName,
        player: ensurePlayerDetails(y),
        compensationFee,
      });
    }
  }
  return list.sort((a, b) => b.player.potential - a.player.potential || b.player.rating - a.player.rating);
}

export function signRivalYouthPlayer(
  state: GameState,
  sellerClubId: string,
  youthPlayerId: string
): GameState {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const sellerClub = state.clubs.find((c) => c.id === sellerClubId);
  if (!userClub || !sellerClub) throw new Error('Clube não encontrado.');

  const scoutingLv = userClub.facilities?.scouting ?? 1;
  if (scoutingLv < 3) {
    throw new Error('Evolua a Rede de Olheiros para Nv 3 para contratar promessas da base rival.');
  }
  if (userClub.roster.length >= 24) {
    throw new Error('Elenco lotado (máximo 24 jogadores). Venda alguém antes.');
  }

  const listing = getRivalYouthListings(state).find(
    (l) => l.clubId === sellerClubId && l.player.id === youthPlayerId
  );
  if (!listing) throw new Error('Promessa não encontrada na base rival.');

  if (userClub.budget < listing.compensationFee) {
    throw new Error(
      `Caixa insuficiente: precisa de R$ ${(listing.compensationFee / 1_000).toFixed(0)}k.`
    );
  }

  const signedYouth: Player = {
    ...listing.player,
    contractYears: 4,
    morale: 85,
    signedSeason: state.season,
    signedRound: state.currentRound,
    formerClubIds: Array.from(new Set([...(listing.player.formerClubIds ?? []), sellerClub.id])),
  };

  const updatedClubs = state.clubs.map((c) => {
    if (c.id === userClub.id) {
      return {
        ...c,
        budget: c.budget - listing.compensationFee,
        roster: [...c.roster, signedYouth],
      };
    }
    if (c.id === sellerClub.id) {
      return {
        ...c,
        budget: Math.min(60_000_000, c.budget + listing.compensationFee),
        youthAcademy: (c.youthAcademy ?? []).filter((y) => y.id !== youthPlayerId),
      };
    }
    return c;
  });

  return {
    ...state,
    clubs: updatedClubs,
  };
}

/** Verifica status da Janela de Transferências (Livre vs Realista R1-R8 / R15-R20) */
export function getTransferWindowStatus(state: GameState): {
  open: boolean;
  isDeadlineDay: boolean;
  label: string;
} {
  if (!state.realisticTransferWindow) {
    return { open: true, isDeadlineDay: false, label: 'Janela Livre' };
  }
  const r = state.currentRound;
  if (r >= 1 && r <= 8) {
    return {
      open: true,
      isDeadlineDay: r === 8,
      label: r === 8 ? 'DEADLINE DAY (Fecha hoje · R8)' : `Janela Aberta (fecha R8)`,
    };
  }
  if (r >= 15 && r <= 20) {
    return {
      open: true,
      isDeadlineDay: r === 20,
      label: r === 20 ? 'DEADLINE DAY (Fecha hoje · R20)' : `Janela Meio de Ano (fecha R20)`,
    };
  }
  const nextOpen = r < 15 ? 'R15' : 'Próxima Temporada';
  return {
    open: false,
    isDeadlineDay: false,
    label: `Janela Fechada (reabre ${nextOpen} · Livres e Pré-Contrato liberados)`,
  };
}

/** Pega um jogador rival por Empréstimo (1 temporada) pagando 15% de taxa */
export function loanInPlayer(
  state: GameState,
  sellerClubId: string,
  playerId: string
): GameState {
  const win = getTransferWindowStatus(state);
  if (!win.open) {
    throw new Error('Janela fechada no Modo Realista. Aguarde a próxima janela ou mude para Livre.');
  }
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const sellerClub = state.clubs.find((c) => c.id === sellerClubId);
  if (!userClub || !sellerClub) throw new Error('Clube não encontrado.');
  if (userClub.roster.length >= 24) throw new Error('Elenco lotado (máx. 24 jogadores).');
  if (sellerClub.roster.length <= 15) throw new Error('Clube rival sem elenco suficiente para emprestar.');

  const target = sellerClub.roster.find((p) => p.id === playerId);
  if (!target) throw new Error('Jogador não encontrado.');
  if (userClub.budget < 0) {
    throw new Error('Fair Play Financeiro: regularize o caixa negativo antes de pegar emprestado.');
  }
  assertSportProjectAttractiveness(userClub, target, true, sellerClub);
  if (
    sellerClub.division === userClub.division &&
    sellerClub.starterIds.includes(target.id) &&
    target.rating >= 78
  ) {
    throw new Error(
      `${sellerClub.name} recusou emprestar um titular absoluto (${target.name}) para um rival direto.`
    );
  }
  if (target.loanedFromClubId) throw new Error('Jogador emprestado não pode ser reemprestado.');

  const loanFee = Math.max(50_000, Math.round((target.value * 0.15) / 10_000) * 10_000);
  if (userClub.budget < loanFee) {
    throw new Error(`Caixa insuficiente para taxa de empréstimo (R$ ${(loanFee / 1_000).toFixed(0)}k).`);
  }

  const loanedPlayer: Player = {
    ...target,
    loanedFromClubId: sellerClub.id,
    morale: 82,
  };

  return {
    ...state,
    clubs: state.clubs.map((c) => {
      if (c.id === userClub.id) {
        return { ...c, budget: c.budget - loanFee, roster: [...c.roster, loanedPlayer] };
      }
      if (c.id === sellerClub.id) {
        const nextRoster = c.roster.filter((p) => p.id !== target.id);
        return {
          ...c,
          budget: Math.min(60_000_000, c.budget + loanFee),
          roster: nextRoster,
          starterIds: pickBestStarters(nextRoster, c.formation),
        };
      }
      return c;
    }),
  };
}

/** Calcula o valor restante para comprar em definitivo um jogador emprestado (abate a taxa de 15% já paga). */
export function getLoanBuyoutPrice(player: Player): number {
  const baseValue = Math.round((player.value * 1.05) / 10_000) * 10_000;
  const loanFeePaid = Math.max(50_000, Math.round((player.value * 0.15) / 10_000) * 10_000);
  return Math.max(50_000, baseValue - loanFeePaid);
}

/** Devolve imediatamente um jogador emprestado ao clube de origem (R$ 0, libera vaga no elenco). */
export function returnLoanedPlayer(
  state: GameState,
  playerId: string
): { state: GameState; parentClubName: string } {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube não encontrado.');
  const player = userClub.roster.find((p) => p.id === playerId);
  if (!player) throw new Error('Jogador não encontrado no seu elenco.');
  if (!player.loanedFromClubId) throw new Error('Este jogador não está emprestado.');
  if (userClub.roster.length <= 14) {
    throw new Error('Você precisa manter pelo menos 14 jogadores no elenco.');
  }
  if (player.position === 'GOL' && userClub.roster.filter((p) => p.position === 'GOL').length <= 1) {
    throw new Error('Você não pode devolver seu único goleiro.');
  }

  const parentClub = state.clubs.find((c) => c.id === player.loanedFromClubId);
  if (!parentClub) throw new Error('Clube de origem não encontrado.');

  const returnedPlayer: Player = {
    ...player,
    loanedFromClubId: undefined,
  };

  const nextClubs = state.clubs.map((c) => {
    if (c.id === userClub.id) {
      const nextRoster = c.roster.filter((p) => p.id !== playerId);
      const nextStarters = c.starterIds.filter((id) => id !== playerId);
      return {
        ...c,
        captainId: c.captainId === playerId ? undefined : c.captainId,
        roster: nextRoster,
        starterIds:
          nextStarters.length === 11 ? nextStarters : pickBestStarters(nextRoster, c.formation),
      };
    }
    if (c.id === parentClub.id) {
      const nextRoster = [...c.roster, returnedPlayer];
      return {
        ...c,
        roster: nextRoster,
        starterIds: pickBestStarters(nextRoster, c.formation),
      };
    }
    return c;
  });

  return {
    state: { ...state, clubs: nextClubs },
    parentClubName: parentClub.name,
  };
}

/** Exerce opção de compra em definitivo de um jogador emprestado, abatendo a taxa de 15% já paga. */
export function buyLoanedPlayerPermanently(
  state: GameState,
  playerId: string
): { state: GameState; parentClubName: string; buyoutPrice: number } {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube não encontrado.');
  const player = userClub.roster.find((p) => p.id === playerId);
  if (!player) throw new Error('Jogador não encontrado no seu elenco.');
  if (!player.loanedFromClubId) throw new Error('Este jogador não está emprestado.');

  const parentClub = state.clubs.find((c) => c.id === player.loanedFromClubId);
  if (!parentClub) throw new Error('Clube de origem não encontrado.');

  if (userClub.budget < 0) {
    throw new Error('Fair Play Financeiro: regularize o caixa negativo antes de contratar.');
  }
  assertSportProjectAttractiveness(userClub, player, false, parentClub);

  const buyoutPrice = getLoanBuyoutPrice(player);
  if (userClub.budget < buyoutPrice) {
    throw new Error(`Caixa insuficiente para compra definitiva (precisa de R$ ${(buyoutPrice / 1_000).toFixed(0)}k).`);
  }

  const nextClubs = state.clubs.map((c) => {
    if (c.id === userClub.id) {
      return {
        ...c,
        budget: c.budget - buyoutPrice,
        roster: c.roster.map((p) =>
          p.id === playerId
            ? {
                ...p,
                loanedFromClubId: undefined,
                contractYears: 3,
                morale: Math.min(100, p.morale + 6),
                signedSeason: state.season,
                signedRound: state.currentRound,
              }
            : p
        ),
      };
    }
    if (c.id === parentClub.id) {
      return {
        ...c,
        budget: Math.min(60_000_000, c.budget + buyoutPrice),
      };
    }
    return c;
  });

  return {
    state: { ...state, clubs: nextClubs },
    parentClubName: parentClub.name,
    buyoutPrice,
  };
}

/** Empresta um jovem (<= 23 anos) do seu elenco por 1 temporada para ganhar rodagem (+3 a +5 FOR na volta!) */
export function loanOutUserPlayer(
  state: GameState,
  playerId: string
): { state: GameState; destinationName: string } {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) throw new Error('Clube não encontrado.');
  const player = userClub.roster.find((p) => p.id === playerId);
  if (!player) throw new Error('Jogador não encontrado.');
  if (player.age > 23) throw new Error('Empréstimo de formação disponível apenas para jogadores até 23 anos.');
  if (player.loanedFromClubId) throw new Error('Jogador emprestado não pode ser reemprestado.');
  if (userClub.roster.length <= 14) throw new Error('Mantenha pelo menos 14 jogadores no elenco.');
  if ((state.loanedOutPlayers ?? []).length >= 3) {
    throw new Error('Limite máximo de 3 jovens emprestados simultaneamente atingido.');
  }

  const dest =
    state.clubs.find((c) => c.id !== userClub.id && c.division === 2) ??
    state.clubs.find((c) => c.id !== userClub.id)!;

  const updatedClubs = state.clubs.map((c) => {
    if (c.id !== userClub.id) return c;
    const nextRoster = c.roster.filter((p) => p.id !== player.id);
    const nextStarters = c.starterIds.filter((id) => id !== player.id);
    return {
      ...c,
      roster: nextRoster,
      starterIds: nextStarters.length === 11 ? nextStarters : pickBestStarters(nextRoster, c.formation),
    };
  });

  return {
    state: {
      ...state,
      clubs: updatedClubs,
      loanedOutPlayers: [
        ...(state.loanedOutPlayers ?? []),
        { player, toClubId: dest.id, toClubName: dest.name },
      ],
    },
    destinationName: dest.name,
  };
}

/** Assina Pré-Contrato (Lei Bosman, R$ 0) a partir da Rodada 20 com jogador em último ano de contrato */
export function signPreContract(
  state: GameState,
  sellerClubId: string,
  playerId: string
): GameState {
  if (state.currentRound < 20) {
    throw new Error('Pré-Contrato (Lei Bosman) libera a partir da Rodada 20.');
  }
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const sellerClub = state.clubs.find((c) => c.id === sellerClubId);
  const target = sellerClub?.roster.find((p) => p.id === playerId);
  if (!userClub || !sellerClub || !target) throw new Error('Jogador não encontrado.');
  if (target.loanedFromClubId) {
    throw new Error('Pré-Contrato não disponível para jogador emprestado.');
  }
  if (sellerClub.id === userClub.id) {
    throw new Error('Clube vendedor inválido.');
  }
  if (userClub.budget < 0) {
    throw new Error('Fair Play Financeiro: regularize o caixa negativo antes de assinar pré-contrato.');
  }
  assertSportProjectAttractiveness(userClub, target, false, sellerClub);
  if ((target.contractYears ?? 2) > 1) {
    throw new Error('Pré-Contrato só é permitido para jogadores no último ano de contrato.');
  }
  const existing = state.preContracts ?? [];
  if (existing.some((pc) => pc.playerId === playerId)) {
    throw new Error('Pré-Contrato já assinado com este jogador.');
  }

  return {
    ...state,
    preContracts: [
      ...existing,
      {
        playerId: target.id,
        playerName: target.name,
        position: target.position,
        rating: target.rating,
        fromClubId: sellerClub.id,
        fromClubName: sellerClub.name,
        toClubId: state.userClubId,
      },
    ],
  };
}
