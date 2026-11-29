import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DEMO_LOTS } from "../data/demo";
import { RULES } from "../data/defaults";
import type { RsuLot } from "../types/domain";
import { usePortfolio } from "./usePortfolio";

const lot = (id: string): RsuLot => ({
  id, label: id, holder: "client", currency: "EUR", kind: "RSU", status: "vested", isQualified: true,
  shares: 10, soldShares: 0, grantDate: "2024-01-01", vestDate: "2025-01-01", availableFromDate: "2025-01-01",
  ageDate: null, purchasePricePerShare: null, plannedSaleYear: null, vestPricePerShare: 10,
  currentPricePerShare: 12,
});

describe("usePortfolio", () => {
  it("starts with no lots and the rules' reinvestment yields", () => {
    const { result } = renderHook(() => usePortfolio());
    expect(result.current.lots).toEqual([]);
    expect(result.current.clientContext.yields).toEqual(RULES.yieldDefaults);
    // Pinned independently of the rules file: a silent change of the defaults must fail here.
    expect(result.current.clientContext.yields).toEqual({ securePct: 0.03, mediumPct: 0.05, riskyPct: 0.07 });
  });

  it("adds, updates and removes lots by id", () => {
    const { result } = renderHook(() => usePortfolio());
    act(() => result.current.addLot(lot("a")));
    act(() => result.current.addLot(lot("b")));
    expect(result.current.lots.map((entry) => entry.id)).toEqual(["a", "b"]);

    act(() => result.current.updateLot({ ...lot("a"), shares: 99 }));
    expect(result.current.lots[0].shares).toBe(99);
    expect(result.current.lots).toHaveLength(2);

    act(() => result.current.removeLot("a"));
    expect(result.current.lots.map((entry) => entry.id)).toEqual(["b"]);
  });

  it("ignores an update for an unknown id", () => {
    const { result } = renderHook(() => usePortfolio());
    act(() => result.current.addLot(lot("a")));
    act(() => result.current.updateLot(lot("ghost")));
    expect(result.current.lots.map((entry) => entry.id)).toEqual(["a"]);
  });

  it("replaces the client context", () => {
    const { result } = renderHook(() => usePortfolio());
    act(() => result.current.setClientContext({ ...result.current.clientContext, annualGrossIncome: 50000 }));
    expect(result.current.clientContext.annualGrossIncome).toBe(50000);
  });

  it("loads the demo dossier and resets everything else", () => {
    const { result } = renderHook(() => usePortfolio());
    act(() => result.current.addLot(lot("a")));
    act(() => result.current.resetDemo());
    expect(result.current.lots).toEqual(DEMO_LOTS);
    expect(result.current.clientContext.annualGrossIncome).toBe(180000);
  });

  it("commits an import: appends the lots and sales, marks the lots as imported, and keeps manual lots editable", () => {
    const { result } = renderHook(() => usePortfolio());
    act(() => result.current.addLot(lot("manual-1")));
    act(() => result.current.commitImport({ lots: [lot("imp-1"), lot("imp-2")], sales: [{ lotId: "imp-1", saleDate: "2026-06-01", shares: 2, salePricePerShare: 30 }], context: null }));
    expect(result.current.lots.map((entry) => entry.id)).toEqual(["manual-1", "imp-1", "imp-2"]);
    expect(result.current.sales).toHaveLength(1);
    expect([...result.current.importedIds]).toEqual(["imp-1", "imp-2"]);
  });

  it("skips an incoming lot whose id already exists, reports it, and never appends a duplicate id", () => {
    const { result } = renderHook(() => usePortfolio());
    act(() => result.current.addLot(lot("taken")));
    let outcome: ReturnType<typeof result.current.commitImport> | undefined;
    act(() => {
      outcome = result.current.commitImport({ lots: [lot("taken"), lot("fresh")], sales: [{ lotId: "taken", saleDate: "2026-06-01", shares: 1, salePricePerShare: 30 }], context: null });
    });
    expect(outcome).toEqual({ added: ["fresh"], skipped: ["taken"] });
    expect(result.current.lots.map((entry) => entry.id)).toEqual(["taken", "fresh"]);
    expect(result.current.sales).toEqual([]);
    expect([...result.current.importedIds]).toEqual(["fresh"]);
  });

  it("never appends a duplicate id when two commits run in one batch (the second sees the first)", () => {
    const { result } = renderHook(() => usePortfolio());
    const outcomes: ReturnType<typeof result.current.commitImport>[] = [];
    act(() => {
      outcomes.push(result.current.commitImport({ lots: [lot("twice")], sales: [], context: null }));
      outcomes.push(result.current.commitImport({ lots: [lot("twice")], sales: [], context: null }));
    });
    expect(outcomes[0]).toEqual({ added: ["twice"], skipped: [] });
    expect(outcomes[1]).toEqual({ added: [], skipped: ["twice"] });
    expect(result.current.lots.map((entry) => entry.id)).toEqual(["twice"]);
  });

  it("replaces the client context on import only when the commit carries one, and resets the import state on demo load", () => {
    const { result } = renderHook(() => usePortfolio());
    const context = { ...result.current.clientContext, annualGrossIncome: 90000 };
    act(() => result.current.commitImport({ lots: [lot("imp-1")], sales: [], context }));
    expect(result.current.clientContext.annualGrossIncome).toBe(90000);
    act(() => result.current.resetDemo());
    expect(result.current.sales).toEqual([]);
    expect(result.current.importedIds.size).toBe(0);
  });
});
