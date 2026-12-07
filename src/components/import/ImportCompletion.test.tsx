import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFxStore } from "../../fx/store";
import ReadFieldsZone from "./ReadFieldsZone";
import { usePortfolio } from "../../hooks/usePortfolio";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "../../io/etrade";
import { cleanDossierResult } from "../../io/__fixtures__/cleanDossier";
import ImportCompletion from "./ImportCompletion";
import type { ImportSummary } from "../../io/completion";
import CommitGate from "./CommitGate";
import { gapRowOf, revealField, type Gate } from "./gate";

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
const ACK_LINE = "J'ai pris connaissance de cette ligne.";
const COUNT_TEXT = "élément(s) à renseigner ou à confirmer";
const COUNT_RE = /élément\(s\) à renseigner ou à confirmer/;

describe("commit gate matrix (design-import-completion-ux §4)", () => {
  it("opens with zero manual edits on the clean dossier", async () => {
    render(<Harness value={await cleanDossierResult()} />);
    expect(screen.getByText("Tout est renseigné. Vous pouvez valider l'import.")).toBeInTheDocument();
    expect(screen.queryByText(COUNT_RE)).toBeNull();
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
    expect(screen.getByText(`Validation bloquée : 1 ${COUNT_TEXT}.`)).toBeInTheDocument();
    const row = screen.getByText("Corriger dans le fichier source : ESPP:2024-09-15, prix d'achat.");
    expect(within(row.closest("li") as HTMLElement).queryByRole("link")).toBeNull();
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
    expect(screen.getByText("Tout est renseigné. Vous pouvez valider l'import.")).toBeInTheDocument();
    expect(screen.queryByText(COUNT_RE)).toBeNull();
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
    const zone = container.querySelector("#zone-commit") as HTMLElement;
    expect(screen.getByText(`Validation bloquée : 3 ${COUNT_TEXT}.`)).toBeInTheDocument();
    expect(within(zone).getAllByText("Ligne rejetée : Lot G-2001:2026-05-15.")).toHaveLength(2);
    expect(within(zone).getByText("Conflit : G-2001:2026-05-15.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    const boxes = within(zone).getAllByRole("checkbox", { name: ACK_LINE });
    expect(boxes).toHaveLength(3);
    boxes.forEach((box) => fireEvent.click(box));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    expect(container.querySelector("details#zone-rejects > summary")?.textContent).toContain("(3)");
    fireEvent.click(screen.getByRole("button", { name: COMMIT }));
    expect(reported).toHaveLength(1);
    expect(reported[0].droppedLines).toBe(3);
  });
});

describe("summary zone and closed zones (design-import-completion-ux §6, A6)", () => {
  it("states one line per hypothesis kind with its count, the fiscal lines named", async () => {
    render(<Harness value={await cleanDossierResult()} />);
    const link = (name: RegExp, id: RegExp) => {
      const found = screen.getByRole("link", { name });
      expect(found.getAttribute("href")).toMatch(id);
      expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
    };
    link(/À vérifier : Qualification : 1 attributions non qualifiées par défaut — hypothèse fiscale/, /^#field-isQualified-/);
    link(/À vérifier : Prix de vest futur : 1 tranches au prix comptable actuel — proposition, base fiscale/, /^#field-vestPricePerShare-/);
    link(/À vérifier : Rabais ESPP soumis à la paie : 1 achats — hypothèse fiscale/, /^#field-discountTaxedViaPayroll-/);
    link(/À vérifier : 2 lots RSU, vest \+ 365 jours \(restriction du plan\)/, /^#field-availableFromDate-/);
    link(/À vérifier : 1 lots ESPP, date d'achat \(fenêtres non connues\)/, /^#field-availableFromDate-/);
    link(/À vérifier : Plus-values en capital : 1 années à 0 — sans effet sur la simulation/, /^#field-capitalGains-/);
  });

  it("opens every zone closed by default, the read zone and each per-grant disclosure included", async () => {
    const dossier = await cleanDossierResult();
    const { container } = render(<Harness value={dossier} />);
    for (const id of ["zone-qualification", "zone-lots", "zone-years", "zone-rejects"]) {
      const zone = container.querySelector(`details#${id}`);
      expect(zone, id).not.toBeNull();
      expect(zone).not.toHaveAttribute("open");
    }
    const gate = container.querySelector("#zone-commit") as HTMLElement;
    expect(gate.closest("details")).toBeNull();
    expect(gate.className).not.toMatch(/sticky|fixed/);
    const firstCorrection = container.querySelector("#zone-qualification") as HTMLElement;
    expect(gate.compareDocumentPosition(firstCorrection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
    expect(screen.getByText(`Validation bloquée : 1 ${COUNT_TEXT}.`)).toBeInTheDocument();
    expect(screen.getByText("Corriger dans le fichier source : ESPP:2024-09-15, prix d'achat.")).toBeInTheDocument();
    expect(screen.queryByText(/élément\(s\) bloquant\(s\)/)).toBeNull();
  });

  it("counts the failing checks to acknowledge apart from the blocking data", async () => {
    const dossier = await cleanDossierResult();
    render(<Harness value={{ ...dossier, checks: [{ name: "contrôle en écart de démonstration", expected: 40, actual: 38, ok: false }] }} />);
    expect(screen.getByText("contrôle en écart de démonstration: attendu 40, relevé 38, écart.")).toBeInTheDocument();
    expect(screen.getByText(`Validation bloquée : 1 ${COUNT_TEXT}.`)).toBeInTheDocument();
    expect(screen.queryByText(/champ\(s\) bloquant\(s\)/)).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_CHECK }));
    expect(screen.getByText("Tout est renseigné. Vous pouvez valider l'import.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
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
    expect(screen.getByText("Bloquant — prix de vente après horizon, G-2001:2024-05-15.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Renseigner dans les années" })).toHaveAttribute("href", "#field-sale-G-2001:2024-05-15|2025-06-01");
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.change(price, { target: { value: "30" } });
    expect(screen.queryByText("Bloquant — prix de vente après horizon, G-2001:2024-05-15.")).toBeNull();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});

// A blocked dossier that carries one pending gap, one failing check and one dropped line of each kind.
async function mixedResult(): Promise<EtradeImportResult> {
  const dossier = await cleanDossierResult();
  const blind: ParsedEsppLot = {
    purchaseDate: "2024-09-15", shares: 50, soldBeforeHorizon: 0, sellableFromDate: tracked<string>(null, "manual-required"),
    purchasePricePerShare: tracked<number>(null, "manual-required"), marketValueAtPurchasePerShare: tracked(187.25),
    offeringStartFmv: tracked(160), discountTaxedViaPayroll: tracked<boolean>(null, "manual-required", true),
  };
  return {
    ...dossier,
    esppLots: [blind],
    checks: [{ name: "contrôle en écart de démonstration", expected: 40, actual: 38, ok: false }],
    rejected: [{ view: "lot", sheet: "G-2001:2026-05-15", rowNumber: 3, reason: "fabricated" }],
    conflicts: [{ subject: "snapshot grant G-2001", detail: "fabricated" }, { subject: "G-2001:2026-05-15", detail: "fabricated" }],
  };
}

describe("Z2 gate structure (rev 2.1 §5 AC1-AC7)", () => {
  it("states the reason in text, with the first blocking row above the button and no title", async () => {
    const { container } = render(<Harness value={await mixedResult()} />);
    const zone = container.querySelector("#zone-commit") as HTMLElement;
    expect(screen.getByText(`Validation bloquée : 4 ${COUNT_TEXT}.`)).toBeInTheDocument();
    expect(screen.getByText("Corriger dans le fichier source : ESPP:2024-09-15, prix d'achat.")).toBeInTheDocument();
    expect(zone.textContent?.indexOf(COUNT_TEXT)).toBeLessThan(zone.textContent?.indexOf(COMMIT) as number);
    expect(within(zone).queryAllByTitle(/./)).toHaveLength(0);
  });

  it("keeps the failing-check row free of any closed disclosure ancestor", async () => {
    render(<Harness value={await mixedResult()} />);
    const row = screen.getByText("contrôle en écart de démonstration: attendu 40, relevé 38, écart.");
    for (let node = row.parentElement; node !== null; node = node.parentElement) {
      if (node.tagName === "DETAILS") expect(node).toHaveAttribute("open");
    }
  });

  it("has exactly two group headings, one count source and no colour token", async () => {
    const { container } = render(<Harness value={await mixedResult()} />);
    expect(screen.getByText("Bloquant")).toBeInTheDocument();
    expect(screen.getByText("À vérifier")).toBeInTheDocument();
    expect(screen.getAllByText(COUNT_RE)).toHaveLength(1);
    const zone = container.querySelector("#zone-commit") as HTMLElement;
    expect(zone.innerHTML).not.toMatch(/text-red|bg-red|oxblood/);
    const rows = within(zone.querySelector("ul") as HTMLElement).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(within(zone).getByRole("checkbox", { name: ACK_CHECK })).toBeInTheDocument();
    expect(within(zone).getAllByRole("checkbox", { name: ACK_LINE })).toHaveLength(2);
  });

  it("states both empty sentences when nothing blocks and nothing is a default", () => {
    const gate: Gate = { bloquant: [], aVerifier: [], ready: true };
    render(<CommitGate gate={gate} acks={{}} onAck={() => undefined} onCommit={() => undefined} />);
    expect(screen.getByText("Tout est renseigné. Vous pouvez valider l'import.")).toBeInTheDocument();
    expect(screen.getByText("Aucune valeur à vérifier.")).toBeInTheDocument();
    expect(screen.getByText("0 valeur(s) à vérifier seront enregistrées comme hypothèses.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});

describe("zone link reveal (M1, AC2)", () => {
  it("opens a closed details, focuses and highlights the link target, then clears on change", () => {
    const scroll = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scroll;
    try {
      const gate: Gate = {
        bloquant: [{ key: "year", text: "Bloquant — plus-value qualifiée, year 2022.", link: { label: "Renseigner dans les années", id: "field-year-2022-qualified" } }],
        aVerifier: [],
        ready: false,
      };
      const { container } = render(
        <>
          <CommitGate gate={gate} acks={{}} onAck={() => undefined} onCommit={() => undefined} />
          <details id="years"><input id="field-year-2022-qualified" /></details>
        </>,
      );
      const details = container.querySelector("details#years") as HTMLDetailsElement;
      const target = container.querySelector("#field-year-2022-qualified") as HTMLInputElement;
      expect(details.open).toBe(false);
      fireEvent.click(screen.getByRole("link", { name: "Renseigner dans les années" }));
      expect(details.open).toBe(true);
      expect(document.activeElement).toBe(target);
      expect(target).toHaveClass("outline-2", "outline-ink");
      expect(scroll).toHaveBeenCalledWith({ behavior: "auto", block: "nearest" });
      fireEvent.change(target, { target: { value: "300" } });
      expect(target).not.toHaveClass("outline-2");
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("opens every closed details ancestor of the target", () => {
    const { container } = render(<details id="outer"><details id="inner"><input id="deep" /></details></details>);
    revealField("deep");
    expect(container.querySelector("#outer")).toHaveAttribute("open");
    expect(container.querySelector("#inner")).toHaveAttribute("open");
    expect(document.activeElement).toBe(container.querySelector("#deep"));
  });
});

describe("gate composition (AC18)", () => {
  it("maps each of the eight blocking classes to one row and rejects an unknown class", () => {
    const gaps = [
      { subject: "L-1", field: "currentPricePerShare" },
      { subject: "ESPP:2024-09-15", field: "discountTaxedViaPayroll" },
      { subject: "ESPP:2024-09-15", field: "purchasePricePerShare" },
      { subject: "ESPP:2024-09-15", field: "marketValueAtPurchasePerShare" },
      { subject: "year 2022", field: "acknowledgement" },
      { subject: "year 2022", field: "qualifiedGain" },
      { subject: "L-1", field: "residual sale price 2025-06-01" },
      { subject: "L-1", field: "performanceBudgetConsumed" },
    ].map((gap) => ({ ...gap, blocking: true }));
    const gate: Gate = { bloquant: gaps.map(gapRowOf), aVerifier: [], ready: false };
    const { container } = render(<CommitGate gate={gate} acks={{}} onAck={() => undefined} onCommit={() => undefined} />);
    const list = container.querySelector("#zone-commit ul") as HTMLElement;
    expect(within(list).getAllByRole("listitem")).toHaveLength(8);
    expect(within(list).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "#field-discount-ESPP:2024-09-15", "#field-year-2022-ack", "#field-year-2022-qualified", "#field-sale-L-1|2025-06-01",
    ]);
    expect(() => gapRowOf({ subject: "x", field: "unknown", blocking: true })).toThrow();
  });
});

describe("per-line dropped acknowledgement (AC19)", () => {
  it("asks once per line, re-asks on a changed label and drops a vanished line", async () => {
    const dossier = await cleanDossierResult();
    const first: EtradeImportResult = {
      ...dossier,
      rejected: [{ view: "lot", sheet: "LOT-A", rowNumber: 1, reason: "fabricated" }],
      conflicts: [{ subject: "LOT-B", detail: "fabricated" }],
    };
    const { rerender } = render(<Harness value={first} />);
    expect(screen.getByText(`Validation bloquée : 2 ${COUNT_TEXT}.`)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Voir dans les rejets et conflits" }).map((link) => link.getAttribute("href"))).toEqual(["#line-rejected-0", "#line-conflict-0"]);
    screen.getAllByRole("checkbox", { name: ACK_LINE }).forEach((box) => fireEvent.click(box));
    expect(screen.queryByRole("checkbox", { name: ACK_LINE })).toBeNull();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();

    const changed: EtradeImportResult = { ...first, rejected: [{ ...first.rejected[0], sheet: "LOT-A2" }] };
    rerender(<Harness value={changed} />);
    expect(screen.getByText("Ligne rejetée : Lot LOT-A2.")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox", { name: ACK_LINE })).toHaveLength(1);
    expect(screen.getByRole("button", { name: COMMIT })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: ACK_LINE }));
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();

    const gone: EtradeImportResult = { ...first, rejected: [] };
    rerender(<Harness value={gone} />);
    expect(screen.queryByText("Ligne rejetée : Lot LOT-A2.")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: ACK_LINE })).toBeNull();
    expect(screen.getByRole("button", { name: COMMIT })).toBeEnabled();
  });
});
