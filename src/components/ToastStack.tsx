import { X } from 'lucide-react';

export interface ToastMessage {
  tone: 'ok' | 'err';
  text: string;
}

interface ToastStackProps {
  dilemmaFeedback: string | null;
  clubFeedback: ToastMessage | null;
  marketFeedback: ToastMessage | null;
  onDismissDilemma: () => void;
  onDismissClub: () => void;
  onDismissMarket: () => void;
}

export function ToastStack({
  dilemmaFeedback,
  clubFeedback,
  marketFeedback,
  onDismissDilemma,
  onDismissClub,
  onDismissMarket,
}: ToastStackProps) {
  if (!dilemmaFeedback && !clubFeedback && !marketFeedback) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-3 sm:right-5 z-50 w-[calc(100vw-1.5rem)] max-w-sm space-y-2 pointer-events-none"
    >
      {dilemmaFeedback && (
        <div className="pointer-events-auto px-3.5 py-2.5 rounded-md border border-[#2e9e5b] bg-[#0e1e15]/95 backdrop-blur shadow-xl text-xs font-semibold text-[#c9f0d8] flex items-center justify-between gap-2">
          <span>{dilemmaFeedback}</span>
          <button
            type="button"
            onClick={onDismissDilemma}
            aria-label="Fechar aviso"
            className="text-[#8ea396] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {clubFeedback && (
        <div
          className={`pointer-events-auto px-3.5 py-2.5 rounded-md border backdrop-blur shadow-xl text-xs font-semibold flex items-center justify-between gap-2 ${
            clubFeedback.tone === 'ok'
              ? 'bg-[#0e1e15]/95 border-[#2e9e5b] text-[#c9f0d8]'
              : 'bg-[#241013]/95 border-[#dc3545] text-[#f8c2c7]'
          }`}
        >
          <span>{clubFeedback.text}</span>
          <button
            type="button"
            onClick={onDismissClub}
            aria-label="Fechar aviso"
            className="text-current/70 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {marketFeedback && (
        <div
          className={`pointer-events-auto px-3.5 py-2.5 rounded-md border backdrop-blur shadow-xl text-xs font-semibold flex items-center justify-between gap-2 ${
            marketFeedback.tone === 'ok'
              ? 'bg-[#0e1e15]/95 border-[#2e9e5b] text-[#c9f0d8]'
              : 'bg-[#241013]/95 border-[#dc3545] text-[#f8c2c7]'
          }`}
        >
          <span>{marketFeedback.text}</span>
          <button
            type="button"
            onClick={onDismissMarket}
            aria-label="Fechar aviso"
            className="text-current/70 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
