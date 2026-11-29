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
});
