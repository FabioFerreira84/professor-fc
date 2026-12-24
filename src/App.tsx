import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Play,
  RotateCcw,
  Users,
  Activity,
  Table2,
  Trophy,
  FastForward,
  Zap,
  Briefcase,
  Building2,
  X,
  Medal,
  Download,
  Upload,
  Volume2,
  VolumeX,
  MessageSquarePlus,
  Megaphone,
} from 'lucide-react';
import type {
  GameState,
  LateGameOrder,
  LiveMatchSession,
} from './engine/types';
import {
  advanceToNextSeason,
  commitInteractiveRound,
  computeStandings,
  createNewGame,
  generateBoardObjectives,
  getNextUserFixture,
  getReputationProjection,
  simulateRound,
  startInteractiveRound,
} from './engine/seasonEngine';
import {
  applyMatchSubstitution,
  finishLiveMatchSession,
  playSecondHalfTo75,
  runAssistantAutoSubs,
} from './engine/matchSimulator';
import {
  generateFlashAuctionForRound,
  getMarketListings,
} from './engine/transferMarket';
import {
  commitInteractiveCupStage,
  createCupBracket,
  CUP_STAGE_LABEL,
  getPendingCupStage,
  playCurrentCupStage,
  startInteractiveCupMatch,
} from './engine/cupEngine';
import {
  commitContinentalStage,
  createContinentalBracket,
  getPendingContinentalStage,
  startInteractiveContinentalMatch,
} from './engine/continentalEngine';
import {
  ensurePlayerDetails,
  generateFreeAgents,
  generateYouthIntake,
  pickBestStarters,
} from './data/defaultPack';
import { getDataPackById } from './data/dataPacks';
import { ClubSelect } from './components/ClubSelect';
import { ClubCrest } from './components/ClubCrest';
import { SquadTab } from './components/SquadTab';
import {
  PlayerSheetModal,
  type InspectedPlayerContext,
} from './components/PlayerSheetModal';
import { FeedbackModal } from './components/FeedbackModal';

const RoundTab = lazy(() => import('./components/RoundTab').then((m) => ({ default: m.RoundTab })));
const StandingsTab = lazy(() =>
  import('./components/StandingsTab').then((m) => ({ default: m.StandingsTab }))
);
const HallOfFameTab = lazy(() =>
  import('./components/HallOfFameTab').then((m) => ({ default: m.HallOfFameTab }))
);
const MarketTab = lazy(() =>
  import('./components/MarketTab').then((m) => ({ default: m.MarketTab }))
);
const ClubTab = lazy(() => import('./components/ClubTab').then((m) => ({ default: m.ClubTab })));
const CupTab = lazy(() => import('./components/CupTab').then((m) => ({ default: m.CupTab })));
const SeasonWizardModal = lazy(() =>
  import('./components/SeasonWizardModal').then((m) => ({ default: m.SeasonWizardModal }))
);
import { useGameActions } from './hooks/useGameActions';
import { LOCALE_OPTIONS, useI18n } from './i18n';
import { buildStaffBriefing } from './engine/staffBriefing';
import { evaluateSynergies } from './engine/synergy';
import {
  isSoundEnabled,
  playChime,
  playGoalCheer,
  playWhistle,
  setSoundEnabled,
} from './engine/sound';
import { trackEvent } from './engine/telemetry';

type TabKey = 'squad' | 'club' | 'market' | 'round' | 'cup' | 'standings' | 'hof';

const STORAGE_KEY = 'liga-raiz-save-v3';

function formatMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(2)}M`;
  }
  return `${sign}R$ ${Math.round(abs / 1_000)}k`;
}

function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !Array.isArray(parsed.clubs) || !parsed.userClubId) return null;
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
    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const { locale, cycleLocale, t } = useI18n();
  const [game, setGame] = useState<GameState | null>(() => loadSavedGame());
  const [activeTab, setActiveTab] = useState<TabKey>('squad');
  const [interactiveMode, setInteractiveMode] = useState(true);
  const [liveSession, setLiveSession] = useState<LiveMatchSession | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);
  const [displayMinute, setDisplayMinute] = useState(90);
  const [targetMinute, setTargetMinute] = useState(90);
  const [marketFeedback, setMarketFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [clubFeedback, setClubFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<InspectedPlayerContext | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveImportError, setSaveImportError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [dilemmaFeedback, setDilemmaFeedback] = useState<string | null>(null);
  const [showWelcomeBack, setShowWelcomeBack] = useState<boolean>(() => {
    const initial = loadSavedGame();
    return Boolean(initial && (initial.currentRound > 1 || initial.season > 1));
  });
  const [feedbackNudgeDismissed, setFeedbackNudgeDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('professor-fc-fb-nudge-v1') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (game) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
    }
  }, [game]);

  useEffect(() => {
    if (!isAnimating) return;
    const stepMinutes = simSpeed === 4 ? 3 : simSpeed === 2 ? 2 : 1;
    const tickMs = simSpeed === 4 ? 45 : simSpeed === 2 ? 80 : 110;
    const timer = window.setInterval(() => {
      setDisplayMinute((prev) => {
        if (prev >= targetMinute) {
          setIsAnimating(false);
          if (targetMinute >= 90) {
            playWhistle('final');
          } else if (targetMinute === 45) {
            playWhistle('short');
          }
          return targetMinute;
        }
        const nextMin = Math.min(targetMinute, prev + stepMinutes);
        // Som de gol quando um gol do usuário aparece no cronômetro
        const activeEvents = liveSession
          ? liveSession.events
          : game?.lastRoundResults.find(
              (r) => r.homeClubId === game.userClubId || r.awayClubId === game.userClubId
            )?.events ?? [];
        const scoredNow = activeEvents.some(
          (ev) =>
            ev.type === 'GOAL' &&
            ev.clubId === game?.userClubId &&
            ev.minute > prev &&
            ev.minute <= nextMin
        );
        if (scoredNow) {
          playGoalCheer();
        }
        return nextMin;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isAnimating, targetMinute, liveSession, game, simSpeed]);

  // Auto-fecha toasts após 4.5s para evitar avisos presos na tela
  useEffect(() => {
    if (!clubFeedback) return;
    const t = window.setTimeout(() => setClubFeedback(null), 4500);
    return () => window.clearTimeout(t);
  }, [clubFeedback]);

  useEffect(() => {
    if (!marketFeedback) return;
    const t = window.setTimeout(() => setMarketFeedback(null), 4500);
    return () => window.clearTimeout(t);
  }, [marketFeedback]);

  useEffect(() => {
    if (!dilemmaFeedback) return;
    const t = window.setTimeout(() => setDilemmaFeedback(null), 5000);
    return () => window.clearTimeout(t);
  }, [dilemmaFeedback]);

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
      if (e.code === 'Space' && isAnimating) {
        e.preventDefault();
        setDisplayMinute(targetMinute);
        setIsAnimating(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedPlayer, feedbackModalOpen, saveModalOpen, isAnimating, targetMinute]);

  const userClub = game ? game.clubs.find((c) => c.id === game.userClubId) : undefined;

  const standings = useMemo(
    () =>
      game && userClub
        ? computeStandings(game.clubs, game.fixtures, userClub.division)
        : [],
    [game, userClub]
  );

  const {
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
  } = useGameActions({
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

  if (!game || !userClub) {
    return (
      <ClubSelect
        onSelectClub={(clubId, pack) => {
          const fresh = createNewGame(clubId, Date.now() % 1_000_000, pack);
          const picked = fresh.clubs.find((c) => c.id === clubId);
          setGame(fresh);
          setLiveSession(null);
          setShowWelcomeBack(false);
          setActiveTab('squad');
          trackEvent('career_started', {
            clubId,
            division: picked?.division,
            season: 1,
            round: 1,
            meta: { packId: pack.id },
          });
        }}
      />
    );
  }

  const userRank = standings.findIndex((r) => r.clubId === userClub.id) + 1;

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

  const handleMakeSubstitution = (outPlayerId: string, inPlayerId: string) => {
    if (!liveSession || liveSession.subsUsed >= liveSession.maxSubs) return;
    const minute = liveSession.phase === 'DECISION_75' ? 75 : 46;
    const { club: updatedClub, session: updatedSession } = applyMatchSubstitution(
      liveSession,
      userClub,
      outPlayerId,
      inPlayerId,
      minute
    );
    updateUserClub(() => updatedClub);
    setLiveSession(updatedSession);
  };

  const handlePlayRound = () => {
    if (isAnimating || game.seasonFinished || liveSession) return;
    let workingGame = game;
    if (userClub.starterIds.length !== 11) {
      const fixedClub = {
        ...userClub,
        starterIds: pickBestStarters(userClub.roster, userClub.formation),
      };
      workingGame = {
        ...game,
        clubs: game.clubs.map((c) => (c.id === game.userClubId ? fixedClub : c)),
      };
      setGame(workingGame);
    }

    setActiveTab('round');
    setShowWelcomeBack(false);
    setDilemmaFeedback(null);
    playWhistle('short');

    if (interactiveMode) {
      const session = startInteractiveRound(workingGame);
      setLiveSession(session);
      setDisplayMinute(0);
      setTargetMinute(45);
      setIsAnimating(true);
    } else {
      const next = simulateRound(workingGame);
      setGame(next);
      setDisplayMinute(0);
      setTargetMinute(90);
      setIsAnimating(true);
      trackEvent('round_played', {
        clubId: workingGame.userClubId,
        division: userClub.division,
        season: workingGame.season,
        round: workingGame.currentRound,
        meta: { mode: 'fast' },
      });
    }
  };

  const handleResumeSecondHalf = () => {
    if (!liveSession) return;
    let workingSession = liveSession;
    let workingUserClub = userClub;
    if (workingUserClub.autoSubs) {
      const assisted = runAssistantAutoSubs(workingSession, workingUserClub, 62, 2);
      workingSession = assisted.session;
      workingUserClub = assisted.club;
      if (workingUserClub !== userClub) {
        updateUserClub(() => workingUserClub);
      }
    }
    const allLookupClubs = [...game.clubs, ...(game.continentalCup?.foreignClubs ?? [])];
    const home =
      workingSession.homeClubId === workingUserClub.id
        ? workingUserClub
        : allLookupClubs.find((c) => c.id === workingSession.homeClubId)!;
    const away =
      workingSession.awayClubId === workingUserClub.id
        ? workingUserClub
        : allLookupClubs.find((c) => c.id === workingSession.awayClubId)!;
    const session75 = playSecondHalfTo75(workingSession, home, away, game.userClubId);

    const diff = Math.abs(session75.homeGoals - session75.awayGoals);
    if (diff >= 2) {
      const finalResult = finishLiveMatchSession(
        session75,
        home,
        away,
        game.userClubId,
        'NORMAL'
      );
      setGame((prev) => {
        if (!prev) return prev;
        if (session75.cupContext?.isContinental) {
          return commitContinentalStage(prev, session75.cupContext.matchId, finalResult);
        }
        if (session75.cupContext) {
          return commitInteractiveCupStage(
            prev,
            session75.cupContext.matchId,
            finalResult,
            session75.otherRoundResults
          );
        }
        return commitInteractiveRound(prev, finalResult, session75.otherRoundResults);
      });
      setLiveSession(null);
      setDisplayMinute(45);
      setTargetMinute(90);
      setIsAnimating(true);
      return;
    }

    setLiveSession(session75);
    setDisplayMinute(45);
    setTargetMinute(75);
    setIsAnimating(true);
  };

  const handleChooseLateOrder = (order: LateGameOrder) => {
    if (!liveSession) return;
    let workingSession = liveSession;
    let workingUserClub = userClub;
    if (workingUserClub.autoSubs) {
      const assisted = runAssistantAutoSubs(workingSession, workingUserClub, 78, 1);
      workingSession = assisted.session;
      workingUserClub = assisted.club;
      if (workingUserClub !== userClub) {
        updateUserClub(() => workingUserClub);
      }
    }
    const allLookupClubs = [...game.clubs, ...(game.continentalCup?.foreignClubs ?? [])];
    const home =
      workingSession.homeClubId === workingUserClub.id
        ? workingUserClub
        : allLookupClubs.find((c) => c.id === workingSession.homeClubId)!;
    const away =
      workingSession.awayClubId === workingUserClub.id
        ? workingUserClub
        : allLookupClubs.find((c) => c.id === workingSession.awayClubId)!;
    const finalResult = finishLiveMatchSession(
      workingSession,
      home,
      away,
      game.userClubId,
      order
    );
    setGame((prev) => {
      if (!prev) return prev;
      if (workingSession.cupContext?.isContinental) {
        return commitContinentalStage(prev, workingSession.cupContext.matchId, finalResult);
      }
      if (workingSession.cupContext) {
        return commitInteractiveCupStage(
          prev,
          workingSession.cupContext.matchId,
          finalResult,
          workingSession.otherRoundResults
        );
      }
      return commitInteractiveRound(prev, finalResult, workingSession.otherRoundResults);
    });
    setLiveSession(null);
    setDisplayMinute(75);
    setTargetMinute(90);
    setIsAnimating(true);
    trackEvent(workingSession.cupContext ? 'cup_played' : 'round_played', {
      clubId: game.userClubId,
      division: userClub.division,
      season: game.season,
      round: game.currentRound,
      meta: { mode: 'live', cupStage: workingSession.cupContext?.stage ?? null },
    });
  };

  const handleAdvanceSeason = () => {
    trackEvent('season_finished', {
      clubId: game.userClubId,
      division: userClub.division,
      season: game.season,
      round: game.totalRounds,
      meta: { rank: userRank },
    });
    setGame((prev) => (prev ? advanceToNextSeason(prev) : prev));
    setLiveSession(null);
    setActiveTab('squad');
    playChime('ok');
  };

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
    try {
      localStorage.setItem('professor-fc-fb-nudge-v1', '1');
    } catch {
      // ignore
    }
  };

  const handleResetGame = () => {
    localStorage.removeItem(STORAGE_KEY);
    setIsAnimating(false);
    setLiveSession(null);
    setMarketFeedback(null);
    setSaveModalOpen(false);
    setGame(null);
  };

  const handleExportSave = () => {
    const blob = new Blob([JSON.stringify(game, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `professor-fc-${userClub.shortName.toLowerCase()}-t${game.season}-r${game.currentRound}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSave = (file: File) => {
    setSaveImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as GameState;
        if (!parsed || !Array.isArray(parsed.clubs) || !parsed.userClubId) {
          throw new Error('Arquivo de save inválido.');
        }
        setGame(parsed);
        setLiveSession(null);
        setSaveModalOpen(false);
        setActiveTab('squad');
      } catch (err) {
        setSaveImportError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.');
      }
    };
    reader.readAsText(file);
  };

  const pendingCupStage = getPendingCupStage(game);
  const pendingContinentalStage = getPendingContinentalStage(game);

  const handlePlayContinentalStage = () => {
    if (isAnimating || liveSession || !pendingContinentalStage) return;
    let workingGame = game;
    if (userClub.starterIds.length !== 11) {
      const fixedClub = {
        ...userClub,
        starterIds: pickBestStarters(userClub.roster, userClub.formation),
      };
      workingGame = {
        ...game,
        clubs: game.clubs.map((c) => (c.id === game.userClubId ? fixedClub : c)),
      };
      setGame(workingGame);
    }
    if (interactiveMode) {
      const contSession = startInteractiveContinentalMatch(workingGame);
      if (contSession) {
        setActiveTab('round');
        setLiveSession(contSession);
        setDisplayMinute(0);
        setTargetMinute(45);
        setIsAnimating(true);
        playWhistle('short');
        return;
      }
    }
    setGame((prev) => (prev ? commitContinentalStage(prev) : prev));
    setActiveTab('cup');
  };

  const handlePlayCupStage = () => {
    if (isAnimating || liveSession || !pendingCupStage) return;

    let workingGame = game;
    if (userClub.starterIds.length !== 11) {
      const fixedClub = {
        ...userClub,
        starterIds: pickBestStarters(userClub.roster, userClub.formation),
      };
      workingGame = {
        ...game,
        clubs: game.clubs.map((c) => (c.id === game.userClubId ? fixedClub : c)),
      };
      setGame(workingGame);
    }

    if (interactiveMode) {
      const cupSession = startInteractiveCupMatch(workingGame);
      if (cupSession) {
        setActiveTab('round');
        setLiveSession(cupSession);
        setDisplayMinute(0);
        setTargetMinute(45);
        setIsAnimating(true);
        return;
      }
    }

    // Modo Rápido ou usuário já eliminado da Copa: simula fase direto
    setGame((prev) => (prev ? playCurrentCupStage(prev) : prev));
    setActiveTab('cup');
  };

  const handleDismissTransitionReport = () => {
    setGame((prev) => (prev ? { ...prev, lastTransitionReport: null } : prev));
  };

  const clubBadgeCount =
    (userClub.youthAcademy?.length ?? 0) +
    userClub.roster.filter((p) => (p.contractYears ?? 2) <= 1 && !p.loanedFromClubId).length;
  const cupBadgeCount = (pendingCupStage ? 1 : 0) + (pendingContinentalStage ? 1 : 0);

  const tabs: Array<{
    key: TabKey;
    label: string;
    shortLabel: string;
    icon: typeof Users;
    badgeCount?: number;
    badgeUrgent?: boolean;
    badgeTitle?: string;
  }> = [
    { key: 'squad', label: t('tab.squad'), shortLabel: t('tab.squadShort'), icon: Users },
    {
      key: 'club',
      label: t('tab.club'),
      shortLabel: t('tab.clubShort'),
      icon: Building2,
      badgeCount: clubBadgeCount > 0 ? clubBadgeCount : undefined,
      badgeUrgent: userClub.roster.some((p) => p.injuredRounds > 0),
      badgeTitle: t('tab.clubBadge'),
    },
    {
      key: 'market',
      label: t('tab.market'),
      shortLabel: t('tab.marketShort'),
      icon: Briefcase,
      badgeCount: game.activeAuction?.status === 'OPEN' ? 1 : undefined,
      badgeTitle: t('tab.marketBadge'),
    },
    { key: 'round', label: t('tab.round'), shortLabel: t('tab.roundShort'), icon: Activity },
    {
      key: 'cup',
      label: t('tab.cup'),
      shortLabel: t('tab.cupShort'),
      icon: Medal,
      badgeCount: cupBadgeCount > 0 ? cupBadgeCount : undefined,
      badgeUrgent: cupBadgeCount > 0,
      badgeTitle: t('tab.cupBadge'),
    },
    { key: 'standings', label: t('tab.standings'), shortLabel: t('tab.standingsShort'), icon: Table2 },
    { key: 'hof', label: t('tab.hof'), shortLabel: t('tab.hofShort'), icon: Trophy },
  ];

  // Alerta pré-rodada: titulares indisponíveis ou exaustos (< 60%)
  const lineupWarnings = (() => {
    const starterSet = new Set(userClub.starterIds);
    const starters = userClub.roster.filter((p) => starterSet.has(p.id));
    const unavailable = starters.filter((p) => p.injuredRounds > 0 || p.suspendedRounds > 0).length;
    const exhausted = starters.filter((p) => p.injuredRounds === 0 && p.suspendedRounds === 0 && p.stamina < 60).length;
    return { unavailable, exhausted, total: unavailable + exhausted };
  })();

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      {/* Faixa de Estádio */}
      <header className="sticky top-0 z-20 bg-[#0d1611]/95 backdrop-blur border-b-2 border-[#24362b]">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <ClubCrest
              shortName={userClub.shortName}
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              accentColor={userClub.accentColor}
              crestPattern={userClub.crestPattern}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-display text-base sm:text-xl font-black uppercase tracking-wide text-white leading-none truncate">
                  {userClub.name}
                </span>
                <span
                  className={`hidden sm:inline text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs shrink-0 ${
                    userClub.division === 1
                      ? 'bg-[#f5c542]/20 text-[#f5c542]'
                      : 'bg-[#2e9e5b]/25 text-[#6fd193]'
                  }`}
                >
                  {userClub.division === 1 ? t('common.divA') : t('common.divB')}
                </span>
              </div>
              <div className="text-[10px] sm:text-[11px] font-scoreboard text-[#8ea396] flex items-center gap-1.5 sm:gap-2 mt-0.5 sm:mt-1 truncate">
                <span className="hidden sm:inline">{t('common.seasonShort', { season: game.season })}</span>
                <span className="hidden sm:inline text-[#3e5447]">/</span>
                <span>
                  R{game.seasonFinished ? `${game.totalRounds}` : `${game.currentRound}/${game.totalRounds}`}
                </span>
                <span className="text-[#3e5447]">·</span>
                <span className="text-[#f5c542] font-bold">{t('common.rank', { rank: userRank })}</span>
                <span className="text-[#3e5447]">·</span>
                <span className={userClub.budget >= 0 ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                  {formatMoney(userClub.budget)}
                </span>
                {nextOpponent && !game.seasonFinished && (
                  <>
                    <span className="hidden md:inline text-[#3e5447]">·</span>
                    <span
                      className="hidden md:inline text-[#cdd8d1]"
                      title={t('hdr.nextMatch', {
                        venue: nextOpponent.isHome ? t('hdr.venueHome') : t('hdr.venueAway'),
                        club: nextOpponent.club.name,
                      })}
                    >
                      {nextOpponent.isHome ? 'vs' : '@'} <strong className="text-white">{nextOpponent.club.shortName}</strong>{' '}
                      <span className="text-[#7f9688]">({nextOpponent.isHome ? t('common.homeAbbr') : t('common.awayAbbr')})</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => !liveSession && setInteractiveMode((v) => !v)}
              disabled={Boolean(liveSession)}
              title={t('hdr.modeTitle')}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-2 rounded text-[11px] font-scoreboard font-bold uppercase border transition-colors cursor-pointer disabled:opacity-40 ${
                interactiveMode
                  ? 'bg-[#1a2b21] border-[#2e9e5b] text-[#6fd193]'
                  : 'bg-[#121c16] border-[#24362b] text-[#7f9688]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{interactiveMode ? t('hdr.liveMode') : t('hdr.fastMode')}</span>
            </button>

            {pendingCupStage && !liveSession ? (
              <button
                onClick={handlePlayCupStage}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded bg-[#2e9e5b] hover:bg-[#36b86a] text-[#0b120e] font-display text-sm sm:text-base font-black uppercase tracking-wider cursor-pointer transition-colors"
              >
                <Medal className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">{t('tab.cupShort')}</span>
                <span className="hidden sm:inline">{t('hdr.cupBtn', { stage: CUP_STAGE_LABEL[pendingCupStage] })}</span>
              </button>
            ) : game.seasonFinished ? (
              <button
                onClick={handleAdvanceSeason}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-sm sm:text-base font-black uppercase tracking-wider cursor-pointer transition-colors"
              >
                <FastForward className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">{t('hdr.nextSeasonShort')}</span>
                <span className="hidden sm:inline">{t('hdr.nextSeason')}</span>
              </button>
            ) : (
              <button
                onClick={handlePlayRound}
                disabled={isAnimating || Boolean(liveSession)}
                title={
                  lineupWarnings.total > 0
                    ? `${t('squad.precheck')} ${lineupWarnings.total}`
                    : nextOpponent
                    ? t('hdr.nextMatch', {
                        venue: nextOpponent.isHome ? t('hdr.venueHome') : t('hdr.venueAway'),
                        club: nextOpponent.club.name,
                      })
                    : undefined
                }
                className="relative inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded bg-[#f5c542] hover:bg-[#ffd257] disabled:opacity-50 text-[#0b120e] font-display text-sm sm:text-base font-black uppercase tracking-wider cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span className="sm:hidden">
                  {liveSession ? t('hdr.onPitchShort') : t('hdr.playRoundShort', { round: game.currentRound })}
                </span>
                <span className="hidden sm:inline">
                  {liveSession ? t('hdr.onPitch') : t('hdr.playRound', { round: game.currentRound })}
                </span>
                {lineupWarnings.total > 0 && !liveSession && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-scoreboard font-black ${
                      lineupWarnings.unavailable > 0
                        ? 'bg-[#dc3545] text-white'
                        : 'bg-[#0b120e] text-[#f5c542]'
                    }`}
                  >
                    !
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={cycleLocale}
              title={t('hdr.langTitle')}
              aria-label={t('hdr.langTitle')}
              className="px-2 py-2 rounded bg-[#121c16] hover:bg-[#1a2920] border border-[#24362b] text-[10px] font-scoreboard font-bold uppercase text-[#cdd8d1] hover:text-[#f5c542] cursor-pointer transition-colors"
            >
              {LOCALE_OPTIONS.find((o) => o.code === locale)?.short ?? 'PT'}
            </button>

            <button
              onClick={handleToggleSound}
              title={soundOn ? t('hdr.muteSound') : t('hdr.unmuteSound')}
              className="p-2 rounded bg-[#121c16] hover:bg-[#1a2920] border border-[#24362b] text-[#8ea396] hover:text-white cursor-pointer transition-colors"
              aria-label={soundOn ? t('hdr.muteSound') : t('hdr.unmuteSound')}
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-[#6fd193]" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setFeedbackModalOpen(true)}
              title={t('hdr.feedback')}
              className="hidden sm:inline-flex items-center gap-1 p-2 rounded bg-[#121c16] hover:bg-[#1a2920] border border-[#24362b] text-[#8ea396] hover:text-[#f5c542] cursor-pointer transition-colors"
              aria-label={t('hdr.feedback')}
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                setSaveImportError(null);
                setSaveModalOpen(true);
              }}
              title={t('hdr.saveMenu')}
              className="p-2 rounded bg-[#121c16] hover:bg-[#1a2920] border border-[#24362b] text-[#8ea396] hover:text-white cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Abas (Desktop) */}
        <div className="hidden md:flex max-w-5xl mx-auto px-4 gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-display text-sm font-extrabold uppercase tracking-wider border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#f5c542] text-[#f5c542]'
                    : 'border-transparent text-[#8ea396] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
                {tab.badgeCount && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full font-scoreboard text-[10px] font-bold leading-tight ${
                      tab.badgeUrgent
                        ? 'bg-[#dc3545] text-white'
                        : 'bg-[#f5c542] text-[#0b120e]'
                    }`}
                    title={tab.badgeTitle ?? t('tab.news')}
                  >
                    {tab.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-4 pt-4 sm:pt-5 space-y-4">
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
              onClick={() => setShowWelcomeBack(false)}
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
                  dismissFeedbackNudge();
                  setFeedbackModalOpen(true);
                }}
                className="px-3 py-1 rounded bg-[#f5c542] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                {t('banner.fbCta')}
              </button>
              <button
                onClick={dismissFeedbackNudge}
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
                  onClick={() => handleResolveDilemma(opt.id)}
                  className="px-3 py-2 rounded bg-[#0e1712] hover:bg-[#1a2b21] border border-[#2c4234] hover:border-[#f5c542] text-left cursor-pointer transition-colors"
                >
                  <div className="text-xs font-bold text-white">{opt.label}</div>
                  <div className="text-[10px] font-scoreboard text-[#6fd193] mt-0.5">{opt.effectHint}</div>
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
                          setInspectedPlayer({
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
                    onClick={() => handleResolveIncomingOffer(true)}
                    className="px-3.5 py-2 rounded bg-[#2e9e5b] hover:bg-[#36b86a] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
                  >
                    {t('banner.offerAccept', { amount: formatMoney(offer.offerAmount) })}
                  </button>
                  {!offer.countered && (
                    <button
                      onClick={handleCounterIncomingOffer}
                      className="px-3 py-2 rounded bg-[#f5c542]/20 hover:bg-[#f5c542]/30 border border-[#f5c542]/60 text-[#f5c542] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
                      title={t('banner.offerCounterTitle')}
                    >
                      {t('banner.offerCounter')}
                    </button>
                  )}
                  <button
                    onClick={() => handleResolveIncomingOffer(false)}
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
                onClick={handleDismissCareerOffers}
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
                      {offer.division === 1 ? t('common.divA') : t('common.divB')} · {t('common.cash', { amount: formatMoney(offer.budget) })} · {offer.reason}
                    </div>
                  </div>
                  <button
                    onClick={() => handleAcceptCareerOffer(offer.clubId)}
                    className="px-3 py-1.5 rounded bg-[#38bdf8]/20 hover:bg-[#38bdf8]/35 border border-[#38bdf8]/50 text-[#7dd3fc] font-display text-xs font-black uppercase cursor-pointer shrink-0"
                  >
                    {t('common.takeOver')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Balanço da Virada de Temporada (só aparece fora do Wizard para saves legados) */}
        {game.lastTransitionReport && !game.pendingCelebration && (
          <div className="bg-[#16221b] border-l-4 border-l-[#f5c542] border border-[#2d4235] rounded-md p-4">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <div className="text-[10px] font-scoreboard uppercase text-[#f5c542]">
                  {t('banner.transitionKicker', { season: game.lastTransitionReport.seasonCompleted })}
                </div>
                <h3 className="font-display text-lg font-extrabold uppercase text-white">
                  {t('banner.transitionTitle')}
                </h3>
              </div>
              <button
                onClick={handleDismissTransitionReport}
                className="p-1 text-[#8ea396] hover:text-white cursor-pointer"
                title={t('banner.closeReport')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
                <div className="font-bold text-[#6fd193] mb-1">
                  Evoluíram ({game.lastTransitionReport.improved.length})
                </div>
                {game.lastTransitionReport.improved.length === 0 ? (
                  <span className="text-[#7f9688]">Nenhum jovem subiu de força.</span>
                ) : (
                  <ul className="space-y-0.5 text-[#cdd8d1]">
                    {game.lastTransitionReport.improved.slice(0, 4).map((x, i) => (
                      <li key={i}>
                        {x.name}: {x.from} → <strong className="text-[#6fd193]">{x.to}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
                <div className="font-bold text-[#f07b86] mb-1">
                  Declínio / Aposentados
                </div>
                {game.lastTransitionReport.retired.length === 0 &&
                game.lastTransitionReport.declined.length === 0 ? (
                  <span className="text-[#7f9688]">Sem perdas nesta virada.</span>
                ) : (
                  <ul className="space-y-0.5 text-[#cdd8d1]">
                    {game.lastTransitionReport.retired.map((r, i) => (
                      <li key={`ret-${i}`} className="text-[#f5c542]">
                        {r.name} ({r.age}a) aposentou
                      </li>
                    ))}
                    {game.lastTransitionReport.declined.slice(0, 3).map((d, i) => (
                      <li key={`dec-${i}`}>
                        {d.name}: {d.from} → <strong className="text-[#f07b86]">{d.to}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
                <div className="font-bold text-[#f5c542] mb-1">Acesso, Queda & Base</div>
                <p className="text-[#cdd8d1]">
                  <strong>{game.lastTransitionReport.youthIntakeCount} novos garotos</strong> no Sub-19.
                </p>
                {game.lastTransitionReport.promotedToA && game.lastTransitionReport.promotedToA.length > 0 && (
                  <p className="text-[11px] text-[#6fd193] mt-1">
                    Subiram (A): {game.lastTransitionReport.promotedToA.join(', ')}
                  </p>
                )}
                {game.lastTransitionReport.relegatedToB && game.lastTransitionReport.relegatedToB.length > 0 && (
                  <p className="text-[11px] text-[#f07b86] mt-0.5">
                    Caíram (B): {game.lastTransitionReport.relegatedToB.join(', ')}
                  </p>
                )}
              </div>
            </div>

            {/* Gala de Premiação da Temporada (Bola de Ouro, Chuteira, Luva, Revelação e Seleção) */}
            {game.lastTransitionReport.awards && (
              <div className="mt-3 pt-3 border-t border-[#24362b] space-y-2.5">
                <div className="font-display text-sm font-black uppercase tracking-wider text-[#f5c542]">
                  Gala da Temporada {game.lastTransitionReport.awards.season} — Premiação Oficial
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
                  <div className="bg-[#0d1510] border border-[#f5c542]/45 rounded p-2">
                    <div className="text-[9px] font-scoreboard uppercase text-[#f5c542]">Bola de Ouro</div>
                    <div className="font-bold text-white truncate">{game.lastTransitionReport.awards.goldenBall.playerName}</div>
                    <div className="text-[10px] text-[#8ea396] truncate">
                      {game.lastTransitionReport.awards.goldenBall.clubShortName} · {game.lastTransitionReport.awards.goldenBall.valueLabel}
                    </div>
                  </div>
                  <div className="bg-[#0d1510] border border-[#24362b] rounded p-2">
                    <div className="text-[9px] font-scoreboard uppercase text-[#6fd193]">Chuteira de Ouro</div>
                    <div className="font-bold text-white truncate">{game.lastTransitionReport.awards.goldenBoot.playerName}</div>
                    <div className="text-[10px] text-[#8ea396] truncate">
                      {game.lastTransitionReport.awards.goldenBoot.clubShortName} · {game.lastTransitionReport.awards.goldenBoot.valueLabel}
                    </div>
                  </div>
                  <div className="bg-[#0d1510] border border-[#24362b] rounded p-2">
                    <div className="text-[9px] font-scoreboard uppercase text-[#7dd3fc]">Rei das Assist.</div>
                    <div className="font-bold text-white truncate">{game.lastTransitionReport.awards.playmaker.playerName}</div>
                    <div className="text-[10px] text-[#8ea396] truncate">
                      {game.lastTransitionReport.awards.playmaker.clubShortName} · {game.lastTransitionReport.awards.playmaker.valueLabel}
                    </div>
                  </div>
                  <div className="bg-[#0d1510] border border-[#24362b] rounded p-2">
                    <div className="text-[9px] font-scoreboard uppercase text-[#f5c542]">Luva de Ouro</div>
                    <div className="font-bold text-white truncate">{game.lastTransitionReport.awards.goldenGlove.playerName}</div>
                    <div className="text-[10px] text-[#8ea396] truncate">
                      {game.lastTransitionReport.awards.goldenGlove.clubShortName} · {game.lastTransitionReport.awards.goldenGlove.valueLabel}
                    </div>
                  </div>
                  {game.lastTransitionReport.awards.bestYoungPlayer && (
                    <div className="bg-[#0d1510] border border-[#2e9e5b]/45 rounded p-2">
                      <div className="text-[9px] font-scoreboard uppercase text-[#6fd193]">Revelação Sub-21 (+15% val)</div>
                      <div className="font-bold text-white truncate">{game.lastTransitionReport.awards.bestYoungPlayer.playerName}</div>
                      <div className="text-[10px] text-[#8ea396] truncate">
                        {game.lastTransitionReport.awards.bestYoungPlayer.clubShortName} · {game.lastTransitionReport.awards.bestYoungPlayer.valueLabel}
                      </div>
                    </div>
                  )}
                </div>
                <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
                  <div className="text-[10px] font-scoreboard uppercase text-[#8ea396] mb-1">
                    Seleção do Campeonato (11 Ideais)
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {game.lastTransitionReport.awards.teamOfTheSeason.map((w) => (
                      <span
                        key={w.playerId}
                        className="px-2 py-0.5 rounded-xs bg-[#142019] border border-[#24362b] text-[#dce4df]"
                      >
                        <strong className="font-scoreboard text-[#f5c542] mr-1">{w.position}</strong>
                        {w.playerName} <span className="text-[#7f9688]">({w.clubShortName})</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'squad' && (
          <SquadTab
            club={userClub}
            nextOpponent={nextOpponent}
            h2hRecord={nextOpponent ? game.h2hHistory?.[nextOpponent.club.id] : undefined}
            userRank={userRank}
            opponentRank={
              nextOpponent
                ? standings.findIndex((r) => r.clubId === nextOpponent.club.id) + 1
                : undefined
            }
            onChangeFormation={handleChangeFormation}
            onChangePlayStyle={handleChangePlayStyle}
            onChangePressing={handleChangePressing}
            onChangeAttackFocus={handleChangeAttackFocus}
            onChangeWeeklyTraining={handleChangeWeeklyTraining}
            onToggleAutoSubs={handleToggleAutoSubs}
            onChangeSetPieceTaker={handleChangeSetPieceTaker}
            onChangeCaptain={handleChangeCaptain}
            onToggleStarter={handleToggleStarter}
            onAutoPick={handleAutoPick}
            onInspectPlayer={(player) =>
              setInspectedPlayer({ player, clubName: userClub.name, isOwnClub: true })
            }
            staffBriefing={buildStaffBriefing(game)}
            onInspectBriefingTarget={(target) => setInspectedPlayer(target)}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}
        <Suspense
          fallback={
            <div className="bg-[#121c16] border border-[#24362b] rounded-md p-8 text-center text-xs font-scoreboard text-[#8ea396]">
              Carregando módulo...
            </div>
          }
        >
        {activeTab === 'club' && (
          <ClubTab
            club={userClub}
            season={game.season}
            currentRound={game.currentRound}
            totalRounds={game.totalRounds}
            boardConfidence={game.boardConfidence ?? 75}
            boardObjectives={game.boardObjectives ?? []}
            reputationProjection={getReputationProjection(game, userClub)}
            onUpgradeFacility={handleUpgradeFacility}
            onPromoteYouth={handlePromoteYouth}
            onSelectSponsor={handleSelectSponsor}
            onChangeTicketPricing={handleChangeTicketPricing}
            onRenewContract={handleRenewContract}
            onInspectPlayer={(player) =>
              setInspectedPlayer({ player, clubName: `${userClub.name} (Sub-19)`, isOwnClub: true })
            }
            feedback={null}
          />
        )}
        {activeTab === 'market' && (
          <MarketTab
            game={game}
            onBuyPlayer={handleBuyPlayer}
            onSellPlayer={handleSellPlayer}
            onSignFreeAgent={handleSignFreeAgent}
            onSignRivalYouth={handleSignRivalYouth}
            onLoanInPlayer={handleLoanIn}
            onLoanOutPlayer={handleLoanOut}
            onReturnLoanedPlayer={handleReturnLoaned}
            onBuyLoanedPlayer={handleBuyLoaned}
            onSignPreContract={handleSignPreContract}
            onToggleTransferWindowMode={handleToggleTransferWindowMode}
            onBidAuction={handleBidAuction}
            onWithdrawAuction={handleWithdrawAuction}
            onToggleWatchlist={handleToggleWatchlist}
            onInspectPlayer={(player, clubName, isOwnClub, opportunityTag, discountPct) =>
              setInspectedPlayer({ player, clubName, isOwnClub, opportunityTag, discountPct })
            }
            feedback={null}
          />
        )}
        {activeTab === 'round' && (
          <RoundTab
            clubs={[...game.clubs, ...(game.continentalCup?.foreignClubs ?? [])]}
            userClubId={game.userClubId}
            results={game.lastRoundResults}
            liveSession={liveSession}
            displayMinute={displayMinute}
            isAnimating={isAnimating}
            simSpeed={simSpeed}
            onCycleSimSpeed={() => setSimSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
            onSkipAnimation={() => {
              setDisplayMinute(targetMinute);
              setIsAnimating(false);
            }}
            onChangeFormation={handleChangeLiveFormation}
            onChangePlayStyle={handleChangePlayStyle}
            onChangePressing={handleChangePressing}
            onChangeAttackFocus={handleChangeAttackFocus}
            onMakeSubstitution={handleMakeSubstitution}
            onResumeSecondHalf={handleResumeSecondHalf}
            onChooseLateOrder={handleChooseLateOrder}
            onOpenCupTab={() => setActiveTab('cup')}
            onOpenSquadTab={() => setActiveTab('squad')}
            onNextRound={handlePlayRound}
            canPlayNextRound={!game.seasonFinished && !pendingCupStage && !liveSession}
          />
        )}
        {activeTab === 'cup' && (
          <CupTab
            cup={game.cup}
            continentalCup={game.continentalCup}
            clubs={game.clubs}
            userClubId={game.userClubId}
            pendingStage={pendingCupStage}
            pendingContinentalStage={pendingContinentalStage}
            currentRound={game.currentRound}
            onPlayCupStage={handlePlayCupStage}
            onPlayContinentalStage={handlePlayContinentalStage}
          />
        )}
        {activeTab === 'standings' && (
          <StandingsTab
            clubs={game.clubs}
            fixtures={game.fixtures}
            userClubId={game.userClubId}
            userDivision={userClub.division}
            onInspectPlayer={(player, clubName, isOwnClub) =>
              setInspectedPlayer({ player, clubName, isOwnClub })
            }
          />
        )}
        {activeTab === 'hof' && (
          <HallOfFameTab
            hallOfFame={game.hallOfFame}
            history={game.history}
            managerCareer={game.managerCareer ?? []}
          />
        )}
        </Suspense>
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

      {/* Navegação Inferior Fixa (Mobile) */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0d1611]/95 backdrop-blur border-t-2 border-[#24362b] px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-7 gap-0.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded transition-colors cursor-pointer ${
                  active ? 'text-[#f5c542] bg-[#16241c]' : 'text-[#8ea396]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[9px] font-scoreboard font-bold leading-tight mt-0.5 truncate max-w-full px-0.5">
                  {tab.shortLabel}
                </span>
                {tab.badgeCount && (
                  <span
                    className={`absolute top-0.5 right-1.5 px-1 rounded-full font-scoreboard text-[8px] font-bold leading-tight ${
                      tab.badgeUrgent
                        ? 'bg-[#dc3545] text-white'
                        : 'bg-[#f5c542] text-[#0b120e]'
                    }`}
                  >
                    {tab.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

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
            onToggleWatchlist={handleToggleWatchlist}
            onToggleNotForSale={handleToggleNotForSale}
            onAssignMentor={handleAssignMentor}
            directBuyPrice={marketMatch?.askingPrice}
            onDirectBuy={
              marketMatch
                ? () => {
                    handleBuyPlayer(marketMatch.clubId, marketMatch.player.id);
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
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSaveModalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#111b15] border-2 border-[#2d4235] rounded-md p-4 sm:p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-black uppercase text-white">
                Save & Carreira
              </h3>
              <button
                onClick={() => setSaveModalOpen(false)}
                className="p-1 text-[#8ea396] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleExportSave}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#1a2b21] hover:bg-[#233a2c] border border-[#2e4d3a] text-xs font-bold text-[#6fd193] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Exportar (.json)
              </button>

              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#1a2b21] hover:bg-[#233a2c] border border-[#2e4d3a] text-xs font-bold text-[#f5c542] cursor-pointer">
                <Upload className="w-4 h-4" />
                Importar (.json)
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImportSave(file);
                  }}
                />
              </label>
            </div>

            {saveImportError && (
              <p className="text-xs text-[#f07b86] bg-[#dc3545]/15 border border-[#dc3545]/40 rounded px-3 py-2">
                {saveImportError}
              </p>
            )}

            <div className="pt-3 border-t border-[#24362b] space-y-2">
              <p className="text-xs text-[#9ab0a2]">
                Quer começar do zero com outro clube? Isso apaga o progresso atual salvo no navegador.
              </p>
              <button
                onClick={handleResetGame}
                className="w-full py-2.5 rounded bg-[#dc3545]/20 hover:bg-[#dc3545]/35 border border-[#dc3545] text-xs font-bold text-[#f8c2c7] uppercase tracking-wider cursor-pointer"
              >
                Confirmar: Apagar Save e Trocar Clube
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toasts flutuantes (sem empurrar layout, auto-dismiss em 4.5s + botão fechar) */}
      {(dilemmaFeedback || clubFeedback || marketFeedback) && (
        <div
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 right-3 sm:right-5 z-50 w-[calc(100vw-1.5rem)] max-w-sm space-y-2 pointer-events-none"
        >
          {dilemmaFeedback && (
            <div className="pointer-events-auto px-3.5 py-2.5 rounded-md border border-[#2e9e5b] bg-[#0e1e15]/95 backdrop-blur shadow-xl text-xs font-semibold text-[#c9f0d8] flex items-center justify-between gap-2">
              <span>{dilemmaFeedback}</span>
              <button
                type="button"
                onClick={() => setDilemmaFeedback(null)}
                aria-label="Fechar aviso"
                className="text-[#8ea396] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {clubFeedback && (
            <div
              className={`pointer-events-auto px-3.5 py-2.5 rounded-md border backdrop-blur shadow-xl text-xs font-semibold flex items-center justify-between gap-2 ${
                clubFeedback.tone === 'ok'
                  ? 'bg-[#0e1e15]/95 border-[#2e9e5b] text-[#c9f0d8]'
                  : 'bg-[#241013]/95 border-[#dc3545] text-[#f8c2c7]'
              }`}
            >
              <span>{clubFeedback.text}</span>
              <button
                type="button"
                onClick={() => setClubFeedback(null)}
                aria-label="Fechar aviso"
                className="text-current/70 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {marketFeedback && (
            <div
              className={`pointer-events-auto px-3.5 py-2.5 rounded-md border backdrop-blur shadow-xl text-xs font-semibold flex items-center justify-between gap-2 ${
                marketFeedback.tone === 'ok'
                  ? 'bg-[#0e1e15]/95 border-[#2e9e5b] text-[#c9f0d8]'
                  : 'bg-[#241013]/95 border-[#dc3545] text-[#f8c2c7]'
              }`}
            >
              <span>{marketFeedback.text}</span>
              <button
                type="button"
                onClick={() => setMarketFeedback(null)}
                aria-label="Fechar aviso"
                className="text-current/70 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
      {game.pendingCelebration && !liveSession && (
        <Suspense fallback={null}>
          <SeasonWizardModal
            celebration={game.pendingCelebration}
            report={game.lastTransitionReport ?? null}
            careerOffers={game.careerOffers ?? []}
            nextSeason={game.season}
            userClubId={game.userClubId}
            onAcceptCareerOffer={handleAcceptCareerOffer}
            onDismissCareerOffers={handleDismissCareerOffers}
            onFinishWizard={handleFinishSeasonWizard}
          />
        </Suspense>
      )}
    </div>
  );
}
