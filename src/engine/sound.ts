// Adapter híbrido de áudio de estádio:
// Carrega arquivos reais `.ogg` de `./assets/audio/` com cache em AudioBuffer
// e faz fallback transparente para Web Audio API procedural se o asset falhar.

const SOUND_KEY = 'professor-fc-sound-enabled';
type ProfSfxId =
  | 'whistle_short'
  | 'whistle_final'
  | 'goal_cheer'
  | 'chime_ok'
  | 'chime_warn'
  | 'champion_fanfare';

let audioCtx: AudioContext | null = null;
const buffers = new Map<ProfSfxId, AudioBuffer>();
const loading = new Set<ProfSfxId>();
let preloaded = false;

export function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage restriction
  }
}

function getCtx(): AudioContext | null {
  if (!isSoundEnabled()) return null;
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  if (!preloaded) {
    preloaded = true;
    void preloadAll();
  }
  return audioCtx;
}

async function tryLoad(id: ProfSfxId): Promise<void> {
  if (buffers.has(id) || loading.has(id) || typeof fetch === 'undefined') return;
  loading.add(id);
  const ctx = audioCtx;
  if (!ctx) return;
  for (const ext of ['ogg', 'mp3']) {
    try {
      const res = await fetch(`./assets/audio/${id}.${ext}`);
      if (!res.ok) continue;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      buffers.set(id, decoded);
      return;
    } catch {
      // fallback procedural
    }
  }
}

function preloadAll(): Promise<void[]> {
  const ids: ProfSfxId[] = [
    'whistle_short',
    'whistle_final',
    'goal_cheer',
    'chime_ok',
    'chime_warn',
    'champion_fanfare',
  ];
  return Promise.all(ids.map((id) => tryLoad(id)));
}

function playBuffer(id: ProfSfxId, volume = 0.7): boolean {
  const ctx = getCtx();
  const buf = buffers.get(id);
  if (!ctx || !buf) return false;
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buf;
  gain.gain.value = volume;
  src.connect(gain);
  gain.connect(ctx.destination);
  src.start();
  return true;
}

/** Apito de árbitro com trinado clássico */
export function playWhistle(kind: 'short' | 'final' = 'short'): void {
  try {
    const id: ProfSfxId = kind === 'final' ? 'whistle_final' : 'whistle_short';
    if (playBuffer(id, 0.55)) return;
    const ctx = getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bursts = kind === 'final' ? [0, 0.22, 0.44] : [0];
    const durations = kind === 'final' ? [0.15, 0.15, 0.34] : [0.24];

    bursts.forEach((offset, idx) => {
      const start = now + offset;
      const dur = durations[idx];
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2820, start);
      osc.frequency.linearRampToValueAtTime(2940, start + dur * 0.5);
      osc.frequency.linearRampToValueAtTime(2760, start + dur);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(38, start);
      lfoGain.gain.setValueAtTime(85, start);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.setValueAtTime(0.11, start + dur - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + dur + 0.02);
      lfo.stop(start + dur + 0.02);
    });
  } catch {
    // ignore audio errors
  }
}

/** Comemoração curta de gol (torcida + fanfarra) */
export function playGoalCheer(): void {
  try {
    if (playBuffer('goal_cheer', 0.65)) return;
    const ctx = getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.07;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  } catch {
    // ignore audio errors
  }
}

/** Alerta seco para cartão ou contratação */
export function playChime(tone: 'ok' | 'warn' = 'ok'): void {
  try {
    const id: ProfSfxId = tone === 'ok' ? 'chime_ok' : 'chime_warn';
    if (playBuffer(id, 0.5)) return;
    const ctx = getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = tone === 'ok' ? [587.33, 880] : [330, 261.63];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.065;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.075, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  } catch {
    // ignore audio errors
  }
}

/** Fanfarra triunfal ao conquistar um título */
export function playChampionFanfare(): void {
  try {
    if (playBuffer('champion_fanfare', 0.7)) return;
    const ctx = getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { f: 523.25, t: 0, d: 0.16 },
      { f: 659.25, t: 0.14, d: 0.16 },
      { f: 783.99, t: 0.28, d: 0.18 },
      { f: 1046.5, t: 0.44, d: 0.45 },
      { f: 783.99, t: 0.44, d: 0.45 },
      { f: 659.25, t: 0.44, d: 0.45 },
    ];
    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + n.t;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.1, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.d + 0.02);
    });
  } catch {
    // ignore audio errors
  }
}
