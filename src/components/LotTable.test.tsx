import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { RsuLot } from "../types/domain";
import LotTable from "./LotTable";

// Every value below is fabricated.
function lot(id: string): RsuLot {
  return {
    id, label: id, holder: "client", currency: "EUR", kind: "RSU", status: "vested", isQualified: true,
    shares: 10, soldShares: 0, grantDate: "2024-01-01", vestDate: "2025-01-01", availableFromDate: "2025-01-01",
    ageDate: null, purchasePricePerShare: null, plannedSaleYear: null, vestPricePerShare: 10, currentPricePerShare: 12,
  } as RsuLot;
}

describe("LotTable read-only imported lots (B5)", () => {
  it("shows an imported lot read-only, and keeps the edit action on a manual lot", () => {
    const lots = [lot("imported-1"), lot("manual-1")];
    // EUR lots are their own converted view (FX §4.4: same reference, no rate).
    const reported = new Map(lots.map((entry) => [entry.id, { status: "converted" as const, lot: entry, original: null, reason: null }]));
    render(<LotTable lots={lots} reported={reported} importedIds={new Set(["imported-1"])} onEdit={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getAllByText("lot importé — lecture seule")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Modifier" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Supprimer" })).toHaveLength(2);
  });

  it("renders each persisted hypothesis of a lot as a visible line, and nothing extra for a lot without one (A7)", () => {
    const hypothesised = { ...lot("imported-2"), hypotheses: [
      { subject: "GR-1", field: "isQualified", kind: "hypothese", fiscal: true, notice: "Qualification non connue : attribution traitée comme non qualifiée." },
      { subject: "GR-1:2025-01-01", field: "vestPricePerShare", kind: "propose", fiscal: true, notice: "prix proposé = valeur comptable actuelle." },
    ] } as RsuLot;
    const lots = [hypothesised, lot("plain-1")];
    const reported = new Map(lots.map((entry) => [entry.id, { status: "converted" as const, lot: entry, original: null, reason: null }]));
    render(<LotTable lots={lots} reported={reported} importedIds={new Set(["imported-2"])} onEdit={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getAllByText(/^hypothèse fiscale : Qualification non connue/)).toHaveLength(1);
    expect(screen.getAllByText(/^proposée fiscale : prix proposé/)).toHaveLength(1);
    expect(screen.getAllByText(/^(hypothèse|proposée)/)).toHaveLength(2);
  });

  it("drops the fiscal marker for a non-fiscal entry (F5)", () => {
    const hypothesised = { ...lot("imported-3"), hypotheses: [
      { subject: "2023", field: "capitalGains", kind: "hypothese", fiscal: false, notice: "Plus-values non calculées par l’import." },
    ] } as RsuLot;
    const reported = new Map([[hypothesised.id, { status: "converted" as const, lot: hypothesised, original: null, reason: null }]]);
    render(<LotTable lots={[hypothesised]} reported={reported} onEdit={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getAllByText("hypothèse : Plus-values non calculées par l’import.")).toHaveLength(1);
    expect(screen.queryByText(/fiscale/)).toBeNull();
  });
});
