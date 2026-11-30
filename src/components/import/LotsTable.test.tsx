import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EtradeImportResult, Tracked } from "../../io/etrade";
import { createFxStore, type FxStore } from "../../fx/store";
import type { FxRate } from "../../fx/types";
import LotsTable from "./LotsTable";
import { rateLegend } from "./UsdFigure";

// The sources of src/io, read as text: the D3 boundary is a fact about imports, checked where it is written.
const IO_SOURCES = import.meta.glob("../../io/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const FX_SOURCES = import.meta.glob("../../fx/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const GUARD = "non simulable tant que non convertie au dossier";

const TODAY = "2026-11-30";

function tracked<T>(value: T | null): Tracked<T> {
  return { value, proposal: null, status: "imported", source: "test" };
}

// Provider GET answered with a fixed ECB rate: the response date echoes the requested one. Each GET is
// recorded as "CUR|date", read from the provider route and the date query parameter.
function fetchRecording(rate: number) {
  const calls: string[] = [];
  const stub = vi.fn(async (input: string | URL) => {
    const url = new URL(String(input));
    const currency = (url.pathname.split("/rate/")[1] ?? "").split("/")[0].toUpperCase();
    const date = url.searchParams.get("date") ?? "";
    calls.push(`${currency}|${date}`);
    return new Response(JSON.stringify({ date, base: "USD", quote: "EUR", rate }), { status: 200, headers: { "content-type": "application/json" } });
  });
  return { stub, calls };
}

// A manual-required cell: no value, the proposal shown as a suggestion only.
function proposed(value: number): Tracked<number> {
  return { value: null, proposal: value, status: "manual-required", source: "test" };
}

function storeWith(fetchStub: unknown): FxStore {
  return createFxStore({ todayIso: TODAY, fetch: fetchStub as typeof fetch });
}

// One vested USD RSU lot, as the E*TRADE mapper returns it (every imported lot is USD, Q5).
function usdResult(): EtradeImportResult {
  return {
    horizonStartYear: 2026,
    accountPricePerShare: tracked(95),
    rsuLots: [
      {
        grantNumber: "GR-1",
        vestDate: "2025-02-01",
        shares: 300,
        soldBeforeHorizon: 0,
        sellableFromDate: tracked("2025-02-01"),
        vestPricePerShare: tracked(70),
        grantDate: tracked("2024-02-01"),
        currentPricePerShare: tracked(95),
        isQualified: tracked(true),
        status: "vested",
      },
    ],
    // One ESPP lot with a non-null market value at its purchase date (the ESPP branch of importPairs).
    esppLots: [
      {
        purchaseDate: "2025-06-30",
        shares: 100,
        soldBeforeHorizon: 0,
        sellableFromDate: tracked("2026-06-30"),
        purchasePricePerShare: tracked(70),
        marketValueAtPurchasePerShare: tracked(80),
        offeringStartFmv: tracked(60),
        discountTaxedViaPayroll: tracked(false),
      },
    ],
    sales: [],
    preHorizonSales: [],
    residuals: [],
    realizedGains: [],
    rejected: [],
    checks: [],
    conflicts: [],
    dropped: [],
  };
}

describe("import preview (LotsTable)", () => {
  it("requests only the displayed cell pairs, at their own dates", async () => {
    const { stub, calls } = fetchRecording(0.5);
    render(<LotsTable result={usdResult()} fx={storeWith(stub)} />);
    // The three displayed cells: RSU vest price, RSU current price (today), ESPP market value (purchase date).
    expect(await screen.findByText(/40,00/)).toBeInTheDocument();
    expect(await screen.findByText(/47,50/)).toBeInTheDocument();
    expect(await screen.findByText(/35,00/)).toBeInTheDocument();
    expect([...calls].sort()).toEqual(["USD|2025-02-01", "USD|2025-06-30", `USD|${TODAY}`]);
  });

  it("shows the EUR figure and the rate with its effective date for a converted cell", async () => {
    const { stub } = fetchRecording(0.5);
    render(<LotsTable result={usdResult()} fx={storeWith(stub)} />);
    expect(await screen.findByText(/35,00/)).toBeInTheDocument();
    expect(await screen.findByText(/47,50/)).toBeInTheDocument();
    expect(screen.getAllByText(/taux BCE/).length).toBeGreaterThan(0);
    // The imported USD amount stays visible beside the EUR figure (verification table, R17).
    expect(screen.getByText((_, el) => el?.tagName === "P" && /^importé\s*:\s*70,00/.test(el.textContent ?? ""))).toBeInTheDocument();
  });

  it("shows a proposal as a raw USD suggestion, never as an EUR figure, and requests no pair for it", async () => {
    const { stub, calls } = fetchRecording(0.5);
    const result = usdResult();
    // Unvested: the mapper proposal is applied as a proposal (propose); a vested tranche takes the account price instead.
    result.rsuLots[0] = { ...result.rsuLots[0], vestPricePerShare: proposed(70), status: "unvested" };
    render(<LotsTable result={result} fx={storeWith(stub)} />);
    expect(screen.getByText(/prix proposé = valeur comptable actuelle/)).toBeInTheDocument();
    expect(screen.getByText(/70,00/)).toBeInTheDocument();
    // 70 at 0.5 would read 35,00 €: that figure must not appear for the proposal.
    expect(await screen.findByText(/47,50/)).toBeInTheDocument();
    expect(screen.queryByText(/35,00/)).toBeNull();
    expect(calls).not.toContain("USD|2025-02-01");
  });

  it("words each rate legend variant: manual, provisional, weekday not quoted, published", () => {
    const base: FxRate = { currency: "USD", rate: 0.9, requestedDate: "2026-11-28", effectiveDate: "2026-11-28", basis: "spotAtDate", source: "ecb", provenance: "fetched", provisional: false };
    expect(rateLegend({ ...base, source: "manual", provenance: "manual" }, TODAY)).toContain("saisi manuellement");
    expect(rateLegend({ ...base, provisional: true, requestedDate: TODAY, effectiveDate: "2026-11-27" }, TODAY)).toContain("dernier taux publié");
    expect(rateLegend({ ...base, requestedDate: "2026-11-28", effectiveDate: "2026-11-27" }, TODAY)).toContain("jour non coté");
    expect(rateLegend(base, TODAY)).toBe("taux BCE du 28/11/2026");
  });

  it("shows the gross USD figure and a pending label while the rate is in flight", () => {
    const stub = vi.fn(() => new Promise<Response>(() => undefined));
    render(<LotsTable result={usdResult()} fx={storeWith(stub)} />);
    expect(screen.getByText(/70,00/)).toBeInTheDocument();
    expect(screen.getAllByText(/conversion en attente/).length).toBeGreaterThan(0);
  });

  it("excludes a future date with its reason and requests no rate for it", async () => {
    const { stub, calls } = fetchRecording(0.5);
    const result = usdResult();
    result.rsuLots[0] = { ...result.rsuLots[0], vestDate: "2099-01-01" };
    render(<LotsTable result={result} fx={storeWith(stub)} />);
    expect(await screen.findByText("date future : taux non publié")).toBeInTheDocument();
    await waitFor(() => expect(calls).toContain(`USD|${TODAY}`));
    expect(calls.some((key) => key.startsWith("USD|2099"))).toBe(false);
  });

  it("requests no pair for a null value", async () => {
    const { stub, calls } = fetchRecording(0.5);
    const result = usdResult();
    result.rsuLots[0] = { ...result.rsuLots[0], vestPricePerShare: tracked<number>(null) };
    render(<LotsTable result={result} fx={storeWith(stub)} />);
    await waitFor(() => expect(calls).toContain(`USD|${TODAY}`));
    expect(calls).not.toContain("USD|2025-02-01");
  });

  it("names the USD lots as not simulable until converted to the dossier, with the simulation not wired", () => {
    render(<LotsTable result={usdResult()} fx={storeWith(vi.fn(() => new Promise<Response>(() => undefined)))} />);
    const note = screen.getByText(new RegExp(GUARD));
    expect(note.textContent).toContain("les montants affichés sont convertis en EUR à l’affichage (une proposition reste en USD), le lot ajouté garde sa devise");
    expect(note.textContent).not.toContain("à l’ajout ;");
    expect(note.textContent).toContain("simulation non branchée");
    expect(note.textContent).toContain("GR-1");
  });
  it("keeps src/fx free of src/io imports", () => {
    const files = Object.entries(FX_SOURCES);
    expect(files.length).toBeGreaterThan(0);
    for (const [path, source] of files) {
      expect(source, path).not.toMatch(/from\s+["'][^"']*io\//);
    }
  });

  it("keeps src/io free of src/fx imports and gives assemble no FX parameter", () => {
    const files = Object.entries(IO_SOURCES);
    expect(files.length).toBeGreaterThan(0);
    for (const [path, source] of files) {
      expect(source, path).not.toMatch(/from\s+["'][^"']*fx\//);
    }
    const assemble = Object.entries(IO_SOURCES).find(([path]) => path.endsWith("assemble.ts"));
    expect(assemble).toBeDefined();
    const signature = assemble?.[1].match(/export function assembleEtradeImport\(([^)]*)\)/)?.[1] ?? "";
    expect(signature).not.toMatch(/fx|todayIso/i);
  });
});
