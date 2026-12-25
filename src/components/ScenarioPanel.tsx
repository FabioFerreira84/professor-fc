import { Calendar, Flame, ShieldAlert, Sparkles, Wallet } from 'lucide-react';
import { SCENARIO_DEFINITIONS, todayDateStr, type ScenarioId } from '../engine/scenarios';

interface ScenarioPanelProps {
  onStartScenario: (scenarioId: ScenarioId) => void;
  onStartDailyChallenge: (dateStr: string) => void;
}

const SCENARIO_ICONS: Record<ScenarioId, typeof Flame> = {
  miracle_z4: ShieldAlert,
  youth_only: Sparkles,
  zero_budget: Wallet,
};

export function ScenarioPanel({
  onStartScenario,
  onStartDailyChallenge,
}: ScenarioPanelProps) {
  const today = todayDateStr();

  return (
    <div className="mb-6 bg-[#101914] border border-[#24362b] rounded-md p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-[#f5c542]" />
          <h2 className="font-display text-sm sm:text-base font-black uppercase tracking-wider text-white">
            Modos Rápidos · Crise Histórica & Desafio Diário
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onStartDailyChallenge(today)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
        >
          <Calendar className="w-3.5 h-3.5" />
          Desafio Diário ({today})
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {SCENARIO_DEFINITIONS.map((sc) => {
          const Icon = SCENARIO_ICONS[sc.id];
          const badgeColor =
            sc.difficulty === 'EXTREMO'
              ? 'bg-[#dc3545]/20 border-[#dc3545]/50 text-[#f07b86]'
              : 'bg-[#f5c542]/15 border-[#f5c542]/45 text-[#f5c542]';
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => onStartScenario(sc.id)}
              className="group text-left bg-[#121c16] hover:bg-[#18261e] border border-[#24362b] hover:border-[#f5c542] rounded p-3 transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold uppercase text-white group-hover:text-[#f5c542]">
                    <Icon className="w-4 h-4 text-[#f5c542]" />
                    {sc.title}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-xs border text-[9px] font-scoreboard font-bold uppercase ${badgeColor}`}
                  >
                    {sc.roundsLeft}R
                  </span>
                </div>
                <p className="text-[11px] text-[#9ab0a2] leading-snug">{sc.subtitle}</p>
              </div>
              <div className="text-[10px] font-scoreboard text-[#6fd193] border-t border-[#1e2e24] pt-1.5">
                Meta: {sc.targetLabel}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
