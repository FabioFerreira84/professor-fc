import { useState } from 'react';
import {
  Building2,
  GraduationCap,
  HeartPulse,
  ArrowUpCircle,
  UserPlus,
  Handshake,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import type { BoardObjective, Club, ClubFacilities, Player, TicketPricing } from '../engine/types';
import { TRAIT_META } from '../engine/types';
import {
  FACILITY_META,
  STADIUM_CAPACITY,
  getFacilityLevelSummary,
  getFacilityUpgradeCost,
  getSponsorOffersForClub,
  type FacilityKey,
} from '../engine/clubManagement';
import { getMaxRecruitableRating } from '../engine/transferMarket';
import type { ReputationProjection } from '../engine/seasonEngine';
import { PlayerDataTable } from './PlayerDataTable';
import { PlayerNameButton, PosBadge, PotentialIvCell } from './PlayerPrimitives';
import { useI18n, type TranslationKey } from '../i18n';

interface ClubTabProps {
  club: Club;
  season?: number;
  currentRound?: number;
  totalRounds?: number;
  boardConfidence?: number;
  boardObjectives?: BoardObjective[];
  reputationProjection?: ReputationProjection;
  onUpgradeFacility: (key: FacilityKey) => void;
  onPromoteYouth: (playerId: string) => void;
  onSelectSponsor: (sponsorId: string) => void;
  onChangeTicketPricing: (pricing: TicketPricing) => void;
  onRenewContract: (playerId: string) => void;
  onInspectPlayer: (player: Player) => void;
  feedback?: { tone: 'ok' | 'err'; text: string } | null;
  onDismissFeedback?: () => void;
}

const TICKET_INFO: Record<TicketPricing, { labelKey: TranslationKey; hintKey: TranslationKey }> = {
  POPULAR: { labelKey: 'club.ticketPop', hintKey: 'club.ticketPopHint' },
  JUSTO: { labelKey: 'club.ticketFair', hintKey: 'club.ticketFairHint' },
  CARO: { labelKey: 'club.ticketExp', hintKey: 'club.ticketExpHint' },
};

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(2)}M`;
  return `R$ ${Math.round(v / 1_000)}k`;
}

export function ClubTab({
  club,
  season = 1,
  currentRound = 1,
  totalRounds = 30,
  boardConfidence = 75,
  boardObjectives = [],
  reputationProjection,
  onUpgradeFacility,
  onPromoteYouth,
  onSelectSponsor,
  onChangeTicketPricing,
  onRenewContract,
  onInspectPlayer,
  feedback,
  onDismissFeedback,
}: ClubTabProps) {
  const { t } = useI18n();
  const facilities: ClubFacilities = club.facilities ?? {
    academy: 1,
    medical: 1,
    scouting: 1,
    coaching: 1,
    stadium: 1,
  };
  const academy = club.youthAcademy ?? [];
  const injuredPlayers = club.roster.filter((p) => p.injuredRounds > 0);
  const retiringPlayers = club.roster.filter((p) => p.retiringAfterSeason);
  const expiringPlayers = club.roster.filter((p) => (p.contractYears ?? 2) <= 1 && !p.loanedFromClubId);
  const sponsorOffers = getSponsorOffersForClub(club);
  const currentMembers = club.members ?? Math.round(club.fanbase * club.fanbase * 3.8);
  const pricing = club.ticketPricing ?? 'JUSTO';
  const fin = club.lastFinance;
  const [section, setSection] = useState<'finance' | 'structure' | 'academy'>('finance');

  return (
    <div className="space-y-4">
      {/* Sub-abas internas de Clube & Base */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[#0e1712] border border-[#24362b] rounded-md p-1.5">
        <button
          type="button"
          onClick={() => setSection('finance')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
            section === 'finance'
              ? 'bg-[#f5c542] text-[#0b120e]'
              : 'text-[#8ea396] hover:text-white hover:bg-[#16231b]'
          }`}
        >
          <Handshake className="w-3.5 h-3.5" />
          {t('club.tabFinance')}
        </button>
        <button
          type="button"
          onClick={() => setSection('structure')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
            section === 'structure'
              ? 'bg-[#f5c542] text-[#0b120e]'
              : 'text-[#8ea396] hover:text-white hover:bg-[#16231b]'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          {t('club.tabStructure')}
          {injuredPlayers.length > 0 && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-scoreboard font-bold ${
                section === 'structure' ? 'bg-[#0b120e]/20 text-[#0b120e]' : 'bg-[#dc3545]/30 text-[#f07b86]'
              }`}
            >
              {injuredPlayers.length} DM
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSection('academy')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-display font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
            section === 'academy'
              ? 'bg-[#f5c542] text-[#0b120e]'
              : 'text-[#8ea396] hover:text-white hover:bg-[#16231b]'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          {t('club.tabAcademy')}
          {(academy.length > 0 || expiringPlayers.length > 0) && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-scoreboard font-bold ${
                section === 'academy' ? 'bg-[#0b120e]/20 text-[#0b120e]' : 'bg-[#38bdf8]/20 text-[#7dd3fc]'
              }`}
            >
              {academy.length + expiringPlayers.length}
            </span>
          )}
        </button>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-md border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.tone === 'ok'
              ? 'bg-[#2e9e5b]/20 border-[#2e9e5b] text-[#c9f0d8]'
              : 'bg-[#dc3545]/20 border-[#dc3545] text-[#f8c2c7]'
          }`}
        >
          <span>{feedback.text}</span>
          {onDismissFeedback && (
            <button
              type="button"
              onClick={onDismissFeedback}
              aria-label="Fechar aviso"
              className="text-current/70 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Comercial, Sócio-Torcedor, Bilheteria & Patrocínio Master */}
      {section === 'finance' && (
      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#1d2b22]">
          <div className="flex items-center gap-2">
            <Handshake className="w-4 h-4 text-[#f5c542]" />
            <h3 className="font-display text-lg font-extrabold uppercase tracking-wider text-white">
              {t('club.financeTitle')}
            </h3>
          </div>
          <span className="text-xs font-scoreboard text-[#8ea396] flex flex-wrap items-center gap-3">
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span>
                Rep. <strong className="text-[#f5c542]">{club.reputation}</strong>
              </span>
              {reputationProjection && reputationProjection.delta !== 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-xs text-[10px] font-bold ${
                    reputationProjection.delta > 0
                      ? 'bg-[#2e9e5b]/20 text-[#6fd193]'
                      : 'bg-[#dc3545]/20 text-[#f07b86]'
                  }`}
                >
                  proj. {reputationProjection.projected} ({reputationProjection.delta > 0 ? '+' : ''}
                  {reputationProjection.delta})
                </span>
              )}
              <span className="text-[#7f9688] text-[10px]">
                (FOR máx. {getMaxRecruitableRating(club, false)} compra / {getMaxRecruitableRating(club, true)} emp.)
              </span>
            </span>
            <span>
              {t('club.boardConf')}{' '}
              <strong
                className={
                  boardConfidence >= 70
                    ? 'text-[#6fd193]'
                    : boardConfidence >= 45
                    ? 'text-[#f5c542]'
                    : 'text-[#f07b86]'
                }
              >
                {boardConfidence}%
              </strong>
            </span>
            <span>
              {t('club.cash')} <strong className="text-[#6fd193]">{fmtMoney(club.budget)}</strong>
            </span>
          </span>
        </div>

        {/* Transparência de Reputação (visível no mobile sem tooltip) */}
        <div className="bg-[#0e1712] border border-[#223429] rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-scoreboard text-[#8ea396]">
          <span>
            <strong className="text-[#cdd8d1]">Como a Rep. sobe:</strong>{' '}
            {club.division === 1
              ? 'G8 +1 · G4 +3 · Título +6 · Copa +3 · Cont. +4 · Venda EUR +1'
              : 'G8 +1 · Acesso +5 · Título +7 · Copa +3 · Cont. +4 · Venda EUR +1'}
          </span>
          {reputationProjection && reputationProjection.reasons.length > 0 && (
            <span className="text-[#f5c542] font-bold">
              Atual: {reputationProjection.reasons.join(' · ')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Sócio-Torcedor */}
          <div className="bg-[#0d1510] border border-[#24362b] rounded p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-scoreboard uppercase text-[#7f9688]">
                <Users className="w-3.5 h-3.5 text-[#6fd193]" /> {t('club.membersTitle')}
              </div>
              <div className="font-scoreboard text-2xl font-bold text-white mt-1">
                {currentMembers.toLocaleString('pt-BR')}
                {fin && fin.membersDelta !== 0 && (
                  <span
                    className={`text-xs ml-2 ${
                      fin.membersDelta > 0 ? 'text-[#6fd193]' : 'text-[#f07b86]'
                    }`}
                  >
                    {fin.membersDelta > 0 ? `+${fin.membersDelta}` : fin.membersDelta}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8ea396] mt-1">
                {t('club.membersIncomeHint', {
                  amount: fmtMoney(Math.round((currentMembers * (club.division === 2 ? 3.5 : 5.5)) / 1_000) * 1_000),
                })}
              </p>
            </div>
          </div>

          {/* Preço do Ingresso */}
          <div className="bg-[#0d1510] border border-[#24362b] rounded p-3.5">
            <div className="flex items-center gap-1.5 text-[10px] font-scoreboard uppercase text-[#7f9688] mb-2">
              <Ticket className="w-3.5 h-3.5 text-[#f5c542]" /> {t('club.ticketTitle')}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(TICKET_INFO) as TicketPricing[]).map((key) => (
                <button
                  key={key}
                  onClick={() => onChangeTicketPricing(key)}
                  className={`py-1.5 rounded text-xs font-bold border cursor-pointer transition-colors ${
                    pricing === key
                      ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                      : 'bg-[#121c16] border-[#24362b] text-[#9ab0a2] hover:text-white'
                  }`}
                >
                  {t(TICKET_INFO[key].labelKey)}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#8ea396] mt-2">{t(TICKET_INFO[pricing].hintKey)}</p>
          </div>

          {/* Extrato da Última Rodada */}
          <div className="bg-[#0d1510] border border-[#24362b] rounded p-3.5 text-xs">
            <div className="text-[10px] font-scoreboard uppercase text-[#7f9688] mb-1.5">
              {fin ? t('club.statementTitle', { round: fin.round }) : t('club.statementWait')}
            </div>
            {!fin ? (
              <p className="text-[#6b8073]">{t('club.statementEmpty')}</p>
            ) : (
              <div className="space-y-0.5 font-scoreboard text-[11px]">
                <div className="flex justify-between text-[#cdd8d1]">
                  <span>
                    {t('club.tickets')} {fin.attendancePct ? `(${fin.attendancePct}%)` : t('club.awayTag')}
                  </span>
                  <span className="text-[#6fd193]">+{fmtMoney(fin.ticketIncome)}</span>
                </div>
                <div className="flex justify-between text-[#cdd8d1]">
                  <span>{t('club.members')}</span>
                  <span className="text-[#6fd193]">+{fmtMoney(fin.membersIncome)}</span>
                </div>
                <div className="flex justify-between text-[#cdd8d1]">
                  <span>{t('club.sponsorTv')}</span>
                  <span className="text-[#6fd193]">+{fmtMoney(fin.sponsorIncome + fin.tvQuota)}</span>
                </div>
                <div className="flex justify-between text-[#cdd8d1]">
                  <span>{t('club.wages')}</span>
                  <span className="text-[#f07b86]">-{fmtMoney(fin.wageBill)}</span>
                </div>
                <div className="flex justify-between font-bold border-t border-[#24362b] pt-1 mt-1">
                  <span className="text-white">{t('club.roundNet')}</span>
                  <span className={fin.netBalance >= 0 ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                    {fin.netBalance >= 0 ? '+' : '-'}{fmtMoney(Math.abs(fin.netBalance))}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Resumo Financeiro da Temporada (acumulado + projeção média casa/fora) */}
        {(() => {
          const remainingRounds = Math.max(0, totalRounds - currentRound + 1);
          const wageBill = club.roster.reduce((s, p) => s + p.wage, 0);
          const divMult = club.division === 2 ? 0.48 : 1.0;
          const stadiumLv = facilities.stadium ?? 1;
          const stadiumMult = 1 + (stadiumLv - 1) * 0.22;
          const priceMult = pricing === 'POPULAR' ? 0.72 : pricing === 'CARO' ? 1.32 : 1.0;
          const baseOcc = pricing === 'POPULAR' ? 94 : pricing === 'CARO' ? 62 : 78;
          const estHomeTicket = Math.round((club.fanbase * 4_400 * divMult * (baseOcc / 80) * priceMult * stadiumMult) / 1_000) * 1_000;
          const estMembers = Math.round((currentMembers * (club.division === 2 ? 3.5 : 5.5)) / 1_000) * 1_000;
          const estTv = Math.round((95_000 + club.reputation * 1_300) * divMult);
          const estSponsor = club.sponsor ? club.sponsor.fixedPerRound + Math.round(club.sponsor.winBonus * 0.45) : 0;
          const avgRoundRevenue = Math.round(estHomeTicket * 0.5 + estMembers + estTv + estSponsor);
          const avgRoundNet = avgRoundRevenue - wageBill;
          const sf = club.seasonFinance;

          return (
            <div className="bg-[#0d1510] border border-[#24362b] rounded p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-display font-extrabold uppercase tracking-wider text-[#f5c542]">
                  {t('club.seasonBalTitle', { season, rem: remainingRounds })}
                </div>
                <div className="text-[11px] font-scoreboard">
                  {t('club.avgEstRound')}{' '}
                  <strong className={avgRoundNet >= 0 ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                    {avgRoundNet >= 0 ? '+' : '-'}{fmtMoney(Math.abs(avgRoundNet))}
                  </strong>{' '}
                  <span className="text-[#7f9688]">
                    {t('club.revVsWage', { rev: fmtMoney(avgRoundRevenue), wage: fmtMoney(wageBill) })}
                  </span>
                </div>
              </div>

              {sf && sf.roundsCounted > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-scoreboard pt-1 border-t border-[#1e2d24]">
                  <div>
                    <span className="text-[#7f9688] block text-[9px] uppercase">
                      {t('club.ticketRounds', { rounds: sf.roundsCounted })}
                    </span>
                    <strong className="text-[#6fd193]">+{fmtMoney(sf.totalTicket)}</strong>
                  </div>
                  <div>
                    <span className="text-[#7f9688] block text-[9px] uppercase">{t('club.membersSponsorTv')}</span>
                    <strong className="text-[#6fd193]">+{fmtMoney(sf.totalMembers + sf.totalSponsorAndTv)}</strong>
                  </div>
                  <div>
                    <span className="text-[#7f9688] block text-[9px] uppercase">{t('club.accWages')}</span>
                    <strong className="text-[#f07b86]">-{fmtMoney(sf.totalWages)}</strong>
                  </div>
                  <div>
                    <span className="text-[#7f9688] block text-[9px] uppercase">{t('club.opNet')}</span>
                    <strong className={sf.netBalance >= 0 ? 'text-[#6fd193]' : 'text-[#f07b86]'}>
                      {sf.netBalance >= 0 ? '+' : '-'}{fmtMoney(Math.abs(sf.netBalance))}
                    </strong>
                  </div>
                </div>
              )}

              {avgRoundNet < 0 && (
                <div className="text-[11px] text-[#f8c2c7] bg-[#dc3545]/15 border border-[#dc3545]/45 rounded px-2.5 py-1.5">
                  {t('club.finAlert', { wage: fmtMoney(wageBill), rev: fmtMoney(avgRoundRevenue) })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Metas da Diretoria para a Temporada */}
        {boardObjectives.length > 0 && (
          <div className="bg-[#0d1510] border border-[#24362b] rounded p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-display font-extrabold uppercase tracking-wider text-[#f5c542]">
                {t('club.boardGoalsTitle', { season })}
              </div>
              <span className="text-[10px] font-scoreboard text-[#7f9688]">
                {t('club.boardGoalsHint')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {boardObjectives.map((obj) => (
                <div
                  key={obj.id}
                  className="bg-[#121c16] border border-[#223328] rounded px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-[#d7e2db]">{obj.label}</span>
                  <span className="font-scoreboard font-bold text-[#6fd193] shrink-0">
                    +{fmtMoney(obj.reward)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Patrocínio Master */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#f5c542]">
              {t('club.sponsorTitle')}{' '}
              {club.sponsor ? t('club.sponsorCurrent', { brand: club.sponsor.brandName }) : t('club.sponsorPick')}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {sponsorOffers.map((sp) => {
              const active = club.sponsor?.id === sp.id;
              return (
                <button
                  key={sp.id}
                  onClick={() => onSelectSponsor(sp.id)}
                  className={`text-left p-3 rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1a2b21] border-[#f5c542]'
                      : 'bg-[#0d1510] border-[#24362b] hover:border-[#3c5947]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white text-sm">{sp.brandName}</span>
                    {active && (
                      <span className="text-[9px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs bg-[#f5c542] text-[#0b120e]">
                        {t('club.active')}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-scoreboard text-[#6fd193] mt-1">
                    {t('club.fixedPerRound', { amount: fmtMoney(sp.fixedPerRound) })}
                    {sp.winBonus > 0 && t('club.winBonus', { amount: fmtMoney(sp.winBonus) })}
                    {sp.u21GoalBonus > 0 && t('club.u21Bonus', { amount: fmtMoney(sp.u21GoalBonus) })}
                  </div>
                  <p className="text-[11px] text-[#8ea396] mt-1">{sp.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      )}

      {/* 4 Pilares de Estrutura e Comissão Técnica */}
      {section === 'structure' && (
      <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b border-[#1d2b22]">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#f5c542]" />
            <h3 className="font-display text-lg font-extrabold uppercase tracking-wider text-white">
              {t('club.structureTitle')}
            </h3>
          </div>
          <span className="text-xs font-scoreboard text-[#8ea396] flex items-center gap-3">
            <span>
              {t('club.boardConf')}{' '}
              <strong
                className={
                  boardConfidence >= 70
                    ? 'text-[#6fd193]'
                    : boardConfidence >= 45
                    ? 'text-[#f5c542]'
                    : 'text-[#f07b86]'
                }
              >
                {boardConfidence}%
              </strong>
            </span>
            <span>
              {t('club.cash')} <strong className="text-[#6fd193]">{fmtMoney(club.budget)}</strong>
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(Object.keys(FACILITY_META) as FacilityKey[]).map((key) => {
            const meta = FACILITY_META[key];
            const level = facilities[key] ?? 1;
            const cost = getFacilityUpgradeCost(level);
            const canAfford = cost !== null && club.budget >= cost;

            return (
              <div
                key={key}
                className="bg-[#0d1510] border border-[#24362b] rounded p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-scoreboard uppercase text-[#7f9688]">
                        {meta.role}
                      </div>
                      <div className="font-bold text-white text-sm">
                        {meta.name}
                        {key === 'stadium' && (
                          <span className="ml-1.5 text-[11px] font-scoreboard text-[#6fd193]">
                            {t('club.seats', { seats: (STADIUM_CAPACITY[level] ?? 15_000).toLocaleString('pt-BR') })}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-scoreboard text-xs font-bold px-2 py-0.5 rounded-xs bg-[#18261e] border border-[#2d4235] text-[#f5c542]">
                      NV {level}/5
                    </span>
                  </div>

                  {/* Barra de nível */}
                  <div className="grid grid-cols-5 gap-1 my-2.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className={`h-1.5 rounded-xs ${
                          n <= level ? 'bg-[#f5c542]' : 'bg-[#1e2d24]'
                        }`}
                      />
                    ))}
                  </div>

                  <p className="text-xs text-[#9ab0a2]">{meta.effectPerLevel}</p>
                  <div className="mt-2 space-y-1 text-[11px] font-scoreboard bg-[#0a110d] border border-[#1d2b22] rounded px-2.5 py-1.5">
                    <div className="text-[#6fd193]">
                      <span className="text-[#7f9688] uppercase mr-1">{t('club.current')}</span>
                      {getFacilityLevelSummary(key, level)}
                    </div>
                    {level < 5 && (
                      <div className="text-[#f5c542]">
                        <span className="text-[#7f9688] uppercase mr-1">Nv {level + 1}:</span>
                        {getFacilityLevelSummary(key, level + 1)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  {cost === null ? (
                    <span className="text-[11px] font-scoreboard font-bold text-[#6fd193]">
                      {t('club.maxLevel')}
                    </span>
                  ) : (
                    <button
                      onClick={() => onUpgradeFacility(key)}
                      disabled={!canAfford}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#f5c542] hover:bg-[#ffd257] disabled:opacity-35 text-[#0b120e] font-scoreboard text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      {t('club.upgrade', { cost: fmtMoney(cost) })}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Contratos no Último Ano — Renovação Preventiva */}
      {section === 'academy' && expiringPlayers.length > 0 && (
        <div className="bg-[#121c16] border border-[#f5c542]/35 rounded-md p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-[#f5c542]">
              {t('club.expiringTitle', { count: expiringPlayers.length })}
            </h3>
            <span className="text-[11px] text-[#8ea396]">
              {t('club.expiringHint')}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {expiringPlayers.map((p) => (
              <div
                key={p.id}
                className="bg-[#0d1510] border border-[#24362b] rounded px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <button
                    onClick={() => onInspectPlayer(p)}
                    className="font-semibold text-white hover:text-[#f5c542] underline decoration-[#3b5244] truncate block"
                  >
                    {p.name}
                  </button>
                  <div className="text-[10px] font-scoreboard text-[#8ea396]">
                    {p.position} · FOR {p.rating} · {p.age}a · {fmtMoney(p.wage)}/r
                  </div>
                </div>
                <button
                  onClick={() => onRenewContract(p.id)}
                  className="px-2.5 py-1.5 rounded bg-[#2e9e5b]/25 hover:bg-[#2e9e5b]/40 border border-[#2e9e5b] text-[10px] font-bold text-[#c9f0d8] shrink-0 cursor-pointer"
                >
                  {t('club.renewBtn')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Categorias de Base (Sub-19) */}
      {section === 'academy' && (
      <div className="bg-[#121c16] border border-[#24362b] rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-[#24362b] bg-[#0e1712] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-[#6fd193]" />
            <h3 className="font-display text-base font-extrabold uppercase tracking-wider text-white">
              {t('club.academyTitle', { count: academy.length })}
            </h3>
          </div>
          <span className="text-[11px] text-[#7f9688]">
            {t('club.academyHint', { lv: facilities.scouting })}
          </span>
        </div>

        <PlayerDataTable
          rows={academy}
          rowKey={(p) => p.id}
          emptyMessage={t('club.academyEmpty')}
          columns={[
            {
              key: 'pos',
              header: t('squad.colPos'),
              sortValue: (p) => p.position,
              render: (p) => <PosBadge position={p.position} />,
            },
            {
              key: 'name',
              header: t('club.colProspect'),
              sortValue: (p) => p.name,
              render: (p) => (
                <PlayerNameButton player={p} onInspect={() => onInspectPlayer(p)} />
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
              sortValue: (p) => (p.growthIv ?? 0) * 2 + p.potential,
              render: (p) => (
                <PotentialIvCell player={p} scoutingLevel={facilities.scouting} isOwnClub />
              ),
            },
            {
              key: 'trait',
              header: t('squad.colTrait'),
              render: (p) => <span className="text-xs text-[#cdd8d1]">{TRAIT_META[p.trait].label}</span>,
            },
            {
              key: 'dm',
              header: 'DM',
              align: 'center',
              render: (p) => (
                <span
                  className={`text-[10px] font-scoreboard font-bold px-1.5 py-0.5 rounded-xs ${
                    p.injuryProne === 'FERRO'
                      ? 'bg-[#2e9e5b]/25 text-[#6fd193]'
                      : p.injuryProne === 'VIDRO'
                      ? 'bg-[#dc3545]/25 text-[#f07b86]'
                      : 'bg-[#1e2d24] text-[#8ea396]'
                  }`}
                >
                  {p.injuryProne ?? 'NORMAL'}
                </span>
              ),
            },
            {
              key: 'action',
              header: t('club.colAction'),
              align: 'right',
              render: (p) => (
                <button
                  onClick={() => onPromoteYouth(p.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2e9e5b]/25 hover:bg-[#2e9e5b]/40 border border-[#2e9e5b] text-[11px] font-bold text-[#c9f0d8] cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  {t('club.promote')}
                </button>
              ),
            },
          ]}
        />
      </div>
      )}

      {/* Departamento Médico & Aposentadorias */}
      {section === 'structure' && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
          <div className="flex items-center gap-2 font-display text-base font-extrabold uppercase tracking-wider text-[#f07b86] mb-2">
            <HeartPulse className="w-4 h-4" />
            {t('club.medicalTitle', { count: injuredPlayers.length })}
          </div>
          {injuredPlayers.length === 0 ? (
            <p className="text-xs text-[#7f9688]">{t('club.medicalEmpty')}</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {injuredPlayers.map((p) => (
                <li key={p.id} className="flex items-center justify-between bg-[#0d1510] px-2.5 py-1.5 rounded border border-[#24362b]">
                  <span className="text-white font-medium">
                    <strong className="font-scoreboard text-[#7f9688] mr-1.5">{p.position}</strong>
                    {p.name}
                  </span>
                  <span className="font-scoreboard font-bold text-[#f07b86]">
                    {t('club.roundsOut', { count: p.injuredRounds })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#121c16] border border-[#24362b] rounded-md p-4">
          <div className="font-display text-base font-extrabold uppercase tracking-wider text-[#f5c542] mb-2">
            {t('club.retiringTitle')}
          </div>
          {retiringPlayers.length === 0 ? (
            <p className="text-xs text-[#7f9688]">{t('club.retiringEmpty')}</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {retiringPlayers.map((p) => (
                <li key={p.id} className="flex items-center justify-between bg-[#0d1510] px-2.5 py-1.5 rounded border border-[#24362b]">
                  <span className="text-white font-medium">
                    <strong className="font-scoreboard text-[#7f9688] mr-1.5">{p.position}</strong>
                    {p.name}
                  </span>
                  <span className="font-scoreboard text-[#f5c542]">{t('sheet.yearsOld', { age: p.age })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
