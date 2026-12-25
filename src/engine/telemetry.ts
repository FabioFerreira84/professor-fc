// Telemetria leve e Feedback anônimo via Supabase REST (fire-and-forget, zero impacto no gameplay)

const SUPABASE_URL = 'https://erciivvuezroikacpjuy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vjWG3ff75cbWmgExiSCCqQ_-BPmJhzx';
const SESSION_KEY = 'professor-fc-anon-session-v1';
const GAME_ID = 'professor-fc';
const GAME_VERSION = '3.1';

export type FeedbackCategory = 'BUG' | 'MOBILE' | 'BALANCEAMENTO' | 'SUGESTAO' | 'ELOGIO';
export type DeviceType = 'mobile' | 'tablet' | 'desktop';

let errorTelemetryInstalled = false;
let firstActionSent = false;
const seenErrorMessages = new Set<string>();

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

export function detectDevice(): DeviceType {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth || 1280;
  const h = window.innerHeight || 720;
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';

  const screenMin =
    typeof window.screen !== 'undefined' && window.screen.width && window.screen.height
      ? Math.min(window.screen.width, window.screen.height)
      : Math.min(w, h);

  if (touchPoints > 0) {
    if (/iPad|Tablet/i.test(ua)) return 'tablet';
    if (/Mobi|Android|iPhone|iPod/i.test(ua) || w < 768 || screenMin < 600) return 'mobile';
    if (screenMin <= 1024) return 'tablet';
    return 'desktop';
  }

  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (w < 768) return 'mobile';
  return 'desktop';
}

export function detectPlatform(): string {
  if (typeof window === 'undefined') return 'server';
  const rawHost = window.location?.hostname || 'unknown';
  if (rawHost.includes('itch')) return 'itch.io';
  if (rawHost.includes('pages.dev')) return 'pages.dev';
  if (rawHost.includes('workers.dev')) return 'workers.dev';
  return rawHost.slice(0, 64);
}

export function getRuntimeContext() {
  if (typeof window === 'undefined') {
    return { device: 'desktop' as DeviceType, host: 'server', viewport_w: 1280 };
  }
  const w = window.innerWidth || 1280;
  return {
    device: detectDevice(),
    host: detectPlatform(),
    viewport_w: Math.max(100, Math.min(10000, w)),
  };
}

function isTelemetryDisabled(): boolean {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return true;
  const host = window.location?.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function trackUnifiedEvent(
  eventName: string,
  meta?: Record<string, unknown>
): void {
  try {
    if (isTelemetryDisabled()) return;

    const ctx = getRuntimeContext();
    const body = {
      game_id: GAME_ID,
      version: GAME_VERSION,
      session_id: getAnonSessionId(),
      platform: ctx.host,
      device: ctx.device,
      event_name: eventName.slice(0, 48),
      meta: meta ?? {},
    };

    fetch(`${SUPABASE_URL}/rest/v1/game_events`, {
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
  } catch {
    // Fire-and-forget: nunca lança exceção
  }
}

export function trackFirstAction(meta?: Record<string, unknown>): void {
  if (firstActionSent) return;
  firstActionSent = true;
  trackUnifiedEvent('first_action', meta);
}

export function installErrorTelemetry(): void {
  if (typeof window === 'undefined' || errorTelemetryInstalled) return;
  errorTelemetryInstalled = true;

  const emitError = (type: 'error' | 'unhandledrejection', message: string, extra?: Record<string, unknown>) => {
    const cleanMsg = (message || 'unknown_error').slice(0, 300);
    if (seenErrorMessages.has(cleanMsg) || seenErrorMessages.size >= 25) return;
    seenErrorMessages.add(cleanMsg);
    trackUnifiedEvent('client_error', { type, message: cleanMsg, ...extra });
  };

  window.addEventListener('error', (event) => {
    const message = event.message || (event.error instanceof Error ? event.error.message : 'unknown_error');
    emitError('error', message, {
      source: event.filename?.slice(0, 160),
      line: event.lineno,
      col: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason ?? 'unhandled_rejection');
    emitError('unhandledrejection', message);
  });
}

export function __resetTelemetryStateForTests(): void {
  errorTelemetryInstalled = false;
  firstActionSent = false;
  seenErrorMessages.clear();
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
  if (isTelemetryDisabled()) return;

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
