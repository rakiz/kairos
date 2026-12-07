import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { RULES } from "./data/defaults";
import { DOSSIER_PERSISTED } from "./hooks/usePortfolio";
import { assembleEtradeImport } from "./io/assemble";
import { commitPayload } from "./io/completion";
import { cleanDossierResult, CLEAN_HORIZON } from "./io/__fixtures__/cleanDossier";
import {
  benefitEsppSheet, benefitRestrictedSheet, buildXlsx, glExpandedSheet, holdingBlockedSheet, holdingUnvestedSheet,
  TIME_STYLES, type LayoutRow,
} from "./io/__fixtures__/xlsxWriter";
import { distinctHypotheses } from "./io/hypotheses";
import { PRIVACY_NOTICE } from "./io/importInput";
import { formatAmount } from "./util/format";

const SESSION = "Session seule : un rechargement de la page efface ce dossier.";
const STORED = "Enregistré sur cet appareil.";

// The clean dossier rows, written in memory: the full file path reaches the commit through the App's import view.
const GL_ROWS: LayoutRow[] = [
  { "Record Type": "Sell", "Plan Type": "RS", "Grant Number": "G-2001", "Vest Date": "05/15/2024", Quantity: 40, "Date Sold": "11/02/2024", "Proceeds Per Share": "$35.00", "Total Proceeds": 1400, "Vest Date FMV": 30, "Purchase Date": "--", "Purchase Price": 0, "Adjusted Cost Basis Per Share": "--", "Purchase Date Fair Mkt. Value": "--", "Grant Date": "--", "Grant Date FMV": "--", "Qualified Plan?": "--", "Ordinary Income Recognized": 200 },
  { "Record Type": "Summary", Quantity: 40, "Ordinary Income Recognized": 200 },
];
const ESPP_ROWS: LayoutRow[] = [
  { "Record Type": "Purchase", "Purchase Date": "15-SEP-2024", "Purchase Price": 150, "Purchased Qty.": 50, "Purchase Date FMV": "$187.25", "Tax Collection Shares": 0, "Grant Date FMV": "$160.00", "Contribution Source": "Company Contribution" },
];
const RS_ROWS: LayoutRow[] = [
  { "Record Type": "Grant", "Grant Number": "G-2001", "Grant Date": "15-MAR-2023", "Granted Qty.": 150 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2024", "Granted Qty.": 100 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2026", "Granted Qty.": 50 },
  { "Record Type": "Event", "Grant Number": "G-2001", "Event Type": "Shares sold", Date: "02-NOV-2024", "Qty. or Amount": 40 },
];
const BLOCKED_ROWS: LayoutRow[] = [
  { "Record Type": "unexercisedgrant", "Grant Number": "G-2001", "Vest Date": "15-MAY-2024", "Release Date": "15-MAY-2024", "Blocked Qty.": 0, "Est. Market Value": 0 },
  { "Record Type": "unexercisedgrant", "Grant Number": "G-2001", "Vest Date": "15-MAY-2026", "Blocked Qty.": 50, "Est. Market Value": 2000 },
  { "Record Type": "Overall Total", "Est. Market Value": 2000 },
];
const UNVESTED_ROWS: LayoutRow[] = [
  { "Record Type": "Grant", "Grant Number": "G-2001", "Grant Date": "15-MAR-2023", "Est. Market Value": 2000, "Unvested Qty.": 50 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2024", "Granted Qty.": 100, "Unvested Qty.": 0, "Market Value at Release": 30 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2026", "Granted Qty.": 50, "Unvested Qty.": 50, "Market Value at Release": "--" },
  { "Record Type": "Overall Total", "Est. Market Value": 2000 },
];

async function fileOf(name: string, sheets: Parameters<typeof buildXlsx>[0]["sheets"]): Promise<File> {
  return new File([(await buildXlsx({ sheets, ...TIME_STYLES })) as BlobPart], name, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function fieldInput(field: string): HTMLInputElement {
  return within(screen.getByRole("region", { name: `Champ ${field}` })).getByLabelText(/Choisir/, { selector: "input" }) as HTMLInputElement;
}

describe("App", () => {
  it.each(["Import", "Diagnostic", "Runway", "Optimisation", "Comparateur", "Scénarios"])(
    "renders the permanent non-advice disclaimer and selects the %s tab on click",
    (tab) => {
      render(<App />);
      fireEvent.click(screen.getByRole("button", { name: tab }));
      expect(screen.getByRole("button", { name: tab })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("note")).toHaveTextContent(/ne constitue ni un conseil en investissement/i);
    },
  );

  it("lists the modules in the order Import, Diagnostic, Runway, Optimisation, Comparateur, Scénarios", () => {
    render(<App />);
    const nav = screen.getByRole("navigation", { name: "Modules" });
    const labels = within(nav)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(labels).toEqual(["Import", "Diagnostic", "Runway", "Optimisation", "Comparateur", "Scénarios"]);
  });

  it("mounts the import view by default, since Import is the first tab", () => {
    render(<App />);
    expect(screen.getByText(PRIVACY_NOTICE)).toBeInTheDocument();
  });

  it("shows the empty dossier with the demo action on the Diagnostic tab", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    expect(screen.getByText(/Aucun lot saisi/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Charger le cas type" })).toBeInTheDocument();
  });

  it("switches the placeholder content when a module still to come is clicked", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Comparateur" }));
    expect(screen.getByText("Module Comparateur — Phase suivante")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Comparateur" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("note")).toBeInTheDocument();
  });

  it("mounts the Runway module on its tab, with the empty-dossier state", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    expect(screen.getByText("Calendrier de cession")).toBeInTheDocument();
    expect(screen.getByText(/Aucun lot/)).toBeInTheDocument();
    expect(screen.queryByText("Module Runway — Phase suivante")).not.toBeInTheDocument();
  });

  it("marks only the active tab with the underline that is drawn (after:right-0)", () => {
    render(<App />);
    const active = screen.getByRole("button", { name: "Import" });
    const inactive = screen.getByRole("button", { name: "Diagnostic" });
    expect(active).toHaveClass("after:right-0");
    expect(active).not.toHaveClass("after:right-full");
    expect(inactive).toHaveClass("after:right-full");
    expect(inactive).not.toHaveClass("after:right-0");
  });

  it("keeps an edited Runway input and the selected strategy across a tab switch (design-runway §7.1)", () => {
    // The demo dossier has USD lots: the FX fetch stays pending so the test does not depend on the network.
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    fireEvent.click(screen.getByRole("button", { name: "Charger le cas type" }));
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    const target = screen.getByLabelText(/Cible annuelle/);
    fireEvent.change(target, { target: { value: "250000" } });
    fireEvent.blur(target);
    fireEvent.click(screen.getByRole("radio", { name: /B2/ }));
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    expect(screen.getByLabelText(/Cible annuelle/)).toHaveValue(formatAmount(250000));
    expect(screen.getByRole("radio", { name: /B2/ })).toBeChecked();
    vi.unstubAllGlobals();
  });
});

describe("Z0 continuity on the Import tab (rev 2.1 §3 E)", () => {
  it("states the persistence boundary from the exported flag", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Charger le cas type" }));
    expect(screen.getByText(DOSSIER_PERSISTED ? STORED : SESSION)).toBeInTheDocument();
    expect(screen.queryByText(DOSSIER_PERSISTED ? SESSION : STORED)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("keeps the commit report and the persisted counts across a tab switch, and routes to Diagnostic", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    render(<App todayIso={CLEAN_HORIZON} />);
    fireEvent.change(fieldInput("G&L étendu"), { target: { files: [await fileOf("gl.xlsx", [glExpandedSheet(GL_ROWS)])] } });
    fireEvent.change(fieldInput("Historique des avantages"), {
      target: { files: [await fileOf("benefit.xlsx", [benefitEsppSheet(ESPP_ROWS), benefitRestrictedSheet(RS_ROWS)])] },
    });
    fireEvent.change(fieldInput("Instantané de détention"), {
      target: { files: [await fileOf("holding.xlsx", [holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(UNVESTED_ROWS)])] },
    });
    const horizon = screen.getByLabelText(/Date d'horizon/);
    fireEvent.change(horizon, { target: { value: CLEAN_HORIZON } });

    const assembled = assembleEtradeImport(await cleanDossierResult(), {}, RULES);
    const committed = commitPayload(assembled, {});
    const hypotheses = distinctHypotheses([
      ...committed.lots.flatMap((lot) => lot.hypotheses ?? []),
      ...committed.realizedGains.flatMap((gain) => gain.hypotheses ?? []),
    ]);
    const counts = `${hypotheses.length} valeur(s) à vérifier, dont ${hypotheses.filter((entry) => entry.fiscal).length} à effet fiscal.`;

    const commit = await screen.findByRole("button", { name: "Valider l'import" });
    expect(commit).toBeEnabled();
    fireEvent.click(commit);
    expect(screen.getByText(/^Import ajouté : \d+ lot\(s\) RSU, \d+ lot\(s\) ESPP\.$/)).toBeInTheDocument();
    expect(screen.getByText(counts)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    expect(screen.queryByText(/^Import ajouté : /)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByText(/^Import ajouté : \d+ lot\(s\) RSU, \d+ lot\(s\) ESPP\.$/)).toBeInTheDocument();
    expect(screen.getByText(counts)).toBeInTheDocument();

    const before = window.location.href;
    fireEvent.click(screen.getByRole("button", { name: "Voir le diagnostic" }));
    expect(screen.getByRole("button", { name: "Diagnostic" })).toHaveAttribute("aria-current", "page");
    expect(window.location.href).toBe(before);

    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    fireEvent.click(screen.getByRole("button", { name: "Remplacer par le cas type" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le remplacement" }));
    expect(screen.queryByText(/^Import ajouté : /)).toBeNull();
    expect(screen.getByText("Dossier chargé : 4 lot(s) RSU, 1 lot(s) ESPP, 0 année(s) de plus-values.")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
