import { Flame, ShieldAlert } from 'lucide-react';
import type { Formation, Player, Position, SeasonAwardWinner } from '../engine/types';
import { TRAIT_META } from '../engine/types';

interface TacticalPitchPlayerProps {
  mode: 'squad';
  formation: Formation;
  starters: Player[];
  captainId?: string;
  onInspectPlayer?: (player: Player) => void;
}

interface TacticalPitchAwardsProps {
  mode: 'awards';
  teamOfTheSeason: SeasonAwardWinner[];
  userClubId?: string;
}

type TacticalPitchProps = TacticalPitchPlayerProps | TacticalPitchAwardsProps;

function shortPlayerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return `${parts[0][0]}. ${parts[parts.length - 1]}`;
}

export function TacticalPitch(props: TacticalPitchProps) {
  if (props.mode === 'awards') {
    const byPos = (pos: Position) => props.teamOfTheSeason.filter((p) => p.position === pos);
    const rows: Array<{ pos: Position; list: SeasonAwardWinner[] }> = [
      { pos: 'ATA', list: byPos('ATA') },
      { pos: 'MEI', list: byPos('MEI') },
      { pos: 'DEF', list: byPos('DEF') },
      { pos: 'GOL', list: byPos('GOL') },
    ];

    return (
      <div className="relative rounded-md border border-[#2d4a38] bg-[radial-gradient(ellipse_at_center,_#183524_0%,_#0f2317_70%,_#0b1911_100%)] p-3 sm:p-4 overflow-hidden">
        {/* Linhas do gramado */}
        <div className="pointer-events-none absolute inset-3 border border-[#2e5a3e]/45 rounded-xs" />
        <div className="pointer-events-none absolute left-3 right-3 top-1/2 border-t border-[#2e5a3e]/45" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-[#2e5a3e]/45" />

        <div className="relative z-10 flex flex-col gap-3">
          {rows.map((row) => (
            <div key={row.pos} className="flex flex-wrap items-center justify-around gap-1.5">
              {row.list.map((p) => {
                const isUser = props.userClubId && p.clubId === props.userClubId;
                return (
                  <div
                    key={p.playerId}
                    className={`min-w-[82px] max-w-[116px] rounded px-2 py-1.5 text-center border shadow-sm ${
                      isUser
                        ? 'bg-[#f5c542]/20 border-[#f5c542] text-white'
                        : 'bg-[#0b150f]/90 border-[#2b4435] text-[#e6ede8]'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 text-[9px] font-scoreboard uppercase">
                      <span className="text-[#f5c542] font-bold">{p.position}</span>
                      <span className="text-[#8ea396]">{p.clubShortName}</span>
                    </div>
                    <div className="text-[11px] font-bold truncate leading-tight mt-0.5">
                      {shortPlayerName(p.playerName)}
                    </div>
                    <div className="text-[9px] font-scoreboard text-[#6fd193]">{p.valueLabel}</div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const byPos = (pos: Position) =>
    props.starters.filter((p) => p.position === pos).sort((a, b) => b.rating - a.rating);

  const rows: Array<{ pos: Position; list: Player[] }> = [
    { pos: 'ATA', list: byPos('ATA') },
    { pos: 'MEI', list: byPos('MEI') },
    { pos: 'DEF', list: byPos('DEF') },
    { pos: 'GOL', list: byPos('GOL') },
  ];

  return (
    <div className="relative rounded-md border border-[#2d4a38] bg-[radial-gradient(ellipse_at_center,_#183524_0%,_#0f2317_70%,_#0b1911_100%)] p-3 sm:p-4 overflow-hidden">
      {/* Marcação do campo */}
      <div className="pointer-events-none absolute inset-3 border border-[#2e5a3e]/45 rounded-xs" />
      <div className="pointer-events-none absolute left-3 right-3 top-1/2 border-t border-[#2e5a3e]/45" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-[#2e5a3e]/45" />

      <div className="relative z-10 flex items-center justify-between text-[10px] font-scoreboard uppercase text-[#7ea38c] mb-2">
        <span>Prancheta Tática · {props.formation}</span>
        <span>{props.starters.length}/11 em campo</span>
      </div>

      <div className="relative z-10 flex flex-col gap-2.5">
        {rows.map((row) => (
          <div key={row.pos} className="flex flex-wrap items-center justify-around gap-1.5">
            {row.list.map((p) => {
              const isCaptain = props.captainId === p.id;
              const isAlert = p.injuredRounds > 0 || p.suspendedRounds > 0;
              const isHot = (p.hotStreak ?? 0) >= 2;
              const stamColor =
                p.stamina >= 75
                  ? 'bg-[#2e9e5b]'
                  : p.stamina >= 55
                  ? 'bg-[#f5c542]'
                  : 'bg-[#dc3545]';

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => props.onInspectPlayer?.(p)}
                  title={`${p.name} · FOR ${p.rating} · Fís ${p.stamina}% · ${TRAIT_META[p.trait].label}`}
                  className={`min-w-[82px] max-w-[112px] rounded px-2 py-1.5 text-center border transition-transform hover:-translate-y-0.5 cursor-pointer shadow-sm ${
                    isAlert
                      ? 'bg-[#dc3545]/25 border-[#dc3545] text-white'
                      : 'bg-[#0b150f]/92 border-[#2e4b3a] hover:border-[#f5c542] text-white'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 text-[9px] font-scoreboard">
                    <span className="font-bold text-[#f5c542]">{p.rating}</span>
                    <span className="text-[#8ea396]">{TRAIT_META[p.trait].short}</span>
                    {isCaptain && (
                      <span className="px-1 rounded-xs bg-[#f5c542] text-[#0b120e] font-black text-[8px]">
                        C
                      </span>
                    )}
                    {isHot && <Flame className="w-2.5 h-2.5 text-[#fb923c]" />}
                    {isAlert && <ShieldAlert className="w-2.5 h-2.5 text-[#f07b86]" />}
                  </div>
                  <div className="text-[11px] font-bold truncate leading-tight mt-0.5">
                    {shortPlayerName(p.name)}
                  </div>
                  <div className="mt-1 w-full h-1 bg-[#1b2b22] rounded-full overflow-hidden">
                    <div className={`h-full ${stamColor}`} style={{ width: `${p.stamina}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
