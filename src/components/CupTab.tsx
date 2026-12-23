import { useEffect, useState } from 'react';
import { Trophy, Play, Check, Globe } from 'lucide-react';
import type { Club, ContinentalBracket, CupBracket, CupStage } from '../engine/types';
import { CUP_STAGE_ROUND_TRIGGER } from '../engine/cupEngine';
import { CONTINENTAL_ROUND_TRIGGER, type ContinentalStage } from '../engine/continentalEngine';
import { ClubCrest } from './ClubCrest';
import { useI18n, type TranslationKey } from '../i18n';

interface CupTabProps {
  cup?: CupBracket;
  continentalCup?: ContinentalBracket;
  clubs: Club[];
  userClubId: string;
  pendingStage: CupStage | null;
  pendingContinentalStage?: ContinentalStage | null;
  currentRound: number;
  onPlayCupStage: () => void;
  onPlayContinentalStage?: () => void;
}

const STAGES: CupStage[] = ['PRIMEIRA_FASE', 'OITAVAS', 'QUARTAS', 'SEMIFINAL', 'FINAL'];

const STAGE_SHORT_KEY: Record<CupStage, TranslationKey> = {
  PRIMEIRA_FASE: 'cup.stageFirst',
  OITAVAS: 'cup.stageR16',
  QUARTAS: 'cup.stageQF',
  SEMIFINAL: 'cup.stageSF',
  FINAL: 'cup.stageFinal',
};

export function CupTab({
  cup,
  continentalCup,
  clubs,
  userClubId,
  pendingStage,
  pendingContinentalStage,
  currentRound,
  onPlayCupStage,
  onPlayContinentalStage,
}: CupTabProps) {
  const { t } = useI18n();
  const [tournament, setTournament] = useState<'nacional' | 'continental'>('nacional');
  const activeCupStage: CupStage =
    cup && cup.currentStage !== 'FINISHED' ? cup.currentStage : 'FINAL';
  const [selectedStage, setSelectedStage] = useState<CupStage>(activeCupStage);

  useEffect(() => {
    setSelectedStage(activeCupStage);
  }, [activeCupStage, cup?.season]);

  if (!cup) {
    return (
      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-8 text-center text-xs text-[#7f9688]">
        {t('cup.unavailable')}
      </div>
    );
  }

  const allClubs = [...clubs, ...(continentalCup?.foreignClubs ?? [])];
  const clubMap = new Map(allClubs.map((c) => [c.id, c]));
  const currentIdx =
    cup.currentStage === 'FINISHED' ? STAGES.length : STAGES.indexOf(cup.currentStage);
  const visibleMatches = cup.matches.filter((m) => m.stage === selectedStage);
  const isFirstStage = selectedStage === 'PRIMEIRA_FASE';

  const contStages: ContinentalStage[] = ['QUARTAS', 'SEMIFINAL', 'FINAL'];

  return (
    <div className="space-y-4">
      {/* Alternador limpo: Copa Nacional | Copa Continental */}
      <div className="inline-flex bg-[#121c16] border border-[#24362b] rounded p-1 gap-1">
        <button
          onClick={() => setTournament('nacional')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer ${
            tournament === 'nacional' ? 'bg-[#f5c542] text-[#0b120e]' : 'text-[#8ea396] hover:text-white'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          {t('cup.nationalTab')}
        </button>
        <button
          onClick={() => setTournament('continental')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer ${
            tournament === 'continental' ? 'bg-[#2e9e5b] text-[#0b120e]' : 'text-[#6fd193] hover:text-white'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          {t('cup.continentalTab')}
          {pendingContinentalStage && (
            <span className="w-2 h-2 rounded-full bg-[#f5c542]" />
          )}
        </button>
      </div>

      {tournament === 'continental' && continentalCup ? (
        <div className="space-y-4">
          <div className="bg-[#121c16] border border-[#2e9e5b]/50 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#6fd193]" />
                <h3 className="font-display text-2xl font-black uppercase tracking-wide text-white">
                  {t('cup.contTitle', { season: continentalCup.season })}
                </h3>
              </div>
              <p className="text-xs text-[#8ea396] mt-0.5">{t('cup.contDesc')}</p>
            </div>
            {continentalCup.currentStage === 'FINISHED' && continentalCup.championName ? (
              <div className="px-4 py-2 rounded bg-[#2e9e5b]/20 border border-[#2e9e5b] text-right">
                <div className="text-[10px] font-scoreboard uppercase text-[#6fd193]">{t('cup.contChamp')}</div>
                <div className="font-display text-xl font-black uppercase text-white leading-tight">
                  {continentalCup.championName}
                </div>
              </div>
            ) : pendingContinentalStage && onPlayContinentalStage ? (
              <button
                onClick={onPlayContinentalStage}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-[#2e9e5b] hover:bg-[#36b86a] text-[#0b120e] font-display text-base font-black uppercase tracking-wider cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {t('cup.playStage', { stage: t(STAGE_SHORT_KEY[pendingContinentalStage]) })}
              </button>
            ) : continentalCup.currentStage !== 'FINISHED' ? (
              <div className="text-xs font-scoreboard text-[#8ea396] bg-[#0d1510] border border-[#24362b] rounded px-3 py-2">
                {t('cup.nextStageWait', {
                  stage: t(STAGE_SHORT_KEY[continentalCup.currentStage]),
                  round: CONTINENTAL_ROUND_TRIGGER[continentalCup.currentStage] - 1,
                  current: currentRound,
                })}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {contStages.map((st) => {
              const ms = continentalCup.matches.filter((m) => m.stage === st);
              return (
                <div key={st} className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-[#24362b] bg-[#0e1712] flex items-center justify-between">
                    <span className="font-display text-sm font-extrabold uppercase tracking-wider text-[#6fd193]">
                      {t(STAGE_SHORT_KEY[st])}
                    </span>
                    <span className="text-[10px] font-scoreboard text-[#7f9688]">
                      {t('cup.afterRound', { round: CONTINENTAL_ROUND_TRIGGER[st] - 1 })}
                    </span>
                  </div>
                  {ms.length === 0 ? (
                    <p className="p-5 text-xs text-[#6b8073] text-center">{t('cup.waitingQualifiers')}</p>
                  ) : (
                    <div className="divide-y divide-[#1d2b22]">
                      {ms.map((m) => {
                        const h = clubMap.get(m.homeClubId);
                        const a = clubMap.get(m.awayClubId);
                        if (!h || !a) return null;
                        const isUser = h.id === userClubId || a.id === userClubId;
                        return (
                          <div
                            key={m.id}
                            className={`px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                              isUser ? 'bg-[#1a2b21]' : 'bg-[#121c16]'
                            }`}
                          >
                            <span
                              className={`flex-1 text-right truncate ${
                                m.winnerClubId === h.id
                                  ? 'font-bold text-[#6fd193]'
                                  : h.id === userClubId
                                  ? 'font-bold text-[#f5c542]'
                                  : 'text-[#eaece8]'
                              }`}
                            >
                              {h.shortName}
                            </span>
                            <div className="px-2 py-0.5 rounded-xs bg-[#090f0b] border border-[#24362b] font-scoreboard text-xs font-bold text-[#f5c542] text-center min-w-[54px]">
                              {m.played ? (
                                <>
                                  {m.homeGoals}-{m.awayGoals}
                                  {m.homePenalties !== undefined && (
                                    <div className="text-[9px] text-[#7dd3fc] font-normal">
                                      ({m.homePenalties}x{m.awayPenalties})
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-[#566b5e]">vs</span>
                              )}
                            </div>
                            <span
                              className={`flex-1 text-left truncate ${
                                m.winnerClubId === a.id
                                  ? 'font-bold text-[#6fd193]'
                                  : a.id === userClubId
                                  ? 'font-bold text-[#f5c542]'
                                  : 'text-[#eaece8]'
                              }`}
                            >
                              {a.shortName}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
      {/* Banner da Copa */}
      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#f5c542]" />
            <h3 className="font-display text-2xl font-black uppercase tracking-wide text-white">
              {t('cup.natTitle', { season: cup.season })}
            </h3>
          </div>
          <p className="text-xs text-[#8ea396] mt-0.5">{t('cup.natDesc')}</p>
        </div>

        {cup.currentStage === 'FINISHED' && cup.championName ? (
          <div className="px-4 py-2 rounded bg-[#f5c542]/15 border border-[#f5c542] text-right">
            <div className="text-[10px] font-scoreboard uppercase text-[#f5c542]">{t('cup.natChamp')}</div>
            <div className="font-display text-xl font-black uppercase text-white leading-tight">
              {cup.championName}
            </div>
          </div>
        ) : pendingStage ? (
          <button
            onClick={onPlayCupStage}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-base font-black uppercase tracking-wider cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {t('cup.playStage', { stage: t(STAGE_SHORT_KEY[pendingStage]) })}
          </button>
        ) : cup.currentStage !== 'FINISHED' ? (
          <div className="text-xs font-scoreboard text-[#8ea396] bg-[#0d1510] border border-[#24362b] rounded px-3 py-2">
            {t('cup.nextStageWait', {
              stage: t(STAGE_SHORT_KEY[cup.currentStage]),
              round: CUP_STAGE_ROUND_TRIGGER[cup.currentStage] - 1,
              current: currentRound,
            })}
          </div>
        ) : null}
      </div>

      {/* Barra de Fases (foco automático na fase atual, 1 clique para ver anteriores) */}
      <div className="grid grid-cols-5 gap-1.5 bg-[#121c16] border border-[#24362b] rounded-md p-1.5">
        {STAGES.map((stage, idx) => {
          const isDone = idx < currentIdx;
          const isCurrent = cup.currentStage === stage;
          const isSelected = selectedStage === stage;
          const isLocked = idx > currentIdx;

          return (
            <button
              key={stage}
              onClick={() => setSelectedStage(stage)}
              className={`py-2 px-1.5 rounded text-center transition-colors cursor-pointer border ${
                isSelected
                  ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                  : isCurrent
                  ? 'bg-[#1a2b21] border-[#2e9e5b] text-[#6fd193]'
                  : isDone
                  ? 'bg-[#0e1712] border-[#24362b] text-[#cdd8d1] hover:text-white'
                  : 'bg-[#0b120e] border-[#1b2820] text-[#566b5e]'
              }`}
            >
              <div className="font-display text-xs sm:text-sm font-black uppercase tracking-wider flex items-center justify-center gap-1">
                {isDone && !isSelected && <Check className="w-3 h-3 text-[#6fd193] shrink-0" />}
                <span>{t(STAGE_SHORT_KEY[stage])}</span>
              </div>
              <div
                className={`text-[9px] font-scoreboard mt-0.5 ${
                  isSelected
                    ? 'text-[#0b120e]/80 font-bold'
                    : isCurrent
                    ? 'text-[#6fd193]'
                    : isLocked
                    ? 'text-[#485b50]'
                    : 'text-[#7f9688]'
                }`}
              >
                {isCurrent ? t('cup.statusNow') : isDone ? t('cup.statusDone') : `R${CUP_STAGE_ROUND_TRIGGER[stage] - 1}`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Confrontos da Fase Selecionada */}
      <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#24362b] bg-[#0e1712] flex items-center justify-between">
          <span className="font-display text-base font-extrabold uppercase tracking-wider text-[#f5c542]">
            {t(STAGE_SHORT_KEY[selectedStage])}
          </span>
          <span className="text-[10px] font-scoreboard text-[#7f9688]">
            {t('cup.unlocksAfter', { round: CUP_STAGE_ROUND_TRIGGER[selectedStage] - 1 })}
          </span>
        </div>

        {visibleMatches.length === 0 ? (
          <p className="p-8 text-xs text-[#6b8073] text-center">
            {t('cup.waitingPrev')}
          </p>
        ) : (
          <div
            className={
              isFirstStage
                ? 'grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:gap-px bg-[#1d2b22]'
                : 'divide-y divide-[#1d2b22]'
            }
          >
            {visibleMatches.map((m) => {
              const home = clubMap.get(m.homeClubId)!;
              const away = clubMap.get(m.awayClubId)!;
              const isUser = home.id === userClubId || away.id === userClubId;

              return (
                <div
                  key={m.id}
                  className={`px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    isUser ? 'bg-[#1a2b21]' : 'bg-[#121c16]'
                  }`}
                >
                  <div className="flex-1 flex items-center justify-end gap-2 text-right min-w-0">
                    <span
                      className={`truncate ${
                        m.winnerClubId === home.id
                          ? 'font-bold text-[#6fd193]'
                          : home.id === userClubId
                          ? 'font-bold text-[#f5c542]'
                          : 'text-[#eaece8]'
                      }`}
                    >
                      <span className="sm:hidden">{home.shortName}</span>
                      <span className="hidden sm:inline">{home.name}</span>
                    </span>
                    <ClubCrest
                      shortName={home.shortName}
                      primaryColor={home.primaryColor}
                      secondaryColor={home.secondaryColor}
                      accentColor={home.accentColor}
                      crestPattern={home.crestPattern}
                      size="xs"
                    />
                  </div>

                  <div className="px-2.5 py-1 rounded-xs bg-[#090f0b] border border-[#24362b] font-scoreboard text-xs font-bold text-[#f5c542] shrink-0 text-center min-w-[66px]">
                    {m.played ? (
                      <div>
                        <span>
                          {m.homeGoals} - {m.awayGoals}
                        </span>
                        {m.homePenalties !== undefined && m.awayPenalties !== undefined && (
                          <div className="text-[9px] text-[#7dd3fc] font-normal">
                            ({m.homePenalties}x{m.awayPenalties} {t('cup.pensShort')})
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#566b5e]">vs</span>
                    )}
                  </div>

                  <div className="flex-1 flex items-center gap-2 text-left min-w-0">
                    <ClubCrest
                      shortName={away.shortName}
                      primaryColor={away.primaryColor}
                      secondaryColor={away.secondaryColor}
                      accentColor={away.accentColor}
                      crestPattern={away.crestPattern}
                      size="xs"
                    />
                    <span
                      className={`truncate ${
                        m.winnerClubId === away.id
                          ? 'font-bold text-[#6fd193]'
                          : away.id === userClubId
                          ? 'font-bold text-[#f5c542]'
                          : 'text-[#eaece8]'
                      }`}
                    >
                      <span className="sm:hidden">{away.shortName}</span>
                      <span className="hidden sm:inline">{away.name}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
