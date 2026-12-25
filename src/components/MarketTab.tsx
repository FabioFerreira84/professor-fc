import { Fragment, useMemo, useState } from 'react';
import {
  Gavel,
  ArrowLeftRight,
  DollarSign,
  Filter,
  Tag,
  Binoculars,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import type { GameState, Player, Position, Trait } from '../engine/types';
import { TRAIT_META } from '../engine/types';
import { PlayerDataTable } from './PlayerDataTable';
import { PlayerNameButton, PosBadge, PotentialIvCell } from './PlayerPrimitives';
import {
  getFreeAgentSigningBonus,
  getLoanBuyoutPrice,
  getMarketListings,
  getMaxRecruitableRating,
  getPlayerSaleQuote,
  getRivalYouthListings,
  getTransferWindowStatus,
  type OpportunityTag,
} from '../engine/transferMarket';
import { getReputationProjection } from '../engine/seasonEngine';
import { useI18n, type TranslationKey } from '../i18n';

interface MarketTabProps {
  game: GameState;
  onBuyPlayer: (sellerClubId: string, playerId: string, swapUserPlayerId?: string) => void;
  onSellPlayer: (playerId: string, withResaleClause: boolean) => void;
  onSignFreeAgent: (playerId: string) => void;
  onSignRivalYouth: (sellerClubId: string, youthPlayerId: string) => void;
  onLoanInPlayer: (sellerClubId: string, playerId: string) => void;
  onLoanOutPlayer: (playerId: string) => void;
  onReturnLoanedPlayer?: (playerId: string) => void;
  onBuyLoanedPlayer?: (playerId: string) => void;
  onSignPreContract: (sellerClubId: string, playerId: string) => void;
  onToggleTransferWindowMode: () => void;
  onBidAuction: (incrementPct: number) => void;
  onWithdrawAuction: () => void;
  onToggleWatchlist: (playerId: string) => void;
  onInspectPlayer: (
    player: Player,
    clubName: string,
    isOwnClub: boolean,
    opportunityTag?: OpportunityTag,
    discountPct?: number
  ) => void;
  feedback?: { tone: 'ok' | 'err'; text: string } | null;
  onDismissFeedback?: () => void;
}

const OPP_BADGE: Record<OpportunityTag, { labelKey: TranslationKey; cls: string }> = {
  FIM_CONTRATO: {
    labelKey: 'mkt.oppContract',
    cls: 'bg-[#f5c542]/20 text-[#f5c542] border-[#f5c542]/40',
  },
  ENCOSTADO: {
    labelKey: 'mkt.oppBenched',
    cls: 'bg-[#38bdf8]/20 text-[#7dd3fc] border-[#38bdf8]/40',
  },
  JOIA_SUB21: {
    labelKey: 'mkt.oppU21',
    cls: 'bg-[#2e9e5b]/25 text-[#6fd193] border-[#2e9e5b]/45',
  },
};

type SortCol = 'rating' | 'potential' | 'age' | 'wage' | 'price';
type SortDir = 'asc' | 'desc';

function SortHeader({
  label,
  col,
  activeCol,
  dir,
  onSort,
  align = 'center',
  disabled = false,
  disabledTitle,
}: {
  label: string;
  col: SortCol;
  activeCol: SortCol;
  dir: SortDir;
  onSort: (col: SortCol) => void;
  align?: 'left' | 'center' | 'right';
  disabled?: boolean;
  disabledTitle?: string;
}) {
  const isActive = !disabled && activeCol === col;
  const justify =
    align === 'right' ? 'justify-end' : align === 'left' ? 'justify-start' : 'justify-center';

  return (
    <button
      type="button"
      disabled={disabled}
      title={disabled ? disabledTitle : `Ordenar por ${label}`}
      onClick={() => onSort(col)}
      className={`inline-flex items-center gap-1 uppercase transition-colors ${justify} ${
        disabled
          ? 'text-[#566b5e] cursor-not-allowed'
          : isActive
          ? 'text-[#f5c542] cursor-pointer'
          : 'text-[#7f9688] hover:text-white cursor-pointer'
      }`}
    >
      <span>{label}</span>
      {isActive ? (
        dir === 'asc' ? (
          <ArrowUp className="w-3 h-3 shrink-0" />
        ) : (
          <ArrowDown className="w-3 h-3 shrink-0" />
        )
      ) : (
        <ArrowUpDown className="w-3 h-3 shrink-0 opacity-60" />
      )}
    </button>
  );
}

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(2)}M`;
  return `R$ ${Math.round(v / 1_000)}k`;
}

export function MarketTab({
  game,
  onBuyPlayer,
  onSellPlayer,
  onSignFreeAgent,
  onSignRivalYouth,
  onLoanInPlayer,
  onLoanOutPlayer,
  onReturnLoanedPlayer,
  onBuyLoanedPlayer,
  onSignPreContract,
  onToggleTransferWindowMode,
  onBidAuction,
  onWithdrawAuction,
  onToggleWatchlist,
  onInspectPlayer,
  feedback,
  onDismissFeedback,
}: MarketTabProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'buy' | 'free' | 'youth' | 'scout' | 'sell'>('buy');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [traitFilter, setTraitFilter] = useState<'ALL' | Trait>('ALL');
  const [onlyBargains, setOnlyBargains] = useState<boolean>(false);
  const [negotiatingId, setNegotiatingId] = useState<string | null>(null);
  const [swapPlayerId, setSwapPlayerId] = useState<string>('');
  const [withResale, setWithResale] = useState<boolean>(true);
  const [sortCol, setSortCol] = useState<SortCol>('rating');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const userClub = game.clubs.find((c) => c.id === game.userClubId)!;
  const starterSet = useMemo(() => new Set(userClub.starterIds), [userClub.starterIds]);
  const swapBench = useMemo(
    () =>
      userClub.roster
        .filter((p) => !starterSet.has(p.id) && !p.loanedFromClubId)
        .sort((a, b) => a.rating - b.rating || b.age - a.age),
    [userClub.roster, starterSet]
  );
  const swapStarters = useMemo(
    () =>
      userClub.roster
        .filter((p) => starterSet.has(p.id) && !p.loanedFromClubId)
        .sort((a, b) => a.rating - b.rating),
    [userClub.roster, starterSet]
  );
  const formatSwapOptionLabel = (up: Player, tag: 'RES' | 'TIT') => {
    const contractFactor = (up.contractYears ?? 3) <= 1 ? 0.65 : 1.0;
    const credit = Math.round((up.value * contractFactor * 0.85) / 10_000) * 10_000;
    const flags: string[] = [];
    if (up.injuryProne === 'VIDRO') flags.push('VIDRO');
    if (up.age >= 33) flags.push('VET');
    const flagSuffix = flags.length > 0 ? ` [${flags.join('/')}]` : '';
    return `[${tag}] ${up.position} · ${up.name} (FOR ${up.rating} · ${up.age}a${flagSuffix} · abate ${fmtMoney(credit)})`;
  };
  const scoutingLevel = userClub.facilities?.scouting ?? 1;
  const watchlistSet = useMemo(() => new Set(game.scoutWatchlist ?? []), [game.scoutWatchlist]);
  const freeAgents = game.freeAgents ?? [];
  const listings = useMemo(() => getMarketListings(game), [game]);
  const rivalYouth = useMemo(() => getRivalYouthListings(game), [game]);
  const windowStatus = getTransferWindowStatus(game);
  const preContractIds = useMemo(
    () => new Set((game.preContracts ?? []).map((pc) => pc.playerId)),
    [game.preContracts]
  );

  function handleSort(col: SortCol) {
    if (col === 'potential' && scoutingLevel < 2 && mode !== 'sell') return;
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortCol(col);
    // Padrão inteligente: idade e preço começam do menor; força, potencial e salário do maior
    if (col === 'age') {
      setSortDir('asc');
    } else if (col === 'price') {
      setSortDir(mode === 'sell' ? 'desc' : 'asc');
    } else {
      setSortDir('desc');
    }
  }

  const effectiveSortCol: SortCol =
    sortCol === 'potential' && scoutingLevel < 2 && mode !== 'sell' ? 'rating' : sortCol;

  const scoutListings = useMemo(
    () => listings.filter((l) => watchlistSet.has(l.player.id)),
    [listings, watchlistSet]
  );

  const allFilteredListings = useMemo(() => {
    const base = mode === 'scout' ? scoutListings : listings;
    const mult = sortDir === 'asc' ? 1 : -1;
    return base
      .filter((l) => (posFilter === 'ALL' ? true : l.player.position === posFilter))
      .filter((l) => (traitFilter === 'ALL' ? true : l.player.trait === traitFilter))
      .filter((l) => (onlyBargains ? Boolean(l.opportunityTag) : true))
      .sort((a, b) => {
        let diff = 0;
        if (effectiveSortCol === 'rating') diff = a.player.rating - b.player.rating;
        else if (effectiveSortCol === 'potential') diff = a.player.potential - b.player.potential;
        else if (effectiveSortCol === 'age') diff = a.player.age - b.player.age;
        else diff = a.askingPrice - b.askingPrice;
        if (diff !== 0) return diff * mult;
        return b.player.rating - a.player.rating;
      });
  }, [mode, scoutListings, listings, posFilter, traitFilter, onlyBargains, effectiveSortCol, sortDir]);

  const filteredListings = useMemo(() => allFilteredListings.slice(0, 45), [allFilteredListings]);

  const sortedFreeAgents = useMemo(() => {
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...freeAgents].sort((a, b) => {
      let diff = 0;
      if (effectiveSortCol === 'rating') diff = a.rating - b.rating;
      else if (effectiveSortCol === 'potential') diff = a.potential - b.potential;
      else if (effectiveSortCol === 'age') diff = a.age - b.age;
      else diff = a.wage - b.wage;
      if (diff !== 0) return diff * mult;
      return b.rating - a.rating;
    });
  }, [freeAgents, effectiveSortCol, sortDir]);

  const sortedSellRoster = useMemo(() => {
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...userClub.roster].sort((a, b) => {
      let diff = 0;
      if (effectiveSortCol === 'age') diff = a.age - b.age;
      else if (effectiveSortCol === 'potential') diff = a.potential - b.potential;
      else if (effectiveSortCol === 'wage') diff = a.wage - b.wage;
      else if (effectiveSortCol === 'price') diff = a.value - b.value;
      else diff = a.rating - b.rating;
      if (diff !== 0) return diff * mult;
      return b.rating - a.rating;
    });
  }, [userClub.roster, effectiveSortCol, sortDir]);

  const avgRosterWage = useMemo(
    () =>
      userClub.roster.reduce((sum, p) => sum + p.wage, 0) / Math.max(1, userClub.roster.length),
    [userClub.roster]
  );

  const auction = game.activeAuction;
  const nextBid10 = auction ? Math.round((auction.currentBid * 1.1) / 10_000) * 10_000 : 0;
  const nextBid20 = auction ? Math.round((auction.currentBid * 1.2) / 10_000) * 10_000 : 0;

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-md border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.tone === 'ok'
              ? 'bg-[#2e9e5b]/20 border-[#2e9e5b] text-[#c9f0d8]'
              : 'bg-[#dc3545]/20 border-[#dc3545] text-[#f8c2c7]'
          }`}
        >
          <span>{feedback.text}</span>
          {onDismissFeedback && (
            <button
              type="button"
              onClick={onDismissFeedback}
              aria-label="Fechar aviso"
              className="text-current/70 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Plantão da Janela (Movimentações dos Clubes IA) */}
      {(game.marketNews?.length ?? 0) > 0 && (
        <div className="bg-[#0e1712] border border-[#24362b] rounded-md px-3.5 py-2.5">
          <div className="text-[10px] font-scoreboard font-bold uppercase text-[#f5c542] mb-1">
            {t('mkt.newsTitle')}
          </div>
          <ul className="space-y-0.5 text-[11px] text-[#cdd8d1]">
            {game.marketNews!.slice(0, 3).map((line, idx) => (
              <li key={idx} className="truncate">• {line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Leilão Relâmpago */}
      {auction && (
        <div className="bg-[#16221b] border-l-4 border-l-[#f5c542] border border-[#2d4235] rounded-md p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              <Gavel className="w-4 h-4 text-[#f5c542]" />
              <h3 className="font-display text-lg font-extrabold uppercase tracking-wider text-[#f5c542]">
                {t('mkt.auctionTitle', { round: auction.round })}
              </h3>
              <span className="text-[10px] font-scoreboard px-2 py-0.5 rounded-xs bg-[#0d1510] border border-[#24362b] text-[#cdd8d1]">
                {t('mkt.bidStep', { step: auction.step })}
              </span>
            </div>
            <span className="text-xs font-scoreboard text-[#8ea396]">
              {t('mkt.cashAvail')} <strong className="text-[#6fd193]">{fmtMoney(userClub.budget)}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0d1510] border border-[#24362b] rounded p-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#24362b] text-white">
                  {auction.player.position}
                </span>
                <span className="font-bold text-white text-base">{auction.player.name}</span>
                <span className="font-scoreboard text-sm font-bold text-[#f5c542]">
                  FOR {auction.player.rating}
                </span>
                <span className="text-xs text-[#8ea396]">
                  · {auction.player.age} anos (Pot. {auction.player.potential}) · {TRAIT_META[auction.player.trait].label}
                </span>
              </div>
              <div className="text-xs text-[#8ea396] mt-1">
                {t('mkt.sellerBidder', {
                  seller: auction.sellerClubName,
                  bid: fmtMoney(auction.currentBid),
                  bidder: auction.highestBidderName,
                })}
              </div>
            </div>

            {auction.status === 'OPEN' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => onBidAuction(0.1)}
                  disabled={userClub.budget < nextBid10}
                  className="px-3 py-2 rounded bg-[#f5c542] hover:bg-[#ffd257] disabled:opacity-40 text-[#0b120e] font-scoreboard text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  {t('mkt.bidCover', { amount: fmtMoney(nextBid10) })}
                </button>
                <button
                  onClick={() => onBidAuction(0.2)}
                  disabled={userClub.budget < nextBid20}
                  className="px-3 py-2 rounded bg-[#2e9e5b] hover:bg-[#36b86a] disabled:opacity-40 text-[#0b120e] font-scoreboard text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  {t('mkt.bidStrong', { amount: fmtMoney(nextBid20) })}
                </button>
                <button
                  onClick={onWithdrawAuction}
                  className="px-3 py-2 rounded bg-[#1a2920] hover:bg-[#24382c] text-[#9ab0a2] text-xs font-semibold border border-[#2d4235] cursor-pointer"
                >
                  {t('mkt.withdraw')}
                </button>
              </div>
            ) : auction.status === 'WON' ? (
              <span className="px-3 py-1.5 rounded bg-[#2e9e5b]/25 border border-[#2e9e5b] text-[#6fd193] text-xs font-bold">
                {t('mkt.auctionWon', { amount: fmtMoney(auction.currentBid) })}
              </span>
            ) : (
              <span className="px-3 py-1.5 rounded bg-[#24362b] text-[#8ea396] text-xs font-semibold">
                {t('mkt.auctionEnded', { bidder: auction.highestBidderName })}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Seletor Comprar / Lista do Scout / Vender */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto bg-[#121c16] border border-[#24362b] rounded p-1 gap-1 sm:gap-0">
          <button
            onClick={() => setMode('buy')}
            className={`px-3 py-2 sm:py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer ${
              mode === 'buy' ? 'bg-[#f5c542] text-[#0b120e]' : 'text-[#8ea396] hover:text-white'
            }`}
          >
            {t('mkt.tabBuy')}
          </button>
          <button
            onClick={() => setMode('free')}
            className={`px-3 py-2 sm:py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer ${
              mode === 'free' ? 'bg-[#f5c542] text-[#0b120e]' : 'text-[#6fd193] hover:text-white'
            }`}
          >
            {t('mkt.tabFree', { count: freeAgents.length })}
          </button>
          <button
            onClick={() => setMode('youth')}
            className={`px-3 py-2 sm:py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer ${
              mode === 'youth' ? 'bg-[#f5c542] text-[#0b120e]' : 'text-[#7dd3fc] hover:text-white'
            }`}
          >
            {t('mkt.tabYouth', { count: rivalYouth.length })}
          </button>
          <button
            onClick={() => setMode('scout')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer ${
              mode === 'scout' ? 'bg-[#f5c542] text-[#0b120e]' : 'text-[#8ea396] hover:text-white'
            }`}
          >
            <Binoculars className="w-3.5 h-3.5" />
            {t('mkt.tabScout', { count: scoutListings.length })}
          </button>
          <button
            onClick={() => setMode('sell')}
            className={`px-3 py-2 sm:py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer ${
              mode === 'sell' ? 'bg-[#f5c542] text-[#0b120e]' : 'text-[#8ea396] hover:text-white'
            }`}
          >
            {t('mkt.tabSell', { count: userClub.roster.length })}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-scoreboard">
          {(() => {
            const repProj = getReputationProjection(game, userClub);
            return (
              <span className="px-2.5 py-1 rounded border text-[10px] font-bold bg-[#0e1712] border-[#24362b] text-[#f5c542]">
                Rep. {userClub.reputation}
                {repProj.delta !== 0 && (
                  <span className={repProj.delta > 0 ? ' text-[#6fd193]' : ' text-[#f07b86]'}>
                    {' '}→ {repProj.projected} ({repProj.delta > 0 ? '+' : ''}{repProj.delta})
                  </span>
                )}
                {' '}· máx. FOR {getMaxRecruitableRating(userClub, false)} (emp. {getMaxRecruitableRating(userClub, true)})
              </span>
            );
          })()}
          <button
            onClick={onToggleTransferWindowMode}
            title={t('mkt.windowTitle')}
            className={`px-2.5 py-1 rounded border text-[10px] font-bold cursor-pointer ${
              windowStatus.isDeadlineDay
                ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e] animate-pulse'
                : !windowStatus.open
                ? 'bg-[#dc3545]/20 border-[#dc3545]/50 text-[#f07b86]'
                : 'bg-[#0e1712] border-[#24362b] text-[#8ea396] hover:text-white'
            }`}
          >
            {windowStatus.label}
          </button>
          {(game.loanedOutPlayers?.length ?? 0) > 0 && (
            <span className="text-[10px] text-[#7dd3fc]">
              {t('mkt.loanedCount')} <strong>{game.loanedOutPlayers!.length}</strong>
            </span>
          )}
          {(game.preContracts?.length ?? 0) > 0 && (
            <span className="text-[10px] text-[#6fd193]">
              {t('mkt.preContracts')} <strong>{game.preContracts!.length}</strong>
            </span>
          )}
          {(game.resaleClauses?.length ?? 0) > 0 && (
            <span className="text-[10px] text-[#8ea396]">
              {t('mkt.resaleClauses')} <strong className="text-[#f5c542]">{game.resaleClauses!.length}</strong>
            </span>
          )}
        </div>
      </div>

      {mode === 'youth' ? (
        /* Olheiro de Base Rival Sub-19 (desbloqueia em Olheiros Nv 3+) */
        <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-base font-extrabold uppercase tracking-wider text-[#7dd3fc]">
              {t('mkt.rivalYouthTitle', { count: rivalYouth.length })}
            </span>
            <span className="text-[11px] text-[#8ea396]">
              {t('mkt.rivalYouthHint')}
            </span>
          </div>

          {scoutingLevel < 3 ? (
            <div className="p-8 text-center space-y-2">
              <div className="font-display text-lg font-extrabold uppercase text-[#f5c542]">
                {t('mkt.scoutLv3Req', { lv: scoutingLevel })}
              </div>
              <p className="text-xs text-[#8ea396] max-w-md mx-auto">
                {t('mkt.scoutLv3Desc')}
              </p>
            </div>
          ) : (
            <PlayerDataTable
              rows={rivalYouth.slice(0, 35)}
              rowKey={(item) => item.player.id}
              emptyMessage={t('mkt.rivalYouthEmpty')}
              renderMobileCard={(item) => (
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <PosBadge position={item.player.position} />
                      <PlayerNameButton
                        player={item.player}
                        onInspect={() => onInspectPlayer(item.player, `${item.clubName} (Sub-19)`, false)}
                        className="text-sm truncate"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 text-[11px] font-scoreboard text-[#8ea396] flex-wrap">
                      <span>{item.clubShortName}</span>
                      <span>·</span>
                      <span className="text-[#f5c542] font-bold">FOR {item.player.rating}</span>
                      <span>·</span>
                      <PotentialIvCell player={item.player} scoutingLevel={scoutingLevel} compact />
                      <span>·</span>
                      <span>{item.player.age}a</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <div className="font-scoreboard text-xs font-bold text-[#7dd3fc]">
                      {fmtMoney(item.compensationFee)}
                    </div>
                    <button
                      disabled={userClub.budget < item.compensationFee}
                      onClick={() => onSignRivalYouth(item.clubId, item.player.id)}
                      className="px-2.5 py-1.5 rounded bg-[#38bdf8]/20 hover:bg-[#38bdf8]/35 disabled:opacity-40 border border-[#38bdf8]/50 text-[11px] font-bold text-[#7dd3fc] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Contratar
                    </button>
                  </div>
                </div>
              )}
              columns={[
                {
                  key: 'pos',
                  header: 'Pos',
                  sortValue: (i) => i.player.position,
                  render: (i) => <PosBadge position={i.player.position} />,
                },
                {
                  key: 'name',
                  header: 'Promessa Sub-19',
                  sortValue: (i) => i.player.name,
                  render: (i) => (
                    <PlayerNameButton
                      player={i.player}
                      onInspect={() => onInspectPlayer(i.player, `${i.clubName} (Sub-19)`, false)}
                    />
                  ),
                },
                {
                  key: 'club',
                  header: 'Base',
                  sortValue: (i) => i.clubShortName,
                  render: (i) => <span className="text-xs text-[#8ea396]">{i.clubShortName}</span>,
                },
                {
                  key: 'rating',
                  header: 'Força',
                  align: 'center',
                  sortValue: (i) => i.player.rating,
                  render: (i) => <span className="font-scoreboard font-bold text-[#f5c542]">{i.player.rating}</span>,
                },
                {
                  key: 'pot',
                  header: 'Potencial & IV',
                  align: 'center',
                  sortValue: (i) => i.player.potential,
                  render: (i) => <PotentialIvCell player={i.player} scoutingLevel={scoutingLevel} />,
                },
                {
                  key: 'age',
                  header: 'Idade',
                  align: 'center',
                  sortValue: (i) => i.player.age,
                  render: (i) => <span className="font-scoreboard text-xs text-[#8ea396]">{i.player.age}</span>,
                },
                {
                  key: 'trait',
                  header: 'Perfil',
                  render: (i) => <span className="text-xs text-[#cdd8d1]">{TRAIT_META[i.player.trait].label}</span>,
                },
                {
                  key: 'fee',
                  header: 'Taxa Formação',
                  align: 'right',
                  sortValue: (i) => i.compensationFee,
                  render: (i) => (
                    <span className="font-scoreboard text-xs font-bold text-[#7dd3fc]">
                      {fmtMoney(i.compensationFee)}
                    </span>
                  ),
                },
                {
                  key: 'action',
                  header: 'Ação',
                  align: 'right',
                  render: (i) => (
                    <button
                      disabled={userClub.budget < i.compensationFee}
                      onClick={() => onSignRivalYouth(i.clubId, i.player.id)}
                      className="px-2.5 py-1 rounded bg-[#38bdf8]/20 hover:bg-[#38bdf8]/35 disabled:opacity-40 border border-[#38bdf8]/50 text-[11px] font-bold text-[#7dd3fc] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Contratar
                    </button>
                  ),
                },
              ]}
            />
          )}
          {scoutingLevel >= 3 && rivalYouth.length > 35 && (
            <div className="px-4 py-2 border-t border-[#24362b] bg-[#0e1712] text-[11px] font-scoreboard text-[#8ea396]">
              Mostrando 35 de {rivalYouth.length} promessas Sub-19 (ordenadas por potencial).
            </div>
          )}
        </div>
      ) : mode === 'free' ? (
        /* Jogadores Sem Contrato — R$ 0 de transferência, paga só salário */
        <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-base font-extrabold uppercase tracking-wider text-[#6fd193]">
              {t('mkt.freeTitle', { count: freeAgents.length })}
            </span>
            <span className="text-[11px] text-[#8ea396]">
              {t('mkt.freeHint')}
            </span>
          </div>
          <PlayerDataTable
            rows={sortedFreeAgents}
            rowKey={(p) => p.id}
            emptyMessage={t('mkt.freeEmpty')}
            renderMobileCard={(p) => (
              <div className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <PosBadge position={p.position} />
                    <PlayerNameButton
                      player={p}
                      onInspect={() => onInspectPlayer(p, 'Sem Clube (Livre)', false)}
                      className="text-sm truncate"
                    />
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] font-scoreboard text-[#8ea396] flex-wrap">
                    <span className="text-[#f5c542] font-bold">FOR {p.rating}</span>
                    <span>·</span>
                    <PotentialIvCell player={p} scoutingLevel={scoutingLevel} compact />
                    <span>·</span>
                    <span>{p.age}a</span>
                    <span>·</span>
                    <span className="text-[#cdd8d1] font-sans">{TRAIT_META[p.trait].label}</span>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="text-[11px] font-scoreboard text-[#cdd8d1] font-bold">
                    {fmtMoney(p.wage)}/r
                  </div>
                  <button
                    onClick={() => onSignFreeAgent(p.id)}
                    className="px-2.5 py-1.5 rounded bg-[#2e9e5b]/25 border border-[#2e9e5b] text-[11px] font-bold text-[#c9f0d8] cursor-pointer"
                  >
                    Luvas {fmtMoney(getFreeAgentSigningBonus(p))}
                  </button>
                </div>
              </div>
            )}
            columns={[
              {
                key: 'pos',
                header: 'Pos',
                sortValue: (p) => p.position,
                render: (p) => <PosBadge position={p.position} />,
              },
              {
                key: 'name',
                header: 'Jogador',
                sortValue: (p) => p.name,
                render: (p) => (
                  <PlayerNameButton
                    player={p}
                    onInspect={() => onInspectPlayer(p, 'Sem Clube (Livre)', false)}
                  />
                ),
              },
              {
                key: 'rating',
                header: 'Força',
                align: 'center',
                sortValue: (p) => p.rating,
                render: (p) => <span className="font-scoreboard font-bold text-[#f5c542]">{p.rating}</span>,
              },
              {
                key: 'pot',
                header: 'Potencial & IV',
                align: 'center',
                sortValue: scoutingLevel >= 2 ? (p) => p.potential : undefined,
                render: (p) => <PotentialIvCell player={p} scoutingLevel={scoutingLevel} />,
              },
              {
                key: 'age',
                header: 'Idade',
                align: 'center',
                sortValue: (p) => p.age,
                render: (p) => <span className="font-scoreboard text-xs text-[#8ea396]">{p.age}</span>,
              },
              {
                key: 'trait',
                header: 'Perfil',
                render: (p) => <span className="text-xs text-[#cdd8d1]">{TRAIT_META[p.trait].label}</span>,
              },
              {
                key: 'wage',
                header: 'Salário/R',
                align: 'right',
                sortValue: (p) => p.wage,
                render: (p) => (
                  <span className="font-scoreboard text-xs font-bold text-[#cdd8d1]">{fmtMoney(p.wage)}</span>
                ),
              },
              {
                key: 'action',
                header: 'Ação',
                align: 'right',
                render: (p) => (
                  <button
                    onClick={() => onSignFreeAgent(p.id)}
                    className="px-2.5 py-1 rounded bg-[#2e9e5b]/25 hover:bg-[#2e9e5b]/40 border border-[#2e9e5b] text-[11px] font-bold text-[#c9f0d8] cursor-pointer"
                  >
                    Luvas {fmtMoney(getFreeAgentSigningBonus(p))}
                  </button>
                ),
              },
            ]}
          />
        </div>
      ) : mode === 'buy' || mode === 'scout' ? (
        <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
          {/* Filtros */}
          <div className="px-4 py-3 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-scoreboard text-[#7f9688]">
              <Filter className="w-3.5 h-3.5" /> POS:
            </div>
            <div className="flex gap-1">
              {(['ALL', 'GOL', 'DEF', 'MEI', 'ATA'] as const).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setPosFilter(pos)}
                  className={`px-2 py-1 rounded text-[11px] font-scoreboard font-bold border cursor-pointer ${
                    posFilter === pos
                      ? 'bg-[#2e9e5b]/30 border-[#2e9e5b] text-white'
                      : 'bg-[#0d1510] border-[#24362b] text-[#8ea396]'
                  }`}
                >
                  {pos === 'ALL' ? t('mkt.filterAll') : pos}
                </button>
              ))}
            </div>

            <button
              onClick={() => setOnlyBargains((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-scoreboard font-bold border cursor-pointer transition-colors ${
                onlyBargains
                  ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                  : 'bg-[#0d1510] border-[#24362b] text-[#f5c542] hover:border-[#f5c542]'
              }`}
            >
              <Tag className="w-3 h-3" />
              {t('mkt.onlyBargains')}
            </button>

            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-[11px] font-scoreboard text-[#7f9688]">{t('mkt.traitFilter')}</span>
              <select
                value={traitFilter}
                onChange={(e) => setTraitFilter(e.target.value as 'ALL' | Trait)}
                className="bg-[#0d1510] border border-[#24362b] rounded px-2 py-1 text-xs text-white"
              >
                <option value="ALL">{t('mkt.allTraits')}</option>
                {(Object.keys(TRAIT_META) as Trait[]).map((t) => (
                  <option key={t} value={t}>
                    {TRAIT_META[t].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Barra de Ordenação + Cards (Mobile) */}
          <div className="md:hidden">
            <div className="px-3 py-2 border-b border-[#24362b] bg-[#0d1510] flex items-center justify-between text-[11px] font-scoreboard">
              <SortHeader label="Força" col="rating" activeCol={effectiveSortCol} dir={sortDir} onSort={handleSort} />
              <SortHeader
                label="Pot."
                col="potential"
                activeCol={effectiveSortCol}
                dir={sortDir}
                onSort={handleSort}
                disabled={scoutingLevel < 2}
                disabledTitle="Olheiros Nv 2"
              />
              <SortHeader label="Idade" col="age" activeCol={effectiveSortCol} dir={sortDir} onSort={handleSort} />
              <SortHeader label="Pedida" col="price" activeCol={effectiveSortCol} dir={sortDir} onSort={handleSort} />
            </div>
            {filteredListings.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#7f9688]">
                {mode === 'scout'
                  ? 'Sua Lista do Scout está vazia. Toque no binóculo ou em "Acompanhar" na ficha do jogador.'
                  : 'Nenhum jogador encontrado com esses filtros.'}
              </p>
            ) : (
              <div className="divide-y divide-[#1d2b22]">
                {filteredListings.map((item) => {
                  const isOpen = negotiatingId === item.player.id;
                  const isWatched = watchlistSet.has(item.player.id);
                  const chosenSwap = userClub.roster.find((p) => p.id === swapPlayerId);
                  const swapCredit = chosenSwap
                    ? Math.round((chosenSwap.value * 0.85) / 10_000) * 10_000
                    : 0;
                  const finalCash = Math.max(0, item.askingPrice - swapCredit);

                  return (
                    <div key={item.player.id} className="p-3 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              onClick={() => onToggleWatchlist(item.player.id)}
                              className={`p-1 rounded cursor-pointer ${
                                isWatched ? 'text-[#f5c542] bg-[#f5c542]/15' : 'text-[#566b5e]'
                              }`}
                              title={isWatched ? 'Remover do Scout' : 'Acompanhar no Scout'}
                            >
                              <Binoculars className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#1e2d24] text-[#9ab0a2]">
                              {item.player.position}
                            </span>
                            <button
                              onClick={() =>
                                onInspectPlayer(
                                  item.player,
                                  item.clubName,
                                  false,
                                  item.opportunityTag,
                                  item.discountPct
                                )
                              }
                              className="text-sm font-semibold text-white hover:text-[#f5c542] underline decoration-[#3b5244] underline-offset-2 text-left"
                            >
                              {item.player.name}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 text-[11px] font-scoreboard text-[#8ea396] flex-wrap">
                            <span>{item.clubShortName}</span>
                            <span>·</span>
                            <span className="text-[#f5c542] font-bold">FOR {item.player.rating}</span>
                            <span>·</span>
                            <span>
                              POT{' '}
                              {scoutingLevel >= 2 ? (
                                <strong className="text-[#6fd193]">{item.player.potential}</strong>
                              ) : (
                                '?'
                              )}
                            </span>
                            <span>·</span>
                            <span>{item.player.age}a</span>
                            <span>·</span>
                            <span className="font-sans text-[#cdd8d1]">{TRAIT_META[item.player.trait].label}</span>
                          </div>
                          {item.opportunityTag && (
                            <span
                              className={`inline-block mt-1 text-[9px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs border ${OPP_BADGE[item.opportunityTag].cls}`}
                            >
                              {t(OPP_BADGE[item.opportunityTag].labelKey)}
                            </span>
                          )}
                        </div>

                        <div className="text-right shrink-0 space-y-1">
                          <div className="font-scoreboard text-xs font-bold">
                            {item.discountPct > 0 && (
                              <div className="text-[10px] text-[#6b8073] line-through">
                                {fmtMoney(item.basePrice)}
                              </div>
                            )}
                            <span className={item.discountPct > 0 ? 'text-[#6fd193]' : 'text-white'}>
                              {fmtMoney(item.askingPrice)}
                            </span>
                          </div>
                          <button
                            onClick={() => {
                              setNegotiatingId(isOpen ? null : item.player.id);
                              setSwapPlayerId('');
                            }}
                            className="px-3 py-1.5 rounded bg-[#1a2b21] border border-[#2e4d3a] text-[11px] font-bold text-[#6fd193] cursor-pointer"
                          >
                            {isOpen ? t('common.close') : t('mkt.negotiate')}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="border border-[#2e4d3a] rounded p-3 bg-[#0e1812] space-y-2.5">
                          <div className="text-xs font-bold text-[#f5c542] inline-flex items-center gap-1.5">
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            Incluir jogador na troca (opcional):
                          </div>
                          <select
                            value={swapPlayerId}
                            onChange={(e) => setSwapPlayerId(e.target.value)}
                            className="w-full bg-[#0b120e] border border-[#24362b] rounded px-2 py-2 text-xs text-white"
                          >
                            <option value="">Sem troca (somente dinheiro)</option>
                            {swapBench.length > 0 && (
                              <optgroup label="Reservas / Negociáveis">
                                {swapBench.map((up) => (
                                  <option key={up.id} value={up.id}>
                                    {formatSwapOptionLabel(up, 'RES')}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {swapStarters.length > 0 && (
                              <optgroup label="Titulares em Campo (cuidado!)">
                                {swapStarters.map((up) => (
                                  <option key={up.id} value={up.id}>
                                    {formatSwapOptionLabel(up, 'TIT')}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-xs font-scoreboard">
                              Total:{' '}
                              <strong className={userClub.budget >= finalCash ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                                {fmtMoney(finalCash)}
                              </strong>
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {game.currentRound >= 20 &&
                                (item.player.contractYears ?? 2) <= 1 &&
                                !preContractIds.has(item.player.id) && (
                                  <button
                                    onClick={() => {
                                      onSignPreContract(item.clubId, item.player.id);
                                      setNegotiatingId(null);
                                    }}
                                    className="px-2.5 py-2 rounded bg-[#2e9e5b]/25 border border-[#2e9e5b] text-[#6fd193] font-bold text-[11px] cursor-pointer"
                                  >
                                    Pré-Contrato (R$ 0)
                                  </button>
                                )}
                              <button
                                disabled={!windowStatus.open}
                                onClick={() => {
                                  onLoanInPlayer(item.clubId, item.player.id);
                                  setNegotiatingId(null);
                                }}
                                className="px-2.5 py-2 rounded bg-[#38bdf8]/20 disabled:opacity-40 border border-[#38bdf8]/50 text-[#7dd3fc] font-bold text-[11px] cursor-pointer"
                              >
                                Empréstimo ({fmtMoney(Math.max(50_000, Math.round((item.player.value * 0.15) / 10_000) * 10_000))})
                              </button>
                              <button
                                disabled={!windowStatus.open || userClub.budget < finalCash}
                                onClick={() => {
                                  onBuyPlayer(item.clubId, item.player.id, swapPlayerId || undefined);
                                  setNegotiatingId(null);
                                  setSwapPlayerId('');
                                }}
                                className="px-3.5 py-2 rounded bg-[#f5c542] disabled:opacity-40 text-[#0b120e] font-bold text-xs cursor-pointer"
                              >
                                Comprar
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tabela Completa (Desktop) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#24362b] text-[11px] font-scoreboard uppercase text-[#7f9688] bg-[#0d1510]">
                  <th className="py-2 px-3 text-left">{t('squad.colPos')}</th>
                  <th className="py-2 px-3 text-left">{t('squad.colPlayer')}</th>
                  <th className="py-2 px-2 text-left">{t('std.colClub')}</th>
                  <th className="py-2 px-2 text-center">
                    <SortHeader label={t('squad.colRating')} col="rating" activeCol={effectiveSortCol} dir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="py-2 px-2 text-center">
                    <SortHeader
                      label={t('squad.sortPot')}
                      col="potential"
                      activeCol={effectiveSortCol}
                      dir={sortDir}
                      onSort={handleSort}
                      disabled={scoutingLevel < 2}
                    />
                  </th>
                  <th className="py-2 px-2 text-center">
                    <SortHeader label={t('squad.colAge')} col="age" activeCol={effectiveSortCol} dir={sortDir} onSort={handleSort} />
                  </th>
                  <th className="py-2 px-2 text-left">{t('squad.colTrait')}</th>
                  <th className="py-2 px-2 text-center">{t('squad.colStamina')}</th>
                  <th className="py-2 px-3 text-right">
                    <SortHeader label={t('mkt.colPrice')} col="price" activeCol={effectiveSortCol} dir={sortDir} onSort={handleSort} align="right" />
                  </th>
                  <th className="py-2 px-3 text-right">{t('club.colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1d2b22]">
                {filteredListings.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-xs text-[#7f9688]">
                      {mode === 'scout' ? t('mkt.scoutEmpty') : t('mkt.filterEmpty')}
                    </td>
                  </tr>
                ) : (
                  filteredListings.map((item) => {
                  const isOpen = negotiatingId === item.player.id;
                  const isWatched = watchlistSet.has(item.player.id);
                  const chosenSwap = userClub.roster.find((p) => p.id === swapPlayerId);
                  const swapCredit = chosenSwap
                    ? Math.round((chosenSwap.value * 0.85) / 10_000) * 10_000
                    : 0;
                  const finalCash = Math.max(0, item.askingPrice - swapCredit);

                  return (
                    <Fragment key={item.player.id}>
                      <tr className="hover:bg-[#16231b]">
                        <td className="py-2 px-3 font-scoreboard text-xs font-bold text-[#9ab0a2]">
                          {item.player.position}
                        </td>
                        <td className="py-2 px-3 font-medium text-white">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              onClick={() => onToggleWatchlist(item.player.id)}
                              title={isWatched ? 'Remover da Lista do Scout' : 'Acompanhar na Lista do Scout'}
                              className={`p-1 rounded cursor-pointer transition-colors ${
                                isWatched
                                  ? 'text-[#f5c542] bg-[#f5c542]/15'
                                  : 'text-[#566b5e] hover:text-[#cdd8d1]'
                              }`}
                            >
                              <Binoculars className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                onInspectPlayer(
                                  item.player,
                                  item.clubName,
                                  false,
                                  item.opportunityTag,
                                  item.discountPct
                                )
                              }
                              className="hover:text-[#f5c542] underline decoration-[#3b5244] underline-offset-2 text-left cursor-pointer"
                            >
                              {item.player.name}
                            </button>
                            {item.opportunityTag && (
                              <span
                                className={`text-[9px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs border ${OPP_BADGE[item.opportunityTag].cls}`}
                              >
                                {t(OPP_BADGE[item.opportunityTag].labelKey)}
                              </span>
                            )}
                            {mode === 'scout' && userClub.budget >= item.askingPrice && (
                              <span className="text-[9px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#2e9e5b]/25 text-[#6fd193]">
                                {t('mkt.fitsBudget')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-xs text-[#8ea396]">{item.clubShortName}</td>
                        <td className="py-2 px-2 text-center font-scoreboard font-bold text-[#f5c542]">
                          {item.player.rating}
                        </td>
                        <td className="py-2 px-2 text-center font-scoreboard text-xs">
                          {scoutingLevel >= 2 ? (
                            <span className="text-[#6fd193] font-bold">{item.player.potential}</span>
                          ) : (
                            <span className="text-[#566b5e]" title="Evolua Olheiros para Nv 2 na aba Clube">?</span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-center font-scoreboard text-xs text-[#8ea396]">
                          {item.player.age}
                        </td>
                        <td className="py-2 px-2 text-xs text-[#cdd8d1]">
                          {TRAIT_META[item.player.trait].label}
                        </td>
                        <td className="py-2 px-2 text-center">
                          {scoutingLevel >= 3 ? (
                            <span
                              className={`text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs ${
                                item.player.injuryProne === 'FERRO'
                                  ? 'bg-[#2e9e5b]/25 text-[#6fd193]'
                                  : item.player.injuryProne === 'VIDRO'
                                  ? 'bg-[#dc3545]/25 text-[#f07b86]'
                                  : 'bg-[#1e2d24] text-[#8ea396]'
                              }`}
                            >
                              {item.player.injuryProne ?? 'NORMAL'}
                            </span>
                          ) : (
                            <span className="font-scoreboard text-xs text-[#566b5e]" title="Evolua Olheiros para Nv 3 na aba Clube">
                              ?
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-scoreboard text-xs font-bold text-white">
                          {item.discountPct > 0 && (
                            <span className="text-[10px] text-[#6b8073] line-through mr-1.5">
                              {fmtMoney(item.basePrice)}
                            </span>
                          )}
                          <span className={item.discountPct > 0 ? 'text-[#6fd193]' : 'text-white'}>
                            {fmtMoney(item.askingPrice)}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            onClick={() => {
                              setNegotiatingId(isOpen ? null : item.player.id);
                              setSwapPlayerId('');
                            }}
                            className="px-2.5 py-1 rounded bg-[#1a2b21] hover:bg-[#243d2e] border border-[#2e4d3a] text-[11px] font-bold text-[#6fd193] cursor-pointer"
                          >
                            {isOpen ? t('common.close') : t('mkt.negotiate')}
                          </button>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-[#0e1812]">
                          <td colSpan={10} className="p-3">
                            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#2e4d3a] rounded p-3 bg-[#122018]">
                              <div className="flex flex-wrap items-center gap-3 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#f5c542]">
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                  {t('mkt.swapLabel')}
                                </span>
                                <select
                                  value={swapPlayerId}
                                  onChange={(e) => setSwapPlayerId(e.target.value)}
                                  className="bg-[#0b120e] border border-[#24362b] rounded px-2 py-1 text-xs text-white"
                                >
                                  <option value="">{t('mkt.noSwap')}</option>
                                  {swapBench.length > 0 && (
                                    <optgroup label={t('mkt.swapBench')}>
                                      {swapBench.map((up) => (
                                        <option key={up.id} value={up.id}>
                                          {formatSwapOptionLabel(up, 'RES')}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {swapStarters.length > 0 && (
                                    <optgroup label={t('mkt.swapStarters')}>
                                      {swapStarters.map((up) => (
                                        <option key={up.id} value={up.id}>
                                          {formatSwapOptionLabel(up, 'TIT')}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                </select>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <div className="text-xs font-scoreboard mr-1">
                                  Total:{' '}
                                  <strong className={userClub.budget >= finalCash ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                                    {fmtMoney(finalCash)}
                                  </strong>
                                </div>
                                {game.currentRound >= 20 &&
                                  (item.player.contractYears ?? 2) <= 1 &&
                                  !preContractIds.has(item.player.id) && (
                                    <button
                                      onClick={() => {
                                        onSignPreContract(item.clubId, item.player.id);
                                        setNegotiatingId(null);
                                      }}
                                      className="px-2.5 py-1.5 rounded bg-[#2e9e5b]/25 hover:bg-[#2e9e5b]/40 border border-[#2e9e5b] text-[#6fd193] font-bold text-xs cursor-pointer"
                                      title="Lei Bosman: chega grátis na próxima temporada"
                                    >
                                      {t('mkt.preContractBtn')}
                                    </button>
                                  )}
                                <button
                                  disabled={!windowStatus.open}
                                  onClick={() => {
                                    onLoanInPlayer(item.clubId, item.player.id);
                                    setNegotiatingId(null);
                                  }}
                                  className="px-2.5 py-1.5 rounded bg-[#38bdf8]/20 hover:bg-[#38bdf8]/35 disabled:opacity-40 border border-[#38bdf8]/50 text-[#7dd3fc] font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
                                >
                                  {t('mkt.loanBtn', {
                                    fee: fmtMoney(Math.max(50_000, Math.round((item.player.value * 0.15) / 10_000) * 10_000)),
                                  })}
                                </button>
                                <button
                                  disabled={!windowStatus.open || userClub.budget < finalCash}
                                  onClick={() => {
                                    onBuyPlayer(item.clubId, item.player.id, swapPlayerId || undefined);
                                    setNegotiatingId(null);
                                    setSwapPlayerId('');
                                  }}
                                  className="px-3.5 py-1.5 rounded bg-[#f5c542] hover:bg-[#ffd257] disabled:opacity-40 text-[#0b120e] font-bold text-xs cursor-pointer disabled:cursor-not-allowed"
                                >
                                  {t('mkt.confirmBuy')}
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                }))}
              </tbody>
            </table>
          </div>
          {allFilteredListings.length > filteredListings.length && (
            <div className="px-4 py-2 border-t border-[#24362b] bg-[#0e1712] text-[11px] font-scoreboard text-[#8ea396]">
              Mostrando {filteredListings.length} de {allFilteredListings.length} jogadores — use os filtros ou ordenação para refinar.
            </div>
          )}
        </div>
      ) : (
        /* Vender jogadores do elenco */
        <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center justify-between gap-3">
            <span className="font-display text-base font-extrabold uppercase tracking-wider text-white">
              {t('mkt.sellTitle')}
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-[#cdd8d1] cursor-pointer">
              <input
                type="checkbox"
                checked={withResale}
                onChange={(e) => setWithResale(e.target.checked)}
                className="accent-[#f5c542]"
              />
              {t('mkt.resaleCheck')}
            </label>
          </div>
          <PlayerDataTable
            rows={sortedSellRoster}
            rowKey={(p) => p.id}
            renderMobileCard={(p) => {
              const offer = getPlayerSaleQuote(p, withResale);
              const isStarter = starterSet.has(p.id);
              const isCaptain = userClub.captainId === p.id;
              const contractYrs = p.contractYears ?? 2;
              const suggestLoan = !isStarter && p.age <= 23 && p.potential - p.rating >= 5 && !p.loanedFromClubId;
              const suggestWageCut = !isStarter && p.age >= 28 && p.wage >= avgRosterWage;
              return (
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <PosBadge position={p.position} />
                      <span
                        className={`text-[9px] font-scoreboard font-bold px-1 py-0.5 rounded-xs ${
                          isStarter ? 'bg-[#f5c542]/20 text-[#f5c542]' : 'bg-[#1a241e] text-[#7f9688]'
                        }`}
                      >
                        {isStarter ? 'TIT' : 'RES'}
                      </span>
                      <PlayerNameButton
                        player={p}
                        isCaptain={isCaptain}
                        showNotForSale
                        onInspect={() => onInspectPlayer(p, userClub.name, true)}
                        className="text-sm truncate"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] font-scoreboard text-[#8ea396]">
                      <span className="text-[#f5c542] font-bold">FOR {p.rating}</span>
                      <PotentialIvCell player={p} scoutingLevel={scoutingLevel} isOwnClub compact />
                      <span>· {p.age}a</span>
                      <span>· {fmtMoney(p.wage)}/r</span>
                      <span className={contractYrs <= 1 ? 'text-[#f07b86] font-bold' : ''}>· {contractYrs}a</span>
                      {suggestLoan && (
                        <span className="px-1 rounded-xs bg-[#38bdf8]/20 text-[#7dd3fc] text-[9px] font-bold">
                          EMPRESTAR
                        </span>
                      )}
                      {suggestWageCut && (
                        <span className="px-1 rounded-xs bg-[#f5c542]/15 text-[#f5c542] text-[9px] font-bold">
                          ALÍVIO FOLHA
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    {p.loanedFromClubId ? (
                      <>
                        <div className="inline-block px-1.5 py-0.5 rounded bg-[#38bdf8]/15 border border-[#38bdf8]/40 text-[9px] font-bold text-[#7dd3fc]">
                          EMPRESTADO
                        </div>
                        <div className="flex items-center justify-end gap-1">
                          {onBuyLoanedPlayer && (
                            <button
                              onClick={() => onBuyLoanedPlayer(p.id)}
                              className="px-2 py-1 rounded bg-[#2e9e5b]/20 border border-[#2e9e5b]/50 text-[10px] font-bold text-[#6fd193] cursor-pointer"
                              title="Comprar em definitivo (abate os 15% já pagos)"
                            >
                              Comprar ({fmtMoney(getLoanBuyoutPrice(p))})
                            </button>
                          )}
                          {onReturnLoanedPlayer && (
                            <button
                              onClick={() => onReturnLoanedPlayer(p.id)}
                              className="px-2 py-1 rounded bg-[#1a241e] border border-[#395042] text-[10px] font-bold text-[#cdd8d1] cursor-pointer"
                              title="Devolver ao clube de origem (R$ 0)"
                            >
                              Devolver
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-scoreboard text-xs font-bold text-[#6fd193]">{fmtMoney(offer)}</div>
                        <div className="flex items-center justify-end gap-1">
                          {p.age <= 23 && (
                            <button
                              onClick={() => onLoanOutPlayer(p.id)}
                              className="px-2 py-1.5 rounded bg-[#38bdf8]/20 border border-[#38bdf8]/50 text-[10px] font-bold text-[#7dd3fc] cursor-pointer"
                              title="Emprestar 1 ano (+3 a +5 FOR na volta)"
                            >
                              Emprestar
                            </button>
                          )}
                          <button
                            onClick={() => onSellPlayer(p.id, withResale)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#dc3545]/20 border border-[#dc3545]/50 text-[11px] font-bold text-[#f07b86] cursor-pointer"
                          >
                            <DollarSign className="w-3 h-3" />
                            Vender
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            }}
            columns={[
              {
                key: 'pos',
                header: 'Pos',
                sortValue: (p) => p.position,
                render: (p) => <PosBadge position={p.position} />,
              },
              {
                key: 'name',
                header: 'Jogador',
                sortValue: (p) => p.name,
                render: (p) => {
                  const isStarter = starterSet.has(p.id);
                  const isCaptain = userClub.captainId === p.id;
                  const suggestLoan = !isStarter && p.age <= 23 && p.potential - p.rating >= 5 && !p.loanedFromClubId;
                  const suggestWageCut = !isStarter && p.age >= 28 && p.wage >= avgRosterWage;
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[9px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs ${
                          isStarter ? 'bg-[#f5c542]/20 text-[#f5c542]' : 'bg-[#1a241e] text-[#7f9688]'
                        }`}
                      >
                        {isStarter ? 'TIT' : 'RES'}
                      </span>
                      <PlayerNameButton
                        player={p}
                        isCaptain={isCaptain}
                        showNotForSale
                        onInspect={() => onInspectPlayer(p, userClub.name, true)}
                      />
                      {suggestLoan && (
                        <span className="text-[9px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#38bdf8]/20 text-[#7dd3fc]">
                          {t('mkt.tagLoan')}
                        </span>
                      )}
                      {suggestWageCut && (
                        <span className="text-[9px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#f5c542]/15 text-[#f5c542]">
                          {t('mkt.tagWageCut')}
                        </span>
                      )}
                    </div>
                  );
                },
              },
              {
                key: 'rating',
                header: 'Força',
                align: 'center',
                sortValue: (p) => p.rating,
                render: (p) => <span className="font-scoreboard font-bold text-[#f5c542]">{p.rating}</span>,
              },
              {
                key: 'pot',
                header: 'Potencial & IV',
                align: 'center',
                sortValue: (p) => p.potential,
                render: (p) => <PotentialIvCell player={p} scoutingLevel={scoutingLevel} isOwnClub />,
              },
              {
                key: 'age',
                header: 'Idade',
                align: 'center',
                sortValue: (p) => p.age,
                render: (p) => <span className="font-scoreboard text-xs text-[#8ea396]">{p.age}</span>,
              },
              {
                key: 'wage',
                header: 'Salário/r',
                align: 'right',
                sortValue: (p) => p.wage,
                render: (p) => <span className="font-scoreboard text-xs text-[#cdd8d1]">{fmtMoney(p.wage)}</span>,
              },
              {
                key: 'contract',
                header: 'Contr.',
                align: 'center',
                sortValue: (p) => p.contractYears ?? 2,
                render: (p) => {
                  const y = p.contractYears ?? 2;
                  return (
                    <span className={`font-scoreboard text-xs ${y <= 1 ? 'text-[#f07b86] font-bold' : 'text-[#8ea396]'}`}>
                      {y}a
                    </span>
                  );
                },
              },
              {
                key: 'trait',
                header: 'Perfil',
                render: (p) => <span className="text-xs text-[#cdd8d1]">{TRAIT_META[p.trait].label}</span>,
              },
              {
                key: 'price',
                header: 'Proposta',
                align: 'right',
                sortValue: (p) => p.value,
                render: (p) => {
                  if (p.loanedFromClubId) {
                    return (
                      <span className="font-scoreboard text-[11px] text-[#7dd3fc]">
                        Compra {fmtMoney(getLoanBuyoutPrice(p))}
                      </span>
                    );
                  }
                  const offer = getPlayerSaleQuote(p, withResale);
                  return <span className="font-scoreboard text-xs font-bold text-[#6fd193]">{fmtMoney(offer)}</span>;
                },
              },
              {
                key: 'action',
                header: 'Ação',
                align: 'right',
                render: (p) =>
                  p.loanedFromClubId ? (
                    <div className="inline-flex items-center gap-1.5">
                      {onBuyLoanedPlayer && (
                        <button
                          onClick={() => onBuyLoanedPlayer(p.id)}
                          className="px-2 py-1 rounded bg-[#2e9e5b]/20 hover:bg-[#2e9e5b]/35 border border-[#2e9e5b]/50 text-[11px] font-bold text-[#6fd193] cursor-pointer"
                          title="Comprar em definitivo abatendo os 15% já pagos"
                        >
                          Comprar
                        </button>
                      )}
                      {onReturnLoanedPlayer && (
                        <button
                          onClick={() => onReturnLoanedPlayer(p.id)}
                          className="px-2 py-1 rounded bg-[#1a241e] hover:bg-[#24362b] border border-[#395042] text-[11px] font-bold text-[#cdd8d1] cursor-pointer"
                          title="Devolver imediatamente ao clube de origem (R$ 0)"
                        >
                          Devolver
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      {p.age <= 23 && (
                        <button
                          onClick={() => onLoanOutPlayer(p.id)}
                          className="px-2 py-1 rounded bg-[#38bdf8]/20 hover:bg-[#38bdf8]/35 border border-[#38bdf8]/50 text-[11px] font-bold text-[#7dd3fc] cursor-pointer"
                          title="Empresta 1 temporada para ganhar rodagem (+3 a +5 FOR na volta!)"
                        >
                          {t('mkt.loanOut1y')}
                        </button>
                      )}
                      <button
                        onClick={() => onSellPlayer(p.id, withResale)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#dc3545]/20 hover:bg-[#dc3545]/35 border border-[#dc3545]/50 text-[11px] font-bold text-[#f07b86] cursor-pointer"
                      >
                        <DollarSign className="w-3 h-3" />
                        {t('mkt.sellBtn')}
                      </button>
                    </div>
                  ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
