import { FX_SERIES_START, fxRateUrl } from "./source";
import { parseFxResponse } from "./parse";
import { type CacheWrite, type FxCacheMaps, type ProjectionEntry, fxKey, putAlias, putRate } from "./cache";
import type { FxError, FxErrorKind, FxRate, FxRateBasis, FxResult } from "./types";

export interface ResolveInput {
  currency: string;
  requestedDate: string;
  todayIso: string;
  basis: FxRateBasis;
}

// Store-side settlement applied in the same write as the cache entry (one snapshot per write).
export interface PairSettlement {
  key: string;
  final: boolean;
  sessionProjection?: ProjectionEntry;
}

// The store as the resolver sees it: the cache mirror, the in-memory session state and the single-flight.
export interface FxCore {
  readonly todayIso: string;
  maps(): FxCacheMaps;
  sessionProjections(): Readonly<Record<string, ProjectionEntry>>;
  lastAttemptAt(key: string): number | undefined;
  quarantined(key: string): FxError | undefined;
  commit(mutate: (maps: FxCacheMaps) => CacheWrite, settle: PairSettlement): CacheWrite;
  recordFailure(key: string, error: FxError, mode: "quarantine" | "refreshFailed"): void;
  fetchOnce(key: string, run: () => Promise<FxResult>): Promise<FxResult>;
}

export interface ResolveDeps {
  store: FxCore;
  fetch: typeof fetch;
  timeoutMs: number;
  provisionalStaleMs: number;
  finalityLagDays: number;
  now: () => number;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function shiftIsoDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function validateInput(input: ResolveInput): FxError | undefined {
  const { currency, requestedDate, todayIso } = input;
  const base = { currency, requestedDate };
  const malformed =
    !/^[A-Z]{3}$/.test(currency) || !ISO_DATE.test(requestedDate) || !ISO_DATE.test(todayIso) || input.basis !== "spotAtDate";
  if (malformed) return { kind: "invalid-input", ...base };
  if (requestedDate > todayIso) return { kind: "future-date", ...base };
  if (requestedDate < FX_SERIES_START) return { kind: "before-series", ...base };
  return undefined;
}

// Freshness of a projection counts from the last ATTEMPT as well as the last write (F2): a failed refresh
// must not re-issue a GET on every visibility event.
function isDue(observedAt: number, lastAttempt: number | undefined, now: number, staleMs: number): boolean {
  return now - Math.max(observedAt, lastAttempt ?? 0) >= staleMs;
}

type Cached =
  | { kind: "none" }
  | { kind: "fx"; fx: FxRate; due: boolean }
  | { kind: "conflict"; error: FxError };

// Steps 3.1-3.5 of §4.2, read-only: the published facts first, then the projections, then the manual fallback.
export function cachedFx(input: ResolveInput, core: FxCore, now: number, staleMs: number): Cached {
  const { currency, requestedDate, todayIso, basis } = input;
  const key = fxKey(currency, requestedDate);
  const maps = core.maps();
  const fxAt = (effectiveDate: string, provisional: boolean, rate: number): FxRate => ({
    currency,
    rate,
    requestedDate,
    effectiveDate,
    basis,
    source: "ecb",
    provenance: "cache",
    provisional,
  });

  const alias = maps.aliases[key];
  const exact = maps.rates[key];
  // A published rate for X next to an alias X -> Y (Y != X) is an inconsistent cache: serving either side
  // would hide it, so the pair is a conflict and nothing is requested (§4.2 step 3.1).
  if (exact !== undefined && alias !== undefined && alias !== requestedDate) {
    const detail = `alias ${requestedDate}: stored ${alias} while rate ${requestedDate} is published`;
    return { kind: "conflict", error: { kind: "cache-conflict", currency, requestedDate, detail } };
  }
  if (exact !== undefined) return { kind: "fx", fx: fxAt(requestedDate, false, exact.rate), due: false };

  const aliased = alias === undefined ? undefined : maps.rates[fxKey(currency, alias)];
  if (alias !== undefined && aliased !== undefined) {
    return { kind: "fx", fx: fxAt(alias, false, aliased.rate), due: false };
  }

  const durable = requestedDate === todayIso ? maps.projections[key] : undefined;
  const durableRate = durable === undefined ? undefined : maps.rates[fxKey(currency, durable.effectiveDate)];
  if (durable !== undefined && durableRate !== undefined) {
    const due = isDue(durable.observedAt, core.lastAttemptAt(key), now, staleMs);
    return { kind: "fx", fx: fxAt(durable.effectiveDate, true, durableRate.rate), due };
  }

  const session = core.sessionProjections()[key];
  const sessionRate = session === undefined ? undefined : maps.rates[fxKey(currency, session.effectiveDate)];
  if (session !== undefined && sessionRate !== undefined) {
    const due = isDue(session.observedAt, core.lastAttemptAt(key), now, staleMs);
    return { kind: "fx", fx: fxAt(session.effectiveDate, true, sessionRate.rate), due };
  }

  const manual = maps.manual[key];
  if (manual !== undefined) {
    const fx: FxRate = {
      currency,
      rate: manual.rate,
      requestedDate,
      effectiveDate: requestedDate,
      basis,
      source: "manual",
      provenance: "manual",
      provisional: false,
    };
    return { kind: "fx", fx, due: false };
  }
  return { kind: "none" };
}

// Entry point for every caller. Everything before `fetchOnce` is synchronous, so React StrictMode's double
// effect joins the same flight (one GET per pair).
export function resolveFxRate(input: ResolveInput, deps: ResolveDeps): Promise<FxResult> {
  const invalid = validateInput(input);
  if (invalid !== undefined) return Promise.resolve({ ok: false, error: invalid });
  const key = fxKey(input.currency, input.requestedDate);
  const cached = cachedFx(input, deps.store, deps.now(), deps.provisionalStaleMs);
  if (cached.kind === "conflict") {
    deps.store.recordFailure(key, cached.error, "quarantine");
    return Promise.resolve({ ok: false, error: cached.error });
  }
  if (cached.kind === "fx" && !cached.due) return Promise.resolve({ ok: true, fx: cached.fx });
  if (cached.kind === "none") {
    const quarantined = deps.store.quarantined(key);
    if (quarantined !== undefined) return Promise.resolve({ ok: false, error: quarantined });
  }
  return deps.store.fetchOnce(key, () => fetchAndStore(input, deps));
}

type RequestOutcome =
  | { ok: true; body: unknown }
  | { ok: false; kind: FxErrorKind; detail?: string };

// The timer is the only thing that aborts: a caller unmounting does not reach this flight (M2).
async function requestRate(url: string, deps: ResolveDeps): Promise<RequestOutcome> {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new Error("fx timeout"));
    }, deps.timeoutMs);
  });
  gate.catch(() => undefined);
  try {
    // RULE-DEVIATION: ANTI_PATTERNS #23 - GET carries the currency pair and a lot-derived date only (O2, accepted 2026-11-29); no amount, label, id, holder or context.
    const request = deps.fetch(url, {
      method: "GET",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: controller.signal,
    });
    const response = await Promise.race([request, gate]);
    if (!response.ok) return { ok: false, kind: "http-error", detail: String(response.status) };
    try {
      return { ok: true, body: await response.json() };
    } catch {
      return { ok: false, kind: "malformed-response" };
    }
  } catch {
    return { ok: false, kind: timedOut ? "timeout" : "offline" };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAndStore(input: ResolveInput, deps: ResolveDeps): Promise<FxResult> {
  const { currency, requestedDate } = input;
  // A revalidation of any projection (durable or session) asks for the expanded URL, so the edge key differs
  // from the one that may hold the pre-publication body (R14).
  const key = fxKey(currency, requestedDate);
  const revalidation = deps.store.maps().projections[key] !== undefined || deps.store.sessionProjections()[key] !== undefined;
  const outcome = await requestRate(fxRateUrl(currency, requestedDate, { expandProviders: revalidation }), deps);
  if (!outcome.ok) return failure(input, deps, { kind: outcome.kind, currency, requestedDate, detail: outcome.detail });
  const parsed = parseFxResponse(outcome.body, currency, requestedDate);
  if (!parsed.ok) return failure(input, deps, { kind: "malformed-response", currency, requestedDate });
  return commitFetched(input, deps, parsed.effectiveDate, parsed.rate);
}

// A failure keeps a usable projection (refreshFailed, still provisional) and otherwise quarantines the pair.
function failure(input: ResolveInput, deps: ResolveDeps, error: FxError): FxResult {
  const key = fxKey(input.currency, input.requestedDate);
  const cached = cachedFx(input, deps.store, deps.now(), deps.provisionalStaleMs);
  if (cached.kind === "fx") {
    deps.store.recordFailure(key, error, "refreshFailed");
    return { ok: true, fx: cached.fx };
  }
  deps.store.recordFailure(key, error, "quarantine");
  return { ok: false, error };
}

interface FetchedObservation {
  currency: string;
  requestedDate: string;
  todayIso: string;
  effective: string;
  rate: number;
  final: boolean;
  at: number;
}

// §4.2 step 8: PUBLISHED writes rate+alias (write-once); a recent past date is session-only; today is a durable
// projection. A projection never writes an alias, and the cache is never written on conflict.
function writeFetched(maps: FxCacheMaps, p: FetchedObservation): CacheWrite {
  const key = fxKey(p.currency, p.requestedDate);
  const aliasStored = maps.aliases[key];
  if (aliasStored !== undefined && aliasStored !== p.effective) {
    return { ok: false, detail: `alias ${p.requestedDate}: stored ${aliasStored}, fetched ${p.effective}` };
  }
  const rated = putRate(maps, p.currency, p.effective, p.rate);
  if (!rated.ok) return rated;
  if (p.final) {
    const aliased = putAlias(rated.maps, p.currency, p.requestedDate, p.effective);
    if (!aliased.ok) return aliased;
    const projections = { ...aliased.maps.projections };
    delete projections[key];
    return { ok: true, maps: { ...aliased.maps, projections } };
  }
  if (p.requestedDate === p.todayIso) {
    const projection: ProjectionEntry = { effectiveDate: p.effective, observedAt: p.at };
    return { ok: true, maps: { ...rated.maps, projections: { ...rated.maps.projections, [key]: projection } } };
  }
  return rated;
}

function commitFetched(input: ResolveInput, deps: ResolveDeps, effective: string, rate: number): FxResult {
  const { currency, requestedDate, todayIso } = input;
  const key = fxKey(currency, requestedDate);
  const at = deps.now();
  const lagDate = shiftIsoDate(todayIso, -deps.finalityLagDays);
  const final = effective === requestedDate || requestedDate < lagDate;
  const recentPast = !final && requestedDate < todayIso;
  const observation: FetchedObservation = { currency, requestedDate, todayIso, effective, rate, final, at };
  const written = deps.store.commit((maps) => writeFetched(maps, observation), {
    key,
    final,
    sessionProjection: recentPast ? { effectiveDate: effective, observedAt: at } : undefined,
  });
  if (!written.ok) {
    return failure(input, deps, { kind: "cache-conflict", currency, requestedDate, detail: written.detail });
  }
  const fx: FxRate = {
    currency,
    rate,
    requestedDate,
    effectiveDate: effective,
    basis: input.basis,
    source: "ecb",
    provenance: "fetched",
    provisional: !final,
  };
  return { ok: true, fx };
}
