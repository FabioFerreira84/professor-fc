import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import type { GameState } from './engine/types';
import {
  computeStandings,
  createNewGame,
  getNextUserFixture,
} from './engine/seasonEngine';
import { createDailyChallengeGame, createScenarioGame } from './engine/scenarios';
import { redeemPromoCode } from './engine/promoCodes';
import { getMarketListings } from './engine/transferMarket';
import { getPendingCupStage } from './engine/cupEngine';
import { getPendingContinentalStage } from './engine/continentalEngine';
import {
  exportSaveFile,
  formatMoney,
  isFeedbackNudgeDismissed,
  loadSavedGame,
  persistFeedbackNudgeDismissed,
  readSaveFile,
  removeSavedGame,
  saveGameToStorage,
} from './engine/storage';
import { ClubSelect } from './components/ClubSelect';
import {
  PlayerSheetModal,
  type InspectedPlayerContext,
} from './components/PlayerSheetModal';
import { FeedbackModal } from './components/FeedbackModal';
import {
  AppHeader,
  buildNavTabs,
  computeLineupWarnings,
  type TabKey,
} from './components/AppHeader';
import { MobileBottomNav } from './components/MobileBottomNav';
import { EventBanners } from './components/EventBanners';
import { TransitionReportBanner } from './components/TransitionReportBanner';
import { MainTabs } from './components/MainTabs';
import { SaveModal } from './components/SaveModal';
import { ToastStack, type ToastMessage } from './components/ToastStack';
import { useGameActions } from './hooks/useGameActions';
import { useMatchFlow } from './hooks/useMatchFlow';
import { useI18n } from './i18n';
import { isSoundEnabled, playChime, setSoundEnabled } from './engine/sound';
import {
  installErrorTelemetry,
  trackEvent,
  trackFirstAction,
  trackUnifiedEvent,
} from './engine/telemetry';

const SeasonWizardModal = lazy(() =>
  import('./components/SeasonWizardModal').then((m) => ({ default: m.SeasonWizardModal }))
);

export default function App() {
  const { t } = useI18n();
  const [game, setGame] = useState<GameState | null>(() => loadSavedGame());
  const [activeTab, setActiveTab] = useState<TabKey>('squad');
  const [marketFeedback, setMarketFeedback] = useState<ToastMessage | null>(null);
  const [clubFeedback, setClubFeedback] = useState<ToastMessage | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<InspectedPlayerContext | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveImportError, setSaveImportError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [dilemmaFeedback, setDilemmaFeedback] = useState<string | null>(null);
  const [showWelcomeBack, setShowWelcomeBack] = useState<boolean>(() =>
    Boolean(game && (game.currentRound > 1 || game.season > 1))
  );
  const [feedbackNudgeDismissed, setFeedbackNudgeDismissed] = useState<boolean>(() =>
    isFeedbackNudgeDismissed()
  );

  useEffect(() => {
    installErrorTelemetry();
    trackUnifiedEvent('session_start');
  }, []);

  useEffect(() => {
    if (game) saveGameToStorage(game);
  }, [game]);

  // Auto-fecha toasts após 4.5s para evitar avisos presos na tela
  useEffect(() => {
    if (!clubFeedback) return;
    const timer = window.setTimeout(() => setClubFeedback(null), 4500);
    return () => window.clearTimeout(timer);
  }, [clubFeedback]);

  useEffect(() => {
    if (!marketFeedback) return;
    const timer = window.setTimeout(() => setMarketFeedback(null), 4500);
    return () => window.clearTimeout(timer);
  }, [marketFeedback]);

  useEffect(() => {
    if (!dilemmaFeedback) return;
    const timer = window.setTimeout(() => setDilemmaFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [dilemmaFeedback]);

  const userClub = game ? game.clubs.find((c) => c.id === game.userClubId) : undefined;

  const standings = useMemo(
    () =>
      game && userClub ? computeStandings(game.clubs, game.fixtures, userClub.division) : [],
    [game, userClub]
  );

  const userRank = userClub ? standings.findIndex((r) => r.clubId === userClub.id) + 1 : 0;
  const pendingCupStage = game ? getPendingCupStage(game) : null;
  const pendingContinentalStage = game ? getPendingContinentalStage(game) : null;

  const actions = useGameActions({
    game,
    userClub,
    setGame,
    setMarketFeedback,
    setClubFeedback,
    setDilemmaFeedback,
    inspectedPlayer,
    setInspectedPlayer,
    onResetToSquadTab: () => setActiveTab('squad'),
    formatMoney,
  });

  const match = useMatchFlow({
    game,
    userClub,
    userRank,
    pendingCupStage,
    pendingContinentalStage,
    setGame,
    updateUserClub: actions.updateUserClub,
    setActiveTab,
    setShowWelcomeBack,
    setDilemmaFeedback,
  });

  // Atalhos de teclado (Desktop): Esc fecha modais, 1-7 troca abas, Espaço pula animação
  useEffect(() => {
    const tabKeys: TabKey[] = ['squad', 'club', 'market', 'round', 'cup', 'standings', 'hof'];
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (inspectedPlayer) setInspectedPlayer(null);
        else if (feedbackModalOpen) setFeedbackModalOpen(false);
        else if (saveModalOpen) setSaveModalOpen(false);
        return;
      }
      if (inspectedPlayer || feedbackModalOpen || saveModalOpen) return;
      if (e.key >= '1' && e.key <= '7' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const idx = Number(e.key) - 1;
        if (tabKeys[idx]) {
          e.preventDefault();
          setActiveTab(tabKeys[idx]);
        }
        return;
      }
      if (e.code === 'Space' && match.isAnimating) {
        e.preventDefault();
        match.handleSkipAnimation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedPlayer, feedbackModalOpen, saveModalOpen, match.isAnimating, match.handleSkipAnimation]);

  if (!game || !userClub) {
    const startFresh = (fresh: GameState, meta: Record<string, unknown>) => {
      const picked = fresh.clubs.find((c) => c.id === fresh.userClubId);
      setGame(fresh);
      match.setLiveSession(null);
      setShowWelcomeBack(false);
      setActiveTab('squad');
      trackFirstAction({
        action: meta.scenarioId ? 'start_scenario' : meta.daily ? 'start_daily' : 'start_career',
        clubId: fresh.userClubId,
      });
      trackEvent('career_started', {
        clubId: fresh.userClubId,
        division: picked?.division,
        season: fresh.season,
        round: fresh.currentRound,
        meta,
      });
    };
    return (
      <ClubSelect
        onSelectClub={(clubId, pack) =>
          startFresh(createNewGame(clubId, Date.now() % 1_000_000, pack), { packId: pack.id })
        }
        onStartScenario={(scenarioId, pack) => {
          trackUnifiedEvent('scenario_start', { scenarioId });
          startFresh(createScenarioGame(scenarioId, pack.id), { packId: pack.id, scenarioId });
        }}
        onStartDailyChallenge={(dateStr, pack) => {
          trackUnifiedEvent('scenario_start', { scenarioId: `daily-${dateStr}` });
          startFresh(createDailyChallengeGame(dateStr, pack.id), { packId: pack.id, daily: dateStr });
        }}
        onRedeemPromoCode={(rawCode, pack) => {
          const res = redeemPromoCode(rawCode, pack.id);
          if (!res.ok) return res.error;
          trackUnifiedEvent('promo_code_redeemed', {
            promoCode: res.normalizedCode,
            campaignKind: res.campaignKind,
            packId: pack.id,
          });
          startFresh(res.state, {
            packId: pack.id,
            promoCode: res.normalizedCode,
            campaignKind: res.campaignKind,
          });
          setDilemmaFeedback(`${res.badgeLabel}: ${res.perkSummary}`);
          playChime('ok');
          return null;
        }}
      />
    );
  }

  const nextFixture = getNextUserFixture(game);
  const nextOpponent = nextFixture
    ? {
        club: game.clubs.find(
          (c) =>
            c.id ===
            (nextFixture.homeClubId === game.userClubId
              ? nextFixture.awayClubId
              : nextFixture.homeClubId)
        )!,
        isHome: nextFixture.homeClubId === game.userClubId,
        round: nextFixture.round,
      }
    : undefined;

  const handleToggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) playChime('ok');
      return next;
    });
  };

  const dismissFeedbackNudge = () => {
    setFeedbackNudgeDismissed(true);
    persistFeedbackNudgeDismissed();
  };

  const handleResetGame = () => {
    removeSavedGame();
    match.setIsAnimating(false);
    match.setLiveSession(null);
    setMarketFeedback(null);
    setSaveModalOpen(false);
    setGame(null);
  };

  const handleImportSave = (file: File) => {
    setSaveImportError(null);
    readSaveFile(
      file,
      (migrated) => {
        setGame(migrated);
        match.setLiveSession(null);
        setSaveModalOpen(false);
        setActiveTab('squad');
      },
      (msg) => setSaveImportError(msg)
    );
  };

  const cupBadgeCount = (pendingCupStage ? 1 : 0) + (pendingContinentalStage ? 1 : 0);
  const tabs = buildNavTabs(game, userClub, cupBadgeCount, t);
  const lineupWarnings = computeLineupWarnings(userClub);

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <AppHeader
        game={game}
        userClub={userClub}
        userRank={userRank}
        nextOpponent={nextOpponent}
        tabs={tabs}
        activeTab={activeTab}
        interactiveMode={match.interactiveMode}
        liveSession={match.liveSession}
        isAnimating={match.isAnimating}
        pendingCupStage={pendingCupStage}
        lineupWarnings={lineupWarnings}
        soundOn={soundOn}
        onSelectTab={setActiveTab}
        onToggleInteractiveMode={() => match.setInteractiveMode((v) => !v)}
        onPlayCupStage={() => {
          trackFirstAction({ action: 'continue_cup' });
          match.handlePlayCupStage();
        }}
        onAdvanceSeason={match.handleAdvanceSeason}
        onPlayRound={() => {
          trackFirstAction({ action: 'continue_round' });
          match.handlePlayRound();
        }}
        onToggleSound={handleToggleSound}
        onOpenFeedback={() => setFeedbackModalOpen(true)}
        onOpenSaveModal={() => {
          setSaveImportError(null);
          setSaveModalOpen(true);
        }}
      />

      <main className="max-w-5xl mx-auto px-3 sm:px-4 pt-4 sm:pt-5 space-y-4">
        <EventBanners
          game={game}
          userClub={userClub}
          userRank={userRank}
          nextOpponent={nextOpponent}
          standings={standings}
          liveSession={match.liveSession}
          showWelcomeBack={showWelcomeBack}
          feedbackNudgeDismissed={feedbackNudgeDismissed}
          onDismissWelcomeBack={() => {
            trackFirstAction({ action: 'continue_career' });
            setShowWelcomeBack(false);
          }}
          onDismissFeedbackNudge={dismissFeedbackNudge}
          onOpenFeedback={() => setFeedbackModalOpen(true)}
          onResolveDilemma={actions.handleResolveDilemma}
          onResolveIncomingOffer={actions.handleResolveIncomingOffer}
          onCounterIncomingOffer={actions.handleCounterIncomingOffer}
          onAcceptCareerOffer={actions.handleAcceptCareerOffer}
          onDismissCareerOffers={actions.handleDismissCareerOffers}
          onInspectPlayer={setInspectedPlayer}
        />

        {game.lastTransitionReport && !game.pendingCelebration && (
          <TransitionReportBanner
            report={game.lastTransitionReport}
            game={game}
            onDismiss={() => setGame((prev) => (prev ? { ...prev, lastTransitionReport: null } : prev))}
          />
        )}

        <MainTabs
          activeTab={activeTab}
          game={game}
          userClub={userClub}
          userRank={userRank}
          nextOpponent={nextOpponent}
          standings={standings}
          liveSession={match.liveSession}
          pendingCupStage={pendingCupStage}
          pendingContinentalStage={pendingContinentalStage}
          actions={actions}
          match={match}
          onSelectTab={setActiveTab}
          onInspectPlayer={setInspectedPlayer}
        />
      </main>

      <footer className="max-w-5xl mx-auto px-4 pt-8 pb-4 text-center text-[11px] font-scoreboard text-[#566b5e] space-y-2">
        <div>PROFESSOR FC · Feito na raça, de fã de futebol para fã de futebol · Zero pay-to-win</div>
        <div>
          <button
            onClick={() => setFeedbackModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-[#24362b] bg-[#121c16] hover:border-[#f5c542] text-[#8ea396] hover:text-[#f5c542] cursor-pointer transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Enviar Feedback / Reportar Bug
          </button>
        </div>
      </footer>

      <MobileBottomNav tabs={tabs} activeTab={activeTab} onSelectTab={setActiveTab} />

      {inspectedPlayer && (() => {
        const marketMatch = !inspectedPlayer.isOwnClub
          ? getMarketListings(game).find((l) => l.player.id === inspectedPlayer.player.id)
          : undefined;
        return (
          <PlayerSheetModal
            context={inspectedPlayer}
            userClub={userClub}
            scoutingLevel={userClub.facilities?.scouting ?? 1}
            isWatchlisted={(game.scoutWatchlist ?? []).includes(inspectedPlayer.player.id)}
            onToggleWatchlist={actions.handleToggleWatchlist}
            onToggleNotForSale={actions.handleToggleNotForSale}
            onAssignMentor={actions.handleAssignMentor}
            directBuyPrice={marketMatch?.askingPrice}
            onDirectBuy={
              marketMatch
                ? () => {
                    actions.handleBuyPlayer(marketMatch.clubId, marketMatch.player.id);
                    setInspectedPlayer(null);
                    setActiveTab('market');
                  }
                : undefined
            }
            onClose={() => setInspectedPlayer(null)}
          />
        );
      })()}

      {feedbackModalOpen && (
        <FeedbackModal
          clubName={userClub.name}
          season={game.season}
          round={game.currentRound}
          onClose={() => setFeedbackModalOpen(false)}
        />
      )}

      {saveModalOpen && (
        <SaveModal
          saveImportError={saveImportError}
          onExportSave={() => exportSaveFile(game, userClub.shortName)}
          onImportSave={handleImportSave}
          onResetGame={handleResetGame}
          onClose={() => setSaveModalOpen(false)}
        />
      )}

      <ToastStack
        dilemmaFeedback={dilemmaFeedback}
        clubFeedback={clubFeedback}
        marketFeedback={marketFeedback}
        onDismissDilemma={() => setDilemmaFeedback(null)}
        onDismissClub={() => setClubFeedback(null)}
        onDismissMarket={() => setMarketFeedback(null)}
      />

      {game.pendingCelebration && !match.liveSession && (
        <Suspense fallback={null}>
          <SeasonWizardModal
            celebration={game.pendingCelebration}
            report={game.lastTransitionReport ?? null}
            careerOffers={game.careerOffers ?? []}
            nextSeason={game.season}
            userClubId={game.userClubId}
            onAcceptCareerOffer={actions.handleAcceptCareerOffer}
            onDismissCareerOffers={actions.handleDismissCareerOffers}
            onFinishWizard={actions.handleFinishSeasonWizard}
          />
        </Suspense>
      )}
    </div>
  );
}
