import { Download, Upload, X } from 'lucide-react';

interface SaveModalProps {
  saveImportError: string | null;
  onExportSave: () => void;
  onImportSave: (file: File) => void;
  onResetGame: () => void;
  onClose: () => void;
}

export function SaveModal({
  saveImportError,
  onExportSave,
  onImportSave,
  onResetGame,
  onClose,
}: SaveModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#111b15] border-2 border-[#2d4235] rounded-md p-4 sm:p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-2xl font-black uppercase text-white">
            Save & Carreira
          </h3>
          <button
            onClick={onClose}
            className="p-1 text-[#8ea396] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={onExportSave}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#1a2b21] hover:bg-[#233a2c] border border-[#2e4d3a] text-xs font-bold text-[#6fd193] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar (.json)
          </button>

          <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#1a2b21] hover:bg-[#233a2c] border border-[#2e4d3a] text-xs font-bold text-[#f5c542] cursor-pointer">
            <Upload className="w-4 h-4" />
            Importar (.json)
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportSave(file);
              }}
            />
          </label>
        </div>

        {saveImportError && (
          <p className="text-xs text-[#f07b86] bg-[#dc3545]/15 border border-[#dc3545]/40 rounded px-3 py-2">
            {saveImportError}
          </p>
        )}

        <div className="pt-3 border-t border-[#24362b] space-y-2">
          <p className="text-xs text-[#9ab0a2]">
            Quer começar do zero com outro clube? Isso apaga o progresso atual salvo no navegador.
          </p>
          <button
            onClick={onResetGame}
            className="w-full py-2.5 rounded bg-[#dc3545]/20 hover:bg-[#dc3545]/35 border border-[#dc3545] text-xs font-bold text-[#f8c2c7] uppercase tracking-wider cursor-pointer"
          >
            Confirmar: Apagar Save e Trocar Clube
          </button>
        </div>
      </div>
    </div>
  );
}
