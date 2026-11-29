// Versioned key: a schema change is a new key, never an in-place migration of this one.
export const FX_CACHE_KEY = "kairos.fx.v1";
export const FX_CACHE_SCHEMA = 1;

export interface RateEntry {
  rate: number;
  source: "ecb";
}

export interface ProjectionEntry {
  effectiveDate: string;
  observedAt: number;
}

export interface ManualEntry {
  rate: number;
  enteredAt: number;
}

// Four maps keyed by `CURRENCY|date`. Only `aliases` and `rates` are write-once; the others are merged.
export interface FxCacheMaps {
  aliases: Record<string, string>;
  rates: Record<string, RateEntry>;
  projections: Record<string, ProjectionEntry>;
  manual: Record<string, ManualEntry>;
}

export interface CacheLoad {
  maps: FxCacheMaps;
  readOnly: boolean;
}

export interface PersistResult {
  maps: FxCacheMaps;
  persisted: boolean;
  readOnly: boolean;
}

export type CacheWrite = { ok: true; maps: FxCacheMaps } | { ok: false; detail: string };

export function fxKey(currency: string, date: string): string {
  return `${currency}|${date}`;
}

export function emptyMaps(): FxCacheMaps {
  return { aliases: {}, rates: {}, projections: {}, manual: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordOf<T>(value: unknown, accept: (entry: unknown) => entry is T): Record<string, T> {
  if (!isRecord(value)) return {};
  const out: Record<string, T> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (accept(entry)) out[key] = entry;
  }
  return out;
}

const isRateEntry = (entry: unknown): entry is RateEntry =>
  isRecord(entry) && typeof entry.rate === "number" && Number.isFinite(entry.rate) && entry.rate > 0 && entry.source === "ecb";
const isAlias = (entry: unknown): entry is string => typeof entry === "string";
const isProjection = (entry: unknown): entry is ProjectionEntry =>
  isRecord(entry) && typeof entry.effectiveDate === "string" && Number.isFinite(entry.observedAt);
const isManual = (entry: unknown): entry is ManualEntry =>
  isRecord(entry) && typeof entry.rate === "number" && Number.isFinite(entry.rate) && entry.rate > 0 && Number.isFinite(entry.enteredAt);

// A blob that is absent, unparsable or without a valid schema is EMPTY and is overwritten on the next write:
// it holds regenerable public ECB values only. A newer schema is read-only so that a newer build's data survives.
export function readBlob(raw: string | null): CacheLoad {
  const empty: CacheLoad = { maps: emptyMaps(), readOnly: false };
  if (raw === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!isRecord(parsed)) return empty;
  const schema = parsed.schema;
  if (typeof schema !== "number" || !Number.isInteger(schema) || schema < 1) return empty;
  if (schema > FX_CACHE_SCHEMA) return { maps: emptyMaps(), readOnly: true };
  // A missing map (rev-2-shaped or partial blob) reads as empty, never as an error.
  return {
    maps: {
      aliases: recordOf(parsed.aliases, isAlias),
      rates: recordOf(parsed.rates, isRateEntry),
      projections: recordOf(parsed.projections, isProjection),
      manual: recordOf(parsed.manual, isManual),
    },
    readOnly: false,
  };
}

function readRaw(storage: Storage | undefined): string | null {
  if (storage === undefined) return null;
  try {
    return storage.getItem(FX_CACHE_KEY);
  } catch {
    return null;
  }
}

export function loadCache(storage: Storage | undefined): CacheLoad {
  return readBlob(readRaw(storage));
}

// Projections: an alias for the pair makes the projection obsolete; a projection for another day is never
// kept (M1); between two observations the greater (observedAt, effectiveDate) wins, so a stale tab cannot
// overwrite a newer one.
function mergeProjections(
  fresh: Record<string, ProjectionEntry>,
  mirror: Record<string, ProjectionEntry>,
  aliases: Record<string, string>,
  todayIso: string,
): Record<string, ProjectionEntry> {
  const out: Record<string, ProjectionEntry> = {};
  for (const key of new Set([...Object.keys(fresh), ...Object.keys(mirror)])) {
    const candidates = [fresh[key], mirror[key]].filter((p): p is ProjectionEntry => p !== undefined);
    const best = candidates.reduce<ProjectionEntry | undefined>((kept, next) => {
      if (kept === undefined) return next;
      if (next.observedAt !== kept.observedAt) return next.observedAt > kept.observedAt ? next : kept;
      return next.effectiveDate > kept.effectiveDate ? next : kept;
    }, undefined);
    const requestedDate = key.split("|")[1];
    if (best === undefined || aliases[key] !== undefined || requestedDate !== todayIso) continue;
    out[key] = best;
  }
  return out;
}

// Read-modify-write merge: the fresh blob is the authority for stored values (write-once keys keep their
// stored value on collision); entries that exist only in the in-memory mirror are added.
export function mergeMaps(fresh: FxCacheMaps, mirror: FxCacheMaps, todayIso: string): FxCacheMaps {
  const aliases = { ...mirror.aliases, ...fresh.aliases };
  const rates = { ...mirror.rates, ...fresh.rates };
  const manual: Record<string, ManualEntry> = { ...mirror.manual };
  for (const [key, entry] of Object.entries(fresh.manual)) {
    if (manual[key] === undefined || entry.enteredAt >= manual[key].enteredAt) manual[key] = entry;
  }
  return {
    aliases,
    rates,
    projections: mergeProjections(fresh.projections, mirror.projections, aliases, todayIso),
    manual,
  };
}

// Writes the merged maps back. A newer-schema blob is never touched; a failing setItem (quota, private
// mode) leaves the merged maps in memory and reports `persisted: false`.
export function persistCache(storage: Storage | undefined, mirror: FxCacheMaps, todayIso: string): PersistResult {
  const fresh = readBlob(readRaw(storage));
  const maps = mergeMaps(fresh.maps, mirror, todayIso);
  if (fresh.readOnly) return { maps, persisted: false, readOnly: true };
  if (storage === undefined) return { maps, persisted: false, readOnly: false };
  try {
    storage.setItem(FX_CACHE_KEY, JSON.stringify({ schema: FX_CACHE_SCHEMA, ...maps }));
    return { maps, persisted: true, readOnly: false };
  } catch {
    return { maps, persisted: false, readOnly: false };
  }
}

// Write-once: the same value is a no-op, a different value is a conflict and nothing changes.
export function putRate(maps: FxCacheMaps, currency: string, effectiveDate: string, rate: number): CacheWrite {
  const key = fxKey(currency, effectiveDate);
  const stored = maps.rates[key];
  if (stored === undefined) return { ok: true, maps: { ...maps, rates: { ...maps.rates, [key]: { rate, source: "ecb" } } } };
  if (stored.rate === rate) return { ok: true, maps };
  return { ok: false, detail: `rate ${effectiveDate}: stored ${stored.rate}, fetched ${rate}` };
}

export function putAlias(maps: FxCacheMaps, currency: string, requestedDate: string, effectiveDate: string): CacheWrite {
  const key = fxKey(currency, requestedDate);
  const stored = maps.aliases[key];
  if (stored === undefined) return { ok: true, maps: { ...maps, aliases: { ...maps.aliases, [key]: effectiveDate } } };
  if (stored === effectiveDate) return { ok: true, maps };
  return { ok: false, detail: `alias ${requestedDate}: stored ${stored}, fetched ${effectiveDate}` };
}
