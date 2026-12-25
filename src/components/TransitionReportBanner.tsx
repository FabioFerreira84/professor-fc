import { useState } from 'react';
import { Check, CheckCircle2, Copy, X, XCircle } from 'lucide-react';
import type { GameState, SeasonTransitionReport } from '../engine/types';
import { buildSeasonNarrative } from '../engine/narrative';
import { trackUnifiedEvent } from '../engine/telemetry';
import { useI18n } from '../i18n';

interface TransitionReportBannerProps {
  report: SeasonTransitionReport;
  game?: GameState;
  onDismiss: () => void;
}

export function TransitionReportBanner({ report, game, onDismiss }: TransitionReportBannerProps) {
  const { t } = useI18n();
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const narrative = game ? buildSeasonNarrative(game, report) : '';

  const handleCopyNarrative = async () => {
    if (!narrative) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(narrative);
      trackUnifiedEvent('narrative_copied', { season: report.seasonCompleted });
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    } catch {
      setCopyStatus('error');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    }
  };

  return (
    <div className="bg-[#16221b] border-l-4 border-l-[#f5c542] border border-[#2d4235] rounded-md p-4">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="text-[10px] font-scoreboard uppercase text-[#f5c542]">
            {t('banner.transitionKicker', { season: report.seasonCompleted })}
          </div>
          <h3 className="font-display text-lg font-extrabold uppercase text-white">
            {t('banner.transitionTitle')}
          </h3>
        </div>
        <button
          onClick={onDismiss}
          className="p-1 text-[#8ea396] hover:text-white cursor-pointer"
          title={t('banner.closeReport')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {report.scenarioOutcome && (
        <div
          className={`mb-3 rounded border p-2.5 flex items-center gap-2.5 text-xs ${
            report.scenarioOutcome.succeeded
              ? 'bg-[#122a1c] border-[#2e9e5b] text-[#b8f0cd]'
              : 'bg-[#2a1215] border-[#dc3545] text-[#f8c2c7]'
          }`}
        >
          {report.scenarioOutcome.succeeded ? (
            <CheckCircle2 className="w-4 h-4 text-[#6fd193] shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-[#f07b86] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="font-scoreboard text-[10px] font-bold uppercase tracking-wider">
              {report.scenarioOutcome.title} ·{' '}
              {report.scenarioOutcome.succeeded ? 'Objetivo Cumprido' : 'Objetivo Não Cumprido'}
            </div>
            <div className="text-[11px]">{report.scenarioOutcome.summary}</div>
          </div>
        </div>
      )}

      {narrative && (
        <div className="mb-3 rounded border border-[#24362b] bg-[#0d1510] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs text-[#dce4df] leading-relaxed">{narrative}</p>
          <button
            type="button"
            onClick={handleCopyNarrative}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-[#f5c542]/50 bg-[#f5c542]/10 hover:bg-[#f5c542]/20 text-[#f5c542] font-scoreboard text-[11px] font-bold uppercase shrink-0 cursor-pointer transition-colors"
          >
            {copyStatus === 'copied' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                {copyStatus === 'error' ? 'Erro ao Copiar' : 'Copiar História'}
              </>
            )}
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
          <div className="font-bold text-[#6fd193] mb-1">
            Evoluíram ({report.improved.length})
          </div>
          {report.improved.length === 0 ? (
            <span className="text-[#7f9688]">Nenhum jovem subiu de força.</span>
          ) : (
            <ul className="space-y-0.5 text-[#cdd8d1]">
              {report.improved.slice(0, 4).map((x, i) => (
                <li key={i}>
                  {x.name}: {x.from} → <strong className="text-[#6fd193]">{x.to}</strong>
                </li>
              ))}
              {report.improved.length > 4 && (
                <li className="text-[10px] font-scoreboard text-[#8ea396]">
                  (+{report.improved.length - 4})
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
          <div className="font-bold text-[#f07b86] mb-1">Declínio / Aposentados</div>
          {report.retired.length === 0 && report.declined.length === 0 ? (
            <span className="text-[#7f9688]">Sem perdas nesta virada.</span>
          ) : (
            <ul className="space-y-0.5 text-[#cdd8d1]">
              {report.retired.map((r, i) => (
                <li key={`ret-${i}`} className="text-[#f5c542]">
                  {r.name} ({r.age}a) aposentou
                </li>
              ))}
              {report.declined.slice(0, 3).map((d, i) => (
                <li key={`dec-${i}`}>
                  {d.name}: {d.from} → <strong className="text-[#f07b86]">{d.to}</strong>
                </li>
              ))}
              {report.declined.length > 3 && (
                <li className="text-[10px] font-scoreboard text-[#8ea396]">
                  (+{report.declined.length - 3})
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
          <div className="font-bold text-[#f5c542] mb-1">Acesso, Queda & Base</div>
          <p className="text-[#cdd8d1]">
            <strong>{report.youthIntakeCount} novos garotos</strong> no Sub-19.
          </p>
          {report.promotedToA && report.promotedToA.length > 0 && (
            <p className="text-[11px] text-[#6fd193] mt-1">
              Subiram (A): {report.promotedToA.join(', ')}
            </p>
          )}
          {report.relegatedToB && report.relegatedToB.length > 0 && (
            <p className="text-[11px] text-[#f07b86] mt-0.5">
              Caíram (B): {report.relegatedToB.join(', ')}
            </p>
          )}
        </div>
      </div>

      {/* Gala de Premiação da Temporada (Bola de Ouro, Chuteira, Luva, Revelação e Seleção) */}
      {report.awards && (
        <div className="mt-3 pt-3 border-t border-[#24362b] space-y-2.5">
          <div className="font-display text-sm font-black uppercase tracking-wider text-[#f5c542]">
            Gala da Temporada {report.awards.season} — Premiação Oficial
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
            <div className="bg-[#0d1510] border border-[#f5c542]/45 rounded p-2">
              <div className="text-[9px] font-scoreboard uppercase text-[#f5c542]">Bola de Ouro</div>
              <div className="font-bold text-white truncate">{report.awards.goldenBall.playerName}</div>
              <div className="text-[10px] text-[#8ea396] truncate">
                {report.awards.goldenBall.clubShortName} · {report.awards.goldenBall.valueLabel}
              </div>
            </div>
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-2">
              <div className="text-[9px] font-scoreboard uppercase text-[#6fd193]">Chuteira de Ouro</div>
              <div className="font-bold text-white truncate">{report.awards.goldenBoot.playerName}</div>
              <div className="text-[10px] text-[#8ea396] truncate">
                {report.awards.goldenBoot.clubShortName} · {report.awards.goldenBoot.valueLabel}
              </div>
            </div>
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-2">
              <div className="text-[9px] font-scoreboard uppercase text-[#7dd3fc]">Rei das Assist.</div>
              <div className="font-bold text-white truncate">{report.awards.playmaker.playerName}</div>
              <div className="text-[10px] text-[#8ea396] truncate">
                {report.awards.playmaker.clubShortName} · {report.awards.playmaker.valueLabel}
              </div>
            </div>
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-2">
              <div className="text-[9px] font-scoreboard uppercase text-[#f5c542]">Luva de Ouro</div>
              <div className="font-bold text-white truncate">{report.awards.goldenGlove.playerName}</div>
              <div className="text-[10px] text-[#8ea396] truncate">
                {report.awards.goldenGlove.clubShortName} · {report.awards.goldenGlove.valueLabel}
              </div>
            </div>
            {report.awards.bestYoungPlayer && (
              <div className="bg-[#0d1510] border border-[#2e9e5b]/45 rounded p-2">
                <div className="text-[9px] font-scoreboard uppercase text-[#6fd193]">
                  Revelação Sub-21 (+15% val)
                </div>
                <div className="font-bold text-white truncate">
                  {report.awards.bestYoungPlayer.playerName}
                </div>
                <div className="text-[10px] text-[#8ea396] truncate">
                  {report.awards.bestYoungPlayer.clubShortName} · {report.awards.bestYoungPlayer.valueLabel}
                </div>
              </div>
            )}
          </div>
          <div className="bg-[#0d1510] border border-[#24362b] rounded p-2.5">
            <div className="text-[10px] font-scoreboard uppercase text-[#8ea396] mb-1">
              Seleção do Campeonato (11 Ideais)
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {report.awards.teamOfTheSeason.map((w) => (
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
  );
}
