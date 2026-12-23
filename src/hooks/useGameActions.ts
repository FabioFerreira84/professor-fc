import type { Dispatch, SetStateAction } from 'react';
import type {
  AttackFocus,
  AutoPickMode,
  Club,
  Formation,
  GameState,
  PlayStyle,
  PressingLevel,
  TicketPricing,
  WeeklyTraining,
} from '../engine/types';
import {
  acceptCareerJobOffer,
  dismissCareerOffers,
  dismissPendingCelebration,
} from '../engine/seasonEngine';
import {
  buyLoanedPlayerPermanently,
  buyPlayerFromMarket,
  loanInPlayer,
  loanOutUserPlayer,
  placeAuctionBid,
  returnLoanedPlayer,
  sellUserPlayer,
  signFreeAgent,
  signPreContract,
  signRivalYouthPlayer,
  toggleScoutWatchlist,
  withdrawFromAuction,
} from '../engine/transferMarket';
import {
  assignPlayerMentor,
  promoteYouthPlayer,
  renewPlayerContract,
  selectSponsorDeal,
  setClubTicketPricing,
  togglePlayerNotForSale,
  upgradeClubFacility,
  type FacilityKey,
} from '../engine/clubManagement';
import { pickBestStarters } from '../data/defaultPack';
import { resolveClubDilemma } from '../engine/dilemmas';
import { counterIncomingOffer, resolveIncomingOffer } from '../engine/aiClubs';
import { playChime } from '../engine/sound';
import { trackEvent } from '../engine/telemetry';
import type { InspectedPlayerContext } from '../components/PlayerSheetModal';

export interface FeedbackMessage {
  tone: 'ok' | 'err';
  text: string;
}

export interface UseGameActionsParams {
  game: GameState | null;
  userClub: Club | undefined;
  setGame: Dispatch<SetStateAction<GameState | null>>;
  setMarketFeedback: Dispatch<SetStateAction<FeedbackMessage | null>>;
  setClubFeedback: Dispatch<SetStateAction<FeedbackMessage | null>>;
  setDilemmaFeedback: Dispatch<SetStateAction<string | null>>;
  inspectedPlayer: InspectedPlayerContext | null;
  setInspectedPlayer: Dispatch<SetStateAction<InspectedPlayerContext | null>>;
  onResetToSquadTab: () => void;
  formatMoney: (value: number) => string;
}

export function useGameActions({
  game,
  userClub,
  setGame,
  setMarketFeedback,
  setClubFeedback,
  setDilemmaFeedback,
  inspectedPlayer,
  setInspectedPlayer,
  onResetToSquadTab,
  formatMoney,
}: UseGameActionsParams) {
  const updateUserClub = (updater: (club: Club) => Club) => {
    setGame((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === prev.userClubId ? updater(c) : c)),
      };
    });
  };

  // --- Gestão de Elenco & Prancheta ---
  const handleChangeFormation = (formation: Formation) => {
    updateUserClub((c) => ({
      ...c,
      formation,
      starterIds: pickBestStarters(c.roster, formation),
    }));
  };

  // No intervalo: muda apenas a formação tática sem mexer nos 11 em campo (respeita as 5 substituições FIFA)
  const handleChangeLiveFormation = (formation: Formation) => {
    updateUserClub((c) => ({ ...c, formation }));
  };

  const handleChangePlayStyle = (playStyle: PlayStyle) => {
    updateUserClub((c) => ({ ...c, playStyle }));
  };

  const handleChangePressing = (pressing: PressingLevel) => {
    updateUserClub((c) => ({ ...c, pressing }));
  };

  const handleChangeAttackFocus = (attackFocus: AttackFocus) => {
    updateUserClub((c) => ({ ...c, attackFocus }));
  };

  const handleChangeWeeklyTraining = (weeklyTraining: WeeklyTraining) => {
    updateUserClub((c) => ({ ...c, weeklyTraining }));
  };

  const handleToggleAutoSubs = () => {
    updateUserClub((c) => ({ ...c, autoSubs: !c.autoSubs }));
  };

  const handleChangeSetPieceTaker = (setPieceTakerId: string) => {
    updateUserClub((c) => ({ ...c, setPieceTakerId }));
  };

  const handleChangeCaptain = (captainId: string) => {
    updateUserClub((c) => ({ ...c, captainId }));
  };

  const handleToggleStarter = (playerId: string) => {
    updateUserClub((c) => {
      const exists = c.starterIds.includes(playerId);
      if (exists) {
        return { ...c, starterIds: c.starterIds.filter((id) => id !== playerId) };
      }
      if (c.starterIds.length >= 11) {
        return c;
      }
      return { ...c, starterIds: [...c.starterIds, playerId] };
    });
  };

  const handleAutoPick = (mode: AutoPickMode = 'FORCA') => {
    updateUserClub((c) => ({
      ...c,
      starterIds: pickBestStarters(c.roster, c.formation, mode),
    }));
  };

  // --- Dilemas & Propostas Recebidas ---
  const handleResolveDilemma = (optionId: 'A' | 'B') => {
    if (!game || !userClub) return;
    const { state: next, feedback } = resolveClubDilemma(game, optionId);
    setGame(next);
    setDilemmaFeedback(feedback);
    playChime('ok');
    trackEvent('dilemma_resolved', {
      clubId: game.userClubId,
      division: userClub.division,
      season: game.season,
      round: game.currentRound,
      meta: { dilemmaId: game.activeDilemma?.id, optionId },
    });
  };

  const handleResolveIncomingOffer = (accept: boolean) => {
    if (!game || !userClub) return;
    const { state: next, feedback } = resolveIncomingOffer(game, accept);
    setGame(next);
    setDilemmaFeedback(feedback);
    playChime(accept ? 'ok' : 'warn');
    trackEvent('market_action', {
      clubId: game.userClubId,
      division: userClub.division,
      season: game.season,
      round: game.currentRound,
      meta: { action: accept ? 'incoming_offer_accepted' : 'incoming_offer_rejected' },
    });
  };

  const handleCounterIncomingOffer = () => {
    if (!game || !userClub) return;
    const { state: next, accepted, feedback } = counterIncomingOffer(game);
    setGame(next);
    setDilemmaFeedback(feedback);
    playChime(accepted ? 'ok' : 'warn');
    trackEvent('market_action', {
      clubId: game.userClubId,
      division: userClub.division,
      season: game.season,
      round: game.currentRound,
      meta: { action: accepted ? 'counter_offer_accepted' : 'counter_offer_rejected' },
    });
  };

  // --- Mercado de Transferências ---
  const logMarketAction = (action: string, meta?: Record<string, unknown>) => {
    if (!game || !userClub) return;
    trackEvent('market_action', {
      clubId: game.userClubId,
      division: userClub.division,
      season: game.season,
      round: game.currentRound,
      meta: { action, ...meta },
    });
  };

  const handleBuyPlayer = (
    sellerClubId: string,
    playerId: string,
    swapUserPlayerId?: string
  ) => {
    if (!game) return;
    try {
      const next = buyPlayerFromMarket(game, sellerClubId, playerId, swapUserPlayerId);
      setGame(next);
      setMarketFeedback({
        tone: 'ok',
        text: 'Contratação fechada! Jogador já disponível no Vestiário.',
      });
      logMarketAction('buy', { hasSwap: Boolean(swapUserPlayerId), sellerClubId });
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro na negociação.',
      });
    }
  };

  const handleSellPlayer = (playerId: string, withResaleClause: boolean) => {
    if (!game) return;
    try {
      const { state: next, buyerName, salePrice } = sellUserPlayer(
        game,
        playerId,
        withResaleClause
      );
      setGame(next);
      setMarketFeedback({
        tone: 'ok',
        text: `Vendido para ${buyerName} por ${formatMoney(salePrice)}${withResaleClause ? ' (+20% de revenda futura)' : ''}.`,
      });
      logMarketAction('sell', { salePrice, withResaleClause });
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro na venda.',
      });
    }
  };

  const handleBidAuction = (incrementPct: number) => {
    if (!game) return;
    try {
      const next = placeAuctionBid(game, incrementPct);
      setGame(next);
      if (next.activeAuction?.status === 'WON') {
        setMarketFeedback({
          tone: 'ok',
          text: `Leilão vencido! ${next.activeAuction.player.name} reforça seu elenco.`,
        });
        logMarketAction('auction_won', { bid: next.activeAuction.currentBid });
      } else {
        setMarketFeedback({
          tone: 'ok',
          text: 'Rival cobriu seu lance! Decida se cobre novamente.',
        });
      }
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro no leilão.',
      });
    }
  };

  const handleWithdrawAuction = () => {
    setGame((prev) => (prev ? withdrawFromAuction(prev) : prev));
    setMarketFeedback({ tone: 'err', text: 'Você saiu do leilão.' });
  };

  const handleToggleWatchlist = (playerId: string) => {
    setGame((prev) => (prev ? toggleScoutWatchlist(prev, playerId) : prev));
  };

  const handleSignFreeAgent = (playerId: string) => {
    if (!game) return;
    try {
      setGame(signFreeAgent(game, playerId));
      setMarketFeedback({
        tone: 'ok',
        text: 'Agente livre assinado (com luvas de assinatura)! Já disponível no Vestiário.',
      });
      logMarketAction('free_agent');
      playChime('ok');
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro ao assinar.',
      });
    }
  };

  const handleSignRivalYouth = (sellerClubId: string, youthPlayerId: string) => {
    if (!game) return;
    try {
      setGame(signRivalYouthPlayer(game, sellerClubId, youthPlayerId));
      setMarketFeedback({
        tone: 'ok',
        text: 'Promessa Sub-19 contratada da base rival! Já disponível no seu elenco.',
      });
      logMarketAction('rival_youth', { sellerClubId });
      playChime('ok');
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro ao contratar promessa.',
      });
    }
  };

  const handleLoanIn = (sellerClubId: string, playerId: string) => {
    if (!game) return;
    try {
      setGame(loanInPlayer(game, sellerClubId, playerId));
      setMarketFeedback({
        tone: 'ok',
        text: 'Empréstimo fechado por 1 temporada! Jogador já disponível no Vestiário.',
      });
      logMarketAction('loan_in', { sellerClubId });
      playChime('ok');
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro no empréstimo.',
      });
    }
  };

  const handleLoanOut = (playerId: string) => {
    if (!game) return;
    try {
      const { state: next, destinationName } = loanOutUserPlayer(game, playerId);
      setGame(next);
      setMarketFeedback({
        tone: 'ok',
        text: `Jovem emprestado ao ${destinationName}! Voltará na virada de ano +3 a +5 mais forte.`,
      });
      logMarketAction('loan_out', { destinationName });
      playChime('ok');
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro ao emprestar.',
      });
    }
  };

  const handleReturnLoaned = (playerId: string) => {
    if (!game) return;
    try {
      const { state: next, parentClubName } = returnLoanedPlayer(game, playerId);
      setGame(next);
      setMarketFeedback({
        tone: 'ok',
        text: `Empréstimo encerrado! Jogador devolvido ao ${parentClubName} (R$ 0).`,
      });
      logMarketAction('loan_return', { parentClubName });
      playChime('ok');
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro ao devolver emprestado.',
      });
    }
  };

  const handleBuyLoaned = (playerId: string) => {
    if (!game) return;
    try {
      const { state: next, parentClubName, buyoutPrice } = buyLoanedPlayerPermanently(
        game,
        playerId
      );
      setGame(next);
      setMarketFeedback({
        tone: 'ok',
        text: `Compra definitiva fechada com ${parentClubName} por ${formatMoney(buyoutPrice)} (+3 anos de contrato)!`,
      });
      logMarketAction('loan_buyout', { parentClubName, buyoutPrice });
      playChime('ok');
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro na compra definitiva.',
      });
    }
  };

  const handleSignPreContract = (sellerClubId: string, playerId: string) => {
    if (!game) return;
    try {
      setGame(signPreContract(game, sellerClubId, playerId));
      setMarketFeedback({
        tone: 'ok',
        text: 'Pré-Contrato (Lei Bosman) assinado por R$ 0! O jogador chega na virada da temporada.',
      });
      logMarketAction('pre_contract', { sellerClubId });
      playChime('ok');
    } catch (err) {
      setMarketFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro no pré-contrato.',
      });
    }
  };

  const handleToggleTransferWindowMode = () => {
    setGame((prev) =>
      prev ? { ...prev, realisticTransferWindow: !prev.realisticTransferWindow } : prev
    );
  };

  // --- Contratos, Mentoria, Carreira & Clube ---
  const handleRenewContract = (playerId: string) => {
    if (!game) return;
    try {
      setGame(renewPlayerContract(game, playerId));
      setClubFeedback({
        tone: 'ok',
        text: 'Contrato renovado por +3 anos! Jogador satisfeito (+6 moral).',
      });
      playChime('ok');
    } catch (err) {
      setClubFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro ao renovar.',
      });
    }
  };

  const handleAcceptCareerOffer = (targetClubId: string) => {
    if (!game) return;
    try {
      setGame(acceptCareerJobOffer(game, targetClubId));
      onResetToSquadTab();
      playChime('ok');
    } catch (err) {
      setDilemmaFeedback(
        err instanceof Error ? err.message : 'Erro ao trocar de clube.'
      );
    }
  };

  const handleDismissCareerOffers = () => {
    if (!userClub) return;
    setGame((prev) => (prev ? dismissCareerOffers(prev) : prev));
    setDilemmaFeedback(`Convites recusados — você segue no comando do ${userClub.name}!`);
    playChime('ok');
  };

  const handleFinishSeasonWizard = () => {
    setGame((prev) => (prev ? dismissPendingCelebration(prev) : prev));
    onResetToSquadTab();
  };

  const handleToggleNotForSale = (playerId: string) => {
    if (!game) return;
    const next = togglePlayerNotForSale(game, playerId);
    setGame(next);
    const updatedPlayer = next.clubs
      .find((c) => c.id === next.userClubId)
      ?.roster.find((p) => p.id === playerId);
    if (updatedPlayer && inspectedPlayer && inspectedPlayer.player.id === playerId) {
      setInspectedPlayer({ ...inspectedPlayer, player: updatedPlayer });
    }
    playChime('ok');
  };

  const handleAssignMentor = (menteeId: string, mentorId: string | null) => {
    if (!game) return;
    try {
      const next = assignPlayerMentor(game, menteeId, mentorId);
      setGame(next);
      const updatedPlayer = next.clubs
        .find((c) => c.id === next.userClubId)
        ?.roster.find((p) => p.id === menteeId);
      if (updatedPlayer && inspectedPlayer && inspectedPlayer.player.id === menteeId) {
        setInspectedPlayer({ ...inspectedPlayer, player: updatedPlayer });
      }
      playChime('ok');
    } catch (err) {
      setClubFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro na mentoria.',
      });
    }
  };

  const handleUpgradeFacility = (key: FacilityKey) => {
    if (!game) return;
    try {
      setGame(upgradeClubFacility(game, key));
      setClubFeedback({ tone: 'ok', text: 'Departamento evoluído com sucesso!' });
    } catch (err) {
      setClubFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro no upgrade.',
      });
    }
  };

  const handlePromoteYouth = (youthPlayerId: string) => {
    if (!game) return;
    try {
      setGame(promoteYouthPlayer(game, youthPlayerId));
      setClubFeedback({
        tone: 'ok',
        text: 'Promessa promovida ao elenco profissional! Já disponível no Vestiário.',
      });
    } catch (err) {
      setClubFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro na promoção.',
      });
    }
  };

  const handleSelectSponsor = (sponsorId: string) => {
    if (!game) return;
    try {
      setGame(selectSponsorDeal(game, sponsorId));
      setClubFeedback({
        tone: 'ok',
        text: 'Patrocínio Master assinado! Receita entra já na próxima rodada.',
      });
    } catch (err) {
      setClubFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Erro ao assinar patrocínio.',
      });
    }
  };

  const handleChangeTicketPricing = (pricing: TicketPricing) => {
    if (!game) return;
    setGame(setClubTicketPricing(game, pricing));
  };

  return {
    updateUserClub,
    handleChangeFormation,
    handleChangeLiveFormation,
    handleChangePlayStyle,
    handleChangePressing,
    handleChangeAttackFocus,
    handleChangeWeeklyTraining,
    handleToggleAutoSubs,
    handleChangeSetPieceTaker,
    handleChangeCaptain,
    handleToggleStarter,
    handleAutoPick,
    handleResolveDilemma,
    handleResolveIncomingOffer,
    handleCounterIncomingOffer,
    handleBuyPlayer,
    handleSellPlayer,
    handleBidAuction,
    handleWithdrawAuction,
    handleToggleWatchlist,
    handleSignFreeAgent,
    handleSignRivalYouth,
    handleLoanIn,
    handleLoanOut,
    handleReturnLoaned,
    handleBuyLoaned,
    handleSignPreContract,
    handleToggleTransferWindowMode,
    handleRenewContract,
    handleAcceptCareerOffer,
    handleDismissCareerOffers,
    handleFinishSeasonWizard,
    handleToggleNotForSale,
    handleAssignMentor,
    handleUpgradeFacility,
    handlePromoteYouth,
    handleSelectSponsor,
    handleChangeTicketPricing,
  };
}
