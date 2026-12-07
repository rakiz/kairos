import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EtradeImportResult, Tracked } from "../../io/etrade";
import type { SheetRecognition } from "../../io/recognise";
import { buildXlsx, benefitEsppSheet, benefitRestrictedSheet, glExpandedSheet, holdingBlockedSheet, holdingUnvestedSheet, layoutSheet, type LayoutRow } from "../../io/__fixtures__/xlsxWriter";
import EtradeImportView from "./EtradeImportView";
import { createFxStore } from "../../fx/store";
import { DEMO_LOTS } from "../../data/demo";
import TrackedCell from "./TrackedCell";
import HeaderMapping from "./HeaderMapping";
import SnapshotSelector from "./SnapshotSelector";
import ChecksReport from "./ChecksReport";

// Every value below is fabricated.
const PRIVACY = "Les fichiers restent dans votre navigateur. La conversion FX des prix affichés envoie seulement la paire de devises et les dates (ni montant ni identité) à frankfurter.dev.";

// The preview's FX store: a fetch that never settles, so the displayed cells stay pending and no request leaves the test.
function previewFx() {
  return createFxStore({ todayIso: "2026-11-30", fetch: vi.fn(() => new Promise<Response>(() => undefined)) as unknown as typeof fetch });
}

function tracked<T>(value: T | null, status: Tracked<T>["status"], source = "fabricated source", proposal: T | null = null): Tracked<T> {
  return { value, proposal, status, source };
}

describe("TrackedCell marks (§7.4 step 4)", () => {
  it("marks a derived value and reveals its source on focus", () => {
    render(<TrackedCell field={tracked(42, "derived", "G&L_Expanded!Vest Date FMV")} format={(value) => value} />);
    expect(screen.getByText("dérivé")).toBeInTheDocument();
    expect(screen.getByText("Source : G&L_Expanded!Vest Date FMV")).toBeInTheDocument();
    expect(screen.getByText("42").closest("span[tabindex]")).toHaveAttribute("tabindex", "0");
  });

  it("shows a manual-required field as an empty cell with its proposal", () => {
    render(<TrackedCell field={tracked<number>(null, "manual-required", "x", 19)} format={(value) => `${value}`} />);
    expect(screen.getByText("à saisir")).toBeInTheDocument();
    expect(screen.getByText("proposition : 19")).toBeInTheDocument();
  });

  it("shows a manual-optional field as an empty, non-blocking cell", () => {
    render(<TrackedCell field={tracked<string>(null, "manual-optional")} format={(value) => value} />);
    expect(screen.getByText("facultatif")).toBeInTheDocument();
  });

  it("leaves an imported value unmarked", () => {
    render(<TrackedCell field={tracked("2026-01-02", "imported")} format={(value) => value} />);
    expect(screen.queryByText("dérivé")).not.toBeInTheDocument();
    expect(screen.queryByText(/Source :/)).not.toBeInTheDocument();
  });
});

describe("HeaderMapping ambiguous headers (M3)", () => {
  const sheet: SheetRecognition = {
    sheet: "Blocked",
    headerRow: 3,
    headers: ["Record Type", "Vest Date", "Vest Date"],
    signature: "Blocked|record type|vest date|vest date",
    kind: "blocked",
    views: ["holdingStatus", "byStatus"],
    recordTypes: [],
    rowCount: 0,
  };

  it("writes the chosen column to the override record keyed by the sheet signature", () => {
    const onOverride = vi.fn();
    render(<HeaderMapping sheet={sheet} overrides={{}} onOverride={onOverride} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "C" } });
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(onOverride).toHaveBeenCalledWith("Blocked|record type|vest date|vest date::vest date", "C");
  });

  it("shows the proposed column as a visible mark until the user picks one (§3 D)", () => {
    const key = "Blocked|record type|vest date|vest date::vest date";
    const onOverride = vi.fn();
    const view = (overrides: Record<string, string>) => (
      <HeaderMapping sheet={sheet} overrides={overrides} proposals={{ [key]: "C" }} onOverride={onOverride} />
    );
    const { rerender } = render(view({}));
    expect(screen.getByRole("combobox")).toHaveValue("C");
    expect(screen.getByText("Colonne C (proposée) — à vérifier")).toBeInTheDocument();
    rerender(view({ [key]: "B" }));
    expect(screen.getByRole("combobox")).toHaveValue("B");
    expect(screen.queryByText(/proposée/)).not.toBeInTheDocument();
  });
});

describe("SnapshotSelector (§5.4)", () => {
  it("lets the user choose one snapshot and reports the grant differences", () => {
    const onChoose = vi.fn();
    render(
      <SnapshotSelector
        identities={["G-1|10", "G-1|12"]}
        chosen="G-1|10"
        conflicts={[{ subject: "snapshot grant G-1", detail: "unvested 10 (chosen) vs 12 (other)" }]}
        onChoose={onChoose}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: /Instantané 2/ }));
    expect(onChoose).toHaveBeenCalledWith("G-1|12");
    expect(screen.getByText("Grant G-1 : unvested 10 (chosen) vs 12 (other)")).toBeInTheDocument();
  });
});

describe("ChecksReport (§7.4 step 5)", () => {
  const result = {
    checks: [{ name: "grant G-1 tranches", expected: 20, actual: 18, ok: false }],
    residuals: [
      { kind: "unreconciled", grantNumber: "G-1", saleDate: "2026-02-03", quantity: 2 },
      { kind: "manual-price", grantNumber: "G-1", saleDate: "2026-03-04", quantity: 1 },
    ],
    rejected: [{ view: "lot", sheet: "G-1:2025-01-01", rowNumber: 0, reason: "soldShares above shares" }],
    conflicts: [],
  } as unknown as EtradeImportResult;

  it("renders the check verdict as words, the residual label and the rejected lot", () => {
    render(<ChecksReport result={result} part="read" />);
    expect(screen.getByText(/écart/)).toBeInTheDocument();
    expect(screen.getByText(/non réconcilié/)).toBeInTheDocument();
    expect(screen.getByText(/prix de vente après horizon : hypothèse au prix comptable actuel, modifiable/)).toBeInTheDocument();
    render(<ChecksReport result={result} part="rejects" />);
    expect(screen.getByText("Lot G-1:2025-01-01 : soldShares above shares")).toBeInTheDocument();
  });
});

describe("EtradeImportView (per-field import, fabricated workbooks)", () => {
  const RS_ROWS: LayoutRow[] = [
    { "Record Type": "Grant", "Grant Number": "G-1001", "Grant Date": "15-MAR-2021", "Granted Qty.": 100 },
    { "Record Type": "Vest Schedule", "Grant Number": "G-1001", "Vest Date": "05/15/2022", "Granted Qty.": 100 },
  ];

  async function fileOf(name: string, sheets: Parameters<typeof buildXlsx>[0]["sheets"]): Promise<File> {
    return new File([(await buildXlsx({ sheets })) as BlobPart], name, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  // The drop target of one field, found by its region name.
  function fieldInput(field: string): HTMLInputElement {
    return within(screen.getByRole("region", { name: `Champ ${field}` })).getByLabelText(/Choisir/, { selector: "input" }) as HTMLInputElement;
  }

  it("shows the privacy notice once, fills the two required fields and renders the USD lots", async () => {
    render(<EtradeImportView fx={previewFx()} />);
    expect(screen.getAllByText(PRIVACY)).toHaveLength(1);
    fireEvent.change(fieldInput("G&L étendu"), { target: { files: [await fileOf("export-gl.xlsx", [glExpandedSheet([])])] } });
    expect(await screen.findByText("Reconnu : G&L étendu (principal)")).toBeInTheDocument();
    fireEvent.change(fieldInput("Historique des avantages"), { target: { files: [await fileOf("export-rs.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet(RS_ROWS)])] } });
    // Z1 (rev 2.1 §3 A): the drops fold away once both required files are admitted; the toggle restores their status.
    expect(await screen.findByText("Fichiers : 2 reconnus.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Modifier les fichiers" }));
    expect(screen.getByText("Reconnu : Historique des avantages")).toBeInTheDocument();
    expect(await screen.findByText(/non simulable tant que non converti/)).toBeInTheDocument();
    expect((await screen.findAllByText("G-1001")).length).toBeGreaterThan(0);
  });

  it("re-opens the three folds with « Modifier les fichiers »", async () => {
    render(<EtradeImportView fx={previewFx()} />);
    fireEvent.change(fieldInput("G&L étendu"), { target: { files: [await fileOf("export-gl.xlsx", [glExpandedSheet([])])] } });
    expect(await screen.findByText("Reconnu : G&L étendu (principal)")).toBeInTheDocument();
    expect(screen.queryByText("Fichiers : 1 reconnus.")).toBeNull();
    fireEvent.change(fieldInput("Historique des avantages"), { target: { files: [await fileOf("export-rs.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet(RS_ROWS)])] } });
    expect(await screen.findByText("Fichiers : 2 reconnus.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Champ G&L étendu" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Champ Instantané de détention" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Modifier les fichiers" }));
    expect(screen.getByRole("region", { name: "Champ G&L étendu" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Champ Historique des avantages" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Champ Instantané de détention" })).toBeInTheDocument();
    expect(screen.queryByText("Fichiers : 2 reconnus.")).toBeNull();
  });

  it("explains the horizon date under its input (§6.5)", () => {
    render(<EtradeImportView fx={previewFx()} />);
    expect(screen.getByText("Date d'horizon : les ventes antérieures sont des ventes passées (plus-values figées) ; à partir de cette date, elles sont simulées (prix requis). Par défaut : aujourd'hui.")).toBeInTheDocument();
  });

  it("rejects a benefit file in the G&L field, names the view it looks like, and keeps the report gated", async () => {
    render(<EtradeImportView fx={previewFx()} />);
    fireEvent.change(fieldInput("G&L étendu"), { target: { files: [await fileOf("export-rs.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet(RS_ROWS)])] } });
    expect(await screen.findByText(/Ressemble à « Historique des avantages »/)).toBeInTheDocument();
    expect(screen.getByText(/Ajoutez au moins le G&L étendu/)).toBeInTheDocument();
    expect(screen.queryByText(/non simulable tant que non converti/)).not.toBeInTheDocument();
  });

  it("sets a collapsed G&L aside in the G&L field, as never read, and keeps the report gated", async () => {
    render(<EtradeImportView fx={previewFx()} />);
    const collapsed = layoutSheet("G&L_Collapsed", ["Record Type", "Plan Type", "Quantity", "Date Sold", "Capital Gains Status"], []);
    fireEvent.change(fieldInput("G&L étendu"), { target: { files: [await fileOf("G&L_Collapsed.xlsx", [collapsed])] } });
    expect(await screen.findByText(/Écarté, jamais lu/)).toBeInTheDocument();
    expect(screen.getByText(/Ajoutez au moins le G&L étendu/)).toBeInTheDocument();
  });

  it("rejects an unknown file with the format message in the field it was dropped on", async () => {
    render(<EtradeImportView fx={previewFx()} />);
    fireEvent.change(fieldInput("Historique des avantages"), { target: { files: [await fileOf("mystery.xlsx", [layoutSheet("Notes", ["Note"], [{ Note: "free" }])])] } });
    expect(await screen.findByText(/Format non reconnu/)).toBeInTheDocument();
  });

  it("admits two holding files and a benefit-type cross-check to the snapshot field, and caps a third holding file", async () => {
    render(<EtradeImportView fx={previewFx()} />);
    const holding = () => [holdingBlockedSheet([]), holdingUnvestedSheet([])];
    fireEvent.change(fieldInput("Instantané de détention"), {
      target: { files: [await fileOf("b-alt.xlsx", holding()), await fileOf("a-main.xlsx", holding())] },
    });
    expect(await screen.findByText("Reconnu : Détention, instantané alternatif")).toBeInTheDocument();
    expect(await screen.findByText("Reconnu : Détention, instantané principal")).toBeInTheDocument();
    fireEvent.change(fieldInput("Instantané de détention"), {
      target: { files: [await fileOf("c-third.xlsx", holding()), await fileOf("type.xlsx", [benefitRestrictedSheet(RS_ROWS)])] },
    });
    expect(await screen.findByText(/Limite atteinte/)).toBeInTheDocument();
    expect(await screen.findByText("Reconnu : Contrôle croisé par type d'avantage")).toBeInTheDocument();
  });
});

describe("CasTypeButton (the « cas type » action)", () => {
  it("loads the demo at once when the dossier is empty, and says so on the screen", () => {
    const loadDemo = vi.fn();
    render(<EtradeImportView fx={previewFx()} demo={{ lotCount: 0, loadDemo }} />);
    fireEvent.click(screen.getByRole("button", { name: "Charger le cas type" }));
    expect(loadDemo).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(`Cas type chargé — ${DEMO_LOTS.length} lots. Consultez l'onglet Diagnostic.`);
  });

  it("asks for confirmation before replacing a filled dossier", () => {
    const loadDemo = vi.fn();
    render(<EtradeImportView fx={previewFx()} demo={{ lotCount: 3, loadDemo }} />);
    fireEvent.click(screen.getByRole("button", { name: "Remplacer par le cas type" }));
    expect(screen.getByText(/Les réponses saisies ici ne sont pas conservées : un nouvel import les redemande\./)).toBeInTheDocument();
    expect(screen.getByText(/Un lot déjà présent n'est pas remplacé \(identifiant\)\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(loadDemo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remplacer par le cas type" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le remplacement" }));
    expect(loadDemo).toHaveBeenCalledTimes(1);
  });
});
