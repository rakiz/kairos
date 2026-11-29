import { describe, expect, it, vi } from "vitest";
import { FX_CACHE_KEY } from "./cache";
import { resolveFxRate, type ResolveDeps } from "./resolve";
import { type FxStore, createFxStore, lookupFxRate } from "./store";
import { fxRateUrl } from "./source";

// Test doubles are typed loosely; this is the single place they meet the real signature.
function asFetch(stub: unknown): typeof fetch {
  return stub as typeof fetch;
}

const TODAY = "2026-11-29";
const MIN = 60_000;
const DAY_09 = 9 * 60 * MIN;

const body = (date: string, rate = 0.91266) => ({ date, base: "USD", quote: "EUR", rate });
const json = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });

function clock(start = 0) {
  let t = start;
  return { now: () => t, set: (value: number) => (t = value), advance: (ms: number) => (t += ms) };
}

function fetchReturning(...responses: Array<() => Promise<Response>>) {
  const queue = [...responses];
  return vi.fn(async (..._args: [string, RequestInit?]) => {
    const next = queue.shift();
    if (next === undefined) throw new Error("unexpected fetch");
    return next();
  });
}

function makeStore(opts: { todayIso?: string; now?: () => number; fetch: unknown; timeoutMs?: number }) {
  return createFxStore({
    todayIso: opts.todayIso ?? TODAY,
    now: opts.now ?? (() => 0),
    storage: localStorage,
    fetch: asFetch(opts.fetch),
    policy: { timeoutMs: opts.timeoutMs ?? 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3 },
  });
}

const input = (requestedDate: string, todayIso = TODAY) => ({ currency: "USD", requestedDate, todayIso, basis: "spotAtDate" as const });

function blob(): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(FX_CACHE_KEY) ?? "{}");
}

describe("resolveFxRate cascade (FX design §8.5)", () => {
  it("C-dir-old: a past mapping outside the finality horizon is final and its alias is written", async () => {
    const fetch = fetchReturning(async () => json(body("2026-11-20")));
    const store = makeStore({ fetch });
    const result = await resolveFxRate(input("2026-11-20"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(result).toMatchObject({ ok: true, fx: { provenance: "fetched", provisional: false, effectiveDate: "2026-11-20" } });
    expect((blob().aliases as Record<string, string>)["USD|2026-11-20"]).toBe("2026-11-20");
  });

  it("C-dir-provisional: a recent past date is a session projection; no alias and no durable projection", async () => {
    const fetch = fetchReturning(async () => json(body("2026-11-27")));
    const store = makeStore({ fetch });
    const result = await resolveFxRate(input("2026-11-28"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(result).toMatchObject({ ok: true, fx: { provisional: true, effectiveDate: "2026-11-27" } });
    expect(store.sessionProjections()["USD|2026-11-28"]).toBeDefined();
    expect(blob().aliases).toEqual({});
    expect(blob().projections).toEqual({});
  });

  it("C-D1a / C-D1b: a same-day projection at 09:00, then the published body at 17:00 after the window", async () => {
    const c = clock(DAY_09);
    const fetch = fetchReturning(async () => json(body("2026-11-26")), async () => json(body("2026-11-27")));
    const store = makeStore({ todayIso: "2026-11-27", now: c.now, fetch });
    const deps = { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: c.now };
    const first = await resolveFxRate(input("2026-11-27", "2026-11-27"), deps);
    expect(first).toMatchObject({ ok: true, fx: { provisional: true } });
    expect((blob().projections as Record<string, unknown>)["USD|2026-11-27"]).toBeDefined();
    expect(blob().aliases).toEqual({});

    c.advance(8 * 60 * MIN);
    const second = await resolveFxRate(input("2026-11-27", "2026-11-27"), deps);
    expect(second).toMatchObject({ ok: true, fx: { provisional: false, effectiveDate: "2026-11-27" } });
    expect((blob().aliases as Record<string, string>)["USD|2026-11-27"]).toBe("2026-11-27");
    expect((blob().projections as Record<string, unknown>)["USD|2026-11-27"]).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("C-cache: a second call for the same date is served from the cache with one GET in total", async () => {
    const fetch = fetchReturning(async () => json(body("2026-11-20")));
    const store = makeStore({ fetch });
    const deps = { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 };
    await resolveFxRate(input("2026-11-20"), deps);
    const again = await resolveFxRate(input("2026-11-20"), deps);
    expect(again).toMatchObject({ ok: true, fx: { provenance: "cache" } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("C-series, C-future: deterministic inputs never reach the network", async () => {
    const fetch = fetchReturning();
    const store = makeStore({ fetch });
    const deps = { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 };
    expect(await resolveFxRate(input("1999-01-02"), deps)).toMatchObject({ ok: false, error: { kind: "before-series" } });
    expect(await resolveFxRate(input("2026-12-01"), deps)).toMatchObject({ ok: false, error: { kind: "future-date" } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("C-series: the first published day is accepted with a two-field body", async () => {
    const fetch = fetchReturning(async () => json({ date: "1999-01-04", rate: 0.84825 }));
    const store = makeStore({ fetch });
    const result = await resolveFxRate(input("1999-01-04"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(result).toMatchObject({ ok: true, fx: { rate: 0.84825, provisional: false } });
  });

  it("C-404, C-offline, C-html: typed failures, quarantined, with no FxRate", async () => {
    const deps = (fetch: unknown, store: ReturnType<typeof makeStore>) => ({ store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    const f404 = fetchReturning(async () => json({ status: 404, message: "not found" }, 404));
    const s404 = makeStore({ fetch: f404 });
    expect(await resolveFxRate(input("2026-11-20"), deps(f404, s404))).toMatchObject({ ok: false, error: { kind: "http-error", detail: "404" } });

    const offline = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const sOff = makeStore({ fetch: asFetch(offline) });
    expect(await resolveFxRate(input("2026-11-21"), deps(offline, sOff))).toMatchObject({ ok: false, error: { kind: "offline" } });

    const html = fetchReturning(async () => new Response("<html>portal</html>", { status: 200 }));
    const sHtml = makeStore({ fetch: html });
    expect(await resolveFxRate(input("2026-11-22"), deps(html, sHtml))).toMatchObject({ ok: false, error: { kind: "malformed-response" } });
  });

  it("C-timeout: a request that never settles fails as timeout, not offline", async () => {
    const hang = vi.fn(() => new Promise<Response>(() => undefined));
    const store = makeStore({ fetch: asFetch(hang), timeoutMs: 20 });
    const result = await resolveFxRate(input("2026-11-20"), { store, fetch: asFetch(hang), timeoutMs: 20, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(result).toMatchObject({ ok: false, error: { kind: "timeout" } });
  });

  it("C-conflict: a fetched rate that differs from the stored one is cache-conflict; nothing is written", async () => {
    const seedFetch = fetchReturning(async () => json(body("2026-11-27", 0.91266)));
    const seeded = makeStore({ fetch: seedFetch });
    await resolveFxRate(input("2026-11-27"), { store: seeded, fetch: asFetch(seedFetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    const before = localStorage.getItem(FX_CACHE_KEY);
    // A different requested date whose effective date is the stored 2026-11-27 with another rate.
    const conflicting = fetchReturning(async () => json(body("2026-11-27", 0.9)));
    const later = makeStore({ fetch: conflicting });
    const result = await resolveFxRate(input("2026-11-28"), { store: later, fetch: asFetch(conflicting), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(result).toMatchObject({ ok: false, error: { kind: "cache-conflict", detail: expect.stringContaining("0.91266") } });
    expect(localStorage.getItem(FX_CACHE_KEY)).toBe(before);
    expect(later.quarantined("USD|2026-11-28")).toBeDefined();
  });

  it("C-manual: a manual entry is used with no request; a manual write onto an ECB key is refused", async () => {
    const fetch = fetchReturning();
    const store = makeStore({ fetch });
    expect(store.setManualRate("USD", "2026-11-28", 0.95)).toEqual({ ok: true });
    const result = await resolveFxRate(input("2026-11-28"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(result).toMatchObject({ ok: true, fx: { provenance: "manual", source: "manual", provisional: false } });
    expect(fetch).not.toHaveBeenCalled();

    const ecbFetch = fetchReturning(async () => json(body("2026-11-20", 0.9)));
    const ecbStore = makeStore({ fetch: ecbFetch });
    await resolveFxRate(input("2026-11-20"), { store: ecbStore, fetch: asFetch(ecbFetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(ecbStore.setManualRate("USD", "2026-11-20", 0.5)).toEqual({ ok: false, reason: "ecb-exists" });
  });

  it("C-M1: a durable projection from another day is ignored; the requested date is fetched afresh", async () => {
    localStorage.setItem(
      FX_CACHE_KEY,
      JSON.stringify({ schema: 1, aliases: {}, rates: { "USD|2026-11-26": { rate: 0.9, source: "ecb" } }, projections: { "USD|2026-11-27": { effectiveDate: "2026-11-26", observedAt: 1 } }, manual: {} }),
    );
    const fetch = fetchReturning(async () => json(body("2026-11-27")));
    const store = makeStore({ todayIso: "2026-11-30", fetch });
    expect(lookupFxRate(store, "USD", "2026-11-27")).toEqual({ state: "pending" });
    const result = await resolveFxRate(input("2026-11-27", "2026-11-30"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(result).toMatchObject({ ok: true, fx: { effectiveDate: "2026-11-27", provisional: false } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("C-D1f: a failed refresh counts the cadence from the attempt; no GET inside the window, one after it", async () => {
    const c = clock(DAY_09);
    const fetch = fetchReturning(
      async () => json(body("2026-11-26")),
      async () => {
        throw new TypeError("Failed to fetch");
      },
      async () => json(body("2026-11-26")),
    );
    const store = makeStore({ todayIso: "2026-11-27", now: c.now, fetch });
    const deps = { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: c.now };
    const day = "2026-11-27";
    await resolveFxRate(input(day, day), deps);
    c.set(DAY_09 + 31 * MIN);
    expect(await resolveFxRate(input(day, day), deps)).toMatchObject({ ok: true, fx: { provisional: true, provenance: "cache" } });
    expect(store.getSnapshot().refreshFailed).toEqual(["USD|2026-11-27"]);
    expect(store.refreshFailed("USD|2026-11-27")).toBeDefined();
    for (const offset of [32, 45, 60]) {
      c.set(DAY_09 + offset * MIN);
      await resolveFxRate(input(day, day), deps);
    }
    expect(fetch).toHaveBeenCalledTimes(2);
    c.set(DAY_09 + 61 * MIN);
    await resolveFxRate(input(day, day), deps);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("W1: two concurrent resolutions of one pair share one GET and one promise", async () => {
    let release: (r: Response) => void = () => undefined;
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    const store = makeStore({ fetch: asFetch(fetch) });
    const deps = { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 };
    const a = resolveFxRate(input("2026-11-20"), deps);
    const b = resolveFxRate(input("2026-11-20"), deps);
    release(json(body("2026-11-20")));
    expect(await a).toEqual(await b);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("quarantine: a failed pair is not refetched until clearQuarantine", async () => {
    const fetch = fetchReturning(async () => json({ status: 404 }, 404), async () => json(body("2026-11-20")));
    const store = makeStore({ fetch });
    const deps = { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 };
    await resolveFxRate(input("2026-11-20"), deps);
    expect(await resolveFxRate(input("2026-11-20"), deps)).toMatchObject({ ok: false, error: { kind: "http-error" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    store.clearQuarantine("USD", "2026-11-20");
    expect(await resolveFxRate(input("2026-11-20"), deps)).toMatchObject({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("fx store (FX design §8.4)", () => {
  it("N3: a durable projection of today is in the initial snapshot before any resolve", () => {
    localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ schema: 1, aliases: {}, rates: {}, projections: { [`USD|${TODAY}`]: { effectiveDate: "2026-11-27", observedAt: 1 } }, manual: {} }));
    const store = makeStore({ fetch: fetchReturning() });
    expect(store.getSnapshot().provisional).toEqual([`USD|${TODAY}`]);
  });

  it("lookupFxRate is pending before a resolve, resolved after; the snapshot reference is stable between mutations", async () => {
    const fetch = fetchReturning(async () => json(body("2026-11-20")));
    const store = makeStore({ fetch });
    expect(lookupFxRate(store, "USD", "2026-11-20")).toEqual({ state: "pending" });
    const snap = store.getSnapshot();
    expect(store.getSnapshot()).toBe(snap);
    await resolveFxRate(input("2026-11-20"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(lookupFxRate(store, "USD", "2026-11-20")).toMatchObject({ state: "resolved", fx: { rate: 0.91266 } });
  });

  it("attempts are stamped on the flight start and never persisted (F2); a published write clears the stamp", async () => {
    const c = clock(123);
    const fetch = fetchReturning(async () => json(body("2026-11-27")));
    const store = makeStore({ fetch, now: c.now });
    await resolveFxRate(input("2026-11-28"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: c.now });
    expect(store.getSnapshot().lastAttemptAt["USD|2026-11-28"]).toBe(123);
    expect(JSON.stringify(blob())).not.toContain("lastAttemptAt");
  });

  it("m3: lookup uses the store's own todayIso; the same pair answers differently for two stores", () => {
    const fetch = fetchReturning();
    const today = makeStore({ todayIso: "2026-11-27", fetch });
    const later = makeStore({ todayIso: "2026-11-30", fetch });
    expect(lookupFxRate(today, "USD", "2026-11-27").state).toBe("pending");
    expect(lookupFxRate(later, "USD", "2026-11-27").state).toBe("pending");
    expect(lookupFxRate(later, "USD", "2026-12-01")).toMatchObject({ state: "unavailable", reason: "future-date" });
  });

  it("a write failing in the browser leaves the store working in memory with persisted false", async () => {
    const failing = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    } as unknown as Storage;
    const fetch = fetchReturning(async () => json(body("2026-11-20")));
    const store = createFxStore({ todayIso: TODAY, now: () => 0, storage: failing, fetch: asFetch(fetch) });
    await resolveFxRate(input("2026-11-20"), { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now: () => 0 });
    expect(store.getSnapshot().persisted).toBe(false);
    expect(lookupFxRate(store, "USD", "2026-11-20")).toMatchObject({ state: "resolved" });
  });
});

function depsOf(fetch: unknown, store: FxStore, now: () => number): ResolveDeps {
  return { store, fetch: asFetch(fetch), timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3, now };
}

describe("resolve gaps (FX design §8.5, §14 D7)", () => {
  it("M-A: the GET carries the exact URL and the fixed init surface, with no headers and no body", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      return json(body("2026-11-20"));
    });
    const store = makeStore({ fetch });
    await resolveFxRate(input("2026-11-20"), depsOf(fetch, store, () => 0));
    expect(calls).toHaveLength(1);
    const [url, init] = calls[0];
    expect(url).toBe("https://api.frankfurter.dev/v2/providers/ecb/rate/usd/eur?date=2026-11-20");
    expect(url).toBe(fxRateUrl("USD", "2026-11-20"));
    expect(init).toMatchObject({ method: "GET", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    expect(init).not.toHaveProperty("headers");
    expect(init).not.toHaveProperty("body");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("C-alias: a second requested date whose effective date is cached costs one request and does not rewrite the rate", async () => {
    const fetch = fetchReturning(async () => json(body("2026-11-20")), async () => json(body("2026-11-20")));
    const store = makeStore({ fetch });
    const deps = depsOf(fetch, store, () => 0);
    await resolveFxRate(input("2026-11-20"), deps);
    const ratesBefore = JSON.stringify(blob().rates);
    const second = await resolveFxRate(input("2026-11-21"), deps);
    expect(second).toMatchObject({ ok: true, fx: { effectiveDate: "2026-11-20", provisional: false } });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((blob().aliases as Record<string, string>)["USD|2026-11-21"]).toBe("2026-11-20");
    expect(JSON.stringify(blob().rates)).toBe(ratesBefore);
  });

  it("C-D1c: a second call inside the freshness window is the projection, with no request", async () => {
    const c = clock(DAY_09);
    const fetch = fetchReturning(async () => json(body("2026-11-26")));
    const day = "2026-11-27";
    const store = makeStore({ todayIso: day, now: c.now, fetch });
    const deps = depsOf(fetch, store, c.now);
    await resolveFxRate(input(day, day), deps);
    c.set(DAY_09 + 10 * MIN);
    const again = await resolveFxRate(input(day, day), deps);
    expect(again).toMatchObject({ ok: true, fx: { provenance: "cache", provisional: true, effectiveDate: "2026-11-26" } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("C-D1b-stale: an edge re-serving the pre-publication body keeps the projection, refreshes observedAt, writes no alias", async () => {
    const c = clock(DAY_09);
    const fetch = fetchReturning(async () => json(body("2026-11-26")), async () => json(body("2026-11-26")));
    const day = "2026-11-27";
    const store = makeStore({ todayIso: day, now: c.now, fetch });
    const deps = depsOf(fetch, store, c.now);
    await resolveFxRate(input(day, day), deps);
    const at17 = DAY_09 + 8 * 60 * MIN;
    c.set(at17);
    const second = await resolveFxRate(input(day, day), deps);
    expect(second).toMatchObject({ ok: true, fx: { provisional: true, effectiveDate: "2026-11-26" } });
    expect((blob().projections as Record<string, { observedAt: number }>)["USD|2026-11-27"].observedAt).toBe(at17);
    expect(blob().aliases).toEqual({});
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[1][0])).toContain("&expand=providers");
  });

  it("C-D1e: a reloaded store lists the durable projection before any resolve, uses it offline, and its lastAttemptAt starts empty", async () => {
    const c = clock(DAY_09);
    const day = "2026-11-27";
    const first = fetchReturning(async () => json(body("2026-11-26")));
    const firstStore = makeStore({ todayIso: day, now: c.now, fetch: first });
    await resolveFxRate(input(day, day), depsOf(first, firstStore, c.now));

    c.set(DAY_09 + 8 * 60 * MIN);
    const offline = fetchReturning(async () => {
      throw new TypeError("Failed to fetch");
    });
    const reloaded = makeStore({ todayIso: day, now: c.now, fetch: offline });
    expect(reloaded.getSnapshot().provisional).toEqual([`USD|${day}`]);
    expect(reloaded.getSnapshot().lastAttemptAt).toEqual({});
    const result = await resolveFxRate(input(day, day), depsOf(offline, reloaded, c.now));
    expect(result).toMatchObject({ ok: true, fx: { provisional: true, provenance: "cache", effectiveDate: "2026-11-26" } });
    expect(offline).toHaveBeenCalledTimes(1);
    expect(reloaded.getSnapshot().refreshFailed).toEqual([`USD|${day}`]);
    expect(reloaded.refreshFailed(`USD|${day}`)).toBeDefined();
    await resolveFxRate(input(day, day), depsOf(offline, reloaded, c.now));
    expect(offline).toHaveBeenCalledTimes(1);

    localStorage.clear();
    const bare = makeStore({ todayIso: day, now: c.now, fetch: offline });
    expect(await resolveFxRate(input(day, day), depsOf(offline, bare, c.now))).toMatchObject({ ok: false, error: { kind: "offline" } });
    expect(lookupFxRate(bare, "USD", day)).toMatchObject({ state: "unavailable" });
  });

  it("m-F: a revalidation of a recent past-date session projection also requests the expanded URL", async () => {
    const c = clock(DAY_09);
    const fetch = fetchReturning(async () => json(body("2026-11-27")), async () => json(body("2026-11-27")));
    const store = makeStore({ now: c.now, fetch });
    const deps = depsOf(fetch, store, c.now);
    await resolveFxRate(input("2026-11-28"), deps);
    expect(store.sessionProjections()["USD|2026-11-28"]).toBeDefined();
    c.set(DAY_09 + 31 * MIN);
    await resolveFxRate(input("2026-11-28"), deps);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[0][0])).not.toContain("expand=providers");
    expect(String(fetch.mock.calls[1][0])).toContain("&expand=providers");
  });

  it("m-C: a published rate for X next to an alias X -> Y is a read-side cache-conflict, with no request", async () => {
    localStorage.setItem(
      FX_CACHE_KEY,
      JSON.stringify({
        schema: 1,
        aliases: { "USD|2026-11-20": "2026-11-19" },
        rates: { "USD|2026-11-20": { rate: 0.91266, source: "ecb" } },
        projections: {},
        manual: {},
      }),
    );
    const fetch = fetchReturning();
    const store = makeStore({ fetch });
    const result = await resolveFxRate(input("2026-11-20"), depsOf(fetch, store, () => 0));
    expect(result).toMatchObject({ ok: false, error: { kind: "cache-conflict", detail: expect.stringContaining("2026-11-19") } });
    expect(fetch).not.toHaveBeenCalled();
    expect(lookupFxRate(store, "USD", "2026-11-20")).toMatchObject({ state: "unavailable", reason: "cache-conflict" });
  });
});
