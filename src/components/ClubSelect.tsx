import { useState } from 'react';
import { Database } from 'lucide-react';
import { AVAILABLE_DATA_PACKS } from '../data/dataPacks';
import { deleteCustomDataPack, loadCustomDataPacks, saveCustomDataPack } from '../data/dataPackCodec';
import type { DataPack, Division } from '../engine/types';
import { ClubCrest } from './ClubCrest';
import { BrandLogo } from './BrandLogo';
import { DataPackModal } from './DataPackModal';
import { ScenarioPanel } from './ScenarioPanel';
import type { ScenarioId } from '../engine/scenarios';
import { LOCALE_OPTIONS, useI18n, type TranslationKey } from '../i18n';

interface ClubSelectProps {
  onSelectClub: (clubId: string, pack: DataPack) => void;
  onStartScenario?: (scenarioId: ScenarioId, pack: DataPack) => void;
  onStartDailyChallenge?: (dateStr: string, pack: DataPack) => void;
  onRedeemPromoCode?: (code: string, pack: DataPack) => string | null;
}

const TIER_META: Record<1 | 2 | 3 | 4, { key: TranslationKey; color: string }> = {
  1: { key: 'select.tier1', color: 'text-[#f5c542]' },
  2: { key: 'select.tier2', color: 'text-[#6fd193]' },
  3: { key: 'select.tier3', color: 'text-[#9cb3a4]' },
  4: { key: 'select.tier4', color: 'text-[#e07a5f]' },
};

export function ClubSelect({
  onSelectClub,
  onStartScenario,
  onStartDailyChallenge,
  onRedeemPromoCode,
}: ClubSelectProps) {
  const { locale, setLocale, t } = useI18n();
  const [customPacks, setCustomPacks] = useState<DataPack[]>(() => loadCustomDataPacks());
  const [packModalOpen, setPackModalOpen] = useState(false);
  const allPacks = [...AVAILABLE_DATA_PACKS, ...customPacks];
  const [selectedPackId, setSelectedPackId] = useState<string>(AVAILABLE_DATA_PACKS[0].id);
  const [selectedDiv, setSelectedDiv] = useState<Division>(1);
  const activePack = allPacks.find((p) => p.id === selectedPackId) ?? AVAILABLE_DATA_PACKS[0];
  const clubs = activePack.clubs.filter((c) => c.division === selectedDiv);

  return (
    <div className="min-h-screen px-4 py-10">
      <div className="max-w-5xl mx-auto">
        <div className="relative overflow-hidden border-b-2 border-[#26382d] pb-6 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          {/* Risco sutil de meio-campo de prancheta */}
          <svg
            viewBox="0 0 300 120"
            className="pointer-events-none absolute right-0 top-0 h-full w-64 opacity-[0.06]"
            aria-hidden="true"
          >
            <line x1="150" y1="0" x2="150" y2="120" stroke="#f3efe6" strokeWidth="2" />
            <circle cx="150" cy="60" r="36" fill="none" stroke="#f3efe6" strokeWidth="2" />
            <circle cx="150" cy="60" r="3" fill="#f3efe6" />
          </svg>

          <BrandLogo />
          <div className="sm:text-right max-w-md relative z-10">
            <div className="flex sm:justify-end gap-1 mb-2">
              {LOCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLocale(opt.code)}
                  title={opt.label}
                  className={`px-2 py-0.5 rounded text-[10px] font-scoreboard font-bold uppercase border cursor-pointer transition-colors ${
                    locale === opt.code
                      ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                      : 'bg-[#101914] border-[#24362b] text-[#8ea396] hover:text-white'
                  }`}
                >
                  {opt.short}
                </button>
              ))}
            </div>
            <p className="text-sm text-[#cdd8d1]">{t('select.tagline')}</p>
            <p className="text-[11px] font-scoreboard text-[#7f9688] mt-1">{t('select.sub')}</p>
          </div>
        </div>

        {/* Seletor de Liga (Data Packs) */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {allPacks.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => setSelectedPackId(pack.id)}
              className={`px-3 py-1.5 rounded text-xs font-scoreboard font-bold uppercase border cursor-pointer transition-colors ${
                selectedPackId === pack.id
                  ? 'bg-[#2e9e5b]/25 border-[#6fd193] text-white'
                  : 'bg-[#101914] border-[#24362b] text-[#8ea396] hover:text-white'
              }`}
            >
              {pack.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPackModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-scoreboard font-bold uppercase border border-[#f5c542]/50 bg-[#f5c542]/10 hover:bg-[#f5c542]/20 text-[#f5c542] cursor-pointer transition-colors"
          >
            <Database className="w-3.5 h-3.5" />
            {locale === 'pt-BR' ? 'Importar / Exportar DB' : 'Import / Export DB'}
          </button>
        </div>

        {/* Modos Rápidos: Crise Histórica & Desafio Diário */}
        {onStartScenario && onStartDailyChallenge && (
          <ScenarioPanel
            onStartScenario={(scenarioId) => onStartScenario(scenarioId, activePack)}
            onStartDailyChallenge={(dateStr) => onStartDailyChallenge(dateStr, activePack)}
            onRedeemPromoCode={
              onRedeemPromoCode ? (code) => onRedeemPromoCode(code, activePack) : undefined
            }
          />
        )}

        {/* Seletor Série A / Série B */}
        <div className="flex items-center gap-2 mb-5">
          <button
            onClick={() => setSelectedDiv(1)}
            className={`px-4 py-2 rounded font-display text-base font-extrabold uppercase tracking-wider border cursor-pointer transition-colors ${
              selectedDiv === 1
                ? 'bg-[#f5c542] border-[#f5c542] text-[#0b120e]'
                : 'bg-[#121c16] border-[#24362b] text-[#9ab0a2] hover:text-white'
            }`}
          >
            {t('select.divA')}
          </button>
          <button
            onClick={() => setSelectedDiv(2)}
            className={`px-4 py-2 rounded font-display text-base font-extrabold uppercase tracking-wider border cursor-pointer transition-colors ${
              selectedDiv === 2
                ? 'bg-[#2e9e5b] border-[#2e9e5b] text-[#0b120e]'
                : 'bg-[#121c16] border-[#24362b] text-[#9ab0a2] hover:text-white'
            }`}
          >
            {t('select.divB')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {clubs.map((club) => {
            const tier = TIER_META[club.tier];
            return (
              <button
                key={club.id}
                onClick={() => onSelectClub(club.id, activePack)}
                className="group text-left bg-[#121c16] hover:bg-[#18261e] border border-[#24362b] hover:border-[#f5c542] rounded-md p-3.5 transition-colors cursor-pointer flex items-center gap-3.5"
              >
                <ClubCrest
                  shortName={club.shortName}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  accentColor={club.accentColor}
                  crestPattern={club.crestPattern}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className={`text-[10px] font-scoreboard uppercase tracking-wider ${tier.color}`}>
                    {selectedDiv === 2 ? t('select.divBTag') : t(tier.key)}
                  </div>
                  <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white group-hover:text-[#f5c542] truncate leading-tight mt-0.5">
                    {club.name}
                  </h2>
                  <div className="text-[11px] font-scoreboard text-[#81988a] mt-1">
                    {t('select.fanbasePot', { fanbase: club.fanbase, tier: club.tier })}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
      {packModalOpen && (
        <DataPackModal
          builtInPacks={AVAILABLE_DATA_PACKS}
          customPacks={customPacks}
          onClose={() => setPackModalOpen(false)}
          onImport={(pack) => {
            const next = saveCustomDataPack(pack);
            setCustomPacks(next);
            setSelectedPackId(pack.id);
          }}
          onDelete={(packId) => {
            const next = deleteCustomDataPack(packId);
            setCustomPacks(next);
            if (selectedPackId === packId) setSelectedPackId(AVAILABLE_DATA_PACKS[0].id);
          }}
        />
      )}
    </div>
  );
}
