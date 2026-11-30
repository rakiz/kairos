import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePortfolio } from "../../hooks/usePortfolio";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "../../io/etrade";
import { cleanDossierResult } from "../../io/__fixtures__/cleanDossier";
import ImportCompletion from "./ImportCompletion";

// Every value below is fabricated. The dossier is the clean fixture of the acceptance tests; the workbook path is
// covered by the mapper and view tests.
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

describe("commit gate matrix (design-import-completion-ux §4)", () => {
  it("opens with zero manual edits on the clean dossier", async () => {
    render(<Harness value={await cleanDossierResult()} />);
    expect(screen.getByText("Aucun contrôle en écart.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("stays closed while a failing check is unacknowledged, and opens on its acknowledgement", async () => {
    const dossier = await cleanDossierResult();
    const withGap = { ...dossier, checks: [{ name: "contrôle en écart de démonstration", expected: 40, actual: 38, ok: false }] };
    render(<Harness value={withGap} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("stays closed on a gap the files cannot fill, and names it", async () => {
    const dossier = await cleanDossierResult();
    const blind: ParsedEsppLot = {
      purchaseDate: "2024-09-15", shares: 50, soldBeforeHorizon: 0, sellableFromDate: tracked<string>(null, "manual-required"),
      purchasePricePerShare: tracked<number>(null, "manual-required"), marketValueAtPurchasePerShare: tracked(187.25),
      offeringStartFmv: tracked(160), discountTaxedViaPayroll: tracked<boolean>(null, "manual-required", true),
    };
    const withGap = { ...dossier, esppLots: [blind] };
    render(<Harness value={withGap} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    expect(screen.getByText(/1 champ\(s\) bloquant\(s\) restant\(s\)/)).toBeInTheDocument();
  });
});

describe("acknowledgement of a failing check (stale ack)", () => {
  it("re-asks when a re-run changes the numbers of the same check", async () => {
    const dossier = await cleanDossierResult();
    const { rerender } = render(<Harness value={{ ...dossier, checks: [{ name: "contrôle en écart de démonstration", expected: 40, actual: 38, ok: false }] }} />);
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    rerender(<Harness value={{ ...dossier, checks: [{ name: "contrôle en écart de démonstration", expected: 40, actual: 37, ok: false }] }} />);
    expect(screen.getByRole("checkbox", { name: ACK_CHECK })).not.toBeChecked();
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
  });
});

describe("the defaults of the import (design-import-completion-ux §4)", () => {
  it("keeps the gate open when a re-run brings a new grant: a default, not a block", async () => {
    const dossier = await cleanDossierResult();
    const { rerender } = render(<Harness value={dossier} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    rerender(<Harness value={{ ...dossier, rsuLots: [...dossier.rsuLots, rsu({ grantNumber: "G-2002" })] }} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("applies the vest-price proposal by default: accepting it again changes nothing", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={dossier} />);
    const accept = screen.getByRole("button", { name: "Accepter la proposition de prix de vest" });
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    fireEvent.click(accept);
    expect(screen.getByLabelText("ou corriger (USD)")).toHaveValue("40");
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("applies the ESPP payroll proposal by default: the correction still applies", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={dossier} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    const select = screen.getByLabelText("ou corriger, achat 2024-09-15");
    fireEvent.change(select, { target: { value: "no" } });
    expect(select).toHaveValue("no");
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("keeps the gate open on a complete year: its capital gains stand at 0", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={dossier} />);
    expect(screen.getByText(/plus-value qualifiée calculée par l'import, 200/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});

describe("incomplete year (R2-B4, §4 c3)", () => {
  const incomplete = {
    realizedGains: [{ year: 2022, qualifiedGain: tracked<number>(null, "manual-required"), capitalGains: tracked<number>(null, "manual-required"), complete: false }],
  };

  it("needs the acknowledgement and the qualified gain, and nothing else", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={{ ...dossier, ...incomplete }} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "J'ai pris connaissance de l'année 2022 incomplète." }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Plus-value qualifiée de l'année 2022/), { target: { value: "300" } });
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("lands the filled incomplete year in the store context with both values", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={{ ...dossier, ...incomplete }} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "J'ai pris connaissance de l'année 2022 incomplète." }));
    fireEvent.change(screen.getByLabelText(/Plus-value qualifiée de l'année 2022/), { target: { value: "300" } });
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(screen.getByText("gains: 2022:300:0")).toBeInTheDocument();
  });
});

describe("additive budget entry (D19)", () => {
  it("appears only on a lot with an unpriced pre-horizon part", async () => {
    const dossier = await cleanDossierResult();
    const partial = { ...dossier.rsuLots[0], soldBeforeHorizon: 50 };
    render(<Harness value={{ ...dossier, rsuLots: [partial, dossier.rsuLots[1]] }} />);
    expect(screen.getAllByLabelText(/Complément au budget déjà dérivé/)).toHaveLength(1);
    expect(screen.getByLabelText("Complément au budget déjà dérivé, G-2001:2024-05-15 (devise non vérifiée)")).toBeInTheDocument();
  });
});

describe("commit lands the lots in the store (happy path)", () => {
  it("adds the committed lots, records the imported ids and lands the year at 0", async () => {
    render(<Harness value={await cleanDossierResult()} />);
    expect(screen.getByText("lots: 0")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(screen.getByText("lots: 3")).toBeInTheDocument();
    expect(screen.getByText("imported: 3")).toBeInTheDocument();
    expect(screen.getByText("gains: 2024:200:0")).toBeInTheDocument();
    expect(screen.getByText('espp: true regimes: {"2024":"PFU","2025":"PFU"}')).toBeInTheDocument();
  });
});

describe("import context form (attempt 9.7)", () => {
  it("saves the context while the import has no blocking gap", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={dossier} />);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(screen.getByText("Contexte enregistré pour cet import.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});
