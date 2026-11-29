import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EtradeImportResult, Tracked } from "../../io/etrade";
import LotsTable from "./LotsTable";

// The sources of src/io, read as text: the D3 boundary is a fact about imports, checked where it is written.
const IO_SOURCES = import.meta.glob("../../io/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const GUARD = "non simulable tant que non convertie au dossier";

function tracked<T>(value: T): Tracked<T> {
  return { value, proposal: null, status: "imported", source: "test" };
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
    esppLots: [],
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("import preview (LotsTable)", () => {
  it("issues no request when the preview renders", () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error("réseau interdit")));
    vi.stubGlobal("fetch", fetchSpy);
    render(<LotsTable result={usdResult()} />);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("names the USD lots as not simulable until converted to the dossier, with the simulation not wired", () => {
    render(<LotsTable result={usdResult()} />);
    const note = screen.getByText(new RegExp(GUARD));
    expect(note.textContent).toContain("la conversion FX se fait à l’ajout");
    expect(note.textContent).toContain("simulation non branchée");
    expect(note.textContent).toContain("GR-1");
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
