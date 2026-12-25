import type { GameState } from './types';
import { migrateSave } from './saveMigration';

export const STORAGE_KEY = 'liga-raiz-save-v3';
export const FEEDBACK_NUDGE_KEY = 'professor-fc-fb-nudge-v1';

export function formatMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(2)}M`;
  }
  return `${sign}R$ ${Math.round(abs / 1_000)}k`;
}

export function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !Array.isArray(parsed.clubs) || !parsed.userClubId) return null;
    return migrateSave(parsed);
  } catch (err) {
    console.warn('[Liga Raiz] Falha ao carregar save salvo:', err);
    return null;
  }
}

export function saveGameToStorage(game: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
  } catch (err) {
    console.warn('[Liga Raiz] Falha ao salvar progresso no localStorage:', err);
  }
}

export function removeSavedGame(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isFeedbackNudgeDismissed(): boolean {
  try {
    return localStorage.getItem(FEEDBACK_NUDGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistFeedbackNudgeDismissed(): void {
  try {
    localStorage.setItem(FEEDBACK_NUDGE_KEY, '1');
  } catch {
    // ignore
  }
}

export function exportSaveFile(game: GameState, clubShortName: string): void {
  const blob = new Blob([JSON.stringify(game, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `professor-fc-${clubShortName.toLowerCase()}-t${game.season}-r${game.currentRound}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function readSaveFile(
  file: File,
  onSuccess: (state: GameState) => void,
  onError: (message: string) => void
): void {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result)) as GameState;
      if (!parsed || !Array.isArray(parsed.clubs) || !parsed.userClubId) {
        throw new Error('Arquivo de save inválido.');
      }
      onSuccess(migrateSave(parsed));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.');
    }
  };
  reader.readAsText(file);
}
