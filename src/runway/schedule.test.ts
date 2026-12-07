import { describe, expect, it } from "vitest";
import { capitalGainOnSale, qualifiedBase } from "../engine/gains";
import { simulatePlan } from "../engine/simulate";
import { input, pfu, resolve, RULES } from "../engine/fixtures";
import { performanceBudgetLeft } from "../engine/cession";
import { recordSale } from "./ledger";
import { buildSchedule, targetRoomFor } from "./schedule";
import { refreshLots, refreshTranches } from "./refresh";
import { runwayDefaultsOf } from "../config/resolveRules";
import type { RsuLot } from "../types/domain";
import type { EngineLot, PlanVector, RunwayParams, SaleTranche, Strategy } from "./types";
import { dossierEspp, dossierRsu, rwCtx, rwParams, salesOf } from "./__fixtures__/rwFixtures";

const ctx = rwCtx();

function run(lots: EngineLot[], params: RunwayParams = rwParams(), strategy: Strategy = "regular") {
  return buildSchedule(lots, params, RULES, ctx, strategy);
}

function sumOf(tranches: readonly SaleTranche[], lotId: string): number {
  return tranches.filter((tranche) => tranche.lotId === lotId).reduce((sum, tranche) => sum + tranche.shares, 0);
}

// RW-5 / RW-4 / RW-17 lot: 2 000 shares, vest 200, sellable 2026-01-01.
const QUALIFIED_2000 = dossierRsu({
  id: "Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01",
});

describe("targetRoomFor (H38)", () => {
  it("is the target less the prior qualified gain, never negative", () => {
    expect(targetRoomFor(300000, 100000)).toBe(200000);
    expect(targetRoomFor(300000, 400000)).toBe(0);
  });
});

describe("buildSchedule, regular strategy (RW-1, RW-2, RW-2b)", () => {
  it("RW-1: the cap binds in the first year, the rest sells in the second", () => {
    const { tranches } = run([QUALIFIED_2000], rwParams({ horizonYears: 2, waitYears: 1 }));
    expect(tranches).toHaveLength(2);
    expect(tranches[0]).toMatchObject({ year: 2026, saleDate: "2026-11-30", shares: 1500, reason: "cap" });
    expect(tranches[0].fractionOfHeld).toBeCloseTo(0.75, 9);
    expect(tranches[1]).toMatchObject({ year: 2027, saleDate: "2027-01-01", shares: 500, reason: "sellable" });
  });

  const two = [
    dossierRsu({ id: "L1", shares: 1000, vestPricePerShare: 300, currentPricePerShare: 300, availableFromDate: "2026-01-01" }),
    dossierRsu({ id: "L2", shares: 1000, vestPricePerShare: 100, currentPricePerShare: 300, availableFromDate: "2026-01-01" }),
  ];

  it("RW-2: FIFO sells the high-basis lot first; low-acquisition-first sells the low-basis lot first", () => {
    const fifo = run(two, rwParams({ horizonYears: 1, waitYears: 0, ordering: "fifo" })).tranches;
    expect(fifo).toHaveLength(1);
    expect(fifo[0]).toMatchObject({ lotId: "L1", shares: 1000 });

    const lowFirst = run(two, rwParams({ horizonYears: 1, waitYears: 0, ordering: "lowAcquisitionFirst" })).tranches;
    expect(lowFirst.map((tranche) => [tranche.lotId, tranche.shares])).toEqual([
      ["L2", 1000],
      ["L1", 666.666666],
    ]);
    expect(lowFirst.every((tranche) => tranche.year === 2026)).toBe(true);
  });

  it("RW-2b: the earlier sale date is ordered first under both orderings", () => {
    const dated = [
      dossierRsu({ id: "L1", shares: 1000, vestPricePerShare: 100, currentPricePerShare: 300, availableFromDate: "2026-12-15" }),
      dossierRsu({ id: "L2", shares: 1000, vestPricePerShare: 300, currentPricePerShare: 300, availableFromDate: "2026-11-30" }),
    ];
    const fifo = run(dated, rwParams({ horizonYears: 1, waitYears: 0, ordering: "fifo" })).tranches;
    const lowFirst = run(dated, rwParams({ horizonYears: 1, waitYears: 0, ordering: "lowAcquisitionFirst" })).tranches;
    expect(fifo).toEqual(lowFirst);
    expect(fifo.map((tranche) => tranche.lotId)).toEqual(["L2"]);
  });
});

describe("buildSchedule, waiting strategies (RW-4, RW-5, RW-17, RW-28)", () => {
  it("RW-4 (B1): the qualified lot sells whole at its anchor, the cap ignored", () => {
    const { tranches } = run([QUALIFIED_2000], rwParams(), "waitLiquidateAll");
    expect(tranches).toEqual([
      expect.objectContaining({ year: 2029, saleDate: "2029-01-01", shares: 2000, reason: "waiting" }),
    ]);
  });

  it("RW-5 (B2): capped sales from the anchor year, then the rest", () => {
    const { tranches } = run([QUALIFIED_2000], rwParams(), "waitThenCapped");
    expect(tranches.map((tranche) => [tranche.year, tranche.shares, tranche.reason])).toEqual([
      [2029, 1500, "waiting"],
      [2030, 500, "sellable"],
    ]);
  });

  it("RW-17: the display ledger holds the projected sales and ends empty", () => {
    const { ledger } = run([QUALIFIED_2000], rwParams(), "waitThenCapped");
    expect(ledger).toEqual([
      {
        lotId: "Q",
        heldShares: 2000,
        soldProjected: { 2029: 1500, 2030: 500 },
        remainingAtEnd: 0,
      },
    ]);
  });

  it("RW-28: each tranche of one holding anchors on its own sellable date", () => {
    const lots = [
      dossierRsu({ id: "T1", shares: 1000, vestPricePerShare: 200, currentPricePerShare: 200, vestDate: "2028-06-15", availableFromDate: "2029-06-15" }),
      dossierRsu({ id: "T2", shares: 1000, vestPricePerShare: 200, currentPricePerShare: 200, vestDate: "2030-06-15", availableFromDate: "2031-06-15" }),
    ];
    const { tranches } = run(lots, rwParams(), "waitThenCapped");
    expect(tranches.map((tranche) => [tranche.lotId, tranche.year, tranche.saleDate])).toEqual([
      ["T1", 2032, "2032-06-15"],
      ["T2", 2034, "2034-06-15"],
    ]);
  });
});

describe("per-type policy (RW-13, RW-23)", () => {
  const espp = dossierEspp({ id: "E", shares: 1000, currentPricePerShare: 150, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01" });
  const nonQualified = dossierRsu({ id: "N", shares: 1000, isQualified: false, currentPricePerShare: 150, availableFromDate: "2026-03-01" });

  it("RW-13: ESPP and non-qualified RSU sell whole in 2026 and use no room", () => {
    const { tranches } = run([espp, nonQualified, QUALIFIED_2000], rwParams({ horizonYears: 2, waitYears: 1 }));
    const perType = tranches.filter((tranche) => tranche.lotId !== "Q");
    expect(perType.map((tranche) => [tranche.lotId, tranche.year, tranche.shares, tranche.reason])).toEqual([
      ["E", 2026, 1000, "perTypePolicy"],
      ["N", 2026, 1000, "perTypePolicy"],
    ]);
    expect(sumOf(tranches, "Q")).toBe(2000);
    expect(tranches.find((tranche) => tranche.lotId === "Q" && tranche.year === 2026)?.shares).toBe(1500);
  });

  it("D1: a per-type sale is recorded before the qualified greedy and leaves the room untouched", () => {
    const { tranches } = run([QUALIFIED_2000, espp], rwParams({ horizonYears: 1, waitYears: 0 }));
    expect(tranches.map((tranche) => [tranche.lotId, tranche.shares, tranche.reason])).toEqual([
      ["E", 1000, "perTypePolicy"],
      ["Q", 1500, "cap"],
    ]);
  });

  it("RW-23 (B1): the ESPP sells in 2026 while the qualified lot waits to 2029", () => {
    const { tranches } = run([QUALIFIED_2000, espp], rwParams(), "waitLiquidateAll");
    expect(tranches.map((tranche) => [tranche.lotId, tranche.year, tranche.reason])).toEqual([
      ["E", 2026, "perTypePolicy"],
      ["Q", 2029, "waiting"],
    ]);
  });
});

describe("reason refreshWindow (D7)", () => {
  it("a refresh tranche sold in the last horizon year is labelled refreshWindow, the others are not", () => {
    const refresh = { annualGrantValueEur: 120000, referencePricePerShare: 200 };
    const params = rwParams({ refresh });
    const { lots } = refreshLots(runwayDefaultsOf(RULES).refreshCadence, params, ctx);
    const { tranches } = buildSchedule(lots, params, RULES, ctx, "regular");
    const lastYear = tranches.filter((tranche) => tranche.year === 2035);
    expect(lastYear.length).toBeGreaterThan(0);
    expect(lastYear.every((tranche) => tranche.reason === "refreshWindow")).toBe(true);
    expect(tranches.filter((tranche) => tranche.year < 2035).some((tranche) => tranche.reason === "refreshWindow")).toBe(false);
  });
});

describe("invariants (RW-15, RW-16, RW-18)", () => {
  it("RW-15: the held shares are shares minus the dossier's soldShares", () => {
    const lot = dossierRsu({ id: "Q", shares: 2000, soldShares: 500, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" });
    const { tranches, ledger } = run([lot]);
    expect(ledger[0].heldShares).toBe(1500);
    expect(sumOf(tranches, "Q")).toBeCloseTo(1500, 9);
  });

  it("RW-16: no lot is sold beyond its held shares, under any strategy", () => {
    const lots = [QUALIFIED_2000, dossierEspp({ id: "E", shares: 500, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01" })];
    const strategies: Strategy[] = ["regular", "waitLiquidateAll", "waitThenCapped"];
    for (const strategy of strategies) {
      const { tranches, ledger } = run(lots, rwParams(), strategy);
      for (const entry of ledger) {
        expect(sumOf(tranches, entry.lotId)).toBeLessThanOrEqual(entry.heldShares + 1e-6);
      }
    }
  });

  it("RW-18: the engine copies are not mutated and the engine accepts the calendar as sales", () => {
    const lots = [QUALIFIED_2000];
    const before = JSON.stringify(lots);
    const { tranches } = run(lots, rwParams(), "waitThenCapped");
    expect(JSON.stringify(lots)).toBe(before);
    expect(lots[0].lot.soldShares).toBe(0);
    const plan = simulatePlan(input(lots.map((entry) => entry.lot), salesOf(tranches, lots), rwCtx()), resolve);
    expect(plan.length).toBeGreaterThan(0);
  });
});

describe("RW-18b: a refresh tranche sold above its vest price (D9)", () => {
  // The tranche is the cliff of grant 2027 as refreshTranches builds it: 30 000 at 200 = 150 shares, vest 2028-06-15.
  const params = rwParams({ refresh: { annualGrantValueEur: 120000, referencePricePerShare: 200 } });
  const cliff = refreshTranches(2027, runwayDefaultsOf(RULES).refreshCadence, params, ctx)[0];
  const sold220: EngineLot = { ...cliff, lot: { ...cliff.lot, currentPricePerShare: 220 } };

  it("the tranche is sellable 2029-06-15 and sells whole", () => {
    expect(cliff.lot).toMatchObject({ shares: 150, vestDate: "2028-06-15", availableFromDate: "2029-06-15" });
    const { tranches } = run([sold220], params);
    expect(tranches).toEqual([expect.objectContaining({ year: 2029, shares: 150, reason: "sellable" })]);
  });

  it("the acquisition gain is shares x vest (30 000), the D19 gain is shares x (sale - vest) (3 000)", () => {
    const lot = sold220.lot as RsuLot;
    expect(qualifiedBase(lot, 150, 220, RULES)).toBeCloseTo(30000, 2);
    expect(capitalGainOnSale(lot, 150, 220, RULES)).toBeCloseTo(3000, 2);
  });
});

describe("ledger guard", () => {
  it("refuses a sale beyond the held shares", () => {
    const ledger = run([QUALIFIED_2000]).ledger;
    expect(() => recordSale(ledger, "Q", 2026, 2001)).toThrow(/exceeds/);
  });
});

describe("refresh shares under a binding room (integer floor, H39)", () => {
  // Room 20 050 at a basis of 200 per share leaves 100.25 shares: a dossier lot sells 100.25, a refresh tranche 100.
  const base = { id: "X", shares: 150, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" };
  const params = rwParams({ horizonYears: 2, waitYears: 1, targetAnnualAcquisitionGain: 20050 });

  it("the dossier lot keeps the fraction, the refresh tranche is floored to an integer", () => {
    const dossier = run([dossierRsu({ ...base })], params).tranches;
    expect(dossier[0]).toMatchObject({ year: 2026, reason: "cap" });
    expect(dossier[0].shares).toBeCloseTo(100.25, 6);

    const refresh: EngineLot = { lot: dossierRsu({ ...base }).lot, origin: "refresh" };
    const tranches = run([refresh], params).tranches;
    expect(tranches[0]).toMatchObject({ year: 2026, shares: 100, reason: "cap" });
  });
});

describe("zero vest price (§5 base-0 rule)", () => {
  it("a lot with no acquisition gain is sold whole and uses no room", () => {
    const zeroBasis = dossierRsu({ id: "A", shares: 1000, vestPricePerShare: 0, currentPricePerShare: 300, availableFromDate: "2026-01-01" });
    const capped = dossierRsu({ id: "B", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" });
    const { tranches } = run([zeroBasis, capped], rwParams({ horizonYears: 1, waitYears: 0 }));
    expect(tranches.map((tranche) => [tranche.lotId, tranche.shares, tranche.reason])).toEqual([
      ["A", 1000, "sellable"],
      ["B", 1500, "cap"],
    ]);
  });
});

describe("per-type candidate order (§5, D19 routing on input order)", () => {
  // Same sale date. The non-qualified RSU "A" has vest 300, the ESPP "Z" has no vest (0): low-acquisition-first
  // puts the ESPP first, FIFO keeps the id order.
  const rsuA = dossierRsu({ id: "A", isQualified: false, shares: 1000, vestPricePerShare: 300, currentPricePerShare: 150, availableFromDate: "2026-03-01" });
  const esppZ = dossierEspp({ id: "Z", shares: 1000, currentPricePerShare: 150, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01" });

  it("FIFO orders the tied per-type sales by id", () => {
    const ids = run([esppZ, rsuA], rwParams({ horizonYears: 1, waitYears: 0 })).tranches.map((tranche) => tranche.lotId);
    expect(ids).toEqual(["A", "Z"]);
  });

  it("low-acquisition-first orders them by vest price, like the qualified lots", () => {
    const params = rwParams({ horizonYears: 1, waitYears: 0, ordering: "lowAcquisitionFirst" });
    const ids = run([esppZ, rsuA], params).tranches.map((tranche) => tranche.lotId);
    expect(ids).toEqual(["Z", "A"]);
  });
});

describe("RW-18, engine half: the projection never touches the engine copies", () => {
  // Payroll ESPP sold at its market value (100): zero cession gain, so the year's tax can only move
  // if the engine copy's share count changed.
  const espp = dossierEspp({ id: "E", shares: 1000, currentPricePerShare: 100, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01" });
  const ctxPayroll = rwCtx({ esppExcludedFromGrossIncome: true });
  const params = rwParams({ horizonYears: 2, waitYears: 1 });

  it("the budget and the acquisition-year income equal a run with no projected sales", () => {
    const budgetBefore = performanceBudgetLeft(espp.lot, 0, RULES);
    const { tranches } = run([espp], params);
    expect(tranches).toEqual([expect.objectContaining({ year: 2026, shares: 1000, reason: "perTypePolicy" })]);
    const withSales = simulatePlan(input([espp.lot], salesOf(tranches, [espp]), ctxPayroll), resolve);
    const noSales = simulatePlan(input([espp.lot], [], ctxPayroll), resolve);
    expect(pfu(withSales, 2026).salaryBase).toBeCloseTo(pfu(noSales, 2026).salaryBase, 2);
    expect(pfu(withSales, 2026).totalTax).toBeCloseTo(pfu(noSales, 2026).totalTax, 2);
    expect(performanceBudgetLeft(espp.lot, 0, RULES)).toBe(budgetBefore);
  });

  it("probe: accumulating the projected sales into soldShares makes the engine refuse the input", () => {
    const { tranches } = run([espp], params);
    const accumulated = { ...espp.lot, soldShares: 1000 };
    expect(() => simulatePlan(input([accumulated], salesOf(tranches, [espp]), ctxPayroll), resolve))
      .toThrow(/cumulative sales exceed/);
  });
});

// Plan mode (optimizer design §6.2): the `plan` argument bypasses the strategy semantics; OPT-2/OPT-17 land here.
describe("buildSchedule, plan mode (optimizer design §4.1, §6.2)", () => {
  // RW-1 lot: 2 000 shares, vest 200, sellable 2026-01-01, the runway default session (2026-11-30).
  const planOf = (
    paceByYear: ReadonlyMap<number, number | "all" | "palier">,
    perTypeSaleDate: ReadonlyMap<string, string | null>,
    maxYearShare: number | null = null,
  ): PlanVector => ({ paceByYear, perTypeSaleDate, maxYearShare });
  const noPerType = new Map<string, string | null>();

  it("OPT-2 (schedule level): pace 1 in 2026 and 2027 reproduces the regular tranches with reason optimized", () => {
    const plan = planOf(new Map([[2026, 1], [2027, 1]]), noPerType);
    const { tranches } = buildSchedule([QUALIFIED_2000], rwParams(), RULES, ctx, "regular", plan);
    expect(tranches.map((t) => [t.year, t.saleDate, t.shares, t.reason])).toEqual([
      [2026, "2026-11-30", 1500, "optimized"],
      [2027, "2027-01-01", 500, "optimized"],
    ]);
  });

  it("OPT-17: with waitYears > 0 the first plan-mode sale date is saleDateIn(availableFromDate, y), never the B1/B2 anchor", () => {
    const plan = planOf(new Map([[2026, 1]]), noPerType);
    const { tranches } = buildSchedule([QUALIFIED_2000], rwParams({ waitYears: 3 }), RULES, ctx, "waitThenCapped", plan);
    expect(tranches[0]).toMatchObject({ year: 2026, saleDate: "2026-11-30" });
    // Never the B2 anchor (sellable + 3 years = 2029), even when waitYears is set.
    expect(tranches.every((t) => t.saleDate < "2029-01-01")).toBe(true);
  });

  it("an absent pace behaves as pace 0 (no qualified sale)", () => {
    const { tranches } = buildSchedule([QUALIFIED_2000], rwParams(), RULES, ctx, "regular", planOf(new Map(), noPerType));
    expect(tranches).toHaveLength(0);
  });

  it("the \"all\" pace sells the whole held pool in one year, ignoring the room", () => {
    const plan = planOf(new Map([[2026, "all"]]), noPerType);
    const { tranches } = buildSchedule([QUALIFIED_2000], rwParams(), RULES, ctx, "regular", plan);
    expect(tranches.map((t) => [t.year, t.shares, t.reason])).toEqual([[2026, 2000, "optimized"]]);
  });

  it("the \"palier\" pace sells exactly floor(m · S_y) backlog shares: 500 in 2026, 375 in 2027", () => {
    const fPal = dossierRsu({
      id: "FPAL", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200,
      grantDate: "2023-03-01", vestDate: "2024-03-01", availableFromDate: "2026-01-01",
    });
    const plan = planOf(new Map([[2026, "palier"], [2027, "palier"]]), noPerType, 0.25);
    const { tranches } = buildSchedule([fPal], rwParams(), RULES, ctx, "regular", plan);
    expect(tranches.map((t) => [t.year, t.saleDate, t.shares])).toEqual([
      [2026, "2026-11-30", 500],
      [2027, "2027-01-01", 375],
    ]);
    expect(tranches.every((t) => t.reason === "optimized")).toBe(true);
  });

  it("the palier ignores lots acquired in y (F-3): a fresh 2027 lot is not sold by the 2027 palier step", () => {
    const backlog = dossierRsu({
      id: "B", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200,
      grantDate: "2023-03-01", vestDate: "2024-03-01", availableFromDate: "2026-01-01",
    });
    const fresh = dossierRsu({
      id: "F", shares: 100, vestPricePerShare: 200, currentPricePerShare: 200,
      grantDate: "2026-03-01", vestDate: "2027-03-01", availableFromDate: "2027-06-01",
    });
    const plan = planOf(new Map([[2027, "palier"]]), noPerType, 0.25);
    const { tranches } = buildSchedule([backlog, fresh], rwParams(), RULES, ctx, "regular", plan);
    expect(tranches.map((t) => [t.lotId, t.shares])).toEqual([["B", 500]]);
  });

  it("a per-type lot sells whole on its mapped date, exactly that date, with reason optimized", () => {
    const espp = dossierEspp({
      id: "E", shares: 1000, currentPricePerShare: 150, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01",
    });
    const plan = planOf(new Map(), new Map([["E", "2028-05-02"]]));
    const { tranches } = buildSchedule([espp], rwParams(), RULES, ctx, "regular", plan);
    expect(tranches.map((t) => [t.year, t.saleDate, t.shares, t.reason])).toEqual([
      [2028, "2028-05-02", 1000, "optimized"],
    ]);
  });

  it("a per-type lot mapped to null is never sold", () => {
    const espp = dossierEspp({
      id: "E", shares: 1000, currentPricePerShare: 150, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01",
    });
    const plan = planOf(new Map([[2026, 1]]), new Map([["E", null]]));
    const { tranches } = buildSchedule([espp, QUALIFIED_2000], rwParams({ horizonYears: 2, waitYears: 1 }), RULES, ctx, "regular", plan);
    expect(tranches.every((t) => t.lotId !== "E")).toBe(true);
  });

  it("boundary (R5): a plan without a per-type entry, a palier pace without maxYearShare, and a bad pace are refused", () => {
    const espp = dossierEspp({
      id: "E", shares: 1000, currentPricePerShare: 150, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01",
    });
    const missing = planOf(new Map(), new Map());
    expect(() => buildSchedule([espp], rwParams(), RULES, ctx, "regular", missing)).toThrow(/perTypeSaleDate/);
    const palierNoShare = planOf(new Map([[2026, "palier"]]), noPerType, null);
    expect(() => buildSchedule([QUALIFIED_2000], rwParams(), RULES, ctx, "regular", palierNoShare)).toThrow(/maxYearShare/);
    const negativePace = planOf(new Map([[2026, -0.5]]), noPerType);
    expect(() => buildSchedule([QUALIFIED_2000], rwParams(), RULES, ctx, "regular", negativePace)).toThrow(/pace/);
    const badShare = planOf(new Map([[2026, "palier"]]), noPerType, 1.5);
    expect(() => buildSchedule([QUALIFIED_2000], rwParams(), RULES, ctx, "regular", badShare)).toThrow(/maxYearShare/);
  });
});
