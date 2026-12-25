import { useEffect, useState } from 'react';
import {
  Trophy,
  Award,
  TrendingUp,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  XCircle,
  Sparkles,
  Briefcase,
  ShieldAlert,
  Download,
} from 'lucide-react';
import type {
  CareerJobOffer,
  SeasonCelebration,
  SeasonTransitionReport,
} from '../engine/types';
import { TacticalPitch } from './TacticalPitch';
import { playChampionFanfare } from '../engine/sound';
import { useI18n } from '../i18n';

interface SeasonWizardModalProps {
  celebration: SeasonCelebration;
  report: SeasonTransitionReport | null;
  careerOffers: CareerJobOffer[];
  nextSeason: number;
  userClubId: string;
  onAcceptCareerOffer: (clubId: string) => void;
  onDismissCareerOffers: () => void;
  onFinishWizard: () => void;
}

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(2)}M`;
  return `R$ ${Math.round(v / 1_000)}k`;
}

export function SeasonWizardModal({
  celebration,
  report,
  careerOffers,
  nextSeason,
  userClubId,
  onAcceptCareerOffer,
  onDismissCareerOffers,
  onFinishWizard,
}: SeasonWizardModalProps) {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showAllImproved, setShowAllImproved] = useState(false);

  const wonAnyTrophy =
    celebration.wonLeague ||
    celebration.wonDivisionB ||
    celebration.wonCup ||
    celebration.wonContinental;

  useEffect(() => {
    if (wonAnyTrophy) {
      playChampionFanfare();
    }
  }, [wonAnyTrophy]);

  const trophiesWon: string[] = [];
  if (celebration.wonLeague) trophiesWon.push(t('wiz.trophyDivA'));
  if (celebration.wonDivisionB) trophiesWon.push(t('wiz.trophyDivB'));
  if (celebration.wonCup) trophiesWon.push(t('wiz.trophyCup'));
  if (celebration.wonContinental) trophiesWon.push(t('wiz.trophyCont'));

  const headline = celebration.fired
    ? t('wiz.firedHeadline')
    : trophiesWon.length >= 2
    ? t('wiz.multiTrophyHeadline', { trophies: trophiesWon.join(' + ') })
    : trophiesWon.length === 1
    ? t('wiz.singleTrophyHeadline', { club: celebration.userClubName, trophy: trophiesWon[0] })
    : celebration.promoted
    ? t('wiz.promotedHeadline', { club: celebration.userClubName })
    : celebration.relegated
    ? t('wiz.relegatedHeadline')
    : t('wiz.finishedHeadline', {
        season: celebration.seasonCompleted,
        rank: celebration.userFinalRank,
      });

  const improved = report?.improved ?? [];
  const visibleImproved = showAllImproved ? improved : improved.slice(0, 8);

  const handleDownloadChampionCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fundo editorial escuro com gradiente dourado
    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#0a140f');
    grad.addColorStop(0.5, '#132419');
    grad.addColorStop(1, '#09110c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    // Moldura dourada
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 920, 500);

    // Faixa superior
    ctx.fillStyle = '#f5c542';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`PROFESSOR FC · TEMPORADA ${celebration.seasonCompleted}`, 480, 72);

    // Título principal
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px sans-serif';
    ctx.fillText(celebration.userClubName.toUpperCase(), 480, 140);

    ctx.fillStyle = '#f5c542';
    ctx.font = '800 26px sans-serif';
    ctx.fillText(
      trophiesWon.length > 0 ? `★ ${trophiesWon.join(' · ')} ★` : `${celebration.userFinalRank}º LUGAR · SÉRIE ${celebration.userDivision === 1 ? 'A' : 'B'}`,
      480,
      192
    );

    // Cards de estatísticas
    const cards = [
      { label: 'CAMPANHA', val: `${celebration.campaignRecord.won}V ${celebration.campaignRecord.drawn}E ${celebration.campaignRecord.lost}D`, sub: `${celebration.campaignRecord.points} pontos` },
      { label: 'GOLS', val: `${celebration.campaignRecord.goalsFor} GP / ${celebration.campaignRecord.goalsAgainst} GC`, sub: `Saldo ${celebration.campaignRecord.goalsFor - celebration.campaignRecord.goalsAgainst}` },
      { label: 'ARTILHEIRO', val: celebration.topScorer?.name ?? '—', sub: celebration.topScorer ? `${celebration.topScorer.goals} gols` : '' },
      { label: 'CRAQUE', val: celebration.mvpPlayer?.name ?? '—', sub: celebration.mvpPlayer ? `Nota ${celebration.mvpPlayer.avgRating.toFixed(2)}` : '' },
    ];
    cards.forEach((c, i) => {
      const x = 55 + i * 218;
      const y = 250;
      ctx.fillStyle = '#0c1610';
      ctx.fillRect(x, y, 198, 130);
      ctx.strokeStyle = '#2c4636';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 198, 130);

      ctx.fillStyle = '#8ea396';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(c.label, x + 99, y + 32);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(c.val.slice(0, 18), x + 99, y + 72);

      ctx.fillStyle = '#6fd193';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(c.sub, x + 99, y + 104);
    });

    ctx.fillStyle = '#7f9688';
    ctx.font = '15px sans-serif';
    ctx.fillText('professor-fc.pages.dev · Jogue grátis no navegador', 480, 480);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `professor-fc-${celebration.userClubShortName.toLowerCase()}-t${celebration.seasonCompleted}.png`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto bg-[#101a14] border-2 border-[#2d4536] rounded-lg shadow-2xl">
        {/* Barra de Etapas */}
        <div className="px-4 sm:px-6 py-3 bg-[#0a110d] border-b border-[#223529] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-scoreboard uppercase">
            <span
              className={`px-2 py-0.5 rounded-xs font-bold ${
                step === 1 ? 'bg-[#f5c542] text-[#0b120e]' : 'bg-[#17251d] text-[#8ea396]'
              }`}
            >
              {t('wiz.step1')}
            </span>
            <span className="text-[#3e5748]">›</span>
            <span
              className={`px-2 py-0.5 rounded-xs font-bold ${
                step === 2 ? 'bg-[#f5c542] text-[#0b120e]' : 'bg-[#17251d] text-[#8ea396]'
              }`}
            >
              {t('wiz.step2')}
            </span>
            <span className="text-[#3e5748]">›</span>
            <span
              className={`px-2 py-0.5 rounded-xs font-bold ${
                step === 3 ? 'bg-[#f5c542] text-[#0b120e]' : 'bg-[#17251d] text-[#8ea396]'
              }`}
            >
              {t('wiz.step3', { season: nextSeason })}
            </span>
          </div>
          <span className="text-[10px] font-scoreboard text-[#7f9688] uppercase">
            {t('common.seasonDot', { season: celebration.seasonCompleted })}
          </span>
        </div>

        {/* ETAPA 1: CELEBRAÇÃO / DESFECHO */}
        {step === 1 && (
          <div className="p-5 sm:p-6 space-y-5">
            <div
              className={`rounded-lg p-5 border text-center relative overflow-hidden ${
                wonAnyTrophy
                  ? 'bg-[radial-gradient(ellipse_at_top,_rgba(245,197,66,0.22),_rgba(13,22,16,0.96)_72%)] border-[#f5c542]/70'
                  : celebration.fired || celebration.relegated
                  ? 'bg-[#2a1215]/70 border-[#dc3545]/60'
                  : 'bg-[#132018] border-[#2a3f32]'
              }`}
            >
              <div className="flex justify-center mb-2">
                {wonAnyTrophy ? (
                  <div className="w-14 h-14 rounded-full bg-[#f5c542]/20 border-2 border-[#f5c542] flex items-center justify-center shadow-[0_0_25px_rgba(245,197,66,0.35)]">
                    <Trophy className="w-8 h-8 text-[#f5c542]" />
                  </div>
                ) : celebration.fired || celebration.relegated ? (
                  <div className="w-12 h-12 rounded-full bg-[#dc3545]/20 border border-[#dc3545] flex items-center justify-center">
                    <ShieldAlert className="w-6 h-6 text-[#f07b86]" />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#2e9e5b]/20 border border-[#2e9e5b] flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-[#6fd193]" />
                  </div>
                )}
              </div>

              <div className="text-[10px] font-scoreboard uppercase tracking-widest text-[#f5c542]">
                {celebration.userClubName} · {celebration.userDivision === 1 ? t('common.divA') : t('common.divB')}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-wide text-white mt-1">
                {headline}
              </h2>

              {trophiesWon.length > 0 && (
                <div className="mt-3 flex flex-wrap justify-center items-center gap-2">
                  {trophiesWon.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 rounded bg-[#f5c542] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider"
                    >
                      ★ {t}
                    </span>
                  ))}
                  <button
                    type="button"
                    onClick={handleDownloadChampionCard}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#18281f] hover:bg-[#233a2d] border border-[#f5c542]/60 text-[#f5c542] font-scoreboard text-[11px] font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('wiz.downloadCard')}
                  </button>
                </div>
              )}
            </div>

            {/* Resumo da Campanha */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="bg-[#0b120e] border border-[#223529] rounded p-3">
                <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('wiz.cardPos')}</div>
                <div className="font-scoreboard text-2xl font-bold text-[#f5c542]">
                  {t('common.rank', { rank: celebration.userFinalRank })}
                </div>
                <div className="text-[10px] text-[#8ea396]">
                  {t('common.pts', { pts: celebration.campaignRecord.points })}
                </div>
              </div>
              <div className="bg-[#0b120e] border border-[#223529] rounded p-3">
                <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('wiz.cardCampaign')}</div>
                <div className="font-scoreboard text-lg font-bold text-white mt-1">
                  {celebration.campaignRecord.won}V · {celebration.campaignRecord.drawn}E ·{' '}
                  {celebration.campaignRecord.lost}D
                </div>
                <div className="text-[10px] text-[#8ea396]">
                  GP {celebration.campaignRecord.goalsFor} / GC {celebration.campaignRecord.goalsAgainst}
                </div>
              </div>
              <div className="bg-[#0b120e] border border-[#223529] rounded p-3">
                <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('wiz.cardTopScorer')}</div>
                <div className="font-bold text-xs text-white truncate mt-1">
                  {celebration.topScorer?.name ?? '—'}
                </div>
                <div className="text-[10px] font-scoreboard text-[#6fd193]">
                  {celebration.topScorer
                    ? t('common.goals', { goals: celebration.topScorer.goals })
                    : t('common.noGoals')}
                </div>
              </div>
              <div className="bg-[#0b120e] border border-[#223529] rounded p-3">
                <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('wiz.cardMvp')}</div>
                <div className="font-bold text-xs text-white truncate mt-1">
                  {celebration.mvpPlayer?.name ?? '—'}
                </div>
                <div className="text-[10px] font-scoreboard text-[#f5c542]">
                  {celebration.mvpPlayer
                    ? t('common.rating', { rating: celebration.mvpPlayer.avgRating.toFixed(2) })
                    : '—'}
                </div>
              </div>
            </div>

            {/* Metas da Diretoria */}
            {celebration.objectivesSummary.length > 0 && (
              <div className="bg-[#0b120e] border border-[#223529] rounded p-3.5 space-y-2">
                <div className="text-[10px] font-scoreboard font-bold uppercase text-[#f5c542]">
                  {t('wiz.boardGoals')}
                </div>
                <div className="space-y-1.5">
                  {celebration.objectivesSummary.map((obj, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 text-xs bg-[#111c16] border border-[#1f3026] rounded px-3 py-2"
                    >
                      <div className="flex items-center gap-2 text-[#d7e2db]">
                        {obj.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#6fd193] shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[#f07b86] shrink-0" />
                        )}
                        <span>{obj.label}</span>
                      </div>
                      <span
                        className={`font-scoreboard font-bold shrink-0 ${
                          obj.completed ? 'text-[#6fd193]' : 'text-[#6b8073]'
                        }`}
                      >
                        {obj.completed ? `+${fmtMoney(obj.reward)}` : t('wiz.goalMissed')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ETAPA 2: GALA & 11 IDEAIS NO CAMPINHO */}
        {step === 2 && report?.awards && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#f5c542]" />
              <h3 className="font-display text-xl font-black uppercase text-white">
                {t('wiz.galaTitle', { season: report.seasonCompleted })}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
              {[
                { label: t('wiz.goldenBall'), w: report.awards.goldenBall, color: 'text-[#f5c542]' },
                { label: t('wiz.goldenBoot'), w: report.awards.goldenBoot, color: 'text-[#f07b86]' },
                { label: t('wiz.playmaker'), w: report.awards.playmaker, color: 'text-[#7dd3fc]' },
                { label: t('wiz.goldenGlove'), w: report.awards.goldenGlove, color: 'text-[#6fd193]' },
                ...(report.awards.bestYoungPlayer
                  ? [{ label: t('wiz.bestYoung'), w: report.awards.bestYoungPlayer, color: 'text-[#6fd193]' }]
                  : []),
              ].map((item) => (
                <div
                  key={item.label}
                  className={`rounded p-2.5 border ${
                    item.w.clubId === userClubId
                      ? 'bg-[#f5c542]/15 border-[#f5c542]'
                      : 'bg-[#0b120e] border-[#223529]'
                  }`}
                >
                  <div className={`text-[9px] font-scoreboard font-bold uppercase ${item.color}`}>
                    {item.label}
                  </div>
                  <div className="font-bold text-white truncate mt-0.5">{item.w.playerName}</div>
                  <div className="text-[10px] text-[#8ea396]">
                    {item.w.clubShortName} · {item.w.valueLabel}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <div className="text-[10px] font-scoreboard uppercase text-[#8ea396] mb-2">
                {t('wiz.totsLabel')}
              </div>
              <TacticalPitch
                mode="awards"
                teamOfTheSeason={report.awards.teamOfTheSeason}
                userClubId={userClubId}
              />
            </div>
          </div>
        )}

        {/* ETAPA 3: VIRADA DE ELENCO, MENTORIAS & CONVITES */}
        {step === 3 && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#6fd193]" />
              <h3 className="font-display text-xl font-black uppercase text-white">
                {t('wiz.preseasonTitle', { season: nextSeason })}
              </h3>
            </div>

            {report && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <div className="bg-[#0b120e] border border-[#223529] rounded p-3">
                  <div className="font-scoreboard font-bold text-[#6fd193] mb-1.5">
                    {t('wiz.improved', { count: improved.length })}
                  </div>
                  {improved.length === 0 ? (
                    <div className="text-[#6b8073]">{t('wiz.noImproved')}</div>
                  ) : (
                    <div className="space-y-0.5">
                      {visibleImproved.map((it) => (
                        <div key={it.name} className="text-[#d7e2db]">
                          {it.name}:{' '}
                          <span className="font-scoreboard text-[#8ea396]">{it.from}</span> →{' '}
                          <strong className="font-scoreboard text-[#6fd193]">{it.to}</strong>
                        </div>
                      ))}
                      {improved.length > 8 && (
                        <button
                          type="button"
                          onClick={() => setShowAllImproved((v) => !v)}
                          className="text-[10px] font-scoreboard text-[#f5c542] hover:underline mt-1 cursor-pointer"
                        >
                          {showAllImproved ? t('common.showLess') : t('common.viewAll', { count: improved.length })}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-[#0b120e] border border-[#223529] rounded p-3">
                  <div className="font-scoreboard font-bold text-[#f07b86] mb-1.5">
                    {t('wiz.declined', { count: report.declined.length + report.retired.length })}
                  </div>
                  {report.declined.length === 0 && report.retired.length === 0 ? (
                    <div className="text-[#6b8073]">{t('wiz.noDeclined')}</div>
                  ) : (
                    <div className="space-y-0.5">
                      {report.retired.map((r) => (
                        <div key={r.name} className="text-[#f8c2c7]">
                          {t('wiz.retiredLine', { name: r.name, pos: r.position, age: r.age })}
                        </div>
                      ))}
                      {report.declined.slice(0, 6).map((d) => (
                        <div key={d.name} className="text-[#cdd8d1]">
                          {d.name}: {d.from} → <strong className="text-[#f07b86]">{d.to}</strong>
                        </div>
                      ))}
                      {report.declined.length > 6 && (
                        <div className="text-[10px] font-scoreboard text-[#8ea396]">
                          (+{report.declined.length - 6} outros)
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-[#0b120e] border border-[#223529] rounded p-3 space-y-1.5">
                  <div className="font-scoreboard font-bold text-[#f5c542]">
                    {t('wiz.youthLoansTitle')}
                  </div>
                  <div className="text-[#d7e2db]">
                    {t('wiz.youthIntake', { count: report.youthIntakeCount })}
                  </div>
                  {(report.mentorshipsCompleted?.length ?? 0) > 0 && (
                    <div className="text-[11px] text-[#7dd3fc]">
                      {report.mentorshipsCompleted!.map((m, i) => (
                        <div key={i}>
                          {t('wiz.mentorshipLine', {
                            mentee: m.menteeName,
                            trait: m.traitLabel,
                            mentor: m.mentorName,
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                  {(report.returnedFromLoan?.length ?? 0) > 0 && (
                    <div className="text-[11px] text-[#6fd193]">
                      {t('wiz.returnedLoan', {
                        list: report.returnedFromLoan!.map((l) => `${l.name} (${l.from}→${l.to})`).join(', '),
                      })}
                    </div>
                  )}
                  {(report.arrivedPreContracts?.length ?? 0) > 0 && (
                    <div className="text-[11px] text-[#f5c542]">
                      {t('wiz.arrivedBosman', { list: report.arrivedPreContracts!.join(', ') })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Convites de Carreira — agora com RECUSA clara! */}
            {careerOffers.length > 0 && (
              <div className="bg-[#0d1922] border border-[#38bdf8]/50 rounded-md p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-display font-black uppercase text-[#7dd3fc]">
                    <Briefcase className="w-4 h-4" />
                    {celebration.fired ? t('wiz.offersFired') : t('wiz.offersTable')}
                  </div>
                  {!celebration.fired && (
                    <button
                      type="button"
                      onClick={onDismissCareerOffers}
                      className="px-2.5 py-1 rounded bg-[#1a2b22] hover:bg-[#243b2f] border border-[#355242] text-[11px] font-bold text-[#cdd8d1] cursor-pointer"
                    >
                      {t('banner.careerRejectAll', { club: celebration.userClubShortName })}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {careerOffers.map((offer) => (
                    <div
                      key={offer.clubId}
                      className="bg-[#0a1218] border border-[#243b4a] rounded p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">{offer.clubName}</div>
                        <div className="text-[10px] text-[#8ea396]">
                          {offer.division === 1 ? t('common.divA') : t('common.divB')} ·{' '}
                          {t('common.cash', { amount: fmtMoney(offer.budget) })} · {offer.reason}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAcceptCareerOffer(offer.clubId)}
                        className="px-3 py-1.5 rounded bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#0b120e] font-display text-xs font-black uppercase cursor-pointer shrink-0"
                      >
                        {t('common.takeOver')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Rodapé de Navegação */}
        <div className="px-5 py-3.5 bg-[#0a110d] border-t border-[#223529] flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[#17251d] hover:bg-[#203328] text-xs font-bold text-[#cdd8d1] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              {t('common.back')}
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? (report?.awards ? 2 : 3) : 3))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#f5c542] hover:bg-[#ffd257] text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              {t('common.continue')}
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={Boolean(celebration.fired && careerOffers.length > 0)}
              onClick={onFinishWizard}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-[#2e9e5b] hover:bg-[#38b86b] disabled:opacity-40 text-white font-display text-sm font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
            >
              {t('wiz.startSeason', { season: nextSeason })}
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
