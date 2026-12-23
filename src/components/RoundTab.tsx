import { useEffect, useRef, useState } from 'react';
import {
  FastForward,
  Activity,
  MessageSquareText,
  ArrowLeftRight,
  Flame,
  Shield,
  Scale,
  Newspaper,
  Play,
  Medal,
  Star,
  Share2,
  Check,
  Users,
} from 'lucide-react';
import { CUP_STAGE_LABEL } from '../engine/cupEngine';
import { getClassicName } from '../engine/rivalries';
import { playChime } from '../engine/sound';
import type {
  AttackFocus,
  Club,
  Formation,
  LateGameOrder,
  LiveMatchSession,
  MatchResult,
  PlayStyle,
  PressingLevel,
} from '../engine/types';
import { FORMATION_SLOTS } from '../engine/types';
import { ClubCrest } from './ClubCrest';
import { MatchPitch2D } from './MatchPitch2D';
import { useI18n, type TranslationKey } from '../i18n';

interface RoundTabProps {
  clubs: Club[];
  userClubId: string;
  results: MatchResult[];
  liveSession: LiveMatchSession | null;
  displayMinute: number;
  isAnimating: boolean;
  simSpeed?: 1 | 2 | 4;
  onCycleSimSpeed?: () => void;
  onSkipAnimation: () => void;
  onChangeFormation: (formation: Formation) => void;
  onChangePlayStyle: (style: PlayStyle) => void;
  onChangePressing: (pressing: PressingLevel) => void;
  onChangeAttackFocus: (focus: AttackFocus) => void;
  onMakeSubstitution: (outPlayerId: string, inPlayerId: string) => void;
  onResumeSecondHalf: () => void;
  onChooseLateOrder: (order: LateGameOrder) => void;
  onOpenCupTab?: () => void;
  onOpenSquadTab?: () => void;
  onNextRound?: () => void;
  canPlayNextRound?: boolean;
}

const STYLE_LABEL_KEYS: Record<PlayStyle, TranslationKey> = {
  EQUILIBRADO: 'squad.styleBal',
  OFENSIVO: 'squad.styleOff',
  CONTRA_ATAQUE: 'squad.styleCtr',
  RETRANCA: 'squad.styleDef',
};

export function RoundTab({
  clubs,
  userClubId,
  results,
  liveSession,
  displayMinute,
  isAnimating,
  simSpeed = 1,
  onCycleSimSpeed,
  onSkipAnimation,
  onChangeFormation,
  onChangePlayStyle,
  onChangePressing,
  onChangeAttackFocus,
  onMakeSubstitution,
  onResumeSecondHalf,
  onChooseLateOrder,
  onOpenCupTab,
  onOpenSquadTab,
  onNextRound,
  canPlayNextRound,
}: RoundTabProps) {
  const { t } = useI18n();
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [revealedPenKicks, setRevealedPenKicks] = useState<number>(0);
  const [goalFlash, setGoalFlash] = useState<'user' | 'opp' | null>(null);
  const prevScoreRef = useRef<{ home: number; away: number; round: number } | null>(null);
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const userClub = clubMap.get(userClubId)!;

  const activeMatch = liveSession
    ? {
        round: liveSession.fixture.round,
        homeClubId: liveSession.homeClubId,
        awayClubId: liveSession.awayClubId,
        homeGoals: liveSession.homeGoals,
        awayGoals: liveSession.awayGoals,
        homePossession: liveSession.homePossession,
        awayPossession: liveSession.awayPossession,
        stats: liveSession.stats,
        events: liveSession.events,
        diagnostics: [] as string[],
        headline: undefined,
        cupStage: liveSession.cupContext?.stage,
        isContinental: liveSession.cupContext?.isContinental,
        homePenalties: undefined as number | undefined,
        awayPenalties: undefined as number | undefined,
        penaltySequence: undefined as MatchResult['penaltySequence'],
        winnerClubId: undefined as string | undefined,
        mvp: undefined as MatchResult['mvp'],
        isClassic: Boolean(getClassicName(liveSession.homeClubId, liveSession.awayClubId)),
        weather: undefined as MatchResult['weather'],
      }
    : (() => {
        const found = results.find(
          (r) => r.homeClubId === userClubId || r.awayClubId === userClubId
        );
        return found ?? null;
      })();

  const penSeq = !isAnimating && !liveSession ? activeMatch?.penaltySequence : undefined;
  const totalPenRounds = penSeq ? Math.max(penSeq.homeKicks.length, penSeq.awayKicks.length) : 0;

  useEffect(() => {
    if (!penSeq || totalPenRounds === 0) {
      setRevealedPenKicks(0);
      return;
    }
    setRevealedPenKicks(0);
    let step = 0;
    const timer = window.setInterval(() => {
      step++;
      setRevealedPenKicks(step);
      playChime(step === totalPenRounds ? 'ok' : 'warn');
      if (step >= totalPenRounds) {
        window.clearInterval(timer);
      }
    }, 480);
    return () => window.clearInterval(timer);
  }, [penSeq, totalPenRounds]);

  // Flash breve no placar quando sai gol durante a animação ao vivo
  const liveHomeGoals = activeMatch
    ? isAnimating
      ? activeMatch.events.filter((e) => e.type === 'GOAL' && e.minute <= displayMinute && e.clubId === activeMatch.homeClubId).length
      : activeMatch.homeGoals
    : 0;
  const liveAwayGoals = activeMatch
    ? isAnimating
      ? activeMatch.events.filter((e) => e.type === 'GOAL' && e.minute <= displayMinute && e.clubId === activeMatch.awayClubId).length
      : activeMatch.awayGoals
    : 0;

  useEffect(() => {
    if (!activeMatch) return;
    const prev = prevScoreRef.current;
    if (
      isAnimating &&
      prev &&
      prev.round === activeMatch.round &&
      (liveHomeGoals > prev.home || liveAwayGoals > prev.away)
    ) {
      const userIsHome = activeMatch.homeClubId === userClubId;
      const userScored = userIsHome ? liveHomeGoals > prev.home : liveAwayGoals > prev.away;
      setGoalFlash(userScored ? 'user' : 'opp');
      const t = window.setTimeout(() => setGoalFlash(null), 550);
      prevScoreRef.current = { home: liveHomeGoals, away: liveAwayGoals, round: activeMatch.round };
      return () => window.clearTimeout(t);
    }
    prevScoreRef.current = { home: liveHomeGoals, away: liveAwayGoals, round: activeMatch.round };
  }, [activeMatch, isAnimating, liveHomeGoals, liveAwayGoals, userClubId]);

  if (!activeMatch) {
    return (
      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-8 text-center">
        <p className="text-[#8ea396] text-sm">{t('rnd.empty')}</p>
      </div>
    );
  }

  const homeClub = clubMap.get(activeMatch.homeClubId)!;
  const awayClub = clubMap.get(activeMatch.awayClubId)!;

  const visibleScore = (
    events: typeof activeMatch.events,
    homeId: string,
    finalHome: number,
    finalAway: number
  ) => {
    if (!isAnimating) return { home: finalHome, away: finalAway };
    let h = 0;
    let a = 0;
    for (const ev of events) {
      if (ev.type === 'GOAL' && ev.minute <= displayMinute) {
        if (ev.clubId === homeId) h++;
        else a++;
      }
    }
    return { home: h, away: a };
  };

  const userScore = visibleScore(
    activeMatch.events,
    activeMatch.homeClubId,
    activeMatch.homeGoals,
    activeMatch.awayGoals
  );

  const visibleEvents = activeMatch.events.filter(
    (ev) => !isAnimating || ev.minute <= displayMinute
  );

  const showHalftimeControls = Boolean(liveSession && liveSession.phase === 'HALFTIME' && !isAnimating);
  const showDecision75Controls = Boolean(liveSession && liveSession.phase === 'DECISION_75' && !isAnimating);

  const starterSet = new Set(userClub.starterIds);
  const sentOffSet = new Set(liveSession?.sentOffIds ?? []);
  const subbedOutSet = new Set(liveSession?.subbedOutIds ?? []);
  const bookedInMatchSet = new Set(
    (liveSession?.events ?? [])
      .filter((ev) => ev.type === 'YELLOW' && ev.clubId === userClubId)
      .map((ev) => ev.playerId)
  );
  const currentStarters = userClub.roster.filter(
    (p) => starterSet.has(p.id) && !sentOffSet.has(p.id)
  );
  const availableBench = userClub.roster.filter(
    (p) =>
      !starterSet.has(p.id) &&
      !subbedOutSet.has(p.id) &&
      p.suspendedRounds === 0 &&
      p.injuredRounds === 0
  );

  const phaseLabel = isAnimating
    ? t('rnd.phaseLive', { min: displayMinute })
    : showHalftimeControls
    ? t('rnd.phaseHT')
    : showDecision75Controls
    ? t('rnd.phase75')
    : t('rnd.phaseFT');

  const isCupMatch = Boolean(activeMatch.cupStage);
  const allSimultaneous = liveSession ? liveSession.otherRoundResults : results;
  // Na Liga exibe apenas os jogos da mesma divisão; na Copa exibe todos os confrontos da fase
  const simultaneousMatches = isCupMatch
    ? allSimultaneous
    : allSimultaneous.filter((res) => {
        const h = clubMap.get(res.homeClubId);
        return h && h.division === userClub.division;
      });

  return (
    <div className="space-y-4">
      {/* Cronômetro do Estádio */}
      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-3.5 flex items-center justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white inline-flex items-center gap-1.5">
              <Activity
                className={`w-4 h-4 ${
                  isAnimating
                    ? 'text-[#6fd193] animate-pulse'
                    : showHalftimeControls || showDecision75Controls
                    ? 'text-[#f5c542]'
                    : 'text-[#6b8073]'
                }`}
              />
              {activeMatch.cupStage
                ? `${activeMatch.isContinental ? 'Copa Continental' : 'Copa Nacional'} · ${CUP_STAGE_LABEL[activeMatch.cupStage]} · ${phaseLabel}`
                : t('rnd.roundTitle', { round: activeMatch.round, phase: phaseLabel })}
            </span>
            <span className="text-[#f5c542] font-scoreboard font-bold">
              {isAnimating ? `${displayMinute}'` : showHalftimeControls ? "45'" : showDecision75Controls ? "75'" : "90'"}
            </span>
          </div>
          <div className="w-full h-2 bg-[#0a100c] rounded-xs overflow-hidden border border-[#1f2e25]">
            <div
              className={`h-full transition-all duration-100 ${
                showHalftimeControls || showDecision75Controls ? 'bg-[#f5c542]' : 'bg-[#2e9e5b]'
              }`}
              style={{ width: `${Math.min(100, (displayMinute / 90) * 100)}%` }}
            />
          </div>
        </div>

        {!isAnimating && !liveSession && isCupMatch && onOpenCupTab && (
          <button
            onClick={onOpenCupTab}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#f5c542]/15 hover:bg-[#f5c542]/25 border border-[#f5c542]/50 text-xs font-display font-extrabold uppercase tracking-wider text-[#f5c542] cursor-pointer shrink-0"
          >
            <Medal className="w-3.5 h-3.5" />
            {t('rnd.viewBracket')}
          </button>
        )}

        {isAnimating && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onCycleSimSpeed && (
              <button
                type="button"
                onClick={onCycleSimSpeed}
                title="Alternar velocidade da transmissão (1x / 2x / 4x)"
                className="px-2.5 py-1.5 rounded bg-[#142019] hover:bg-[#1f3126] text-xs font-scoreboard font-bold text-[#f5c542] border border-[#2e4437] cursor-pointer"
              >
                {simSpeed}x
              </button>
            )}
            <button
              onClick={onSkipAnimation}
              title="Pular animação (atalho: Espaço)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1b2a21] hover:bg-[#24382c] text-xs font-semibold text-white border border-[#2e4437] cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              {t('rnd.skip')}
            </button>
          </div>
        )}
      </div>

      {/* Placar de Estádio + Súmula */}
      <div className="bg-[#121c16] border border-[#2e4437] rounded-md p-3.5 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex-1 flex flex-col sm:flex-row items-center sm:justify-end gap-1.5 sm:gap-3 text-center sm:text-right min-w-0">
            <span
              className={`order-2 sm:order-1 font-display text-sm sm:text-2xl font-extrabold uppercase tracking-wide leading-tight truncate max-w-full ${
                homeClub.id === userClubId ? 'text-[#f5c542]' : 'text-white'
              }`}
            >
              <span className="sm:hidden">{homeClub.shortName}</span>
              <span className="hidden sm:inline">{homeClub.name}</span>
            </span>
            <div className="order-1 sm:order-2">
              <ClubCrest
                shortName={homeClub.shortName}
                primaryColor={homeClub.primaryColor}
                secondaryColor={homeClub.secondaryColor}
                accentColor={homeClub.accentColor}
                crestPattern={homeClub.crestPattern}
                size="md"
              />
            </div>
          </div>

          <div className="flex flex-col items-center shrink-0">
            <div
              className={`px-3.5 sm:px-5 py-1.5 sm:py-2 rounded bg-[#090f0b] border-2 font-scoreboard text-2xl sm:text-4xl font-bold tracking-widest transition-all duration-200 ${
                goalFlash === 'user'
                  ? 'border-[#2e9e5b] text-[#6fd193] scale-105 shadow-[0_0_18px_rgba(46,158,91,0.45)]'
                  : goalFlash === 'opp'
                  ? 'border-[#dc3545] text-[#f07b86] scale-105 shadow-[0_0_18px_rgba(220,53,69,0.4)]'
                  : 'border-[#2a3d31] text-[#f5c542]'
              }`}
            >
              {userScore.home}
              <span className="text-[#4a6153] mx-1.5 sm:mx-2">x</span>
              {userScore.away}
            </div>
            {activeMatch.isClassic && (
              <div className="mt-1 px-2 py-0.5 rounded-xs bg-[#f5c542]/20 border border-[#f5c542]/50 text-[9px] font-scoreboard font-bold uppercase text-[#f5c542]">
                {getClassicName(homeClub.id, awayClub.id) ?? 'CLÁSSICO'}
              </div>
            )}
            {activeMatch.weather && activeMatch.weather !== 'SOL' && (
              <div
                className={`mt-1 px-2 py-0.5 rounded-xs text-[9px] font-scoreboard font-bold uppercase border ${
                  activeMatch.weather === 'CHUVA'
                    ? 'bg-[#38bdf8]/15 border-[#38bdf8]/45 text-[#7dd3fc]'
                    : 'bg-[#f97316]/15 border-[#f97316]/45 text-[#fdba74]'
                }`}
              >
                {activeMatch.weather === 'CHUVA' ? t('rnd.weatherRain') : t('rnd.weatherCauldron')}
              </div>
            )}
            {!isAnimating &&
              !liveSession &&
              activeMatch.homePenalties !== undefined &&
              activeMatch.awayPenalties !== undefined && (
                <div className="mt-1.5 px-2.5 py-0.5 rounded-xs bg-[#0d1d24] border border-[#38bdf8]/45 text-[10px] sm:text-[11px] font-scoreboard font-bold text-[#7dd3fc]">
                  {t('rnd.penalties')}{' '}
                  {penSeq && revealedPenKicks < totalPenRounds
                    ? `${penSeq.homeKicks.slice(0, revealedPenKicks).filter(Boolean).length} × ${penSeq.awayKicks.slice(0, revealedPenKicks).filter(Boolean).length}`
                    : `${activeMatch.homePenalties} × ${activeMatch.awayPenalties}`}
                </div>
              )}
          </div>

          <div className="flex-1 flex flex-col sm:flex-row items-center sm:justify-start gap-1.5 sm:gap-3 text-center sm:text-left min-w-0">
            <ClubCrest
              shortName={awayClub.shortName}
              primaryColor={awayClub.primaryColor}
              secondaryColor={awayClub.secondaryColor}
              accentColor={awayClub.accentColor}
              crestPattern={awayClub.crestPattern}
              size="md"
            />
            <span
              className={`font-display text-sm sm:text-2xl font-extrabold uppercase tracking-wide leading-tight truncate max-w-full ${
                awayClub.id === userClubId ? 'text-[#f5c542]' : 'text-white'
              }`}
            >
              <span className="sm:hidden">{awayClub.shortName}</span>
              <span className="hidden sm:inline">{awayClub.name}</span>
            </span>
          </div>
        </div>

        {/* Disputa de Pênaltis Cobrança a Cobrança (Copa Nacional) */}
        {penSeq && totalPenRounds > 0 && (
          <div className="bg-[#0b181f] border border-[#38bdf8]/45 rounded p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-scoreboard uppercase text-[#7dd3fc]">
              <span>{t('rnd.penShootout')}</span>
              <span>
                {revealedPenKicks < totalPenRounds
                  ? t('rnd.penKickProgress', {
                      curr: Math.min(revealedPenKicks + 1, totalPenRounds),
                      total: totalPenRounds,
                    })
                  : t('rnd.penEnded')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between bg-[#091217] rounded px-2.5 py-1.5 border border-[#1d3442]">
                <span className="font-scoreboard font-bold text-white">{homeClub.shortName}</span>
                <div className="flex items-center gap-1">
                  {penSeq.homeKicks.map((hit, idx) => (
                    <span
                      key={idx}
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-opacity ${
                        idx >= revealedPenKicks
                          ? 'bg-[#1a2830] text-[#485d69] opacity-40'
                          : hit
                          ? 'bg-[#2e9e5b] text-[#0b120e]'
                          : 'bg-[#dc3545] text-white'
                      }`}
                    >
                      {idx >= revealedPenKicks ? '·' : hit ? '●' : '✕'}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between bg-[#091217] rounded px-2.5 py-1.5 border border-[#1d3442]">
                <span className="font-scoreboard font-bold text-white">{awayClub.shortName}</span>
                <div className="flex items-center gap-1">
                  {penSeq.awayKicks.map((hit, idx) => (
                    <span
                      key={idx}
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-opacity ${
                        idx >= revealedPenKicks
                          ? 'bg-[#1a2830] text-[#485d69] opacity-40'
                          : hit
                          ? 'bg-[#2e9e5b] text-[#0b120e]'
                          : 'bg-[#dc3545] text-white'
                      }`}
                    >
                      {idx >= revealedPenKicks ? '·' : hit ? '●' : '✕'}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Transmissão 2D da Partida */}
        <MatchPitch2D
          homeClub={homeClub}
          awayClub={awayClub}
          userClubId={userClubId}
          events={activeMatch.events}
          homePossession={activeMatch.homePossession}
          displayMinute={displayMinute}
          isAnimating={isAnimating}
          simSpeed={simSpeed}
          phase={liveSession?.phase ?? 'FINISHED'}
          lateOrder={liveSession?.lateOrder}
          weather={activeMatch.weather}
          roundSeed={liveSession?.seed ?? activeMatch.round * 97}
        />

        {/* Estatísticas */}
        <div className="grid grid-cols-3 gap-2 text-center bg-[#0d1510] border border-[#213127] rounded p-3">
          <div>
            <div className="text-[10px] font-scoreboard uppercase text-[#7f9688]">{t('rnd.possession')}</div>
            <div className="text-xs font-scoreboard font-bold text-white mt-0.5">
              {activeMatch.homePossession}% <span className="text-[#4a6153]">|</span> {activeMatch.awayPossession}%
            </div>
            <div className="w-full h-1.5 bg-[#1b2920] overflow-hidden flex mt-1">
              <div className="bg-[#2e9e5b] h-full" style={{ width: `${activeMatch.homePossession}%` }} />
              <div className="bg-[#f5c542] h-full" style={{ width: `${activeMatch.awayPossession}%` }} />
            </div>
          </div>

          <div>
            <div className="text-[10px] font-scoreboard uppercase text-[#7f9688]">{t('rnd.shots')}</div>
            <div className="text-sm font-scoreboard font-bold text-white mt-0.5">
              {activeMatch.stats?.homeShots ?? 0} <span className="text-[#4a6153]">|</span> {activeMatch.stats?.awayShots ?? 0}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-scoreboard uppercase text-[#7f9688]">{t('rnd.shotsOnTarget')}</div>
            <div className="text-sm font-scoreboard font-bold text-white mt-0.5">
              {activeMatch.stats?.homeShotsOnTarget ?? 0} <span className="text-[#4a6153]">|</span> {activeMatch.stats?.awayShotsOnTarget ?? 0}
            </div>
          </div>
        </div>

        {/* VESTIÁRIO: INTERVALO (45') */}
        {showHalftimeControls && liveSession && (
          <div className="bg-[#18241d] border-l-4 border-l-[#f5c542] border border-[#2e4437] rounded p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-lg font-extrabold text-[#f5c542] uppercase tracking-wider">
                  {t('rnd.htTitle')}
                </h4>
                <ul className="mt-1 space-y-0.5 text-xs text-[#dce4df]">
                  {liveSession.halftimeTips.map((tip, i) => (
                    <li key={i}>• {tip}</li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => {
                  setSelectedOutId(null);
                  onResumeSecondHalf();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-base font-black uppercase tracking-wider cursor-pointer shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                {t('rnd.start2H')}
              </button>
            </div>

            {/* Mudança de Formação no Intervalo (sem burlar substituições) */}
            <div className="pt-2.5 border-t border-[#26382d]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-[10px] font-scoreboard uppercase text-[#8ea396]">
                  {t('rnd.htFormation')}
                </span>
                {(() => {
                  const req = FORMATION_SLOTS[userClub.formation];
                  const onPitch = {
                    DEF: currentStarters.filter((p) => p.position === 'DEF').length,
                    MEI: currentStarters.filter((p) => p.position === 'MEI').length,
                    ATA: currentStarters.filter((p) => p.position === 'ATA').length,
                  };
                  const mismatch =
                    onPitch.DEF !== req.DEF || onPitch.MEI !== req.MEI || onPitch.ATA !== req.ATA;
                  return (
                    <span
                      className={`text-[10px] font-scoreboard ${
                        mismatch ? 'text-[#f5c542]' : 'text-[#6fd193]'
                      }`}
                    >
                      Em campo: {onPitch.DEF} DEF · {onPitch.MEI} MEI · {onPitch.ATA} ATA
                      {mismatch ? ` (ideal p/ ${userClub.formation}: ${req.DEF}-${req.MEI}-${req.ATA} — ajuste nas subs)` : ' ✓'}
                    </span>
                  );
                })()}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-9 gap-1">
                {(Object.keys(FORMATION_SLOTS) as Formation[]).map((form) => (
                  <button
                    key={form}
                    onClick={() => onChangeFormation(form)}
                    className={`py-1 rounded text-[11px] font-scoreboard font-bold border cursor-pointer transition-colors ${
                      userClub.formation === form
                        ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                        : 'bg-[#0d1510] border-[#24362b] text-[#8ea396] hover:text-white'
                    }`}
                  >
                    {form}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2.5 border-t border-[#26382d]">
              <div>
                <div className="text-[10px] font-scoreboard uppercase text-[#8ea396] mb-1">{t('squad.style')}</div>
                <div className="grid grid-cols-2 gap-1">
                  {(Object.keys(STYLE_LABEL_KEYS) as PlayStyle[]).map((st) => (
                    <button
                      key={st}
                      onClick={() => onChangePlayStyle(st)}
                      className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                        userClub.playStyle === st
                          ? 'bg-[#2e9e5b]/30 border-[#2e9e5b] text-white'
                          : 'bg-[#0d1510] border-[#24362b] text-[#8ea396]'
                      }`}
                    >
                      {t(STYLE_LABEL_KEYS[st])}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-scoreboard uppercase text-[#8ea396] mb-1">{t('squad.pressing')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['BAIXA', 'MEDIA', 'ALTA'] as PressingLevel[]).map((pr) => (
                    <button
                      key={pr}
                      onClick={() => onChangePressing(pr)}
                      className={`py-1 rounded text-[11px] font-bold border cursor-pointer ${
                        (userClub.pressing ?? 'MEDIA') === pr
                          ? 'bg-[#2e9e5b]/30 border-[#2e9e5b] text-white'
                          : 'bg-[#0d1510] border-[#24362b] text-[#8ea396]'
                      }`}
                    >
                      {pr}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-scoreboard uppercase text-[#8ea396] mb-1">{t('squad.focus')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['EQUILIBRADO', 'PONTAS', 'CENTRO'] as AttackFocus[]).map((fc) => (
                    <button
                      key={fc}
                      onClick={() => onChangeAttackFocus(fc)}
                      className={`py-1 rounded text-[11px] font-bold border cursor-pointer ${
                        (userClub.attackFocus ?? 'EQUILIBRADO') === fc
                          ? 'bg-[#f5c542]/20 border-[#f5c542] text-[#f5c542]'
                          : 'bg-[#0d1510] border-[#24362b] text-[#8ea396]'
                      }`}
                    >
                      {fc === 'EQUILIBRADO' ? 'MISTO' : fc}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Substituições */}
            <div className="pt-2.5 border-t border-[#26382d]">
              <div className="text-xs font-bold text-white inline-flex items-center gap-1.5 mb-2">
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#f5c542]" />
                {t('rnd.subsTitle', { used: liveSession.subsUsed, max: liveSession.maxSubs })}
              </div>

              {liveSession.events.some((e) => e.type === 'SUB' && e.clubId === userClubId) && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {liveSession.events
                    .filter((e) => e.type === 'SUB' && e.clubId === userClubId)
                    .map((sub, idx) => (
                      <span
                        key={`${sub.minute}-${sub.playerId}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#38bdf8]/15 border border-[#38bdf8]/40 text-[11px] text-[#bae6fd]"
                      >
                        <strong className="font-scoreboard text-[#7dd3fc]">{sub.minute}'</strong>
                        {sub.detail}
                      </span>
                    ))}
                </div>
              )}

              {liveSession.subsUsed >= liveSession.maxSubs ? (
                <p className="text-xs text-[#8ea396]">
                  {t('rnd.subsDone', { max: liveSession.maxSubs })}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-[#0d1510] border border-[#24362b] rounded p-2 max-h-40 overflow-y-auto space-y-1">
                    <div className="text-[10px] font-scoreboard uppercase text-[#7f9688] px-1">
                      {t('rnd.onPitchOut')}
                    </div>
                    {currentStarters.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setSelectedOutId(p.id)}
                        className={`w-full flex items-center justify-between px-2 py-1 rounded text-xs cursor-pointer ${
                          selectedOutId === p.id
                            ? 'bg-[#dc3545]/25 border border-[#dc3545] text-white'
                            : 'hover:bg-[#19281f] text-[#cdd8d1]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <strong className="font-scoreboard text-[#7f9688]">{p.position}</strong>
                          {p.name}
                          {bookedInMatchSet.has(p.id) && (
                            <span
                              className="w-2 h-3 rounded-[1px] bg-[#f5c542] inline-block"
                              title="Amarelado neste jogo (risco de expulsão)"
                            />
                          )}
                        </span>
                        <span className="font-scoreboard text-[11px]">
                          {p.rating} · <span className={p.stamina < 70 ? 'text-[#f07b86]' : 'text-[#6fd193]'}>{p.stamina}%</span>
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="bg-[#0d1510] border border-[#24362b] rounded p-2 max-h-40 overflow-y-auto space-y-1">
                    {(() => {
                      const outPlayer = selectedOutId
                        ? currentStarters.find((s) => s.id === selectedOutId)
                        : undefined;
                      const sortedBench = [...availableBench].sort((a, b) => {
                        if (outPlayer) {
                          const aSame = a.position === outPlayer.position ? 1 : 0;
                          const bSame = b.position === outPlayer.position ? 1 : 0;
                          if (aSame !== bSame) return bSame - aSame;
                        }
                        return b.rating + b.stamina * 0.25 - (a.rating + a.stamina * 0.25);
                      });
                      return (
                        <>
                          <div className="text-[10px] font-scoreboard uppercase text-[#7f9688] px-1">
                            Banco (Entra){' '}
                            {outPlayer
                              ? `— ${outPlayer.position} no topo · clique para confirmar`
                              : '— escolha quem sai'}
                          </div>
                          {sortedBench.map((p) => {
                            const samePos = Boolean(outPlayer && p.position === outPlayer.position);
                            const ratingDelta = outPlayer ? p.rating - outPlayer.rating : 0;
                            const staminaDelta = outPlayer ? p.stamina - outPlayer.stamina : 0;
                            return (
                              <button
                                key={p.id}
                                disabled={!selectedOutId}
                                onClick={() => {
                                  if (!selectedOutId) return;
                                  onMakeSubstitution(selectedOutId, p.id);
                                  setSelectedOutId(null);
                                }}
                                className={`w-full flex items-center justify-between px-2 py-1 rounded text-xs disabled:opacity-40 text-white cursor-pointer disabled:cursor-not-allowed transition-colors ${
                                  samePos
                                    ? 'bg-[#2e9e5b]/15 border border-[#2e9e5b]/45 hover:bg-[#2e9e5b]/30'
                                    : 'hover:bg-[#2e9e5b]/25'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  <strong
                                    className={`font-scoreboard ${
                                      samePos ? 'text-[#6fd193]' : 'text-[#7f9688]'
                                    }`}
                                  >
                                    {p.position}
                                  </strong>
                                  <span className="truncate">{p.name}</span>
                                  {samePos && (
                                    <span className="px-1 py-0.2 rounded-xs bg-[#2e9e5b]/30 text-[#6fd193] font-scoreboard text-[9px] font-bold shrink-0">
                                      IDEAL
                                    </span>
                                  )}
                                </span>
                                <span className="font-scoreboard text-[11px] shrink-0">
                                  {p.rating}
                                  {outPlayer && ratingDelta !== 0 && (
                                    <span className={ratingDelta > 0 ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                                      ({ratingDelta > 0 ? `+${ratingDelta}` : ratingDelta})
                                    </span>
                                  )}{' '}
                                  · <span className="text-[#6fd193]">{p.stamina}%</span>
                                  {outPlayer && staminaDelta >= 10 && (
                                    <span className="text-[#7dd3fc] text-[10px]"> (+{staminaDelta}%)</span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ORDEM AOS 75' */}
        {showDecision75Controls && (
          <div className="bg-[#1b1615] border-l-4 border-l-[#dc3545] border border-[#4a262a] rounded p-4 space-y-3">
            <div>
              <h4 className="font-display text-lg font-extrabold text-[#f07b86] uppercase tracking-wider">
                {t('rnd.d75Title')}
              </h4>
              <p className="text-xs text-[#cdd8d1] mt-0.5">
                {t('rnd.d75Desc')}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                onClick={() => onChooseLateOrder('ABAFA')}
                className="p-3 rounded bg-[#dc3545]/20 hover:bg-[#dc3545]/30 border border-[#dc3545]/60 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-1.5 font-display text-base font-extrabold uppercase text-white">
                  <Flame className="w-4 h-4 text-[#f07b86]" /> {t('rnd.orderAbafa')}
                </div>
                <p className="text-[11px] text-[#dce4df] mt-1">
                  {t('rnd.orderAbafaDesc')}
                </p>
              </button>

              <button
                onClick={() => onChooseLateOrder('FECHAR')}
                className="p-3 rounded bg-[#2e9e5b]/20 hover:bg-[#2e9e5b]/30 border border-[#2e9e5b]/60 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-1.5 font-display text-base font-extrabold uppercase text-white">
                  <Shield className="w-4 h-4 text-[#6fd193]" /> {t('rnd.orderFechar')}
                </div>
                <p className="text-[11px] text-[#dce4df] mt-1">
                  {t('rnd.orderFecharDesc')}
                </p>
              </button>

              <button
                onClick={() => onChooseLateOrder('NORMAL')}
                className="p-3 rounded bg-[#16221b] hover:bg-[#1e2f25] border border-[#2d4235] text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-1.5 font-display text-base font-extrabold uppercase text-white">
                  <Scale className="w-4 h-4 text-[#f5c542]" /> {t('rnd.orderNormal')}
                </div>
                <p className="text-[11px] text-[#9ab0a2] mt-1">
                  {t('rnd.orderNormalDesc')}
                </p>
              </button>
            </div>

            {liveSession && liveSession.subsUsed < liveSession.maxSubs && availableBench.length > 0 && (
              <div className="pt-3 border-t border-[#4a262a]">
                <div className="text-xs font-bold text-white inline-flex items-center gap-1.5 mb-2">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#f5c542]" />
                  {t('rnd.subs75', { used: liveSession.subsUsed, max: liveSession.maxSubs })}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-[#0d1510] border border-[#24362b] rounded p-2 max-h-32 overflow-y-auto space-y-1">
                    {currentStarters.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setSelectedOutId(p.id)}
                        className={`w-full flex items-center justify-between px-2 py-1 rounded text-xs cursor-pointer ${
                          selectedOutId === p.id
                            ? 'bg-[#dc3545]/25 border border-[#dc3545] text-white'
                            : 'hover:bg-[#19281f] text-[#cdd8d1]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <strong className="font-scoreboard text-[#7f9688]">{p.position}</strong>
                          {p.name}
                          {bookedInMatchSet.has(p.id) && (
                            <span
                              className="w-2 h-3 rounded-[1px] bg-[#f5c542] inline-block"
                              title="Amarelado neste jogo (risco de expulsão)"
                            />
                          )}
                        </span>
                        <span className="font-scoreboard text-[11px]">{p.rating} · {p.stamina}%</span>
                      </button>
                    ))}
                  </div>
                  <div className="bg-[#0d1510] border border-[#24362b] rounded p-2 max-h-32 overflow-y-auto space-y-1">
                    {availableBench.map((p) => (
                      <button
                        key={p.id}
                        disabled={!selectedOutId}
                        onClick={() => {
                          if (!selectedOutId) return;
                          onMakeSubstitution(selectedOutId, p.id);
                          setSelectedOutId(null);
                        }}
                        className="w-full flex items-center justify-between px-2 py-1 rounded text-xs hover:bg-[#2e9e5b]/25 disabled:opacity-40 text-white cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <strong className="font-scoreboard text-[#7f9688]">{p.position}</strong>
                          {p.name}
                          {bookedInMatchSet.has(p.id) && (
                            <span
                              className="w-2 h-3 rounded-[1px] bg-[#f5c542] inline-block"
                              title="Amarelado neste jogo (risco de expulsão)"
                            />
                          )}
                        </span>
                        <span className="font-scoreboard text-[11px]">{p.rating} · {p.stamina}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Súmula Espelhada (Mandante à esquerda | Minuto | Visitante à direita) */}
        <div className="bg-[#0d1510] border border-[#213127] rounded p-3 space-y-1.5 max-h-72 overflow-y-auto">
          {visibleEvents.length === 0 ? (
            <p className="text-xs text-[#6f8678] text-center py-2">{t('rnd.noEvents')}</p>
          ) : (
            <>
              {/* Cabeçalho de colunas no Desktop */}
              <div className="hidden sm:grid sm:grid-cols-[1fr_44px_1fr] items-center text-[10px] font-scoreboard uppercase text-[#566b5e] pb-1 border-b border-[#1b2820]">
                <span className="text-right pr-2">{homeClub.shortName}</span>
                <span className="text-center">MIN</span>
                <span className="text-left pl-2">{awayClub.shortName}</span>
              </div>

              {visibleEvents.map((ev, i) => {
                const isHomeEv = ev.clubId === homeClub.id;
                const isUserEv = ev.clubId === userClubId;
                const club = clubMap.get(ev.clubId);

                const badge =
                  ev.type === 'GOAL' ? (
                    <span
                      className={`px-1.5 py-0.5 rounded-xs font-scoreboard text-[9px] font-bold shrink-0 ${
                        isUserEv
                          ? 'bg-[#2e9e5b] text-[#0b120e]'
                          : 'bg-[#dc3545]/80 text-white'
                      }`}
                    >
                      {t('rnd.goalBadge')}
                    </span>
                  ) : ev.type === 'SUB' ? (
                    <span className="px-1.5 py-0.5 rounded-xs bg-[#38bdf8]/25 text-[#7dd3fc] font-scoreboard text-[9px] font-bold shrink-0">
                      SUB
                    </span>
                  ) : ev.type === 'INJURY' ? (
                    <span className="px-1.5 py-0.5 rounded-xs bg-[#dc3545]/30 text-[#f07b86] font-scoreboard text-[9px] font-bold shrink-0">
                      DM
                    </span>
                  ) : ev.type === 'RED' ? (
                    <span className="w-2.5 h-3.5 rounded-[1px] bg-[#dc3545] inline-block shrink-0" title="Cartão Vermelho" />
                  ) : (
                    <span className="w-2.5 h-3.5 rounded-[1px] bg-[#f5c542] inline-block shrink-0" title="Cartão Amarelo" />
                  );

                const detailCls =
                  ev.type === 'GOAL'
                    ? isUserEv
                      ? 'text-white font-semibold'
                      : 'text-[#f3c6cb] font-semibold'
                    : ev.type === 'RED'
                    ? 'text-[#f07b86] font-semibold'
                    : 'text-[#cdd8d1]';

                return (
                  <div key={`${ev.minute}-${ev.playerId}-${i}`}>
                    {/* Mobile: 1 coluna com borda lateral verde (seu time) vs vermelha (adversário) */}
                    <div
                      className={`sm:hidden flex items-center gap-2 text-xs pl-2 py-0.5 border-l-2 ${
                        isUserEv ? 'border-l-[#2e9e5b]' : 'border-l-[#dc3545]/70'
                      }`}
                    >
                      <span className="font-scoreboard text-[#7f9688] w-7 shrink-0">{ev.minute}'</span>
                      <span className="font-scoreboard font-bold text-[#9ab0a2] w-8 shrink-0">
                        {club?.shortName}
                      </span>
                      {badge}
                      <span className={detailCls}>{ev.detail}</span>
                    </div>

                    {/* Desktop: Timeline Espelhada (Mandante | Min | Visitante) */}
                    <div className="hidden sm:grid sm:grid-cols-[1fr_44px_1fr] items-center gap-1 text-xs py-0.5">
                      <div className="flex items-center justify-end gap-2 text-right pr-2">
                        {isHomeEv && (
                          <>
                            <span className={detailCls}>{ev.detail}</span>
                            {badge}
                          </>
                        )}
                      </div>
                      <div className="text-center font-scoreboard text-[11px] text-[#7f9688] bg-[#121c16] rounded-xs py-0.5 border border-[#1f2e25]">
                        {ev.minute}'
                      </div>
                      <div className="flex items-center justify-start gap-2 text-left pl-2">
                        {!isHomeEv && (
                          <>
                            {badge}
                            <span className={detailCls}>{ev.detail}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Craque do Jogo (MVP) + Ações Rápidas Pós-Jogo */}
        {!liveSession && !isAnimating && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#142019] border border-[#2c4234] rounded p-3">
            {activeMatch.mvp ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="px-2 py-1 rounded bg-[#f5c542] text-[#0b120e] font-scoreboard text-sm font-black shrink-0">
                  {activeMatch.mvp.rating.toFixed(1)}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-scoreboard uppercase text-[#f5c542] inline-flex items-center gap-1">
                    <Star className="w-3 h-3 fill-current" />
                    {t('rnd.mvpTitle')}
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    {activeMatch.mvp.playerName}{' '}
                    <span className="text-[#8ea396] font-normal">
                      ({activeMatch.mvp.clubShortName}) · {activeMatch.mvp.summary}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div />
            )}

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  const penStr =
                    activeMatch.homePenalties !== undefined && activeMatch.awayPenalties !== undefined
                      ? ` (${activeMatch.homePenalties}x${activeMatch.awayPenalties} pên.)`
                      : '';
                  const mvpStr = activeMatch.mvp
                    ? ` | MVP: ${activeMatch.mvp.playerName} (${activeMatch.mvp.rating.toFixed(1)})`
                    : '';
                  const shareText = `⚽ Professor FC — ${homeClub.name} ${activeMatch.homeGoals}x${activeMatch.awayGoals} ${awayClub.name}${penStr}${mvpStr} | Jogue grátis: https://fabioferreira84.itch.io/professor-fc`;
                  navigator.clipboard?.writeText(shareText).catch(() => {});
                  setCopiedShare(true);
                  window.setTimeout(() => setCopiedShare(false), 2200);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0d1510] hover:bg-[#1a2920] border border-[#24362b] text-[11px] font-semibold text-[#cdd8d1] cursor-pointer"
              >
                {copiedShare ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#6fd193]" />
                    {t('rnd.copied')}
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    {t('rnd.share')}
                  </>
                )}
              </button>

              {onOpenSquadTab && (
                <button
                  onClick={onOpenSquadTab}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0d1510] hover:bg-[#1a2920] border border-[#24362b] text-[11px] font-semibold text-[#cdd8d1] cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  {t('tab.squad')}
                </button>
              )}

              {canPlayNextRound && onNextRound && (
                <button
                  onClick={onNextRound}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {t('rnd.nextRound')}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Diagnóstico + Diário da Bola */}
        {!liveSession && !isAnimating && activeMatch.diagnostics.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-3.5">
              <div className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wider text-[#6fd193] mb-2">
                <MessageSquareText className="w-4 h-4" />
                {t('rnd.matchRead')}
              </div>
              <ul className="space-y-1 text-xs text-[#cdd8d1] list-disc list-inside">
                {activeMatch.diagnostics.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>

            {activeMatch.headline && (
              <div className="bg-[#f3efe6] text-[#141714] rounded p-3.5 border-2 border-[#1b221c] shadow-md">
                <div className="flex items-center justify-between border-b-2 border-[#141714] pb-1 mb-1.5">
                  <span className="inline-flex items-center gap-1 font-display text-xs font-black uppercase tracking-widest text-[#b91c1c]">
                    <Newspaper className="w-3.5 h-3.5" />
                    {t('rnd.paperName')} · {activeMatch.headline.kicker}
                  </span>
                  <span className="text-[10px] font-scoreboard text-[#4a524b]">RODADA {activeMatch.round}</span>
                </div>
                <div className="font-display text-xl font-black uppercase leading-tight tracking-tight">
                  {activeMatch.headline.headline}
                </div>
                <div className="mt-2 space-y-1 text-[11px] text-[#353d36] italic border-t border-[#141714]/20 pt-1.5">
                  {activeMatch.headline.fanComments.map((c, idx) => (
                    <div key={idx}>{c}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Outros Jogos da Rodada */}
      {simultaneousMatches.length > 0 && (
        <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
          <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#8ea396] mb-2.5">
            {liveSession ? t('rnd.otherMatches') : t('rnd.roundResults')}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {simultaneousMatches.map((res) => {
              const h = clubMap.get(res.homeClubId)!;
              const a = clubMap.get(res.awayClubId)!;
              const score = visibleScore(res.events, res.homeClubId, res.homeGoals, res.awayGoals);
              const isUser = h.id === userClubId || a.id === userClubId;
              return (
                <div
                  key={res.fixtureId}
                  className={`flex items-center justify-between px-3 py-2 rounded border text-xs ${
                    isUser
                      ? 'bg-[#1a2b21] border-[#f5c542]/50'
                      : 'bg-[#0d1510] border-[#213127]'
                  }`}
                >
                  <span className="flex-1 text-right font-semibold text-[#eaece8] truncate pr-2">
                    {h.name}
                  </span>
                  <span className="font-scoreboard font-bold text-sm px-2.5 py-0.5 rounded-xs bg-[#080d0a] border border-[#24362b] text-[#f5c542] shrink-0">
                    {score.home} - {score.away}
                  </span>
                  <span className="flex-1 text-left font-semibold text-[#eaece8] truncate pl-2">
                    {a.name}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
