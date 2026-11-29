import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePortfolio } from "../../hooks/usePortfolio";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "../../io/etrade";
import ImportCompletion from "./ImportCompletion";

// Every value below is fabricated. The result is hand-built: the workbook path is covered by the mapper and view tests.
function tracked<T>(value: T | null, status: Tracked<T>["status"] = "imported", proposal: T | null = null): Tracked<T> {
  return { value, proposal, status, source: "fabricated" };
}

function rsu(overrides: Partial<ParsedRsuLot> = {}): ParsedRsuLot {
  return {
    grantNumber: "G-1001", vestDate: "2023-05-15", shares: 100, soldBeforeHorizon: 0,
    sellableFromDate: tracked("2023-05-16"), vestPricePerShare: tracked(30), grantDate: tracked("2021-03-15"),
    currentPricePerShare: tracked(40, "derived"), isQualified: tracked<boolean>(null, "manual-required"), status: "vested", ...overrides,
  };
}

function result(overrides: Partial<EtradeImportResult> = {}): EtradeImportResult {
  return {
    horizonStartYear: 2024, accountPricePerShare: tracked(40, "derived"), rsuLots: [rsu()], esppLots: [] as ParsedEsppLot[], sales: [], preHorizonSales: [], residuals: [],
    realizedGains: [], rejected: [], checks: [{ name: "RSU sales G-1001 2023-06-01", expected: 10, actual: 8, ok: false }],
    conflicts: [], dropped: [], ...overrides,
  };
}

// Harness: the completion wired to the real store, so the commit is observable through the portfolio.
function Harness({ value }: { value: EtradeImportResult }) {
  const portfolio = usePortfolio();
  return (
    <>
      <p>lots: {portfolio.lots.length}</p>
      <p>imported: {portfolio.importedIds.size}</p>
      <p>gains: {portfolio.clientContext.realizedGains.map((entry) => `${entry.year}:${entry.qualifiedGain}:${entry.capitalGains}`).join(" ")}</p>
      <p>espp: {String(portfolio.clientContext.esppExcludedFromGrossIncome)} regimes: {JSON.stringify(portfolio.clientContext.capitalGainsOptionByYear)}</p>
      <ImportCompletion result={value} clientContext={portfolio.clientContext} commitImport={portfolio.commitImport} report={() => undefined} reset={() => undefined} />
    </>
  );
}

const COMMIT = "Valider l'import";
const ACK_CHECK = "J'ai pris connaissance de cet écart.";

describe("commit gate matrix (§7.4.8)", () => {
  it("is disabled while a blocking field is unset, even with the check acknowledged", () => {
    render(<Harness value={result()} />);
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
  });

  it("is disabled while a failing check is unacknowledged, even with every blocking field set", () => {
    render(<Harness value={result()} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
  });

  it("is enabled when every blocking field is set and every failing check is acknowledged", () => {
    render(<Harness value={result()} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});

describe("acknowledgement of a failing check (stale ack)", () => {
  it("re-asks when a re-run changes the numbers of the same check", () => {
    const { rerender } = render(<Harness value={result()} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    rerender(<Harness value={result({ checks: [{ name: "RSU sales G-1001 2023-06-01", expected: 10, actual: 7, ok: false }] })} />);
    expect(screen.getByRole("checkbox", { name: ACK_CHECK })).not.toBeChecked();
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
  });
});

describe("stale result and past-sale years (gate re-validation)", () => {
  it("closes the gate when a re-run brings a new grant the form has not answered", () => {
    const { rerender } = render(<Harness value={result({ checks: [] })} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    rerender(<Harness value={result({ checks: [], rsuLots: [rsu(), rsu({ grantNumber: "G-2002" })] })} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
  });

  it("keeps the gate closed on a complete year until its capital gains are entered", () => {
    const complete = result({
      checks: [],
      realizedGains: [{ year: 2023, qualifiedGain: tracked(300, "derived"), capitalGains: tracked<number>(null, "manual-required"), complete: true }],
    });
    render(<Harness value={complete} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    expect(screen.getByText(/plus-value qualifiée calculée par l'import, 300/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Plus-values de l'année 2023 \(capital\)/), { target: { value: "40" } });
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(screen.getByText("gains: 2023:300:40")).toBeInTheDocument();
  });
});

describe("vest-price proposal (W5)", () => {
  const unvested = result({
    rsuLots: [rsu({ status: "unvested", vestDate: "2025-05-15", vestPricePerShare: tracked<number>(null, "manual-required", 40) })],
    checks: [],
  });

  it("blocks until the proposal is accepted with one action", () => {
    render(<Harness value={unvested} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Accepter la proposition de prix de vest" }));
    expect(screen.getByLabelText("ou corriger (USD)")).toHaveValue("40");
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("takes an edited value in place of the proposal", () => {
    render(<Harness value={unvested} />);
    fireEvent.change(screen.getByLabelText("ou corriger (USD)"), { target: { value: "35,5" } });
    expect(screen.getByLabelText("ou corriger (USD)")).toHaveValue("35,5");
  });
});

describe("incomplete year (R2-B4)", () => {
  const incomplete = result({
    realizedGains: [{ year: 2022, qualifiedGain: tracked<number>(null, "manual-required"), capitalGains: tracked<number>(null, "manual-required"), complete: false }],
    checks: [],
  });

  it("needs the acknowledgement and both manual numbers before the gate opens", () => {
    render(<Harness value={incomplete} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "J'ai pris connaissance de l'année 2022 incomplète." }));
    fireEvent.change(screen.getByLabelText(/Plus-value qualifiée de l'année 2022/), { target: { value: "300" } });
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Plus-values de l'année 2022 \(capital\)/), { target: { value: "120" } });
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("lands the filled incomplete year in the store context with both values", () => {
    render(<Harness value={incomplete} />);
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "J'ai pris connaissance de l'année 2022 incomplète." }));
    fireEvent.change(screen.getByLabelText(/Plus-value qualifiée de l'année 2022/), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText(/Plus-values de l'année 2022 \(capital\)/), { target: { value: "120" } });
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(screen.getByText("gains: 2022:300:120")).toBeInTheDocument();
  });
});

describe("additive budget entry (D19)", () => {
  it("appears only on a lot with an unpriced pre-horizon part", () => {
    const partial = rsu({ soldBeforeHorizon: 30 });
    const priced = rsu({ vestDate: "2024-05-15", soldBeforeHorizon: 30 });
    render(<Harness value={result({
      rsuLots: [partial, priced],
      preHorizonSales: [{ lotKey: "G-1001:2024-05-15", saleDate: "2023-11-02", shares: 30, salePricePerShare: tracked(35) }],
      checks: [],
    })} />);
    expect(screen.getAllByLabelText(/Complément au budget déjà dérivé/)).toHaveLength(1);
    expect(screen.getByLabelText("Complément au budget déjà dérivé, G-1001:2023-05-15 (devise non vérifiée)")).toBeInTheDocument();
  });
});

describe("commit lands the lots in the store (happy path)", () => {
  it("adds the committed lots, records the imported ids and leaves the other fields untouched", () => {
    render(<Harness value={result()} />);
    expect(screen.getByText("lots: 0")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Qualifiée" }));
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(screen.getByText("lots: 1")).toBeInTheDocument();
    expect(screen.getByText("imported: 1")).toBeInTheDocument();
  });
});

// A payroll-taxed ESPP lot (the §3/Q6 normal case): its discount is derived, so the import derives the ESPP flag.
function esppOnly(overrides: Partial<ParsedEsppLot> = {}): ParsedEsppLot {
  return {
    purchaseDate: "2025-06-30", shares: 40, soldBeforeHorizon: 0, sellableFromDate: tracked("2025-07-01"),
    purchasePricePerShare: tracked(15), marketValueAtPurchasePerShare: tracked(18), offeringStartFmv: tracked(17),
    discountTaxedViaPayroll: tracked(true, "derived"), ...overrides,
  };
}

describe("import context form (attempt 9.7)", () => {
  it("saves with a payroll-ESPP lot: the stored context carries the derived flag and the regime of the years", () => {
    render(<Harness value={result({ rsuLots: [], esppLots: [esppOnly()], checks: [], horizonStartYear: 2025 })} />);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(screen.getByText("Contexte enregistré pour cet import.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(screen.getByText('espp: true regimes: {"2025":"PFU"}')).toBeInTheDocument();
  });

  it("saves the context while blocking lot gaps are still open (the context is validated alone)", () => {
    render(<Harness value={result({ esppLots: [esppOnly()], checks: [] })} />);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(screen.getByText("Contexte enregistré pour cet import.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
  });
});

describe("ESPP discount proposal (W5, F3)", () => {
  const discount = result({
    rsuLots: [],
    esppLots: [esppOnly({ discountTaxedViaPayroll: tracked<boolean>(null, "manual-required", true) })],
    checks: [],
  });

  it("accepts the proposal with one action, so the gate opens", () => {
    render(<Harness value={discount} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Accepter la proposition de soumission à la paie" }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("takes a correction in the select, and keeps the gate open with the false value", () => {
    render(<Harness value={discount} />);
    const select = screen.getByLabelText("ou corriger, achat 2025-06-30");
    fireEvent.change(select, { target: { value: "no" } });
    expect(select).toHaveValue("no");
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});
