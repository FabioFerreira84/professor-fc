import {
  Activity,
  Briefcase,
  Building2,
  FastForward,
  Medal,
  MessageSquarePlus,
  Play,
  RotateCcw,
  Table2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { Club, CupStage, GameState, LiveMatchSession } from '../engine/types';
import { CUP_STAGE_LABEL } from '../engine/cupEngine';
import { formatMoney } from '../engine/storage';
import { ClubCrest } from './ClubCrest';
import { LOCALE_OPTIONS, useI18n } from '../i18n';

export type TabKey = 'squad' | 'club' | 'market' | 'round' | 'cup' | 'standings' | 'hof';

export interface NavTab {
  key: TabKey;
  label: string;
  shortLabel: string;
  icon: typeof Users;
  badgeCount?: number;
  badgeUrgent?: boolean;
  badgeTitle?: string;
}

export interface NextOpponentInfo {
  club: Club;
  isHome: boolean;
  round: number;
}

export interface LineupWarnings {
  unavailable: number;
  exhausted: number;
  total: number;
}

export function computeLineupWarnings(userClub: Club): LineupWarnings {
  const starterSet = new Set(userClub.starterIds);
  const starters = userClub.roster.filter((p) => starterSet.has(p.id));
  const unavailable = starters.filter((p) => p.injuredRounds > 0 || p.suspendedRounds > 0).length;
  const exhausted = starters.filter(
    (p) => p.injuredRounds === 0 && p.suspendedRounds === 0 && p.stamina < 60
  ).length;
  return { unavailable, exhausted, total: unavailable + exhausted };
}

export function buildNavTabs(
  game: GameState,
  userClub: Club,
  cupBadgeCount: number,
  t: ReturnType<typeof useI18n>['t']
): NavTab[] {
  const clubBadgeCount =
    (userClub.youthAcademy?.length ?? 0) +
    userClub.roster.filter((p) => (p.contractYears ?? 2) <= 1 && !p.loanedFromClubId).length;
  return [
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
}

interface AppHeaderProps {
  game: GameState;
  userClub: Club;
  userRank: number;
  nextOpponent?: NextOpponentInfo;
  tabs: NavTab[];
  activeTab: TabKey;
  interactiveMode: boolean;
  liveSession: LiveMatchSession | null;
  isAnimating: boolean;
  pendingCupStage: CupStage | null;
  lineupWarnings: LineupWarnings;
  soundOn: boolean;
  onSelectTab: (tab: TabKey) => void;
  onToggleInteractiveMode: () => void;
  onPlayCupStage: () => void;
  onAdvanceSeason: () => void;
  onPlayRound: () => void;
  onToggleSound: () => void;
  onOpenFeedback: () => void;
  onOpenSaveModal: () => void;
}

export function AppHeader({
  game,
  userClub,
  userRank,
  nextOpponent,
  tabs,
  activeTab,
  interactiveMode,
  liveSession,
  isAnimating,
  pendingCupStage,
  lineupWarnings,
  soundOn,
  onSelectTab,
  onToggleInteractiveMode,
  onPlayCupStage,
  onAdvanceSeason,
  onPlayRound,
  onToggleSound,
  onOpenFeedback,
  onOpenSaveModal,
}: AppHeaderProps) {
  const { locale, cycleLocale, t } = useI18n();

  return (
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
                    {nextOpponent.isHome ? 'vs' : '@'}{' '}
                    <strong className="text-white">{nextOpponent.club.shortName}</strong>{' '}
                    <span className="text-[#7f9688]">
                      ({nextOpponent.isHome ? t('common.homeAbbr') : t('common.awayAbbr')})
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => !liveSession && onToggleInteractiveMode()}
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
              onClick={onPlayCupStage}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded bg-[#2e9e5b] hover:bg-[#36b86a] text-[#0b120e] font-display text-sm sm:text-base font-black uppercase tracking-wider cursor-pointer transition-colors"
            >
              <Medal className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">{t('tab.cupShort')}</span>
              <span className="hidden sm:inline">
                {t('hdr.cupBtn', { stage: CUP_STAGE_LABEL[pendingCupStage] })}
              </span>
            </button>
          ) : game.seasonFinished ? (
            <button
              onClick={onAdvanceSeason}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-sm sm:text-base font-black uppercase tracking-wider cursor-pointer transition-colors"
            >
              <FastForward className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">{t('hdr.nextSeasonShort')}</span>
              <span className="hidden sm:inline">{t('hdr.nextSeason')}</span>
            </button>
          ) : (
            <button
              onClick={onPlayRound}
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
                {liveSession
                  ? t('hdr.onPitchShort')
                  : t('hdr.playRoundShort', { round: game.currentRound })}
              </span>
              <span className="hidden sm:inline">
                {liveSession
                  ? t('hdr.onPitch')
                  : t('hdr.playRound', { round: game.currentRound })}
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
            onClick={onToggleSound}
            title={soundOn ? t('hdr.muteSound') : t('hdr.unmuteSound')}
            className="p-2 rounded bg-[#121c16] hover:bg-[#1a2920] border border-[#24362b] text-[#8ea396] hover:text-white cursor-pointer transition-colors"
            aria-label={soundOn ? t('hdr.muteSound') : t('hdr.unmuteSound')}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-[#6fd193]" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenFeedback}
            title={t('hdr.feedback')}
            className="hidden sm:inline-flex items-center gap-1 p-2 rounded bg-[#121c16] hover:bg-[#1a2920] border border-[#24362b] text-[#8ea396] hover:text-[#f5c542] cursor-pointer transition-colors"
            aria-label={t('hdr.feedback')}
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenSaveModal}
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
              onClick={() => onSelectTab(tab.key)}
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
  );
}
