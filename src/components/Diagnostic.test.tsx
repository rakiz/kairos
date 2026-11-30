import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../App";

const NNBSP = "\u202F";
const TODAY = "2026-11-29";

// Figures of the « Cas type Tech » demo, hand-computed from src/data/demo.ts. The EUR lots give
//   acquired value 132 000 + 66 000 + 57 500 = 255 500 ; latent 36 000 + 12 000 + 7 500 = 55 500
// The USD lot (300 sh, vest 70 USD on 2025-02-01, price 95 USD) joins the totals once converted:
//   rates 0.96219 (2025-02-01) and 0.91266 (today) ; value 26 010.81 EUR ; latent 5 804.82 EUR.
// Rendered figures are at 0 decimals (F1), so the assertions read the rendered strings:
//   value 281 511 (intermediate 281 510.81), concentration 23,8 % (intermediate 0.2383),
//   latent 61 305 (intermediate 61 304.82), concentration with unvested 29,1 % (intermediate 0.2911).
// The 2-decimal values are intermediate, not rendered: they are never asserted as text here.
// The label also names a table column (LotTable), so the figure is the match inside a <figure>.
function figure(label: string): HTMLElement {
  const found = screen.getAllByText(label).map((el) => el.closest("figure")).find((el) => el !== null);
  if (found === undefined || found === null) throw new Error(`no figure labelled ${label}`);
  return found;
}

// Frankfurter bodies: the vest day is published; today's request is answered by the last published day.
function stubRates(today: { effective: string; rate: number } = { effective: TODAY, rate: 0.91266 }) {
  const fetchStub = vi.fn(async (input: string | URL) => {
    const date = new URL(String(input)).searchParams.get("date");
    const body = date === "2025-02-01"
      ? { date: "2025-02-01", base: "USD", quote: "EUR", rate: 0.96219 }
      : { date: today.effective, base: "USD", quote: "EUR", rate: today.rate };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchStub);
  return fetchStub;
}

function loadDemo() {
  render(<App todayIso={TODAY} />);
  fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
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
  it("shows the converted totals of the demo once the USD rates resolve", async () => {
    stubRates();
    loadDemo();
    await waitFor(() => expect(figure("Valeur des lots acquis").textContent).toContain(`281${NNBSP}511`));
    expect(figure("Concentration").textContent).toContain("23,8");
    expect(figure("Plus-value latente").textContent).toContain(`61${NNBSP}305`);
    expect(figure("Concentration").textContent).toContain("29,1");
  });

  it("converts the USD lot row to EUR and keeps its raw amount as the origin", async () => {
    stubRates();
    loadDemo();
    const row = screen.getByText("RSU US 2024, acquis").closest("tr") as HTMLElement;
    await waitFor(() => expect(row.textContent).toContain(`26${NNBSP}011${NNBSP}€`));
    expect(row.textContent).toContain(`5${NNBSP}805${NNBSP}€`);
    // The origin keeps the raw amount with the rate and its date, for each of the two figures (ANTI_PATTERNS #14).
    expect(row.textContent).toContain(`28${NNBSP}500${NNBSP}USD au taux BCE du 29/11/2026 (0,91266)`);
    expect(row.textContent).toContain(`base d’acquisition par action : 70${NNBSP}USD au taux BCE du 01/02/2025 (0,96219)`);
  });

  it("names the rate dates in the legend: the last published rate for a provisional today", async () => {
    stubRates({ effective: "2026-11-27", rate: 0.91266 });
    loadDemo();
    const legend = (): HTMLElement => screen.getByText(/via frankfurter\.dev/);
    await waitFor(() => expect(legend().textContent).toContain("dernier taux publié du 27/11/2026"));
    expect(legend().textContent).toContain("taux BCE du 01/02/2025");
    expect(screen.getByText(/seuls la paire de devises et la date de valorisation/)).toBeInTheDocument();
    expect(figure("Valeur des lots acquis").textContent).toContain(`281${NNBSP}511`);
  });

  it("shows the USD lot as pending, never as an unavailable rate, while the rate is in flight", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    loadDemo();
    const row = screen.getByText("RSU US 2024, acquis").closest("tr") as HTMLElement;
    expect(row.textContent).toContain("conversion en attente");
    expect(row.textContent).toContain(`28${NNBSP}500${NNBSP}USD`);
    expect(row.textContent).not.toContain("taux indisponible");
    expect(screen.getByText(/1 lot\(s\) en devise étrangère \(USD\) : 0 converti\(s\) en EUR,\s*1 en attente de conversion/)).toBeInTheDocument();
    // n3: the form's count of unverified lots names the pending one.
    expect(screen.getByText(/1 lot\(s\) non converti\(s\) \(1 en attente, 0 exclus\)/)).toBeInTheDocument();
    // The figures leave the pending lot out instead of counting it as 0 (D4).
    expect(figure("Valeur des lots acquis").textContent).toContain(`255${NNBSP}500`);
  });

  it("excludes the USD lot with its reason when the rate cannot be fetched", async () => {
    loadDemo();
    const row = screen.getByText("RSU US 2024, acquis").closest("tr") as HTMLElement;
    await waitFor(() => expect(row.textContent).toContain("exclu : taux indisponible"));
    expect(screen.getByText(/1 exclu\(s\) des totaux/)).toBeInTheDocument();
    // n3: the form's count of unverified lots names the excluded one.
    expect(screen.getByText(/1 lot\(s\) non converti\(s\) \(0 en attente, 1 exclus\)/)).toBeInTheDocument();
    // The exclusion is counted nowhere: 255 500 is the EUR-only figure, and the concentration is 22,1 %, not a
    // figure that counted the USD lot as 0 (fail-closed, MJ4).
    expect(figure("Valeur des lots acquis").textContent).toContain(`255${NNBSP}500`);
    expect(figure("Concentration").textContent).toContain("22,1");
    expect(figure("Concentration").textContent).toContain("1 lot(s) non converti(s) non comptés");
    // The O2 notice names the request even when the rate failed (MJ2).
    expect(screen.getByText(/seuls la paire de devises et la date de valorisation/)).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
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

  it("warns that the rates are not kept when the local cache refuses to persist them (n4)", async () => {
    stubRates();
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    loadDemo();
    await waitFor(() => expect(screen.getByText(/Cache local indisponible/)).toBeInTheDocument());
    setItem.mockRestore();
  });
});
