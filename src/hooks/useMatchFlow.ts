import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type {
  Club,
  CupStage,
  GameState,
  LateGameOrder,
  LiveMatchSession,
} from '../engine/types';
import {
  advanceToNextSeason,
  commitInteractiveRound,
  simulateRound,
  startInteractiveRound,
} from '../engine/seasonEngine';
import {
  applyMatchSubstitution,
  finishLiveMatchSession,
  playSecondHalfTo75,
  runAssistantAutoSubs,
} from '../engine/matchSimulator';
import {
  commitInteractiveCupStage,
  playCurrentCupStage,
  startInteractiveCupMatch,
} from '../engine/cupEngine';
import {
  commitContinentalStage,
  type ContinentalStage,
  startInteractiveContinentalMatch,
} from '../engine/continentalEngine';
import { pickBestStarters } from '../data/defaultPack';
import { playChime, playGoalCheer, playWhistle } from '../engine/sound';
import { trackEvent } from '../engine/telemetry';
import type { TabKey } from '../components/AppHeader';

interface UseMatchFlowArgs {
  game: GameState | null;
  userClub: Club | undefined;
  userRank: number;
  pendingCupStage: CupStage | null;
  pendingContinentalStage: ContinentalStage | null;
  setGame: Dispatch<SetStateAction<GameState | null>>;
  updateUserClub: (updater: (club: Club) => Club) => void;
  setActiveTab: Dispatch<SetStateAction<TabKey>>;
  setShowWelcomeBack: Dispatch<SetStateAction<boolean>>;
  setDilemmaFeedback: Dispatch<SetStateAction<string | null>>;
}

function ensureValidStarters(
  game: GameState,
  userClub: Club,
  setGame: Dispatch<SetStateAction<GameState | null>>
): GameState {
  if (userClub.starterIds.length === 11) return game;
  const fixedClub = {
    ...userClub,
    starterIds: pickBestStarters(userClub.roster, userClub.formation),
  };
  const workingGame = {
    ...game,
    clubs: game.clubs.map((c) => (c.id === game.userClubId ? fixedClub : c)),
  };
  setGame(workingGame);
  return workingGame;
}

export function useMatchFlow({
  game,
  userClub,
  userRank,
  pendingCupStage,
  pendingContinentalStage,
  setGame,
  updateUserClub,
  setActiveTab,
  setShowWelcomeBack,
  setDilemmaFeedback,
}: UseMatchFlowArgs) {
  const [interactiveMode, setInteractiveMode] = useState(true);
  const [liveSession, setLiveSession] = useState<LiveMatchSession | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);
  const [displayMinute, setDisplayMinute] = useState(90);
  const [targetMinute, setTargetMinute] = useState(90);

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

  const handleMakeSubstitution = (outPlayerId: string, inPlayerId: string) => {
    if (!liveSession || !userClub || liveSession.subsUsed >= liveSession.maxSubs) return;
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
    if (!game || !userClub || isAnimating || game.seasonFinished || liveSession) return;
    const workingGame = ensureValidStarters(game, userClub, setGame);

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
    if (!liveSession || !game || !userClub) return;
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
    if (!liveSession || !game || !userClub) return;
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
    if (!game || !userClub) return;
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

  const handlePlayContinentalStage = () => {
    if (!game || !userClub || isAnimating || liveSession || !pendingContinentalStage) return;
    const workingGame = ensureValidStarters(game, userClub, setGame);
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
    if (!game || !userClub || isAnimating || liveSession || !pendingCupStage) return;
    const workingGame = ensureValidStarters(game, userClub, setGame);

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

  const handleSkipAnimation = () => {
    setDisplayMinute(targetMinute);
    setIsAnimating(false);
  };

  const handleCycleSimSpeed = () => {
    setSimSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1));
  };

  return {
    interactiveMode,
    setInteractiveMode,
    liveSession,
    setLiveSession,
    isAnimating,
    setIsAnimating,
    simSpeed,
    displayMinute,
    handleMakeSubstitution,
    handlePlayRound,
    handleResumeSecondHalf,
    handleChooseLateOrder,
    handleAdvanceSeason,
    handlePlayContinentalStage,
    handlePlayCupStage,
    handleSkipAnimation,
    handleCycleSimSpeed,
  };
}
