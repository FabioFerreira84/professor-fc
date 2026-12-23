import { Flame, Lock } from 'lucide-react';
import type { Player, Position } from '../engine/types';
import { getScoutedPotentialInfo } from '../data/defaultPack';

export const POS_COLOR: Record<Position, string> = {
  GOL: 'bg-[#f5c542]/15 text-[#f5c542] border-[#f5c542]/35',
  DEF: 'bg-[#38bdf8]/15 text-[#7dd3fc] border-[#38bdf8]/35',
  MEI: 'bg-[#2e9e5b]/20 text-[#6fd193] border-[#2e9e5b]/40',
  ATA: 'bg-[#dc3545]/20 text-[#f07b86] border-[#dc3545]/40',
};

export function PosBadge({ position }: { position: Position }) {
  return (
    <span
      className={`text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs border ${POS_COLOR[position]}`}
    >
      {position}
    </span>
  );
}

interface PlayerNameButtonProps {
  player: Player;
  onInspect: () => void;
  isCaptain?: boolean;
  showNotForSale?: boolean;
  className?: string;
}

export function PlayerNameButton({
  player,
  onInspect,
  isCaptain = false,
  showNotForSale = false,
  className = '',
}: PlayerNameButtonProps) {
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInspect();
        }}
        className={`font-semibold text-[#eaece8] hover:text-[#f5c542] underline decoration-[#3b5244] underline-offset-2 cursor-pointer text-left ${className}`}
      >
        {player.name}
      </button>
      {isCaptain && (
        <span className="text-[9px] font-scoreboard font-bold px-1 py-0.5 rounded-xs bg-[#f5c542] text-[#0b120e]">
          CAP
        </span>
      )}
      {showNotForSale && player.notForSale && (
        <span
          title="Inegociável"
          className="inline-flex items-center text-[9px] font-scoreboard px-1 py-0.5 rounded-xs bg-[#f5c542]/15 text-[#f5c542] border border-[#f5c542]/35"
        >
          <Lock className="w-2.5 h-2.5" />
        </span>
      )}
      {(player.hotStreak ?? 0) >= 2 && (
        <span
          title="Em chamas!"
          className="inline-flex items-center gap-0.5 text-[9px] font-scoreboard font-bold px-1 py-0.5 rounded-xs bg-[#f97316]/25 text-[#fdba74] border border-[#f97316]/40"
        >
          <Flame className="w-2.5 h-2.5" />
        </span>
      )}
    </span>
  );
}

export function PotentialIvCell({
  player,
  scoutingLevel,
  isOwnClub = false,
  compact = false,
}: {
  player: Player;
  scoutingLevel: number;
  isOwnClub?: boolean;
  compact?: boolean;
}) {
  const canSee = isOwnClub || scoutingLevel >= 2;
  if (!canSee) {
    return <span className="font-scoreboard text-xs text-[#566b5e]">?</span>;
  }
  const scout = getScoutedPotentialInfo(player, scoutingLevel, isOwnClub);
  if (compact) {
    return (
      <span className="font-scoreboard text-xs font-bold text-[#6fd193]" title={`${scout.ivTierLabel} (${scout.ivStars}★)`}>
        {scout.label}{' '}
        <span className="text-[#f5c542] text-[10px]">{'★'.repeat(scout.ivStars)}</span>
      </span>
    );
  }
  return (
    <div className="font-scoreboard leading-tight">
      <div className="font-bold text-[#6fd193] text-xs">{scout.label}</div>
      <div className="text-[9px] text-[#f5c542]">
        {'★'.repeat(scout.ivStars)}
        {'☆'.repeat(5 - scout.ivStars)}{' '}
        {scout.ivExact !== undefined ? `IV ${scout.ivExact}` : scout.ivTierLabel}
      </div>
    </div>
  );
}

export function StaminaCell({ stamina }: { stamina: number }) {
  const color =
    stamina >= 75
      ? 'text-[#6fd193] bg-[#2e9e5b]'
      : stamina >= 55
      ? 'text-[#f5c542] bg-[#f5c542]'
      : 'text-[#f07b86] bg-[#dc3545]';
  const [textColor, barColor] = color.split(' ');
  return (
    <div className="inline-flex flex-col items-center gap-0.5 min-w-[38px]">
      <span className={`font-scoreboard text-xs font-bold ${textColor}`}>{stamina}%</span>
      <div className="w-9 h-1 bg-[#1b2b22] rounded-full overflow-hidden">
        <div className={`h-full ${barColor}`} style={{ width: `${stamina}%` }} />
      </div>
    </div>
  );
}

export function PlayerAvailabilityBadge({
  player,
  isStarter,
}: {
  player: Player;
  isStarter?: boolean;
}) {
  if (player.injuredRounds > 0) {
    return (
      <span className="text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#dc3545]/30 text-[#f07b86]">
        DM {player.injuredRounds}r
      </span>
    );
  }
  if (player.suspendedRounds > 0) {
    return (
      <span className="text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#dc3545]/25 text-[#f07b86]">
        SUSP
      </span>
    );
  }
  if (isStarter === undefined) return null;
  return isStarter ? (
    <span className="text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#2e9e5b]/30 text-[#6fd193]">
      TIT
    </span>
  ) : (
    <span className="text-[10px] font-scoreboard px-1.5 py-0.5 rounded-xs bg-[#1e2d24] text-[#7f9688]">
      RES
    </span>
  );
}
