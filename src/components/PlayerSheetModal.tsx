import { X, ShieldCheck, AlertTriangle, Tag, Binoculars, ShoppingBag, Lock, Unlock, Award, GraduationCap, ArrowLeftRight } from 'lucide-react';
import type { Club, Player } from '../engine/types';
import { TRAIT_META } from '../engine/types';
import { ensurePlayerDetails, getScoutedPotentialInfo } from '../data/defaultPack';
import { evaluateSynergies } from '../engine/synergy';
import type { OpportunityTag } from '../engine/transferMarket';
import { useI18n } from '../i18n';

export interface InspectedPlayerContext {
  player: Player;
  clubName: string;
  isOwnClub: boolean;
  opportunityTag?: OpportunityTag;
  discountPct?: number;
}

interface PlayerSheetModalProps {
  context: InspectedPlayerContext;
  userClub: Club;
  scoutingLevel: number;
  isWatchlisted?: boolean;
  onToggleWatchlist?: (playerId: string) => void;
  onToggleNotForSale?: (playerId: string) => void;
  onAssignMentor?: (menteeId: string, mentorId: string | null) => void;
  directBuyPrice?: number;
  onDirectBuy?: () => void;
  onClose: () => void;
}

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(2)}M`;
  return `R$ ${Math.round(v / 1_000)}k`;
}

export function PlayerSheetModal({
  context,
  userClub,
  scoutingLevel,
  isWatchlisted = false,
  onToggleWatchlist,
  onToggleNotForSale,
  onAssignMentor,
  directBuyPrice,
  onDirectBuy,
  onClose,
}: PlayerSheetModalProps) {
  const { t } = useI18n();
  const player = ensurePlayerDetails(context.player);
  const attrs = player.attributes!;
  const trait = TRAIT_META[player.trait];
  const canSeePotential = context.isOwnClub || scoutingLevel >= 2;
  const canSeeProne = context.isOwnClub || scoutingLevel >= 3;
  const scoutInfo = getScoutedPotentialInfo(player, scoutingLevel, context.isOwnClub);
  const isClubIdol = (player.clubMatches ?? 0) >= 80 || (player.clubTitles ?? 0) >= 3;
  const isInRoster = context.isOwnClub && userClub.roster.some((p) => p.id === player.id);
  const mentorCandidates = isInRoster && player.age <= 21
    ? userClub.roster.filter(
        (m) => m.id !== player.id && m.age >= 30 && m.position === player.position
      )
    : [];
  const compareStarter = !context.isOwnClub
    ? userClub.roster
        .filter((p) => userClub.starterIds.includes(p.id) && p.position === player.position)
        .sort((a, b) => b.rating - a.rating)[0]
    : undefined;
  const compareStarterDetailed = compareStarter ? ensurePlayerDetails(compareStarter) : undefined;

  const attrRows = [
    { key: 'FIN', label: t('sheet.attrFin'), value: attrs.fin },
    { key: 'CRI', label: t('sheet.attrCri'), value: attrs.cri },
    { key: 'MAR', label: t('sheet.attrMar'), value: attrs.mar },
    { key: 'FIS', label: t('sheet.attrFis'), value: attrs.fis },
  ];

  // Veredito Inteligente Contextualizado ao Clube do Usuário
  const verdicts: Array<{ tone: 'good' | 'warn' | 'info'; text: string }> = [];

  if (!context.isOwnClub) {
    const userStarters = userClub.roster.filter((p) => userClub.starterIds.includes(p.id));
    const samePos = userStarters.filter((p) => p.position === player.position);
    const posAvg =
      samePos.length > 0
        ? samePos.reduce((s, p) => s + p.rating, 0) / samePos.length
        : userClub.roster.reduce((s, p) => s + p.rating, 0) / Math.max(1, userClub.roster.length);
    const posDiff = Math.round(player.rating - posAvg);

    if (posDiff >= 7) {
      verdicts.push({
        tone: 'good',
        text: `Craque absoluto no ${userClub.name}: +${posDiff} acima da média dos seus ${player.position} titulares!`,
      });
    } else if (posDiff >= 2) {
      verdicts.push({
        tone: 'good',
        text: `Titular imediato no ${userClub.name} (+${posDiff} na posição ${player.position}).`,
      });
    } else if (posDiff >= -2) {
      verdicts.push({
        tone: 'info',
        text: `Boa opção de rotação para o elenco do ${userClub.name}.`,
      });
    } else {
      verdicts.push({
        tone: 'warn',
        text: `Abaixo do nível atual dos seus ${player.position} titulares (${posDiff}).`,
      });
    }

    // Verifica se destrava um novo combo de Entrosamento no seu 11 titular!
    const currentSynIds = new Set(evaluateSynergies(userStarters).map((s) => s.id));
    const simulatedWithPlayer = evaluateSynergies([...userStarters, player]);
    const unlocked = simulatedWithPlayer.filter((s) => !currentSynIds.has(s.id));
    if (unlocked.length > 0) {
      verdicts.push({
        tone: 'good',
        text: `Encaixe tático: destrava ${unlocked.map((u) => u.name).slice(0, 2).join(' + ')} no seu time!`,
      });
    }

    // Impacto em Sócios-Torcedores & Peso na Folha
    const rosterAvg =
      userClub.roster.reduce((s, p) => s + p.rating, 0) / Math.max(1, userClub.roster.length);
    if (player.rating >= rosterAvg + 4) {
      const estMembers = Math.round((player.rating - rosterAvg) * 95);
      verdicts.push({
        tone: 'good',
        text: `Impacto comercial: contratação de impacto pode puxar ~+${estMembers} sócios-torcedores.`,
      });
    }

    const totalWage = userClub.roster.reduce((s, p) => s + p.wage, 0);
    const wageShare = totalWage > 0 ? Math.round((player.wage / totalWage) * 100) : 0;
    if (wageShare >= 12) {
      verdicts.push({
        tone: 'warn',
        text: `Peso na folha: salário de ${fmtMoney(player.wage)}/rodada equivale a ${wageShare}% da sua folha atual.`,
      });
    }
  }

  if (context.opportunityTag === 'FIM_CONTRATO') {
    verdicts.push({
      tone: 'good',
      text: 'Oportunidade de contrato: último ano de vínculo gera 35% de desconto na compra.',
    });
  } else if (context.opportunityTag === 'ENCOSTADO') {
    verdicts.push({
      tone: 'good',
      text: 'Sem espaço no clube atual: pode ser contratado com 28% de desconto.',
    });
  } else if (context.opportunityTag === 'JOIA_SUB21') {
    verdicts.push({
      tone: 'good',
      text: 'Joia Sub-21: alto potencial de evolução e revenda milionária.',
    });
  }

  const standout = attrRows.find((r) => r.value >= player.rating + 7);
  if (standout) {
    verdicts.push({
      tone: 'good',
      text: `Especialista Moneyball: ${standout.label} (${standout.value}) muito acima da força geral (${player.rating}).`,
    });
  }

  if (canSeeProne && player.injuryProne === 'VIDRO') {
    verdicts.push({
      tone: 'warn',
      text: 'Alerta do DM: perfil DE VIDRO — evite escalar cansado ou em Pressão Alta.',
    });
  } else if (canSeeProne && player.injuryProne === 'FERRO') {
    verdicts.push({
      tone: 'info',
      text: 'Homem de Ferro: aguenta sequência pesada de jogos quase sem se lesionar.',
    });
  }

  if (verdicts.length === 0) {
    verdicts.push({
      tone: 'info',
      text: `Jogador regular de elenco. Combina bem com o estilo ${trait.label}.`,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[#111b15] border-2 border-[#2d4235] rounded-md shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho da Ficha */}
        <div className="px-5 py-4 bg-[#0b120e] border-b border-[#24362b] flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-scoreboard">
              <span className="px-1.5 py-0.5 rounded-xs bg-[#24362b] text-[#f5c542] font-bold">
                {player.position}
              </span>
              <span className="text-[#8ea396]">{context.clubName}</span>
              <span className="text-[#4a6153]">·</span>
              <span className="text-[#cdd8d1]">{t('sheet.yearsOld', { age: player.age })}</span>
              <span className="text-[#4a6153]">·</span>
              <span className="text-[#8ea396]">
                {t('sheet.foot', { foot: player.preferredFoot?.toLowerCase() ?? '' })}
              </span>
            </div>
            <h3 className="font-display text-3xl font-black uppercase tracking-wide text-white leading-tight mt-1 flex flex-wrap items-center gap-2">
              <span>{player.name}</span>
              {isClubIdol && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f5c542]/20 border border-[#f5c542]/60 text-[10px] font-scoreboard font-bold text-[#f5c542]">
                  <Award className="w-3 h-3" /> {t('sheet.idol')}
                </span>
              )}
            </h3>
          </div>

          <div className="flex items-center gap-2.5">
            {isInRoster && onToggleNotForSale && (
              <button
                type="button"
                onClick={() => onToggleNotForSale(player.id)}
                title={t('sheet.notForSaleTitle')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                  player.notForSale
                    ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                    : 'bg-[#18261e] border-[#2d4235] text-[#cdd8d1] hover:border-[#f5c542]'
                }`}
              >
                {player.notForSale ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {player.notForSale ? t('sheet.notForSale') : t('sheet.forSale')}
              </button>
            )}
            {!context.isOwnClub && onToggleWatchlist && (
              <button
                onClick={() => onToggleWatchlist(player.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                  isWatchlisted
                    ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                    : 'bg-[#18261e] border-[#2d4235] text-[#f5c542] hover:border-[#f5c542]'
                }`}
              >
                <Binoculars className="w-3.5 h-3.5" />
                {isWatchlisted ? t('sheet.inWatchlist') : t('sheet.watch')}
              </button>
            )}
            <div className="text-right">
              <div className="text-[10px] font-scoreboard uppercase text-[#7f9688]">{t('sheet.rating')}</div>
              <div className="font-scoreboard text-3xl font-bold text-[#f5c542] leading-none">
                {player.rating}
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded bg-[#18261e] hover:bg-[#23362b] text-[#8ea396] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Dados contratuais, Potencial & IV (Olheiro) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-[#0d1510] border border-[#24362b] rounded p-2.5">
            <div>
              <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('sheet.potential')}</div>
              <div className="font-scoreboard text-sm font-bold text-[#6fd193] mt-0.5">
                {canSeePotential ? scoutInfo.label : '?'}
              </div>
              {canSeePotential && (
                <div className="text-[9px] font-scoreboard text-[#f5c542]">
                  {'★'.repeat(scoutInfo.ivStars)}{'☆'.repeat(5 - scoutInfo.ivStars)}{' '}
                  {scoutInfo.ivExact !== undefined ? `IV ${scoutInfo.ivExact}` : scoutInfo.ivTierLabel}
                </div>
              )}
            </div>
            <div>
              <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('sheet.contract')}</div>
              <div
                className={`font-scoreboard text-sm font-bold mt-0.5 ${
                  (player.contractYears ?? 2) <= 1 ? 'text-[#f5c542]' : 'text-white'
                }`}
              >
                {t('sheet.contractYears', { years: player.contractYears ?? 2 })}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('sheet.value')}</div>
              <div className="font-scoreboard text-sm font-bold text-white mt-0.5">
                {fmtMoney(player.value)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-scoreboard text-[#7f9688]">{t('sheet.wageR')}</div>
              <div className="font-scoreboard text-sm font-bold text-[#cdd8d1] mt-0.5">
                {fmtMoney(player.wage)}
              </div>
            </div>
          </div>

          {/* 4 Barras de Atributos */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-scoreboard uppercase text-[#7f9688]">
              <span>{t('sheet.techAttrs')}</span>
              <span>{t('sheet.goldHint')}</span>
            </div>
            {attrRows.map((row) => {
              const isStandout = row.value >= player.rating + 6;
              return (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#cdd8d1] font-medium">
                      <strong className="font-scoreboard text-[#7f9688] mr-1.5">{row.key}</strong>
                      {row.label}
                    </span>
                    <span
                      className={`font-scoreboard font-bold ${
                        isStandout
                          ? 'text-[#f5c542]'
                          : row.value >= 75
                          ? 'text-[#6fd193]'
                          : 'text-white'
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#0a100c] rounded-xs overflow-hidden border border-[#1f2e25]">
                    <div
                      className={`h-full ${
                        isStandout
                          ? 'bg-[#f5c542]'
                          : row.value >= 75
                          ? 'bg-[#2e9e5b]'
                          : 'bg-[#5d7a69]'
                      }`}
                      style={{ width: `${row.value}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Perfil & Temporada */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-3">
              <div className="text-[10px] font-scoreboard uppercase text-[#7f9688]">{t('sheet.traitBox')}</div>
              <div className="font-bold text-[#f5c542] mt-0.5">{trait.label}</div>
              <p className="text-[11px] text-[#9ab0a2] mt-1">{trait.description}</p>
            </div>

            <div className="bg-[#0d1510] border border-[#24362b] rounded p-3 space-y-1">
              <div className="text-[10px] font-scoreboard uppercase text-[#7f9688]">{t('sheet.seasonBox')}</div>
              <div className="flex justify-between">
                <span className="text-[#8ea396]">{t('sheet.goalsAssists')}</span>
                <strong className="font-scoreboard text-white">
                  {player.goals} / {player.assists}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8ea396]">{t('sheet.staminaMorale')}</span>
                <strong className="font-scoreboard text-white">
                  {player.stamina}% / {player.morale}%
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8ea396]">{t('sheet.careerStats')}</span>
                <strong className="font-scoreboard text-[#f5c542]">
                  {player.clubMatches ?? player.matchesPlayed ?? 0}J · {player.careerGoals ?? player.goals}G · {player.clubTitles ?? 0}🏆
                </strong>
              </div>
              {scoutInfo.curveLabel && (
                <div className="flex justify-between">
                  <span className="text-[#8ea396]">{t('sheet.growthCurve')}</span>
                  <strong className="font-scoreboard text-[#7dd3fc] text-[10px]">
                    {scoutInfo.curveLabel}
                  </strong>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#8ea396]">{t('sheet.injuryHistory')}</span>
                <strong
                  className={`font-scoreboard ${
                    !canSeeProne
                      ? 'text-[#566b5e]'
                      : player.injuryProne === 'FERRO'
                      ? 'text-[#6fd193]'
                      : player.injuryProne === 'VIDRO'
                      ? 'text-[#f07b86]'
                      : 'text-white'
                  }`}
                >
                  {canSeeProne ? player.injuryProne ?? 'NORMAL' : t('sheet.scoutLv3')}
                </strong>
              </div>
            </div>
          </div>

          {/* Mentoria de Veterano (Sub-21 promovido ao elenco profissional) */}
          {isInRoster && player.age <= 21 && onAssignMentor && (
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-scoreboard font-bold uppercase text-[#7dd3fc]">
                  <GraduationCap className="w-3.5 h-3.5" />
                  {t('sheet.mentorTitle')}
                </span>
                <span className="text-[10px] text-[#7f9688]">{t('sheet.mentorHint')}</span>
              </div>
              {mentorCandidates.length === 0 ? (
                <p className="text-[11px] text-[#6b8073]">
                  {t('sheet.noMentors', { pos: player.position })}
                </p>
              ) : (
                <select
                  value={player.mentorId ?? ''}
                  onChange={(e) => onAssignMentor(player.id, e.target.value || null)}
                  className="w-full bg-[#131f18] border border-[#2d4235] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#f5c542]"
                >
                  <option value="">{t('sheet.noMentorOpt')}</option>
                  {mentorCandidates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.age}a · FOR {m.rating} · Trait: {TRAIT_META[m.trait].label})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Comparação Side-by-Side com seu titular da mesma posição */}
          {compareStarterDetailed && (
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[10px] font-scoreboard uppercase">
                <span className="inline-flex items-center gap-1.5 text-[#f5c542] font-bold">
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  {t('sheet.compareTitle', { name: compareStarterDetailed.name })}
                </span>
                <span className="text-[#7f9688]">{t('sheet.targetVsStarter')}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-center font-scoreboard">
                {[
                  { label: 'FOR', a: player.rating, b: compareStarterDetailed.rating },
                  { label: 'FIN', a: attrs.fin, b: compareStarterDetailed.attributes!.fin },
                  { label: 'CRI', a: attrs.cri, b: compareStarterDetailed.attributes!.cri },
                  { label: 'MAR', a: attrs.mar, b: compareStarterDetailed.attributes!.mar },
                  { label: 'FIS', a: attrs.fis, b: compareStarterDetailed.attributes!.fis },
                ].map((c) => {
                  const diff = c.a - c.b;
                  return (
                    <div key={c.label} className="bg-[#121c16] border border-[#203026] rounded py-1.5 px-1">
                      <div className="text-[9px] text-[#7f9688]">{c.label}</div>
                      <div className="text-xs font-bold text-white">
                        {c.a} <span className="text-[9px] text-[#5e7366]">vs {c.b}</span>
                      </div>
                      <div
                        className={`text-[10px] font-bold ${
                          diff > 0 ? 'text-[#6fd193]' : diff < 0 ? 'text-[#f07b86]' : 'text-[#7f9688]'
                        }`}
                      >
                        {diff > 0 ? `+${diff}` : diff}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Veredito do Olheiro */}
          <div className="space-y-1.5">
            {verdicts.map((v, idx) => (
              <div
                key={idx}
                className={`rounded px-3 py-2 text-xs border flex items-start gap-2 ${
                  v.tone === 'good'
                    ? 'bg-[#2e9e5b]/15 border-[#2e9e5b]/40 text-[#c9f0d8]'
                    : v.tone === 'warn'
                    ? 'bg-[#dc3545]/15 border-[#dc3545]/40 text-[#f8c2c7]'
                    : 'bg-[#0d1510] border-[#24362b] text-[#cdd8d1]'
                }`}
              >
                {v.tone === 'good' ? (
                  <Tag className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#f5c542]" />
                ) : v.tone === 'warn' ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#6fd193]" />
                )}
                <span>{v.text}</span>
              </div>
            ))}
          </div>

          {/* Ação Direta de Contratação (quando inspecionando jogador rival) */}
          {!context.isOwnClub && directBuyPrice !== undefined && onDirectBuy && (
            <div className="pt-2 border-t border-[#24362b] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-scoreboard text-[#8ea396]">
                {t('sheet.askingPrice')}{' '}
                <strong className={userClub.budget >= directBuyPrice ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                  {fmtMoney(directBuyPrice)}
                </strong>{' '}
                ({t('common.cash', { amount: fmtMoney(userClub.budget) })})
              </div>
              <button
                disabled={userClub.budget < directBuyPrice}
                onClick={onDirectBuy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#f5c542] hover:bg-[#ffd257] disabled:opacity-40 text-[#0b120e] font-display text-xs font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                {t('sheet.buyNow')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
