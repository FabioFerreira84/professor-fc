import { describe, expect, it } from 'vitest';
import { DICTIONARIES, translate, type Locale, type TranslationKey } from './index';

describe('i18n dictionary integrity', () => {
  it('mantém paridade exata de chaves e placeholders entre pt-BR, en e es', () => {
    const baseKeys = Object.keys(DICTIONARIES['pt-BR']) as TranslationKey[];
    const locales: Locale[] = ['en', 'es'];

    const extractPlaceholders = (text: string) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

    for (const loc of locales) {
      const dict = DICTIONARIES[loc];
      expect(Object.keys(dict).sort()).toEqual([...baseKeys].sort());

      for (const key of baseKeys) {
        expect(dict[key].trim().length).toBeGreaterThan(0);
        expect(extractPlaceholders(dict[key])).toEqual(
          extractPlaceholders(DICTIONARIES['pt-BR'][key])
        );
      }
    }
  });

  it('interpola parâmetros corretamente em todos os idiomas', () => {
    expect(translate('pt-BR', 'hdr.playRound', { round: 7 })).toBe('Jogar Rodada 7');
    expect(translate('en', 'hdr.playRound', { round: 7 })).toBe('Play Round 7');
    expect(translate('es', 'hdr.playRound', { round: 7 })).toBe('Jugar Fecha 7');
  });
});
