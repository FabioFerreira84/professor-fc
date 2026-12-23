// Telemetria leve e Feedback anônimo via Supabase REST (fire-and-forget, zero impacto no gameplay)

const SUPABASE_URL = 'https://erciivvuezroikacpjuy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vjWG3ff75cbWmgExiSCCqQ_-BPmJhzx';
const SESSION_KEY = 'professor-fc-anon-session-v1';

export type FeedbackCategory = 'BUG' | 'MOBILE' | 'BALANCEAMENTO' | 'SUGESTAO' | 'ELOGIO';

export function getAnonSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `pfc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return `pfc-ephemeral-${Date.now()}`;
  }
}

function getRuntimeContext() {
  if (typeof window === 'undefined') {
    return { device: 'desktop' as const, host: 'server', viewport_w: 1280 };
  }
  const w = window.innerWidth || 1280;
  const device: 'mobile' | 'desktop' = w < 768 ? 'mobile' : 'desktop';
  const rawHost = window.location?.hostname || 'unknown';
  const host = rawHost.includes('itch')
    ? 'itch.io'
    : rawHost.includes('pages.dev')
    ? 'pages.dev'
    : rawHost.slice(0, 64);
  return { device, host, viewport_w: Math.max(100, Math.min(10000, w)) };
}

export function trackEvent(
  eventName: string,
  payload?: {
    clubId?: string;
    division?: 1 | 2;
    season?: number;
    round?: number;
    meta?: Record<string, unknown>;
  }
): void {
  // Não dispara telemetria em ambiente de testes automatizados (Vitest/Node)
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1') {
    return;
  }

  const ctx = getRuntimeContext();
  const body = {
    session_id: getAnonSessionId(),
    event_name: eventName.slice(0, 48),
    club_id: payload?.clubId?.slice(0, 64) ?? null,
    division: payload?.division ?? null,
    season: payload?.season ?? null,
    round: payload?.round ?? null,
    device: ctx.device,
    host: ctx.host,
    viewport_w: ctx.viewport_w,
    meta: payload?.meta ?? {},
  };

  fetch(`${SUPABASE_URL}/rest/v1/professor_fc_events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {
    // Nunca quebra nem atrasa o jogo se estiver offline
  });
}

export async function submitPlayerFeedback(input: {
  rating: number;
  category: FeedbackCategory;
  message: string;
  clubName?: string;
  season?: number;
  round?: number;
}): Promise<{ ok: boolean; error?: string }> {
  const ctx = getRuntimeContext();
  const cleanMessage = input.message.trim().slice(0, 1000) || '(sem comentário adicional)';

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/professor_fc_feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        session_id: getAnonSessionId(),
        rating: Math.max(1, Math.min(5, Math.round(input.rating))),
        category: input.category,
        message: cleanMessage,
        club_name: input.clubName?.slice(0, 80) ?? null,
        season: input.season ?? null,
        round: input.round ?? null,
        device: ctx.device,
        host: ctx.host,
        viewport_w: ctx.viewport_w,
      }),
    });

    if (!res.ok) {
      return { ok: false, error: `Erro ao enviar (${res.status}). Tente novamente.` };
    }
    trackEvent('feedback_sent', {
      season: input.season,
      round: input.round,
      meta: { rating: input.rating, category: input.category },
    });
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sem conexão no momento. Tente novamente em instantes.' };
  }
}
