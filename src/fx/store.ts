// RULE-DEVIATION: R4 - createFxStore is ~157 lines (store factory, cache mirror, snapshot and single-flight kept together for cohesion) - src/fx/store.ts:67
import { type CacheWrite, type FxCacheMaps, type ManualEntry, type ProjectionEntry, fxKey, loadCache, mergeMaps, persistCache } from "./cache";
import type { FxPair } from "./pairs";
import { type FxCore, type PairSettlement, type ResolveDeps, cachedFx, resolveFxRate, validateInput } from "./resolve";
import type { FxError, FxErrorKind, FxRate, FxRateBasis, FxResult } from "./types";

export const FX_DEFAULT_POLICY = {
  timeoutMs: 10_000,
  provisionalStaleMs: 30 * 60_000,
  finalityLagDays: 3,
} as const;

export interface FxPolicy {
  timeoutMs: number;
  provisionalStaleMs: number;
  finalityLagDays: number;
}

export interface FxStoreOptions {
  todayIso: string;
  basis?: FxRateBasis;
  now?: () => number;
  storage?: Storage;
  fetch?: typeof fetch;
  policy?: Partial<FxPolicy>;
}

// Immutable: a new object on every mutation, the same reference between mutations (useSyncExternalStore).
export interface FxSnapshot {
  readonly revision: number;
  readonly persisted: boolean;
  readonly readOnly: boolean;
  readonly provisional: readonly string[];
  readonly quarantined: readonly string[];
  readonly refreshFailed: readonly string[];
  readonly lastAttemptAt: Readonly<Record<string, number>>;
}

// Three states, never null (W-c): a render path cannot mistake "not known yet" for "unavailable".
export type FxLookup =
  | { state: "resolved"; fx: FxRate }
  | { state: "pending" }
  | { state: "unavailable"; reason: FxErrorKind };

export type ManualResult = { ok: true } | { ok: false; reason: "invalid-rate" | "ecb-exists" };

export interface FxStore extends FxCore {
  readonly basis: FxRateBasis;
  readonly policy: Readonly<FxPolicy>;
  now(): number;
  subscribe(listener: () => void): () => void;
  getSnapshot(): FxSnapshot;
  // The full FxError of a pair whose last refresh failed; the snapshot only lists the keys.
  refreshFailed(key: string): FxError | undefined;
  resolveMany(pairs: readonly FxPair[], options?: { basis?: FxRateBasis }): Promise<FxResult[]>;
  clearQuarantine(currency: string, requestedDate: string): void;
  setManualRate(currency: string, requestedDate: string, rate: number): ManualResult;
}

function defaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function createFxStore(options: FxStoreOptions): FxStore {
  const { todayIso } = options;
  const basis = options.basis ?? "spotAtDate";
  const now = options.now ?? Date.now;
  const storage = options.storage ?? defaultStorage();
  const policy: FxPolicy = { ...FX_DEFAULT_POLICY, ...options.policy };
  const fetchImpl: typeof fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  // The blob is read before the first snapshot, so a durable projection of today is visible at creation (N3).
  const loaded = loadCache(storage);
  let mirror: FxCacheMaps = loaded.maps;
  let readOnly = loaded.readOnly;
  let persisted = storage !== undefined && !readOnly;
  const sessionMap: Record<string, ProjectionEntry> = {};
  const attempts: Record<string, number> = {};
  const quarantine: Record<string, FxError> = {};
  const refreshFailed: Record<string, FxError> = {};
  const flights = new Map<string, Promise<FxResult>>();
  const listeners = new Set<() => void>();
  let revision = 0;

  function provisionalKeys(): string[] {
    const durable = Object.keys(mirror.projections).filter((key) => key.endsWith(`|${todayIso}`));
    return [...new Set([...durable, ...Object.keys(sessionMap)])];
  }

  function buildSnapshot(): FxSnapshot {
    return Object.freeze({
      revision,
      persisted,
      readOnly,
      provisional: Object.freeze(provisionalKeys()),
      quarantined: Object.freeze(Object.keys(quarantine)),
      refreshFailed: Object.freeze(Object.keys(refreshFailed)),
      lastAttemptAt: Object.freeze({ ...attempts }),
    });
  }

  let snapshot = buildSnapshot();

  function publish(): void {
    revision += 1;
    snapshot = buildSnapshot();
    for (const listener of listeners) listener();
  }

  function settle(s: PairSettlement): void {
    if (s.final) {
      delete sessionMap[s.key];
      delete attempts[s.key];
    }
    if (s.sessionProjection !== undefined) sessionMap[s.key] = s.sessionProjection;
    delete quarantine[s.key];
    delete refreshFailed[s.key];
  }

  const store: FxStore = {
    todayIso,
    basis,
    policy,
    now,

    maps: () => mirror,
    sessionProjections: () => sessionMap,
    lastAttemptAt: (key) => attempts[key],
    quarantined: (key) => quarantine[key],
    refreshFailed: (key) => refreshFailed[key],

    // Read-modify-write against the fresh blob: the mutation sees stored values, so a conflict is detected
    // before anything is written.
    commit(mutate, s): CacheWrite {
      const base = mergeMaps(loadCache(storage).maps, mirror, todayIso);
      const result = mutate(base);
      if (!result.ok) return result;
      const written = persistCache(storage, result.maps, todayIso);
      mirror = written.maps;
      readOnly = written.readOnly;
      persisted = written.persisted;
      settle(s);
      publish();
      return result;
    },

    recordFailure(key, error, mode) {
      if (mode === "quarantine") quarantine[key] = error;
      else refreshFailed[key] = error;
      publish();
    },

    // Not async: the flight identity is the promise, so every caller of the same key joins one request (W1).
    // The attempt is stamped when the flight starts, not when it is joined (F2).
    fetchOnce(key, run) {
      const existing = flights.get(key);
      if (existing !== undefined) return existing;
      attempts[key] = now();
      const flight = run().finally(() => {
        flights.delete(key);
      });
      flights.set(key, flight);
      publish();
      return flight;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getSnapshot: () => snapshot,

    resolveMany(pairs, resolveOptions) {
      const useBasis = resolveOptions?.basis ?? basis;
      const deps: ResolveDeps = {
        store,
        fetch: fetchImpl,
        timeoutMs: policy.timeoutMs,
        provisionalStaleMs: policy.provisionalStaleMs,
        finalityLagDays: policy.finalityLagDays,
        now,
      };
      return Promise.all(
        pairs.map((pair) =>
          resolveFxRate({ currency: pair.currency, requestedDate: pair.requestedDate, todayIso, basis: useBasis }, deps),
        ),
      );
    },

    clearQuarantine(currency, requestedDate) {
      delete quarantine[fxKey(currency, requestedDate)];
      publish();
    },

    setManualRate(currency, requestedDate, rate): ManualResult {
      if (!Number.isFinite(rate) || rate <= 0) return { ok: false, reason: "invalid-rate" };
      const key = fxKey(currency, requestedDate);
      const at = now();
      const written = store.commit(
        (maps) => {
          const ecbExists =
            maps.rates[key] !== undefined ||
            maps.aliases[key] !== undefined ||
            maps.projections[key] !== undefined ||
            sessionMap[key] !== undefined;
          if (ecbExists) return { ok: false, detail: "ecb-exists" };
          const entry: ManualEntry = { rate, enteredAt: at };
          return { ok: true, maps: { ...maps, manual: { ...maps.manual, [key]: entry } } };
        },
        { key, final: false },
      );
      return written.ok ? { ok: true } : { ok: false, reason: "ecb-exists" };
    },
  };

  return store;
}

// Pure read of the cache state (steps 1-4 of §4.2): never requests, never returns null.
export function lookupFxRate(store: FxStore, currency: string, requestedDate: string): FxLookup {
  const input = { currency, requestedDate, todayIso: store.todayIso, basis: store.basis };
  const invalid = validateInput(input);
  if (invalid !== undefined) return { state: "unavailable", reason: invalid.kind };
  const cached = cachedFx(input, store, store.now(), store.policy.provisionalStaleMs);
  if (cached.kind === "conflict") return { state: "unavailable", reason: cached.error.kind };
  if (cached.kind === "fx") return { state: "resolved", fx: cached.fx };
  const error = store.quarantined(fxKey(currency, requestedDate));
  if (error !== undefined) return { state: "unavailable", reason: error.kind };
  return { state: "pending" };
}
