import { Megaphone } from 'lucide-react';
import type { Club, GameState, LiveMatchSession, StandingRow } from '../engine/types';
import { evaluateSynergies } from '../engine/synergy';
import { formatMoney } from '../engine/storage';
import { useI18n } from '../i18n';
import type { NextOpponentInfo } from './AppHeader';
import type { InspectedPlayerContext } from './PlayerSheetModal';

interface EventBannersProps {
  game: GameState;
  userClub: Club;
  userRank: number;
  nextOpponent?: NextOpponentInfo;
  standings: StandingRow[];
  liveSession: LiveMatchSession | null;
  showWelcomeBack: boolean;
  feedbackNudgeDismissed: boolean;
  onDismissWelcomeBack: () => void;
  onDismissFeedbackNudge: () => void;
  onOpenFeedback: () => void;
  onResolveDilemma: (optionId: 'A' | 'B') => void;
  onResolveIncomingOffer: (accept: boolean) => void;
  onCounterIncomingOffer: () => void;
  onAcceptCareerOffer: (clubId: string) => void;
  onDismissCareerOffers: () => void;
  onInspectPlayer: (ctx: InspectedPlayerContext) => void;
}

export function EventBanners({
  game,
  userClub,
  userRank,
  nextOpponent,
  standings,
  liveSession,
  showWelcomeBack,
  feedbackNudgeDismissed,
  onDismissWelcomeBack,
  onDismissFeedbackNudge,
  onOpenFeedback,
  onResolveDilemma,
  onResolveIncomingOffer,
  onCounterIncomingOffer,
  onAcceptCareerOffer,
  onDismissCareerOffers,
  onInspectPlayer,
}: EventBannersProps) {
  const { t } = useI18n();

  return (
    <>
      {/* Banner Bem-vindo de volta (Retenção: mostra exatamente onde parou) */}
      {showWelcomeBack && (
        <div className="bg-[#16221b] border border-[#2e9e5b]/50 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[#dce4df]">
            <strong className="text-[#f5c542]">{t('banner.welcomeTitle')}</strong>{' '}
            {t('banner.welcomeBody', {
              season: game.season,
              round: game.currentRound,
              club: userClub.name,
              rank: userRank,
            })}
            {nextOpponent ? t('banner.welcomeNext', { opp: nextOpponent.club.shortName }) : '.'}
          </div>
          <button
            onClick={onDismissWelcomeBack}
            className="text-[11px] font-scoreboard text-[#8ea396] hover:text-white px-2 py-1 rounded border border-[#24362b] cursor-pointer shrink-0"
          >
            {t('common.close')}
          </button>
        </div>
      )}

      {/* Convite discreto de Feedback (1 única vez a partir da Rodada 5) */}
      {!feedbackNudgeDismissed && game.currentRound >= 5 && !liveSession && (
        <div className="bg-[#141f18] border border-[#f5c542]/40 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#dce4df]">{t('banner.fbPrompt')}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                onDismissFeedbackNudge();
                onOpenFeedback();
              }}
              className="px-3 py-1 rounded bg-[#f5c542] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              {t('banner.fbCta')}
            </button>
            <button
              onClick={onDismissFeedbackNudge}
              className="text-[11px] text-[#7f9688] hover:text-white cursor-pointer"
            >
              {t('common.later')}
            </button>
          </div>
        </div>
      )}

      {/* Dilema de Vestiário / Diretoria (1 clique, sem popup) */}
      {game.activeDilemma && !liveSession && (
        <div className="bg-[#16221b] border-l-4 border-l-[#f5c542] border border-[#2d4235] rounded-md p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#f5c542] shrink-0" />
            <span className="text-[10px] font-scoreboard font-bold uppercase px-1.5 py-0.5 rounded-xs bg-[#0d1510] text-[#f5c542] border border-[#24362b]">
              {game.activeDilemma.category} · ROD {game.activeDilemma.round}
            </span>
            <h4 className="font-display text-base sm:text-lg font-extrabold uppercase text-white leading-tight">
              {game.activeDilemma.title}
            </h4>
          </div>
          <p className="text-xs text-[#cdd8d1]">{game.activeDilemma.description}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {game.activeDilemma.options.map((opt) => (
              <button
                key={opt.id}
                onClick={() => onResolveDilemma(opt.id)}
                className="px-3 py-2 rounded bg-[#0e1712] hover:bg-[#1a2b21] border border-[#2c4234] hover:border-[#f5c542] text-left cursor-pointer transition-colors"
              >
                <div className="text-xs font-bold text-white">{opt.label}</div>
                <div className="text-[10px] font-scoreboard text-[#6fd193] mt-0.5">
                  {opt.effectHint}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Proposta Surpresa de Clube Rival com Raio-X Completo + Contraproposta */}
      {game.incomingOffer && !game.activeDilemma && !liveSession && (() => {
        const offer = game.incomingOffer!;
        const targetPlayer = userClub.roster.find((p) => p.id === offer.playerId);
        const isStarter = targetPlayer ? userClub.starterIds.includes(targetPlayer.id) : false;
        const isCaptain = Boolean(targetPlayer && userClub.captainId === targetPlayer.id);
        const pctOver =
          targetPlayer && targetPlayer.value > 0
            ? Math.round(((offer.offerAmount - targetPlayer.value) / targetPlayer.value) * 100)
            : 0;

        // Verifica se vender quebra algum combo de Entrosamento ativo
        const brokenSynergies = (() => {
          if (!targetPlayer || !isStarter) return [];
          const starters = userClub.roster.filter((p) => userClub.starterIds.includes(p.id));
          const before = evaluateSynergies(starters);
          const afterIds = new Set(
            evaluateSynergies(starters.filter((p) => p.id !== targetPlayer.id)).map((s) => s.id)
          );
          return before.filter((s) => !afterIds.has(s.id)).map((s) => s.name);
        })();

        // Verifica se o comprador é rival direto no G4 da mesma divisão
        const buyerRank = standings.findIndex((s) => s.clubId === offer.buyerClubId) + 1;
        const isDirectRival = buyerRank > 0 && buyerRank <= 4;

        return (
          <div
            className={`bg-[#16221b] border-l-4 ${
              offer.isForeign ? 'border-l-[#38bdf8]' : 'border-l-[#2e9e5b]'
            } border border-[#2d4235] rounded-md p-3.5 sm:p-4 space-y-2.5`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0 flex-1">
                <div
                  className={`text-[10px] font-scoreboard font-bold uppercase ${
                    offer.isForeign ? 'text-[#7dd3fc]' : 'text-[#6fd193]'
                  }`}
                >
                  {offer.isForeign
                    ? `Assédio da Europa · Rodada ${offer.round}`
                    : t('banner.offerTitle', { round: offer.round })}
                  {offer.countered ? t('banner.offerCountered') : ''}
                </div>
                <div className="text-sm text-white font-bold">
                  {offer.buyerClubName} ofereceu{' '}
                  <span className="text-[#f5c542] font-scoreboard">
                    {formatMoney(offer.offerAmount)}
                  </span>{' '}
                  por{' '}
                  {targetPlayer ? (
                    <button
                      onClick={() =>
                        onInspectPlayer({
                          player: targetPlayer,
                          clubName: userClub.name,
                          isOwnClub: true,
                        })
                      }
                      className="text-[#f5c542] hover:underline underline-offset-2 cursor-pointer"
                      title="Abrir ficha completa do jogador"
                    >
                      {offer.playerName}
                    </button>
                  ) : (
                    offer.playerName
                  )}{' '}
                  <span className="text-[#9ab0a2] font-scoreboard text-xs">
                    ({offer.playerPosition} · FOR {offer.playerRating})
                  </span>
                </div>

                {/* Raio-X Instantâneo */}
                {targetPlayer && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-scoreboard">
                    <span
                      className={`px-1.5 py-0.5 rounded-xs font-bold ${
                        isStarter
                          ? 'bg-[#f5c542]/20 text-[#f5c542]'
                          : 'bg-[#1e2d24] text-[#9ab0a2]'
                      }`}
                    >
                      {isStarter ? t('banner.offerStarter') : t('banner.offerSub')}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-xs bg-[#0d1510] border border-[#24362b] text-[#cdd8d1]">
                      {t('common.ageShort', { age: targetPlayer.age })} · POT {targetPlayer.potential}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-xs font-bold ${
                        pctOver >= 15
                          ? 'bg-[#2e9e5b]/25 text-[#6fd193]'
                          : 'bg-[#0d1510] text-[#cdd8d1]'
                      }`}
                    >
                      {pctOver >= 0 ? `+${pctOver}%` : `${pctOver}%`} ({formatMoney(targetPlayer.value)})
                    </span>
                    <span className="px-1.5 py-0.5 rounded-xs bg-[#0d1510] border border-[#24362b] text-[#8ea396]">
                      {t('banner.offerRelief', { wage: formatMoney(targetPlayer.wage) })}
                    </span>
                  </div>
                )}

                {/* Alertas de Impacto */}
                {(offer.isForeign || isCaptain || brokenSynergies.length > 0 || isDirectRival) && (
                  <div className="space-y-0.5 pt-1 text-[11px]">
                    {offer.isForeign && (
                      <div className="text-[#7dd3fc] font-bold">
                        Vender rende +1 Reputação (clube vitrine) sem reforçar rival. Recusar derruba o moral do craque (-10).
                      </div>
                    )}
                    {isCaptain && (
                      <div className="text-[#f07b86] font-bold">
                        {t('banner.offerCaptainWarn')}
                      </div>
                    )}
                    {brokenSynergies.length > 0 && (
                      <div className="text-[#fae7b1]">
                        {t('banner.offerSynergyWarn', { synergies: brokenSynergies.join(', ') })}
                      </div>
                    )}
                    {!offer.isForeign && isDirectRival && (
                      <div className="text-[#fae7b1]">
                        {t('banner.offerRivalWarn', { buyer: offer.buyerClubName, rank: buyerRank })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => onResolveIncomingOffer(true)}
                  className="px-3.5 py-2 rounded bg-[#2e9e5b] hover:bg-[#36b86a] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  {t('banner.offerAccept', { amount: formatMoney(offer.offerAmount) })}
                </button>
                {!offer.countered && (
                  <button
                    onClick={onCounterIncomingOffer}
                    className="px-3 py-2 rounded bg-[#f5c542]/20 hover:bg-[#f5c542]/30 border border-[#f5c542]/60 text-[#f5c542] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
                    title={t('banner.offerCounterTitle')}
                  >
                    {t('banner.offerCounter')}
                  </button>
                )}
                <button
                  onClick={() => onResolveIncomingOffer(false)}
                  className="px-3 py-2 rounded bg-[#0e1712] hover:bg-[#1a2920] border border-[#24362b] text-xs font-semibold text-[#9ab0a2] cursor-pointer"
                >
                  {t('common.reject')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Convites de Carreira fora do Wizard (ex: save antigo já na R1) — agora com botão explícito de Recusar! */}
      {(game.careerOffers?.length ?? 0) > 0 && !game.pendingCelebration && !liveSession && (
        <div className="bg-[#16221b] border-l-4 border-l-[#38bdf8] border border-[#2d4235] rounded-md p-3.5 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[10px] font-scoreboard font-bold uppercase text-[#7dd3fc]">
              {t('banner.careerTitle')}
            </div>
            <button
              type="button"
              onClick={onDismissCareerOffers}
              className="px-2.5 py-1 rounded bg-[#1d2d24] hover:bg-[#273d31] border border-[#355242] text-[11px] font-bold text-[#cdd8d1] cursor-pointer"
            >
              {t('banner.careerRejectAll', { club: userClub.shortName })}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {game.careerOffers!.map((offer) => (
              <div
                key={offer.clubId}
                className="bg-[#0d1510] border border-[#24362b] rounded p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-white">{offer.clubName}</div>
                  <div className="text-[10px] text-[#8ea396]">
                    {offer.division === 1 ? t('common.divA') : t('common.divB')} ·{' '}
                    {t('common.cash', { amount: formatMoney(offer.budget) })} · {offer.reason}
                  </div>
                </div>
                <button
                  onClick={() => onAcceptCareerOffer(offer.clubId)}
                  className="px-3 py-1.5 rounded bg-[#38bdf8]/20 hover:bg-[#38bdf8]/35 border border-[#38bdf8]/50 text-[#7dd3fc] font-display text-xs font-black uppercase cursor-pointer shrink-0"
                >
                  {t('common.takeOver')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
