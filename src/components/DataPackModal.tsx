import { useState } from 'react';
import { Download, Trash2, Upload, X } from 'lucide-react';
import type { DataPack } from '../engine/types';
import { exportDataPackJson, parseDataPackJson } from '../data/dataPackCodec';
import { useI18n } from '../i18n';

interface DataPackModalProps {
  builtInPacks: DataPack[];
  customPacks: DataPack[];
  onClose: () => void;
  onImport: (pack: DataPack) => void;
  onDelete: (packId: string) => void;
}

export function DataPackModal({
  builtInPacks,
  customPacks,
  onClose,
  onImport,
  onDelete,
}: DataPackModalProps) {
  const { locale } = useI18n();
  const isPt = locale === 'pt-BR';
  const [jsonText, setJsonText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');

  const handleDownload = (pack: DataPack) => {
    const blob = new Blob([exportDataPackJson(pack)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pack.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleValidateAndImport = (rawText: string) => {
    setErrors([]);
    setNotice('');
    const res = parseDataPackJson(rawText);
    if (!res.ok || !res.pack) {
      setErrors(res.errors);
      return;
    }
    onImport(res.pack);
    setJsonText('');
    setNotice(
      isPt
        ? `Liga "${res.pack.name}" importada com sucesso!`
        : `League "${res.pack.name}" imported successfully!`
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setJsonText(content);
      handleValidateAndImport(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#101914] border border-[#2c4235] rounded-lg shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#24362b]">
          <div>
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#f5c542]">
              {isPt ? 'Database Customizável (JSON)' : 'Custom Database (JSON)'}
            </h2>
            <p className="text-[11px] font-scoreboard text-[#8ea396]">
              {isPt
                ? 'Exporte uma liga existente como modelo, edite os clubes e importe de volta (16 na Div. 1 + 16 na Div. 2).'
                : 'Export a built-in league as template, edit clubs, and import back (16 Div 1 + 16 Div 2).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#8ea396] hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Exportar Ligas */}
          <div>
            <div className="text-[11px] font-scoreboard uppercase tracking-wider text-[#6fd193] mb-2">
              {isPt ? 'Exportar Ligas (Modelo JSON)' : 'Export Leagues (JSON Template)'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[...builtInPacks, ...customPacks].map((pack) => {
                const isCustom = customPacks.some((c) => c.id === pack.id);
                return (
                  <div
                    key={pack.id}
                    className="flex items-center justify-between gap-2 bg-[#142019] border border-[#24362b] rounded px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{pack.name}</div>
                      <div className="text-[10px] font-scoreboard text-[#7f9688]">
                        {pack.id} · v{pack.version}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownload(pack)}
                        className="p-1.5 rounded bg-[#1b2d22] hover:bg-[#253f30] text-[#f5c542] cursor-pointer"
                        title={isPt ? 'Baixar JSON' : 'Download JSON'}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => onDelete(pack.id)}
                          className="p-1.5 rounded bg-[#2d1818] hover:bg-[#3f2020] text-[#f87171] cursor-pointer"
                          title={isPt ? 'Remover liga customizada' : 'Delete custom league'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Importar JSON */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-scoreboard uppercase tracking-wider text-[#f5c542]">
                {isPt ? 'Importar Liga Customizada' : 'Import Custom League'}
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#1b2d22] hover:bg-[#253f30] border border-[#345441] text-[11px] font-scoreboard font-bold text-white cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {isPt ? 'Carregar .JSON' : 'Upload .JSON'}
                <input type="file" accept="application/json,.json" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={6}
              placeholder={isPt ? 'Ou cole o JSON da sua liga aqui...' : 'Or paste your league JSON here...'}
              className="w-full rounded bg-[#0c140f] border border-[#24362b] px-3 py-2 text-xs font-mono text-[#e2ebe5] focus:outline-none focus:border-[#f5c542]"
            />
            {errors.length > 0 && (
              <div className="rounded border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-200 space-y-0.5">
                {errors.map((err, i) => (
                  <div key={i}>• {err}</div>
                ))}
              </div>
            )}
            {notice && (
              <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-200">
                {notice}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded border border-[#2c4235] text-xs font-scoreboard text-[#a3b8ab] hover:text-white cursor-pointer"
              >
                {isPt ? 'Fechar' : 'Close'}
              </button>
              <button
                type="button"
                onClick={() => handleValidateAndImport(jsonText)}
                disabled={!jsonText.trim()}
                className="px-4 py-1.5 rounded bg-[#f5c542] hover:bg-[#ffcf56] disabled:opacity-40 text-[#0b120e] text-xs font-scoreboard font-bold uppercase cursor-pointer"
              >
                {isPt ? 'Validar e Importar' : 'Validate & Import'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
