import { describe, expect, it } from "vitest";
import { FX_CACHE_KEY, type FxCacheMaps, emptyMaps, loadCache, mergeMaps, persistCache, putRate } from "./cache";

const TODAY = "2026-11-29";

function written(maps: FxCacheMaps, rate: number): FxCacheMaps {
  const result = putRate(maps, "USD", "2026-11-27", rate);
  if (!result.ok) throw new Error(result.detail);
  return result.maps;
}

describe("fx cache", () => {
  it("write-once rate: the same value is a no-op, a different value is a conflict with the stored value intact", () => {
    const base = written(emptyMaps(), 0.91266);
    expect(putRate(base, "USD", "2026-11-27", 0.91266)).toEqual({ ok: true, maps: base });
    const conflict = putRate(base, "USD", "2026-11-27", 0.9);
    expect(conflict.ok).toBe(false);
    expect(base.rates["USD|2026-11-27"]).toEqual({ rate: 0.91266, source: "ecb" });
  });

  it("round trip returns the identical double", () => {
    const maps = written(emptyMaps(), 0.1 + 0.2);
    persistCache(localStorage, maps, TODAY);
    expect(loadCache(localStorage).maps.rates["USD|2026-11-27"].rate).toBe(0.1 + 0.2);
  });

  it("an unparsable blob, schema 0 or a missing schema reads as empty and is overwritten by the next write", () => {
    for (const raw of ["{not json", JSON.stringify({ schema: 0, rates: { "USD|2026-11-27": { rate: 1, source: "ecb" } } }), JSON.stringify({ rates: {} })]) {
      localStorage.setItem(FX_CACHE_KEY, raw);
      expect(loadCache(localStorage).maps).toEqual(emptyMaps());
      persistCache(localStorage, written(emptyMaps(), 0.91266), TODAY);
      expect(JSON.parse(localStorage.getItem(FX_CACHE_KEY) ?? "{}").schema).toBe(1);
    }
  });

  it("schema 2 is read as empty, read-only, and the raw string is untouched by a write attempt", () => {
    const raw = JSON.stringify({ schema: 2, rates: { "USD|2026-11-27": { rate: 0.5, source: "ecb" } } });
    localStorage.setItem(FX_CACHE_KEY, raw);
    expect(loadCache(localStorage)).toEqual({ maps: emptyMaps(), readOnly: true });
    const result = persistCache(localStorage, written(emptyMaps(), 0.91266), TODAY);
    expect(result.readOnly).toBe(true);
    expect(result.persisted).toBe(false);
    expect(localStorage.getItem(FX_CACHE_KEY)).toBe(raw);
  });

  it("a schema 1 blob without projections or manual reads those maps as empty", () => {
    localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ schema: 1, aliases: {}, rates: {} }));
    expect(loadCache(localStorage).maps).toEqual(emptyMaps());
  });

  it("two-tab merge keeps disjoint entries written by each tab", () => {
    const tabA = written(emptyMaps(), 0.91266);
    persistCache(localStorage, tabA, TODAY);
    const staleTabB = { ...emptyMaps(), rates: { "EUR|2025-02-01": { rate: 1.1, source: "ecb" as const } } };
    persistCache(localStorage, staleTabB, TODAY);
    const stored = loadCache(localStorage).maps;
    expect(Object.keys(stored.rates).sort()).toEqual(["EUR|2025-02-01", "USD|2026-11-27"]);
  });

  it("a throwing setItem reports persisted false and keeps the entries in memory", () => {
    const failing = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    } as unknown as Storage;
    const result = persistCache(failing, written(emptyMaps(), 0.91266), TODAY);
    expect(result.persisted).toBe(false);
    expect(result.maps.rates["USD|2026-11-27"].rate).toBe(0.91266);
  });

  it("projection merge: an older observation never overwrites a newer one", () => {
    const fresh = { ...emptyMaps(), projections: { [`USD|${TODAY}`]: { effectiveDate: "2026-11-26", observedAt: 200 } } };
    const mirror = { ...emptyMaps(), projections: { [`USD|${TODAY}`]: { effectiveDate: "2026-11-25", observedAt: 100 } } };
    expect(mergeMaps(fresh, mirror, TODAY).projections[`USD|${TODAY}`]).toEqual({ effectiveDate: "2026-11-26", observedAt: 200 });
  });

  it("projection merge: a final alias removes the projection, and a projection for another day is dropped", () => {
    const projection = { effectiveDate: "2026-11-26", observedAt: 100 };
    const aliased = mergeMaps(
      { ...emptyMaps(), aliases: { [`USD|${TODAY}`]: TODAY }, projections: { [`USD|${TODAY}`]: projection } },
      emptyMaps(),
      TODAY,
    );
    expect(aliased.projections).toEqual({});
    const otherDay = mergeMaps({ ...emptyMaps(), projections: { "USD|2026-11-27": projection } }, emptyMaps(), TODAY);
    expect(otherDay.projections).toEqual({});
  });

  it("manual merge: the later enteredAt wins", () => {
    const fresh = { ...emptyMaps(), manual: { "USD|2026-11-28": { rate: 0.9, enteredAt: 500 } } };
    const mirror = { ...emptyMaps(), manual: { "USD|2026-11-28": { rate: 0.8, enteredAt: 400 } } };
    expect(mergeMaps(fresh, mirror, TODAY).manual["USD|2026-11-28"].rate).toBe(0.9);
  });
});
