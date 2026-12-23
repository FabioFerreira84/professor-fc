import type { CrestPattern, DataPack, DataPackClubSpec } from '../engine/types';

export const CUSTOM_DATA_PACKS_KEY = 'professor-fc:custom-data-packs:v1';

const VALID_CREST_PATTERNS = new Set<CrestPattern>([
  'stripes-h',
  'stripes-v',
  'circle',
  'sash',
  'star',
  'halves',
  'tricolor',
  'diamond',
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface DataPackValidationResult {
  ok: boolean;
  pack?: DataPack;
  errors: string[];
}

export function validateDataPack(input: unknown): DataPackValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['JSON root must be an object representing a DataPack.'] };
  }

  const raw = input as Record<string, unknown>;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const version = typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.0.0';

  if (!id) errors.push('Missing required string field: id.');
  if (!name) errors.push('Missing required string field: name.');
  if (!Array.isArray(raw.clubs)) {
    errors.push('Missing required array field: clubs.');
    return { ok: false, errors };
  }

  const seenIds = new Set<string>();
  const clubs: DataPackClubSpec[] = [];
  let div1Count = 0;
  let div2Count = 0;

  raw.clubs.forEach((entry, idx) => {
    const prefix = `clubs[${idx}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${prefix}: must be an object.`);
      return;
    }
    const c = entry as Record<string, unknown>;
    const clubId = typeof c.id === 'string' ? c.id.trim() : '';
    const clubName = typeof c.name === 'string' ? c.name.trim() : '';
    const shortName = typeof c.shortName === 'string' ? c.shortName.trim().toUpperCase() : '';
    const division = c.division;
    const primaryColor = typeof c.primaryColor === 'string' ? c.primaryColor.trim() : '';
    const secondaryColor = typeof c.secondaryColor === 'string' ? c.secondaryColor.trim() : '';
    const accentColor =
      typeof c.accentColor === 'string' && c.accentColor.trim() ? c.accentColor.trim() : undefined;
    const crestPattern = c.crestPattern;
    const tier = c.tier;
    const fanbase = c.fanbase;

    if (!clubId) errors.push(`${prefix}.id: required.`);
    else if (seenIds.has(clubId)) errors.push(`${prefix}.id: duplicate id "${clubId}".`);
    else seenIds.add(clubId);

    if (!clubName) errors.push(`${prefix}.name: required.`);
    if (!shortName || shortName.length > 4) errors.push(`${prefix}.shortName: 1-4 chars required.`);
    if (division !== 1 && division !== 2) errors.push(`${prefix}.division: must be 1 or 2.`);
    else if (division === 1) div1Count++;
    else div2Count++;

    if (!HEX_COLOR_RE.test(primaryColor)) errors.push(`${prefix}.primaryColor: invalid #RRGGBB.`);
    if (!HEX_COLOR_RE.test(secondaryColor)) errors.push(`${prefix}.secondaryColor: invalid #RRGGBB.`);
    if (accentColor && !HEX_COLOR_RE.test(accentColor)) errors.push(`${prefix}.accentColor: invalid #RRGGBB.`);

    if (typeof crestPattern !== 'string' || !VALID_CREST_PATTERNS.has(crestPattern as CrestPattern)) {
      errors.push(`${prefix}.crestPattern: invalid pattern.`);
    }
    if (tier !== 1 && tier !== 2 && tier !== 3 && tier !== 4) {
      errors.push(`${prefix}.tier: must be 1, 2, 3, or 4.`);
    }
    if (typeof fanbase !== 'number' || !Number.isFinite(fanbase) || fanbase < 1 || fanbase > 100) {
      errors.push(`${prefix}.fanbase: must be a number between 1 and 100.`);
    }

    if (errors.length === 0) {
      clubs.push({
        id: clubId,
        name: clubName,
        shortName,
        division: division as 1 | 2,
        primaryColor,
        secondaryColor,
        ...(accentColor ? { accentColor } : {}),
        crestPattern: crestPattern as CrestPattern,
        tier: tier as 1 | 2 | 3 | 4,
        fanbase: Math.round(fanbase as number),
      });
    }
  });

  if (div1Count !== 16 || div2Count !== 16) {
    errors.push(`League must have 16 clubs in Division 1 and 16 in Division 2 (got ${div1Count} / ${div2Count}).`);
  }

  if (errors.length > 0) return { ok: false, errors: errors.slice(0, 12) };
  return { ok: true, pack: { id, name, version, clubs }, errors: [] };
}

export function parseDataPackJson(jsonText: string): DataPackValidationResult {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return validateDataPack(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON syntax.';
    return { ok: false, errors: [`Invalid JSON: ${msg}`] };
  }
}

export function exportDataPackJson(pack: DataPack): string {
  return JSON.stringify(pack, null, 2);
}

export function loadCustomDataPacks(): DataPack[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_DATA_PACKS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: DataPack[] = [];
    for (const item of parsed) {
      const res = validateDataPack(item);
      if (res.ok && res.pack) valid.push(res.pack);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveCustomDataPack(pack: DataPack): DataPack[] {
  const existing = loadCustomDataPacks().filter((p) => p.id !== pack.id);
  const next = [...existing, pack];
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(CUSTOM_DATA_PACKS_KEY, JSON.stringify(next));
  }
  return next;
}

export function deleteCustomDataPack(packId: string): DataPack[] {
  const next = loadCustomDataPacks().filter((p) => p.id !== packId);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(CUSTOM_DATA_PACKS_KEY, JSON.stringify(next));
  }
  return next;
}
