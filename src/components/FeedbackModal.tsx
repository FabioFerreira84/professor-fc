import { useState } from 'react';
import { X, Star, Send, CheckCircle2 } from 'lucide-react';
import { submitPlayerFeedback, type FeedbackCategory } from '../engine/telemetry';

interface FeedbackModalProps {
  clubName?: string;
  season?: number;
  round?: number;
  onClose: () => void;
}

const CATEGORIES: Array<{ key: FeedbackCategory; label: string; placeholder: string }> = [
  {
    key: 'SUGESTAO',
    label: 'Sugestão',
    placeholder: 'Ex.: Seria legal poder negociar salário ou ver histórico de clássicos...',
  },
  {
    key: 'MOBILE',
    label: 'Mobile',
    placeholder: 'Ex.: No celular tal botão ficou apertado ou difícil de tocar...',
  },
  {
    key: 'BALANCEAMENTO',
    label: 'Balanceamento',
    placeholder: 'Ex.: Achei o mercado fácil/difícil demais ou a economia desajustada...',
  },
  {
    key: 'BUG',
    label: 'Bug',
    placeholder: 'Descreva o que aconteceu e em qual tela/rodada você estava...',
  },
  {
    key: 'ELOGIO',
    label: 'Elogio',
    placeholder: 'O que você mais curtiu no Professor FC?',
  },
];

export function FeedbackModal({ clubName, season, round, onClose }: FeedbackModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [category, setCategory] = useState<FeedbackCategory>('SUGESTAO');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    const res = await submitPlayerFeedback({
      rating,
      category,
      message,
      clubName,
      season,
      round,
    });
    setSending(false);
    if (res.ok) {
      setSent(true);
    } else {
      setError(res.error ?? 'Não foi possível enviar agora.');
    }
  };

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
          <div>
            <h3 className="font-display text-2xl font-black uppercase text-white leading-none">
              Enviar Feedback
            </h3>
            <p className="text-[11px] text-[#8ea396] mt-1">
              Ajude a melhorar o Professor FC em 10 segundos (100% anônimo).
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#8ea396] hover:text-white cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sent ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-[#6fd193] mx-auto" />
            <div className="font-display text-xl font-black uppercase text-white">
              Valeu demais, Professor!
            </div>
            <p className="text-xs text-[#9ab0a2]">
              Seu feedback chegou direto pra gente e vai guiar as próximas atualizações.
            </p>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded bg-[#f5c542] text-[#0b120e] font-display text-sm font-black uppercase tracking-wider cursor-pointer"
            >
              Voltar pro Jogo
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Nota 1-5 */}
            <div>
              <label className="text-[10px] font-scoreboard uppercase text-[#7f9688] block mb-1.5">
                Sua nota pro jogo
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className={`p-2 rounded border transition-colors cursor-pointer ${
                      n <= rating
                        ? 'bg-[#f5c542]/20 border-[#f5c542] text-[#f5c542]'
                        : 'bg-[#0d1510] border-[#24362b] text-[#4a6153]'
                    }`}
                    aria-label={`Nota ${n}`}
                  >
                    <Star className={`w-5 h-5 ${n <= rating ? 'fill-current' : ''}`} />
                  </button>
                ))}
                <span className="ml-2 font-scoreboard text-sm font-bold text-[#f5c542]">
                  {rating}/5
                </span>
              </div>
            </div>

            {/* Categoria */}
            <div>
              <label className="text-[10px] font-scoreboard uppercase text-[#7f9688] block mb-1.5">
                Assunto
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setCategory(c.key)}
                    className={`px-2.5 py-1.5 rounded text-xs font-bold border cursor-pointer transition-colors ${
                      category === c.key
                        ? 'bg-[#2e9e5b]/30 border-[#2e9e5b] text-white'
                        : 'bg-[#0d1510] border-[#24362b] text-[#8ea396] hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mensagem */}
            <div>
              <label className="text-[10px] font-scoreboard uppercase text-[#7f9688] block mb-1.5">
                O que achou, o que travou ou o que faltou?
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                maxLength={1000}
                placeholder={CATEGORIES.find((c) => c.key === category)?.placeholder ?? 'Conte como foi sua experiência...'}
                className="w-full bg-[#0b120e] border border-[#24362b] focus:border-[#f5c542] focus:outline-none rounded p-2.5 text-xs text-white resize-none"
              />
            </div>

            {error && (
              <p className="text-xs text-[#f07b86] bg-[#dc3545]/15 border border-[#dc3545]/40 rounded px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[10px] font-scoreboard text-[#6b8073] truncate">
                {clubName ? `${clubName} · T${season ?? 1} R${round ?? 1}` : 'Sem dados pessoais'}
              </span>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#f5c542] hover:bg-[#ffd257] disabled:opacity-50 text-[#0b120e] font-display text-sm font-black uppercase tracking-wider cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {sending ? 'Enviando...' : 'Enviar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
