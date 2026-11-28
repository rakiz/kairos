import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "../App";

const NNBSP = "\u202F";

// Figures of the « Cas type Tech » demo, hand-computed from src/data/demo.ts (EUR lots only):
//   acquired value 132 000 + 66 000 + 57 500 = 255 500 ; latent 36 000 + 12 000 + 7 500 = 55 500
//   concentration acquired 255 500 / (255 500 + 900 000) = 22,1 % ; with unvested 343 500 / 1 243 500 = 27,6 %
// The label also names a table column (LotTable), so the figure is the match inside a <figure>.
function figure(label: string): HTMLElement {
  const found = screen.getAllByText(label).map((el) => el.closest("figure")).find((el) => el !== null);
  if (found === undefined || found === null) throw new Error(`no figure labelled ${label}`);
  return found;
}

function loadDemo() {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Charger le cas type" }));
}

function fillRsu(overrides: Record<string, string>) {
  const values: Record<string, string> = {
    Libellé: "Lot test", Parts: "10", "Cours de référence (par action)": "100",
    "Date d’attribution": "2025-01-01", "Date d’acquisition": "2026-01-01",
    "Cours à l’acquisition (par action)": "50", ...overrides,
  };
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}

describe("Diagnostic with the demo dossier", () => {
  it("shows the real amounts of the demo, not placeholders", () => {
    loadDemo();
    expect(figure("Valeur des lots acquis").textContent).toContain(`255${NNBSP}500`);
    expect(figure("Concentration").textContent).toContain("22,1");
    expect(figure("Plus-value latente").textContent).toContain(`55${NNBSP}500`);
    expect(figure("Concentration").textContent).toContain("27,6");
  });

  it("states that the USD lot is excluded from totals until FX lands", () => {
    loadDemo();
    expect(screen.getByText(/conversion FX à venir/)).toBeInTheDocument();
    // 300 sh x 95 USD, shown raw in the lot’s own currency.
    const row = screen.getByText("RSU US 2024, acquis").closest("tr") as HTMLElement;
    expect(row.textContent).toContain(`28${NNBSP}500${NNBSP}USD`);
  });

  it("removes a lot after an inline confirmation", () => {
    loadDemo();
    const row = screen.getByText("ESPP 2026, rabais 15 %").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Supprimer" }));
    fireEvent.click(within(row).getByRole("button", { name: "Confirmer la suppression" }));
    expect(screen.queryByText("ESPP 2026, rabais 15 %")).not.toBeInTheDocument();
  });

  it("adds a valid lot, then shows the engine error for an invalid one", () => {
    loadDemo();
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un lot" }));
    fillRsu({});
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    expect(screen.getByText("Lot test")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ajouter un lot" }));
    fillRsu({ Parts: "0" });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Erreur\s:\sParts\s:\snombre entier supérieur à 0\./);
  });

  it("refuses an ESPP lot taxed via payroll when the context does not exclude it from gross income", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un lot" }));
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "ESPP" } });
    fireEvent.change(screen.getByLabelText("Libellé"), { target: { value: "ESPP test" } });
    fireEvent.change(screen.getByLabelText("Parts"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Cours de référence (par action)"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Date d’achat"), { target: { value: "2026-03-01" } });
    fireEvent.change(screen.getByLabelText("Prix payé (par action)"), { target: { value: "85" } });
    fireEvent.change(screen.getByLabelText("Juste valeur à l’achat (par action)"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Cocher « Revenu brut hors rabais ESPP »");
  });

  it("shows the concentration callout when the stock is above the rule threshold", () => {
    loadDemo();
    expect(screen.queryByText("Repère de sensibilisation")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Patrimoine hors titres/), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(screen.getByText("Repère de sensibilisation")).toBeInTheDocument();
  });

  it("pre-fills the edit form and updates the lot in place (no second row)", () => {
    loadDemo();
    const row = screen.getByText("RSU 2022, acquis").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Modifier" }));
    expect(screen.getByLabelText("Libellé")).toHaveValue("RSU 2022, acquis");
    fireEvent.change(screen.getByLabelText("Parts"), { target: { value: "1000" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    expect(document.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(screen.getAllByText("RSU 2022, acquis")).toHaveLength(1);
    expect((screen.getByText("RSU 2022, acquis").closest("tr") as HTMLElement).textContent).toContain(`1${NNBSP}000`);
  });

  it("does not duplicate a lot when the demo replaces the dossier during an edit", () => {
    loadDemo();
    const row = screen.getByText("RSU 2022, acquis").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Modifier" }));
    fireEvent.click(screen.getByRole("button", { name: "Remplacer par le cas type" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le remplacement" }));
    expect(document.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "Enregistrer le lot" })).not.toBeInTheDocument();
  });

  it("asks for an inline confirmation before replacing a loaded dossier", () => {
    loadDemo();
    fireEvent.click(screen.getByRole("button", { name: "Remplacer par le cas type" }));
    expect(screen.getByRole("button", { name: "Confirmer le remplacement" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Remplacer par le cas type" })).toBeInTheDocument();
  });

  it("refuses a zero current price on the lot form, under the field", () => {
    loadDemo();
    fireEvent.click(screen.getByRole("button", { name: "Ajouter un lot" }));
    fireEvent.change(screen.getByLabelText("Libellé"), { target: { value: "Lot zéro" } });
    fireEvent.change(screen.getByLabelText("Parts"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Cours de référence (par action)"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    expect(screen.getByRole("alert")).toHaveTextContent("strictement positive");
  });

  it("round-trips a percent field (4 becomes 0,04 and is shown back as 4)", () => {
    loadDemo();
    fireEvent.change(screen.getByLabelText("Rendement sécurisé (%/an)"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(screen.getByLabelText("Rendement sécurisé (%/an)")).toHaveValue("4");
  });

  it("reports a household part count off the step under its field", () => {
    loadDemo();
    fireEvent.change(screen.getByLabelText("Parts du foyer"), { target: { value: "1,25" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(screen.getByRole("alert")).toHaveTextContent("multiple de 0,5");
  });

  it("keeps the dossier when switching to another tab and back", () => {
    loadDemo();
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    expect(document.querySelectorAll("tbody tr")).toHaveLength(5);
    // The count sits in its own tabular span, so the match is on the paragraph's full text.
    expect(
      screen.getByText((_, el) => el?.tagName === "P" && (el.textContent ?? "").includes("Dossier chargé, 5 lots")),
    ).toBeInTheDocument();
  });
});
