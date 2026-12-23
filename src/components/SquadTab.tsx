import { useState } from 'react';
import {
  Link2,
  Wand2,
  AlertTriangle,
  Binoculars,
  ShieldAlert,
  ChevronDown,
  Target,
  UserCheck,
  Shield,
  ClipboardList,
} from 'lucide-react';
import type { StaffBriefingItem } from '../engine/staffBriefing';
import type {
  AttackFocus,
  AutoPickMode,
  Club,
  Formation,
  H2HRecord,
  PlayStyle,
  Player,
  PressingLevel,
  WeeklyTraining,
} from '../engine/types';
import { FORMATION_SLOTS, TRAIT_META } from '../engine/types';
import { evaluatePotentialSynergies, evaluateSynergies } from '../engine/synergy';
import { computeSectorStrength, getStyleMatchupBonus } from '../engine/matchSimulator';
import { isClassicMatch } from '../engine/rivalries';
import { getSetPieceScore } from '../data/defaultPack';
import { ClubCrest } from './ClubCrest';
import { TacticalPitch } from './TacticalPitch';
import { PlayerDataTable } from './PlayerDataTable';
import {
  PlayerAvailabilityBadge,
  PlayerNameButton,
  PosBadge,
  PotentialIvCell,
  StaminaCell,
} from './PlayerPrimitives';
import { useI18n, type TranslationKey } from '../i18n';

interface SquadTabProps {
  club: Club;
  nextOpponent?: { club: Club; isHome: boolean; round: number };
  h2hRecord?: H2HRecord;
  userRank?: number;
  opponentRank?: number;
  onChangeFormation: (formation: Formation) => void;
  onChangePlayStyle: (style: PlayStyle) => void;
  onChangePressing: (pressing: PressingLevel) => void;
  onChangeAttackFocus: (focus: AttackFocus) => void;
  onChangeWeeklyTraining: (training: WeeklyTraining) => void;
  onToggleAutoSubs: () => void;
  onChangeSetPieceTaker: (playerId: string) => void;
  onChangeCaptain: (playerId: string) => void;
  onToggleStarter: (playerId: string) => void;
  onAutoPick: (mode: AutoPickMode) => void;
  onInspectPlayer: (player: Player) => void;
  staffBriefing?: StaffBriefingItem[];
  onInspectBriefingTarget?: (target: NonNullable<StaffBriefingItem['inspectTarget']>) => void;
  onNavigateTab?: (tab: 'club' | 'market') => void;
}

const POS_ORDER: Record<Player['position'], number> = { GOL: 0, DEF: 1, MEI: 2, ATA: 3 };

const STYLE_INFO: Record<PlayStyle, { labelKey: TranslationKey; hintKey: TranslationKey }> = {
  EQUILIBRADO: { labelKey: 'squad.styleBal', hintKey: 'squad.styleBalHint' },
  OFENSIVO: { labelKey: 'squad.styleOff', hintKey: 'squad.styleOffHint' },
  CONTRA_ATAQUE: { labelKey: 'squad.styleCtr', hintKey: 'squad.styleCtrHint' },
  RETRANCA: { labelKey: 'squad.styleDef', hintKey: 'squad.styleDefHint' },
};

const PRESSING_INFO: Record<PressingLevel, { labelKey: TranslationKey; hintKey: TranslationKey }> = {
  BAIXA: { labelKey: 'squad.pressLow', hintKey: 'squad.pressLowHint' },
  MEDIA: { labelKey: 'squad.pressMed', hintKey: 'squad.pressMedHint' },
  ALTA: { labelKey: 'squad.pressHigh', hintKey: 'squad.pressHighHint' },
};

const FOCUS_INFO: Record<AttackFocus, { labelKey: TranslationKey; hintKey: TranslationKey }> = {
  EQUILIBRADO: { labelKey: 'squad.focusMix', hintKey: 'squad.focusMixHint' },
  PONTAS: { labelKey: 'squad.focusWings', hintKey: 'squad.focusWingsHint' },
  CENTRO: { labelKey: 'squad.focusCenter', hintKey: 'squad.focusCenterHint' },
};

const TRAINING_INFO: Record<
  WeeklyTraining,
  { labelKey: TranslationKey; badgeKey: TranslationKey; hintKey: TranslationKey }
> = {
  EQUILIBRADO: { labelKey: 'squad.trBal', badgeKey: 'squad.trBalBadge', hintKey: 'squad.trBalHint' },
  BOLAS_PARADAS: { labelKey: 'squad.trSet', badgeKey: 'squad.trSetBadge', hintKey: 'squad.trSetHint' },
  TATICO: { labelKey: 'squad.trTac', badgeKey: 'squad.trTacBadge', hintKey: 'squad.trTacHint' },
  REGENERATIVO: { labelKey: 'squad.trReg', badgeKey: 'squad.trRegBadge', hintKey: 'squad.trRegHint' },
};

const AUTO_PICK_OPTIONS: Array<{
  mode: AutoPickMode;
  labelKey: TranslationKey;
  descKey: TranslationKey;
}> = [
  { mode: 'FORCA', labelKey: 'squad.pickForca', descKey: 'squad.pickForcaDesc' },
  { mode: 'FISICO', labelKey: 'squad.pickFisico', descKey: 'squad.pickFisicoDesc' },
  { mode: 'ENTROSAMENTO', labelKey: 'squad.pickSynergy', descKey: 'squad.pickSynergyDesc' },
  { mode: 'BASE', labelKey: 'squad.pickBase', descKey: 'squad.pickBaseDesc' },
];

export function SquadTab({
  club,
  nextOpponent,
  h2hRecord,
  userRank,
  opponentRank,
  onChangeFormation,
  onChangePlayStyle,
  onChangePressing,
  onChangeAttackFocus,
  onChangeWeeklyTraining,
  onToggleAutoSubs,
  onChangeSetPieceTaker,
  onChangeCaptain,
  onToggleStarter,
  onAutoPick,
  onInspectPlayer,
  staffBriefing = [],
  onInspectBriefingTarget,
  onNavigateTab,
}: SquadTabProps) {
  const { t } = useI18n();
  const [autoPickOpen, setAutoPickOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [showPitch, setShowPitch] = useState(true);
  const [rosterSort, setRosterSort] = useState<'default' | 'rating' | 'stamina' | 'age' | 'potential' | 'goals'>('default');
  const starterSet = new Set(club.starterIds);
  const starters = club.roster.filter((p) => starterSet.has(p.id));
  const outfieldStarters = [...starters]
    .filter((p) => p.position !== 'GOL')
    .sort((a, b) => getSetPieceScore(b) - getSetPieceScore(a));
  const effectiveSetPieceTakerId =
    outfieldStarters.find((p) => p.id === club.setPieceTakerId)?.id ??
    outfieldStarters[0]?.id ??
    '';
  const captainCandidates = [...starters].sort(
    (a, b) => (b.age >= 28 ? 10 : 0) + b.rating - ((a.age >= 28 ? 10 : 0) + a.rating)
  );
  const effectiveCaptainId =
    captainCandidates.find((p) => p.id === club.captainId)?.id ??
    captainCandidates[0]?.id ??
    '';
  const bench = club.roster.filter(
    (p) => !starterSet.has(p.id) && p.suspendedRounds === 0 && p.injuredRounds === 0
  );
  const synergies = evaluateSynergies(starters);
  const potentialSynergies = evaluatePotentialSynergies(starters, bench);
  const mySectors = computeSectorStrength(club);
  const oppSectors = nextOpponent ? computeSectorStrength(nextOpponent.club) : null;

  const sortedRoster = [...club.roster].sort((a, b) => {
    if (rosterSort === 'rating') return b.rating - a.rating || b.stamina - a.stamina;
    if (rosterSort === 'stamina') return b.stamina - a.stamina || b.rating - a.rating;
    if (rosterSort === 'age') return a.age - b.age || b.potential - a.potential;
    if (rosterSort === 'potential') return b.potential - a.potential || (b.growthIv ?? 0) - (a.growthIv ?? 0);
    if (rosterSort === 'goals') return b.goals - a.goals || b.assists - a.assists;
    const aStarter = starterSet.has(a.id) ? 0 : 1;
    const bStarter = starterSet.has(b.id) ? 0 : 1;
    if (aStarter !== bStarter) return aStarter - bStarter;
    if (POS_ORDER[a.position] !== POS_ORDER[b.position]) {
      return POS_ORDER[a.position] - POS_ORDER[b.position];
    }
    return b.rating - a.rating;
  });

  const lineupProblems = starters.filter(
    (p) => p.injuredRounds > 0 || p.suspendedRounds > 0 || p.stamina < 55
  );
  const isClassic = nextOpponent ? isClassicMatch(club.id, nextOpponent.club.id) : false;
  const isSixPointer = Boolean(
    userRank &&
      opponentRank &&
      ((userRank <= 4 && opponentRank <= 4) || (userRank >= 12 && opponentRank >= 12))
  );

  const sectorRows = oppSectors
    ? [
        { label: 'GOL', mine: Math.round(mySectors.gol), opp: Math.round(oppSectors.gol) },
        { label: 'DEF', mine: Math.round(mySectors.def), opp: Math.round(oppSectors.def) },
        { label: 'MEI', mine: Math.round(mySectors.mei), opp: Math.round(oppSectors.mei) },
        { label: 'ATA', mine: Math.round(mySectors.ata), opp: Math.round(oppSectors.ata) },
      ]
    : [];

  const matchupStatus = nextOpponent && oppSectors
    ? (() => {
        const avgDiff = Math.round(
          sectorRows.reduce((s, r) => s + (r.mine - r.opp), 0) / Math.max(1, sectorRows.length)
        );
        const myAdv = getStyleMatchupBonus(club.playStyle, nextOpponent.club.playStyle);
        const oppAdv = getStyleMatchupBonus(nextOpponent.club.playStyle, club.playStyle);

        const counterTip =
          nextOpponent.club.playStyle === 'OFENSIVO'
            ? t('squad.tipCounter')
            : nextOpponent.club.playStyle === 'RETRANCA'
            ? t('squad.tipBreakBlock')
            : nextOpponent.club.playStyle === 'CONTRA_ATAQUE'
            ? t('squad.tipNoSpace')
            : t('squad.tipPress');

        const myStyleLabel = t(STYLE_INFO[club.playStyle].labelKey);
        const oppStyleLabel = t(STYLE_INFO[nextOpponent.club.playStyle].labelKey);

        if (avgDiff >= 15) {
          return {
            tone: 'good' as const,
            text: t('squad.matchHugeFav', {
              diff: avgDiff,
              extra:
                oppAdv.bonus > 0
                  ? t('squad.matchHugeWarn', { style: oppStyleLabel })
                  : t('squad.matchHugeRotate'),
            }),
          };
        }
        if (avgDiff >= 7) {
          return {
            tone: 'good' as const,
            text: t('squad.matchFav', {
              diff: avgDiff,
              extra:
                myAdv.bonus > 0
                  ? t('squad.matchFavStyle', { style: myStyleLabel })
                  : counterTip,
            }),
          };
        }
        if (avgDiff <= -8) {
          return {
            tone: 'warn' as const,
            text: t('squad.matchHard', { diff: avgDiff, tip: counterTip }),
          };
        }
        if (myAdv.bonus > 0) {
          return {
            tone: 'good' as const,
            text: t('squad.matchGoodStyle', { myStyle: myStyleLabel, oppStyle: oppStyleLabel }),
          };
        }
        if (oppAdv.bonus > 0) {
          return {
            tone: 'warn' as const,
            text: t('squad.matchBadStyle', {
              oppStyle: oppStyleLabel,
              myStyle: myStyleLabel,
              tip: counterTip,
            }),
          };
        }
        return {
          tone: 'neutral' as const,
          text: t('squad.matchEven', {
            diff: avgDiff >= 0 ? `+${avgDiff}` : avgDiff,
            tip: counterTip,
          }),
        };
      })()
    : null;

  return (
    <div className="space-y-4">
      {/* Alerta Pré-Jogo (Lesionado, Suspenso ou Exausto nos 11 titulares) */}
      {lineupProblems.length > 0 && (
        <div className="bg-[#dc3545]/15 border border-[#dc3545]/60 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#f8c2c7]">
            <AlertTriangle className="w-4 h-4 text-[#f07b86] shrink-0" />
            <span>
              <strong>{t('squad.precheck')}</strong>{' '}
              {lineupProblems
                .map((p) =>
                  p.injuredRounds > 0
                    ? `${p.name} (${t('squad.injured')})`
                    : p.suspendedRounds > 0
                    ? `${p.name} (${t('squad.suspended')})`
                    : `${p.name} (${t('squad.staminaLbl', { val: p.stamina })})`
                )
                .join(', ')}
              .
            </span>
          </div>
          <button
            type="button"
            onClick={() => onAutoPick('FISICO')}
            className="px-2.5 py-1 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-[11px] font-black uppercase cursor-pointer shrink-0"
          >
            {t('squad.fixLineup')}
          </button>
        </div>
      )}

      {/* Relatório da Comissão Técnica (Compacto e Colapsável para não empurrar o elenco) */}
      {staffBriefing.length > 0 && (
        <div className="bg-[#111b15] border border-[#24362b] rounded-md overflow-hidden">
          <button
            type="button"
            onClick={() => setBriefingOpen((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[#16241b] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#f5c542]">
              <ClipboardList className="w-4 h-4" />
              {t('squad.staffReport')}
              <span className="px-1.5 py-0.2 rounded-full bg-[#f5c542]/20 text-[#f5c542] font-scoreboard text-[10px]">
                {staffBriefing.length}
              </span>
              {!briefingOpen && (
                <span className="hidden md:inline font-sans font-normal normal-case text-[11px] text-[#8ea396] truncate max-w-md">
                  — {staffBriefing[0].text}
                </span>
              )}
            </div>
            <ChevronDown
              className={`w-4 h-4 text-[#8ea396] transition-transform ${briefingOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {briefingOpen && (
            <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-1 md:grid-cols-2 gap-2 border-t border-[#1d2c23]">
              {staffBriefing.map((item) => (
                <div
                  key={item.id}
                  className={`rounded px-3 py-2 border text-xs flex items-start justify-between gap-2 ${
                    item.tone === 'warn'
                      ? 'bg-[#f5c542]/10 border-[#f5c542]/35 text-[#fae7b1]'
                      : item.tone === 'good'
                      ? 'bg-[#2e9e5b]/15 border-[#2e9e5b]/40 text-[#c9f0d8]'
                      : 'bg-[#0d1510] border-[#213127] text-[#cdd8d1]'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-[9px] font-scoreboard font-bold uppercase px-1.5 py-0.5 rounded-xs bg-[#0b120e] text-[#f5c542] mr-1.5">
                      {item.role}
                    </span>
                    <span>{item.text}</span>
                  </div>
                  {item.inspectTarget && onInspectBriefingTarget && (
                    <button
                      onClick={() => onInspectBriefingTarget(item.inspectTarget!)}
                      className="text-[10px] font-scoreboard font-bold text-[#f5c542] hover:underline shrink-0 cursor-pointer"
                    >
                      {t('squad.sheet')}
                    </button>
                  )}
                  {item.goToTab && onNavigateTab && (
                    <button
                      onClick={() => onNavigateTab(item.goToTab!)}
                      className="text-[10px] font-scoreboard font-bold text-[#6fd193] hover:underline shrink-0 cursor-pointer"
                    >
                      {t('squad.view')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Relatório do Olheiro / Próximo Jogo (com Clima de Clássico + H2H) */}
      {nextOpponent && oppSectors && matchupStatus && (
        <div
          className={`rounded-md p-4 border ${
            isClassic
              ? 'bg-[linear-gradient(135deg,_rgba(245,197,66,0.12)_0%,_#121c16_55%)] border-[#f5c542]/60'
              : isSixPointer
              ? 'bg-[#141f18] border-[#38bdf8]/45'
              : 'bg-[#131e17] border-[#263a2e]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-2.5 border-b border-[#1d2b22]">
            <div className="flex flex-wrap items-center gap-2">
              <Binoculars className="w-4 h-4 text-[#f5c542]" />
              <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-white">
                {t('squad.nextMatchTitle', {
                  round: nextOpponent.round,
                  venue: nextOpponent.isHome ? t('squad.home') : t('squad.away'),
                })}
              </h3>
              {isClassic && (
                <span className="px-2 py-0.5 rounded-xs bg-[#f5c542] text-[#0b120e] font-display text-[10px] font-black uppercase tracking-wider">
                  {t('squad.classic')}
                </span>
              )}
              {!isClassic && isSixPointer && (
                <span className="px-2 py-0.5 rounded-xs bg-[#38bdf8]/20 border border-[#38bdf8]/50 text-[#7dd3fc] font-display text-[10px] font-black uppercase tracking-wider">
                  {t('squad.sixPointer')}
                </span>
              )}
              {h2hRecord && h2hRecord.wins + h2hRecord.draws + h2hRecord.losses > 0 && (
                <span className="text-[10px] font-scoreboard text-[#8ea396] bg-[#0c140f] border border-[#223328] rounded px-2 py-0.5">
                  H2H: <strong className="text-[#6fd193]">{h2hRecord.wins}V</strong>{' '}
                  <span>{h2hRecord.draws}E</span>{' '}
                  <strong className="text-[#f07b86]">{h2hRecord.losses}D</strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <ClubCrest
                shortName={nextOpponent.club.shortName}
                primaryColor={nextOpponent.club.primaryColor}
                secondaryColor={nextOpponent.club.secondaryColor}
                accentColor={nextOpponent.club.accentColor}
                crestPattern={nextOpponent.club.crestPattern}
                size="sm"
              />
              <span className="font-bold text-white">{nextOpponent.club.name}</span>
              <span className="text-[#566b5e]">|</span>
              <span className="font-scoreboard text-[#f5c542]">{nextOpponent.club.formation}</span>
              <span className="text-[#566b5e]">|</span>
              <span className="text-[#cdd8d1]">{t(STYLE_INFO[nextOpponent.club.playStyle].labelKey)}</span>
              <span className="text-[#566b5e]">|</span>
              <span className="text-[#8ea396]">
                {t('squad.pressLabel', { level: t(PRESSING_INFO[nextOpponent.club.pressing ?? 'MEDIA'].labelKey) })}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-center">
            <div className="grid grid-cols-4 gap-2">
              {sectorRows.map((row) => {
                const diff = row.mine - row.opp;
                return (
                  <div
                    key={row.label}
                    className="bg-[#0d1510] border border-[#213127] rounded p-2 text-center"
                  >
                    <div className="text-[10px] font-scoreboard font-bold text-[#7f9688]">{row.label}</div>
                    <div className="mt-0.5 flex items-baseline justify-center gap-1 font-scoreboard">
                      <span className="text-base font-bold text-white">{row.mine}</span>
                      <span className="text-[10px] text-[#5e7366]">x</span>
                      <span className="text-xs text-[#8ea396]">{row.opp}</span>
                    </div>
                    <div
                      className={`text-[10px] font-scoreboard font-bold mt-0.5 ${
                        diff > 2 ? 'text-[#6fd193]' : diff < -2 ? 'text-[#f07b86]' : 'text-[#6b8073]'
                      }`}
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              className={`rounded p-3 text-xs border flex items-start gap-2 ${
                matchupStatus.tone === 'good'
                  ? 'bg-[#2e9e5b]/15 border-[#2e9e5b]/40 text-[#c9f0d8]'
                  : matchupStatus.tone === 'warn'
                  ? 'bg-[#f5c542]/10 border-[#f5c542]/40 text-[#fae7b1]'
                  : 'bg-[#0d1510] border-[#213127] text-[#b4c4ba]'
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{matchupStatus.text}</span>
            </div>
          </div>
        </div>
      )}

      {/* Campinho Tático Visual (Toggle) */}
      <div className="space-y-2">
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setShowPitch((v) => !v)}
            className="text-[11px] font-scoreboard text-[#8ea396] hover:text-[#f5c542] cursor-pointer"
          >
            {showPitch ? t('squad.hidePitch') : t('squad.showPitch')}
          </button>
        </div>
        {showPitch && (
          <TacticalPitch
            mode="squad"
            formation={club.formation}
            starters={starters}
            captainId={effectiveCaptainId}
            onInspectPlayer={onInspectPlayer}
          />
        )}
      </div>

      {/* Prancheta + Entrosamento */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-white">
              {t('squad.board')}
            </h3>
            <div className="relative">
              <button
                onClick={() => setAutoPickOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded bg-[#1a2920] hover:bg-[#22362a] text-[#f5c542] border border-[#2c4234] cursor-pointer transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {t('squad.autoPick')}
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>
              {autoPickOpen && (
                <div className="absolute right-0 mt-1 w-52 bg-[#0d1510] border border-[#2c4234] rounded-md shadow-xl z-30 py-1">
                  {AUTO_PICK_OPTIONS.map((opt) => (
                    <button
                      key={opt.mode}
                      onClick={() => {
                        onAutoPick(opt.mode);
                        setAutoPickOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#1a2920] cursor-pointer transition-colors"
                    >
                      <div className="text-xs font-bold text-white">{t(opt.labelKey)}</div>
                      <div className="text-[10px] text-[#8ea396]">{t(opt.descKey)}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-scoreboard uppercase text-[#7f9688] block mb-1">
              {t('squad.formation')}
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(FORMATION_SLOTS) as Formation[]).map((f) => (
                <button
                  key={f}
                  onClick={() => onChangeFormation(f)}
                  className={`py-1.5 rounded font-scoreboard text-xs font-bold border transition-colors cursor-pointer ${
                    club.formation === f
                      ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                      : 'bg-[#0d1510] border-[#24362b] text-[#9ab0a2] hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-scoreboard uppercase text-[#7f9688] block mb-1">{t('squad.style')}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(STYLE_INFO) as PlayStyle[]).map((style) => (
                <button
                  key={style}
                  onClick={() => onChangePlayStyle(style)}
                  title={t(STYLE_INFO[style].hintKey)}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold border text-left transition-colors cursor-pointer ${
                    club.playStyle === style
                      ? 'bg-[#2e9e5b]/25 border-[#2e9e5b] text-white'
                      : 'bg-[#0d1510] border-[#24362b] text-[#9ab0a2] hover:text-white'
                  }`}
                >
                  {t(STYLE_INFO[style].labelKey)}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#7f9688] mt-1">{t(STYLE_INFO[club.playStyle].hintKey)}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-scoreboard uppercase text-[#7f9688] block mb-1">{t('squad.pressing')}</label>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(PRESSING_INFO) as PressingLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => onChangePressing(lvl)}
                    title={t(PRESSING_INFO[lvl].hintKey)}
                    className={`py-1.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                      (club.pressing ?? 'MEDIA') === lvl
                        ? 'bg-[#2e9e5b]/25 border-[#2e9e5b] text-white'
                        : 'bg-[#0d1510] border-[#24362b] text-[#9ab0a2] hover:text-white'
                    }`}
                  >
                    {t(PRESSING_INFO[lvl].labelKey)}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#7f9688] mt-1">{t(PRESSING_INFO[club.pressing ?? 'MEDIA'].hintKey)}</p>
            </div>

            <div>
              <label className="text-[11px] font-scoreboard uppercase text-[#7f9688] block mb-1">{t('squad.focus')}</label>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(FOCUS_INFO) as AttackFocus[]).map((focus) => (
                  <button
                    key={focus}
                    onClick={() => onChangeAttackFocus(focus)}
                    title={t(FOCUS_INFO[focus].hintKey)}
                    className={`py-1.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                      (club.attackFocus ?? 'EQUILIBRADO') === focus
                        ? 'bg-[#f5c542]/20 border-[#f5c542] text-[#f5c542]'
                        : 'bg-[#0d1510] border-[#24362b] text-[#9ab0a2] hover:text-white'
                    }`}
                  >
                    {t(FOCUS_INFO[focus].labelKey)}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#7f9688] mt-1">{t(FOCUS_INFO[club.attackFocus ?? 'EQUILIBRADO'].hintKey)}</p>
            </div>
          </div>

          {/* Treino da Semana + Bolas Paradas + Auxiliar Técnico */}
          <div className="pt-3 border-t border-[#1e2d24] space-y-2.5">
            <div>
              <label className="text-[11px] font-scoreboard uppercase text-[#7f9688] block mb-1">
                {t('squad.training')}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(TRAINING_INFO) as WeeklyTraining[]).map((tr) => {
                  const active = (club.weeklyTraining ?? 'EQUILIBRADO') === tr;
                  return (
                    <button
                      key={tr}
                      onClick={() => onChangeWeeklyTraining(tr)}
                      title={t(TRAINING_INFO[tr].hintKey)}
                      className={`px-2 py-1.5 rounded text-left border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2e9e5b]/25 border-[#2e9e5b] text-white'
                          : 'bg-[#0d1510] border-[#24362b] text-[#9ab0a2] hover:text-white'
                      }`}
                    >
                      <div className="text-[11px] font-bold leading-tight">{t(TRAINING_INFO[tr].labelKey)}</div>
                      <div
                        className={`text-[9px] font-scoreboard ${
                          tr === 'REGENERATIVO'
                            ? 'text-[#6fd193]'
                            : tr === 'EQUILIBRADO'
                            ? 'text-[#7f9688]'
                            : 'text-[#f5c542]'
                        }`}
                      >
                        {t(TRAINING_INFO[tr].badgeKey)}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#7f9688] mt-1">
                {t(TRAINING_INFO[club.weeklyTraining ?? 'EQUILIBRADO'].hintKey)}
              </p>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-scoreboard uppercase text-[#7f9688] inline-flex items-center gap-1 mb-1">
                    <Target className="w-3 h-3 text-[#f5c542]" />
                    {t('squad.setPieceTaker')}
                  </label>
                  <select
                    value={effectiveSetPieceTakerId}
                    onChange={(e) => onChangeSetPieceTaker(e.target.value)}
                    className="w-full bg-[#0d1510] border border-[#24362b] rounded px-2 py-1.5 text-xs text-white"
                  >
                    {outfieldStarters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (BP {getSetPieceScore(p)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-scoreboard uppercase text-[#7f9688] inline-flex items-center gap-1 mb-1">
                    <Shield className="w-3 h-3 text-[#f5c542]" />
                    {t('squad.captain')}
                  </label>
                  <select
                    value={effectiveCaptainId}
                    onChange={(e) => onChangeCaptain(e.target.value)}
                    className="w-full bg-[#0d1510] border border-[#24362b] rounded px-2 py-1.5 text-xs text-white"
                  >
                    {captainCandidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({t('common.ageShort', { age: p.age })} · {p.position})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                onClick={onToggleAutoSubs}
                className={`w-full px-2.5 py-2 rounded border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  club.autoSubs
                    ? 'bg-[#2e9e5b]/20 border-[#2e9e5b] text-white'
                    : 'bg-[#0d1510] border-[#24362b] text-[#8ea396] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <UserCheck className={`w-3.5 h-3.5 shrink-0 ${club.autoSubs ? 'text-[#6fd193]' : 'text-[#566b5e]'}`} />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold leading-tight">{t('squad.autoSubs')}</div>
                    <div className="text-[9px] text-[#7f9688] truncate">
                      {t('squad.autoSubsDesc')}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs shrink-0 ${
                    club.autoSubs ? 'bg-[#2e9e5b] text-[#0b120e]' : 'bg-[#1a261f] text-[#7f9688]'
                  }`}
                >
                  {club.autoSubs ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Entrosamento de Arquétipos */}
        <div className="lg:col-span-2 bg-[#121c16] border border-[#24362b] rounded-md p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#f5c542]" />
                <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-white">
                  {t('squad.synergyTitle', { count: synergies.length })}
                </h3>
              </div>
              <div className="text-xs font-scoreboard text-[#8ea396]">
                {t('squad.startersShort')}{' '}
                <span className={`font-bold ${starters.length === 11 ? 'text-[#6fd193]' : 'text-[#f07b86]'}`}>
                  {starters.length}/11
                </span>{' '}
                · {t('squad.staminaShort')}{' '}
                <span className="font-bold text-white">{Math.round(mySectors.avgStamina)}%</span>
              </div>
            </div>

            {synergies.length === 0 ? (
              <p className="text-xs text-[#8ea396] bg-[#0d1510] border border-[#213127] rounded p-3">
                {t('squad.noSynergy')}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {synergies.map((s) => (
                  <div
                    key={s.id}
                    className="bg-[#0d1510] border-l-3 border-l-[#f5c542] border border-[#24362b] rounded px-3 py-2"
                  >
                    <div className="text-xs font-bold text-[#f5c542]">{s.name}</div>
                    <div className="text-[11px] text-[#cdd8d1] mt-0.5">{s.description}</div>
                  </div>
                ))}
              </div>
            )}

            {potentialSynergies.length > 0 && (
              <div className="mt-3 pt-3 border-t border-[#1d2b22]">
                <div className="text-[10px] font-scoreboard uppercase tracking-wider text-[#7f9688] mb-2">
                  {t('squad.onePieceAway')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {potentialSynergies.map((hint) => (
                    <div
                      key={hint.id}
                      className="bg-[#0d1510]/60 border border-dashed border-[#2c4234] rounded px-2.5 py-2"
                    >
                      <div className="text-[11px] font-bold text-[#cdd8d1]">{hint.name}</div>
                      <div className="text-[10px] text-[#6fd193] mt-0.5">{hint.missingText}</div>
                      <div className="text-[10px] font-scoreboard text-[#7f9688] mt-0.5">{hint.rewardText}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {starters.length !== 11 && (
            <div className="mt-3 flex items-center gap-2 text-xs text-[#fae7b1] bg-[#f5c542]/10 border border-[#f5c542]/40 rounded px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {t('squad.need11')}
            </div>
          )}
        </div>
      </div>

      {/* Elenco */}
      <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
        <div className="px-4 py-2 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-display text-base font-extrabold uppercase tracking-wider text-white">
              {t('squad.rosterTitle', { count: club.roster.length })}
            </span>
            <span className="hidden sm:inline text-[11px] text-[#7f9688]">{t('squad.rosterHint')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[10px] font-scoreboard">
            <span className="text-[#6b8073] mr-0.5 uppercase">{t('squad.sortBy')}</span>
            {(
              [
                ['default', t('squad.sortStarter')],
                ['rating', t('squad.sortRating')],
                ['stamina', t('squad.sortStamina')],
                ['age', t('squad.sortAge')],
                ['potential', t('squad.sortPot')],
                ['goals', t('squad.sortGoals')],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRosterSort(key)}
                className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                  rosterSort === key
                    ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e] font-bold'
                    : 'bg-[#121c16] border-[#24362b] text-[#8ea396] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <PlayerDataTable
          rows={sortedRoster}
          rowKey={(p) => p.id}
          onRowClick={(p) => {
            if (p.suspendedRounds === 0 && p.injuredRounds === 0) onToggleStarter(p.id);
          }}
          rowClassName={(p) => {
            const unavailable = p.suspendedRounds > 0 || p.injuredRounds > 0;
            const isStarter = starterSet.has(p.id);
            return unavailable
              ? 'opacity-45 bg-[#2a1518] cursor-not-allowed'
              : isStarter
              ? 'bg-[#17281e] hover:bg-[#1e3326]'
              : 'hover:bg-[#16231b]';
          }}
          renderMobileCard={(p) => {
            const isStarter = starterSet.has(p.id);
            const unavailable = p.suspendedRounds > 0 || p.injuredRounds > 0;
            const trait = TRAIT_META[p.trait];
            return (
              <div
                onClick={() => !unavailable && onToggleStarter(p.id)}
                className={`px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                  unavailable
                    ? 'opacity-45 bg-[#2a1518]'
                    : isStarter
                    ? 'bg-[#17281e] active:bg-[#1e3326]'
                    : 'bg-[#121c16] active:bg-[#16231b]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <PlayerAvailabilityBadge player={p} isStarter={isStarter} />
                    <PosBadge position={p.position} />
                    <PlayerNameButton
                      player={p}
                      isCaptain={effectiveCaptainId === p.id}
                      showNotForSale
                      onInspect={() => onInspectPlayer(p)}
                      className="text-sm truncate"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#8ea396] flex-wrap">
                    <span className="text-[#cdd8d1]">{trait.label}</span>
                    <span>·</span>
                    <span className="font-scoreboard">{p.age}a</span>
                    <span>·</span>
                    <PotentialIvCell player={p} scoutingLevel={club.facilities?.scouting ?? 1} isOwnClub compact />
                    <span>·</span>
                    <span
                      className={`font-scoreboard font-bold ${
                        p.stamina >= 80
                          ? 'text-[#6fd193]'
                          : p.stamina >= 65
                          ? 'text-[#f5c542]'
                          : 'text-[#f07b86]'
                      }`}
                    >
                      {p.stamina}% Fís
                    </span>
                    {p.goals > 0 && (
                      <>
                        <span>·</span>
                        <span className="font-scoreboard text-[#f5c542]">{p.goals}G</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-scoreboard text-lg font-bold text-white leading-none">{p.rating}</div>
                  <div className="text-[9px] font-scoreboard text-[#7f9688] uppercase mt-0.5">FOR</div>
                </div>
              </div>
            );
          }}
          columns={[
            {
              key: 'status',
              header: t('squad.colStatus'),
              render: (p) => <PlayerAvailabilityBadge player={p} isStarter={starterSet.has(p.id)} />,
            },
            {
              key: 'pos',
              header: t('squad.colPos'),
              sortValue: (p) => POS_ORDER[p.position],
              render: (p) => <PosBadge position={p.position} />,
            },
            {
              key: 'name',
              header: t('squad.colPlayer'),
              sortValue: (p) => p.name,
              render: (p) => (
                <span className="inline-flex items-center gap-1.5 flex-wrap">
                  <PlayerNameButton
                    player={p}
                    isCaptain={effectiveCaptainId === p.id}
                    showNotForSale
                    onInspect={() => onInspectPlayer(p)}
                  />
                  {p.injuryProne === 'FERRO' && (
                    <span className="text-[9px] font-scoreboard px-1 py-0.5 rounded-xs bg-[#2e9e5b]/20 text-[#6fd193]">
                      {t('squad.iron')}
                    </span>
                  )}
                  {p.injuryProne === 'VIDRO' && (
                    <span className="text-[9px] font-scoreboard px-1 py-0.5 rounded-xs bg-[#dc3545]/20 text-[#f07b86]">
                      {t('squad.glass')}
                    </span>
                  )}
                  {p.retiringAfterSeason && (
                    <span className="text-[9px] font-scoreboard px-1 py-0.5 rounded-xs bg-[#f5c542]/20 text-[#f5c542]">
                      {t('squad.lastYear')}
                    </span>
                  )}
                </span>
              ),
            },
            {
              key: 'rating',
              header: t('squad.colRating'),
              align: 'center',
              sortValue: (p) => p.rating,
              render: (p) => <span className="font-scoreboard font-bold text-white">{p.rating}</span>,
            },
            {
              key: 'pot',
              header: t('squad.colPotIv'),
              align: 'center',
              sortValue: (p) => p.potential,
              render: (p) => (
                <PotentialIvCell player={p} scoutingLevel={club.facilities?.scouting ?? 1} isOwnClub />
              ),
            },
            {
              key: 'trait',
              header: t('squad.colTrait'),
              render: (p) => (
                <span
                  title={TRAIT_META[p.trait].description}
                  className="text-xs px-2 py-0.5 rounded-xs bg-[#0d1510] text-[#cdd8d1] border border-[#24362b]"
                >
                  {TRAIT_META[p.trait].label}
                </span>
              ),
            },
            {
              key: 'age',
              header: t('squad.colAge'),
              align: 'center',
              sortValue: (p) => p.age,
              render: (p) => <span className="font-scoreboard text-xs text-[#8ea396]">{p.age}</span>,
            },
            {
              key: 'stamina',
              header: t('squad.colStamina'),
              align: 'center',
              sortValue: (p) => p.stamina,
              render: (p) => <StaminaCell stamina={p.stamina} />,
            },
            {
              key: 'goals',
              header: t('squad.colGoals'),
              align: 'center',
              sortValue: (p) => p.goals,
              render: (p) => (
                <span className="font-scoreboard text-xs text-[#cdd8d1] font-bold">{p.goals}</span>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
