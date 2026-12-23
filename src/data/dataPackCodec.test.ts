import { describe, expect, it } from 'vitest';
import { ENGLAND_DATA_PACK } from './dataPacks';
import { exportDataPackJson, parseDataPackJson, validateDataPack } from './dataPackCodec';

describe('DataPack Codec (Import / Export / Validation)', () => {
  it('round-trips a built-in pack cleanly through JSON export and parse', () => {
    const json = exportDataPackJson(ENGLAND_DATA_PACK);
    const res = parseDataPackJson(json);
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.pack?.id).toBe(ENGLAND_DATA_PACK.id);
    expect(res.pack?.clubs).toHaveLength(32);
  });

  it('rejects malformed JSON safely', () => {
    const res = parseDataPackJson('{ invalid json');
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toMatch(/Invalid JSON/i);
  });

  it('rejects packs with wrong division counts', () => {
    const bad = {
      ...ENGLAND_DATA_PACK,
      clubs: ENGLAND_DATA_PACK.clubs.slice(0, 10),
    };
    const res = validateDataPack(bad);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('16 clubs'))).toBe(true);
  });

  it('rejects duplicate club ids and invalid hex colors', () => {
    const clubs = ENGLAND_DATA_PACK.clubs.map((c) => ({ ...c }));
    clubs[1].id = clubs[0].id;
    clubs[2].primaryColor = 'not-a-color';
    const res = validateDataPack({ ...ENGLAND_DATA_PACK, clubs });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('duplicate id'))).toBe(true);
    expect(res.errors.some((e) => e.includes('primaryColor'))).toBe(true);
  });
});
