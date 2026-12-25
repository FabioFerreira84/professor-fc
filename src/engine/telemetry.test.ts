import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetTelemetryStateForTests,
  detectDevice,
  detectPlatform,
  installErrorTelemetry,
  trackEvent,
  trackFirstAction,
  trackUnifiedEvent,
} from './telemetry';

type MockWindow = {
  innerWidth: number;
  innerHeight: number;
  screen: { width: number; height: number };
  location: { hostname: string };
  addEventListener: ReturnType<typeof vi.fn>;
};

function setupMockEnv(overrides?: {
  innerWidth?: number;
  innerHeight?: number;
  screenWidth?: number;
  screenHeight?: number;
  hostname?: string;
  maxTouchPoints?: number;
  userAgent?: string;
}) {
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  const addEventListener = vi.fn((type: string, cb: (e: unknown) => void) => {
    const list = listeners.get(type) ?? [];
    list.push(cb);
    listeners.set(type, list);
  });

  const mockWindow: MockWindow = {
    innerWidth: overrides?.innerWidth ?? 1280,
    innerHeight: overrides?.innerHeight ?? 720,
    screen: {
      width: overrides?.screenWidth ?? 1440,
      height: overrides?.screenHeight ?? 900,
    },
    location: { hostname: overrides?.hostname ?? 'html-classic.itch.zone' },
    addEventListener,
  };

  const mockNavigator = {
    maxTouchPoints: overrides?.maxTouchPoints ?? 0,
    userAgent: overrides?.userAgent ?? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  };

  const fetchMock = vi.fn().mockResolvedValue({ ok: true });
  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storage.set(k, v);
    },
  };

  vi.stubGlobal('window', mockWindow);
  vi.stubGlobal('navigator', mockNavigator);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', mockLocalStorage);

  return {
    fetchMock,
    addEventListener,
    dispatch(type: string, event: unknown) {
      for (const cb of listeners.get(type) ?? []) cb(event);
    },
  };
}

describe('telemetry', () => {
  beforeEach(() => {
    __resetTelemetryStateForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('detects device accurately including touch devices inside fixed-size itch.io iframes', () => {
    setupMockEnv({ innerWidth: 1280, innerHeight: 720, maxTouchPoints: 0 });
    expect(detectDevice()).toBe('desktop');

    setupMockEnv({ innerWidth: 390, innerHeight: 844, maxTouchPoints: 0 });
    expect(detectDevice()).toBe('mobile');

    // Phone inside a fixed 960x600 itch.io iframe
    setupMockEnv({
      innerWidth: 960,
      innerHeight: 600,
      screenWidth: 390,
      screenHeight: 844,
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
    });
    expect(detectDevice()).toBe('mobile');

    // Tablet inside a desktop-width iframe
    setupMockEnv({
      innerWidth: 1280,
      innerHeight: 720,
      screenWidth: 768,
      screenHeight: 1024,
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)',
    });
    expect(detectDevice()).toBe('tablet');

    // Touch screen with small screenMin and generic UA
    setupMockEnv({
      innerWidth: 1024,
      innerHeight: 600,
      screenWidth: 800,
      screenHeight: 1280,
      maxTouchPoints: 5,
      userAgent: 'Mozilla/5.0 (Linux)',
    });
    expect(detectDevice()).toBe('tablet');
  });

  it('detects platform from hostname', () => {
    setupMockEnv({ hostname: 'v123.html-classic.itch.zone' });
    expect(detectPlatform()).toBe('itch.io');

    setupMockEnv({ hostname: 'professor-fc.pages.dev' });
    expect(detectPlatform()).toBe('pages.dev');

    setupMockEnv({ hostname: 'professor-fc.example.workers.dev' });
    expect(detectPlatform()).toBe('workers.dev');

    setupMockEnv({ hostname: 'custom.game.example.com' });
    expect(detectPlatform()).toBe('custom.game.example.com');
  });

  it('posts expected payload shape to game_events and skips localhost', () => {
    const { fetchMock } = setupMockEnv({
      hostname: 'v123.html-classic.itch.zone',
      innerWidth: 1280,
      innerHeight: 720,
      maxTouchPoints: 0,
    });

    trackUnifiedEvent('scenario_start', { scenarioId: 'crise-sul' });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/rest\/v1\/game_events$/);
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);

    const payload = JSON.parse(String(init.body));
    expect(payload).toMatchObject({
      game_id: 'professor-fc',
      version: '3.1',
      platform: 'itch.io',
      device: 'desktop',
      event_name: 'scenario_start',
      meta: { scenarioId: 'crise-sul' },
    });
    expect(typeof payload.session_id).toBe('string');
    expect(payload.session_id.length).toBeGreaterThan(0);

    // Localhost must be skipped
    const localEnv = setupMockEnv({ hostname: 'localhost' });
    trackUnifiedEvent('session_start');
    expect(localEnv.fetchMock).not.toHaveBeenCalled();

    const loopbackEnv = setupMockEnv({ hostname: '127.0.0.1' });
    trackUnifiedEvent('session_start');
    expect(loopbackEnv.fetchMock).not.toHaveBeenCalled();
  });

  it('keeps legacy trackEvent posting to professor_fc_events', () => {
    const { fetchMock } = setupMockEnv({ hostname: 'professor-fc.pages.dev' });
    trackEvent('career_started', { clubId: 'flamengo', division: 1, season: 1, round: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/rest\/v1\/professor_fc_events$/);
    const payload = JSON.parse(String(init.body));
    expect(payload).toMatchObject({
      event_name: 'career_started',
      club_id: 'flamengo',
      division: 1,
      season: 1,
      round: 1,
      host: 'pages.dev',
      device: 'desktop',
    });
  });

  it('emits first_action only once per session', () => {
    const { fetchMock } = setupMockEnv({ hostname: 'professor-fc.pages.dev' });
    trackFirstAction({ action: 'start_career' });
    trackFirstAction({ action: 'continue_round' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(payload.event_name).toBe('first_action');
    expect(payload.meta).toEqual({ action: 'start_career' });
  });

  it('installs error telemetry once and deduplicates messages', () => {
    const env = setupMockEnv({ hostname: 'professor-fc.pages.dev' });
    installErrorTelemetry();
    installErrorTelemetry();
    expect(env.addEventListener).toHaveBeenCalledTimes(2);

    env.dispatch('error', { message: 'Boom', filename: 'app.js', lineno: 10, colno: 2 });
    env.dispatch('error', { message: 'Boom', filename: 'app.js', lineno: 10, colno: 2 });
    env.dispatch('unhandledrejection', { reason: new Error('Async fail') });
    env.dispatch('unhandledrejection', { reason: new Error('Async fail') });

    expect(env.fetchMock).toHaveBeenCalledTimes(2);
    const first = JSON.parse(String((env.fetchMock.mock.calls[0][1] as RequestInit).body));
    const second = JSON.parse(String((env.fetchMock.mock.calls[1][1] as RequestInit).body));
    expect(first.event_name).toBe('client_error');
    expect(first.meta.type).toBe('error');
    expect(first.meta.message).toBe('Boom');
    expect(second.event_name).toBe('client_error');
    expect(second.meta.type).toBe('unhandledrejection');
    expect(second.meta.message).toBe('Async fail');
  });
});
