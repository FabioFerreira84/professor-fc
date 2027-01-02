import { useState } from 'react';
import { Calendar, Flame, ShieldAlert, Sparkles, Ticket, Wallet } from 'lucide-react';
import { extractPromoCodeFromSearch } from '../engine/promoCodes';
import { SCENARIO_DEFINITIONS, todayDateStr, type ScenarioId } from '../engine/scenarios';

interface ScenarioPanelProps {
  onStartScenario: (scenarioId: ScenarioId) => void;
  onStartDailyChallenge: (dateStr: string) => void;
  onRedeemPromoCode?: (code: string) => string | null;
}

const SCENARIO_ICONS: Record<ScenarioId, typeof Flame> = {
  miracle_z4: ShieldAlert,
  youth_only: Sparkles,
  zero_budget: Wallet,
};

export function ScenarioPanel({
  onStartScenario,
  onStartDailyChallenge,
  onRedeemPromoCode,
}: ScenarioPanelProps) {
  const today = todayDateStr();
  const [promoCode, setPromoCode] = useState<string>(() =>
    typeof window !== 'undefined' ? extractPromoCodeFromSearch(window.location.search) : ''
  );
  const [promoError, setPromoError] = useState<string | null>(null);

  const handleSubmitCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRedeemPromoCode) return;
    const err = onRedeemPromoCode(promoCode);
    setPromoError(err);
  };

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

      {onRedeemPromoCode && (
        <form
          onSubmit={handleSubmitCode}
          className="pt-2.5 border-t border-[#1e2e24] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-[#9ab0a2]">
            <Ticket className="w-3.5 h-3.5 text-[#6fd193] shrink-0" />
            <span>Viu num vídeo? Digite o código do desafio para iniciar com bônus de vestiário:</span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value);
                if (promoError) setPromoError(null);
              }}
              placeholder="Ex: MILAGRE27, BASE27, TTK-01"
              maxLength={24}
              aria-label="Código do desafio"
              className="w-full sm:w-52 px-2.5 py-1 rounded bg-[#0b120e] border border-[#24362b] focus:border-[#f5c542] text-xs font-scoreboard uppercase text-white placeholder:text-[#566b5e] outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1 rounded bg-[#2e9e5b] hover:bg-[#38b56a] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer transition-colors shrink-0"
            >
              Resgatar
            </button>
          </div>
          {promoError && (
            <div className="w-full text-[11px] text-[#f07b86] font-scoreboard">{promoError}</div>
          )}
        </form>
      )}
    </div>
  );
}
