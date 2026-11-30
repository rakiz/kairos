import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFxStore } from "../../fx/store";
import ReadFieldsZone from "./ReadFieldsZone";
import { usePortfolio } from "../../hooks/usePortfolio";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "../../io/etrade";
import { cleanDossierResult } from "../../io/__fixtures__/cleanDossier";
import ImportCompletion from "./ImportCompletion";
import type { ImportSummary } from "../../io/completion";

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
function Harness({ value, onReport = () => undefined }: { value: EtradeImportResult; onReport?: (summary: ImportSummary) => void }) {
  const portfolio = usePortfolio();
  return (
    <>
      <p>lots: {portfolio.lots.length}</p>
      <p>imported: {portfolio.importedIds.size}</p>
      <p>gains: {portfolio.clientContext.realizedGains.map((entry) => `${entry.year}:${entry.qualifiedGain}:${entry.capitalGains}`).join(" ")}</p>
      <p>espp: {String(portfolio.clientContext.esppExcludedFromGrossIncome)} regimes: {JSON.stringify(portfolio.clientContext.capitalGainsOptionByYear)}</p>
      <ImportCompletion result={value} clientContext={portfolio.clientContext} commitImport={portfolio.commitImport} report={onReport} reset={() => undefined} />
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

  it("applies the vest-price proposal by default: the tranche shows the applied value and its badge", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={dossier} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    const price = screen.getByLabelText("Prix de vest, G-2001:2026-05-15 (USD)");
    expect(price).toHaveValue("40");
    expect(within(price.closest("td") as HTMLElement).getByText("proposé")).toBeInTheDocument();
    expect(within(price.closest("td") as HTMLElement).getByText(/prix proposé = valeur comptable actuelle/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accepter la proposition de prix de vest" })).toBeNull();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("applies the ESPP payroll proposal by default: the correction still applies", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={dossier} />);
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    const select = screen.getByLabelText("Rabais ESPP, achat 2024-09-15");
    expect(select).toHaveValue("yes");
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

describe("commit report (design-import-completion-ux §6.4, F2)", () => {
  it("reports the dropped lines of the import: rejected rows plus conflicts", async () => {
    const dossier = await cleanDossierResult();
    const reported: ImportSummary[] = [];
    const withDrops: EtradeImportResult = {
      ...dossier,
      rejected: [{ view: "lot", sheet: "G-2001:2026-05-15", rowNumber: 3, reason: "fabricated" }, { view: "lot", sheet: "G-2001:2026-05-15", rowNumber: 4, reason: "fabricated" }],
      conflicts: [{ subject: "G-2001:2026-05-15", detail: "fabricated" }, { subject: "snapshot grant G-2001", detail: "fabricated" }],
    };
    const { container } = render(<Harness value={withDrops} onReport={(summary) => reported.push(summary)} />);
    expect(screen.getByRole("link", { name: "3 ligne(s) rejetée(s) ou en conflit, détail replié" })).toHaveAttribute("href", "#zone-rejects");
    expect(container.querySelector("details#zone-rejects > summary")?.textContent).toContain("(3)");
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(reported).toHaveLength(1);
    expect(reported[0].droppedLines).toBe(3);
  });
});

describe("summary zone and closed zones (design-import-completion-ux §6, A6)", () => {
  it("states one line per hypothesis kind with its count, the fiscal lines named", async () => {
    render(<Harness value={await cleanDossierResult()} />);
    expect(screen.getByRole("link", { name: /Qualification : 1 attributions non qualifiées par défaut — hypothèse fiscale/ })).toHaveAttribute("href", "#zone-qualification");
    expect(screen.getByRole("link", { name: /Prix de vest futur : 1 tranches au prix comptable actuel — proposition, base fiscale/ })).toHaveAttribute("href", "#zone-lots");
    expect(screen.getByRole("link", { name: /Rabais ESPP soumis à la paie : 1 achats — hypothèse fiscale/ })).toHaveAttribute("href", "#zone-lots");
    expect(screen.getByRole("link", { name: /Disponible à partir du : 2 lots RSU, vest \+ 365 jours \(restriction du plan\)/ })).toHaveAttribute("href", "#zone-lots");
    expect(screen.getByRole("link", { name: /Disponible à partir du : 1 lots ESPP, date d'achat \(fenêtres non connues\)/ })).toHaveAttribute("href", "#zone-lots");
    expect(screen.getByRole("link", { name: /Plus-values en capital : 1 années à 0 — sans effet sur la simulation/ })).toHaveAttribute("href", "#zone-years");
  });

  it("opens every zone closed by default, the read zone and each per-grant disclosure included", async () => {
    const dossier = await cleanDossierResult();
    const { container } = render(<Harness value={dossier} />);
    for (const id of ["zone-qualification", "zone-lots", "zone-years", "zone-rejects", "zone-checks"]) {
      const zone = container.querySelector(`details#${id}`);
      expect(zone, id).not.toBeNull();
      expect(zone).not.toHaveAttribute("open");
    }
    const grants = container.querySelectorAll("details#zone-lots details");
    expect(grants.length).toBeGreaterThan(0);
    grants.forEach((grant) => expect(grant).not.toHaveAttribute("open"));
    const lotsSummary = container.querySelector("details#zone-lots > summary") as HTMLElement;
    expect(lotsSummary.textContent).toBe("Lots à corriger(3)");
    expect(lotsSummary.querySelectorAll("span")).toHaveLength(1);
    const fx = createFxStore({ todayIso: "2026-11-30", fetch: vi.fn(() => new Promise<Response>(() => undefined)) as unknown as typeof fetch });
    const read = render(<ReadFieldsZone result={dossier} fx={fx} />);
    expect(read.container.querySelector("details#zone-read")).not.toHaveAttribute("open");
  });

  it("the blocking count of the summary and of the commit message is the same count", async () => {
    const dossier = await cleanDossierResult();
    const blind: ParsedEsppLot = {
      purchaseDate: "2024-09-15", shares: 50, soldBeforeHorizon: 0, sellableFromDate: tracked<string>(null, "manual-required"),
      purchasePricePerShare: tracked<number>(null, "manual-required"), marketValueAtPurchasePerShare: tracked(187.25),
      offeringStartFmv: tracked(160), discountTaxedViaPayroll: tracked<boolean>(null, "manual-required", true),
    };
    render(<Harness value={{ ...dossier, esppLots: [blind] }} />);
    expect(screen.getByRole("link", { name: "1 élément(s) bloquant(s)" })).toBeInTheDocument();
    expect(screen.getByText(/1 champ\(s\) bloquant\(s\) restant\(s\)/)).toBeInTheDocument();
  });

  it("counts the failing checks to acknowledge apart from the blocking data", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={{ ...dossier, checks: [{ name: "contrôle en écart de démonstration", expected: 40, actual: 38, ok: false }] }} />);
    expect(screen.getByText("1 contrôle(s) en écart à acquitter.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1 contrôle(s) en écart à acquitter" })).toHaveAttribute("href", "#zone-commit");
    expect(screen.queryByText(/bloquant\(s\) restant/)).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    expect(screen.queryByRole("link", { name: "1 contrôle(s) en écart à acquitter" })).toBeNull();
  });

  it("states no qualification zone when the import has no RSU grant", async () => {
    const dossier = await cleanDossierResult();
    const { container } = render(<Harness value={{ ...dossier, rsuLots: [] }} />);
    expect(container.querySelector("details#zone-qualification")).toBeNull();
    expect(screen.queryByText(/Qualification des attributions/)).toBeNull();
  });
});

describe("post-horizon residual sale (B1, §5.3 d)", () => {
  it("lists the defaulted price with its mark and notice; a correction clears the hypothesis and the commit stays open", async () => {
    const dossier = await cleanDossierResult();
    const residual = { lotKey: "G-2001:2024-05-15", saleDate: "2025-06-01", shares: 5, salePricePerShare: tracked<number>(null, "manual-required") };
    render(<Harness value={{ ...dossier, sales: [...dossier.sales, residual] }} />);
    const years = document.querySelector("details#zone-years") as HTMLElement;
    const price = screen.getByLabelText("Prix de vente, G-2001:2024-05-15, 2025-06-01 (USD)");
    expect(price).toHaveValue("40");
    expect(within(years).getByText("hypothèse fiscale")).toBeInTheDocument();
    expect(within(years).getByText(/Prix de vente futur = valeur comptable actuelle/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    fireEvent.change(price, { target: { value: "30" } });
    expect(price).toHaveValue("30");
    expect(within(years).queryByText("hypothèse fiscale")).toBeNull();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });

  it("lists a post-horizon sale with no account price, and the typed price clears its blocking entry", async () => {
    const dossier = await cleanDossierResult();
    const residual = { lotKey: "G-2001:2024-05-15", saleDate: "2025-06-01", shares: 5, salePricePerShare: tracked<number>(null, "manual-required") };
    render(<Harness value={{ ...dossier, rsuLots: [], esppLots: [], accountPricePerShare: tracked<number>(null, "manual-required"), sales: [...dossier.sales, residual] }} />);
    const price = screen.getByLabelText("Prix de vente, G-2001:2024-05-15, 2025-06-01 (USD)");
    expect(price).toHaveValue("");
    expect(screen.getByRole("link", { name: /À compléter dans les années : G-2001:2024-05-15, residual sale price 2025-06-01/ })).toHaveAttribute("href", "#zone-years");
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.change(price, { target: { value: "30" } });
    expect(screen.queryByRole("link", { name: /residual sale price/ })).toBeNull();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});
