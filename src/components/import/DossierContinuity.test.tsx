import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DEMO_LOTS } from "../../data/demo";
import { defaultClientContext } from "../../data/defaults";
import { summaryOf, type CommitPayload } from "../../io/completion";
import { distinctHypotheses } from "../../io/hypotheses";
import { usePortfolio } from "../../hooks/usePortfolio";
import type { HypothesisEntry, HypothesisField, Lot } from "../../types/domain";
import DossierContinuity, { continuityOf } from "./DossierContinuity";

const SESSION = "Session seule : un rechargement de la page efface ce dossier.";
const STORED = "Enregistré sur cet appareil.";
const YEARS = "0 année(s) de plus-values";

function defaulted(field: HypothesisField, subject: string, fiscal: boolean): HypothesisEntry {
  return { field, subject, kind: "hypothese", fiscal, notice: "fabricated" };
}

function storedLots(): Lot[] {
  return DEMO_LOTS.map((lot, index) => index < 2 ? { ...lot, hypotheses: [defaulted("isQualified", "G-2001", true)] } : { ...lot });
}

function payload(): CommitPayload {
  return {
    lots: [storedLots()[0], storedLots()[3]],
    sales: [],
    realizedGains: [],
    esppExcludedFromGrossIncome: false,
    skippedYears: [],
    hypotheses: [],
  };
}

function panelProps(lots: readonly Lot[], report: ReturnType<typeof summaryOf> | null = null, persisted = false) {
  return { lots, clientContext: defaultClientContext(), report, persisted, onDiagnostic: () => undefined };
}

function StoredHarness({ committed }: { committed: readonly Lot[] }) {
  const portfolio = usePortfolio();
  const [visible, setVisible] = useState(true);
  return (
    <>
      <button type="button" onClick={() => portfolio.commitImport({ lots: [...committed], sales: [], context: null })}>Commit</button>
      <button type="button" onClick={() => setVisible((value) => !value)}>Switch tab</button>
      {visible && (
        <DossierContinuity
          lots={portfolio.lots}
          clientContext={portfolio.clientContext}
          report={null}
          persisted={false}
          onDiagnostic={() => undefined}
        />
      )}
    </>
  );
}

describe("Z0 continuity (AC11)", () => {
  it("counts the hypotheses of the persisted dossier after a commit and after a tab switch", () => {
    const committed = storedLots();
    const expected = distinctHypotheses(committed.flatMap((lot) => lot.hypotheses ?? []));
    const line = `${expected.length} valeur(s) à vérifier, dont ${expected.filter((entry) => entry.fiscal).length} à effet fiscal.`;
    const counts = continuityOf(committed, defaultClientContext());
    render(<StoredHarness committed={committed} />);
    expect(screen.queryByText(/valeur\(s\) à vérifier/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Commit" }));
    expect(screen.getByText(`Dossier chargé : ${counts.rsu} lot(s) RSU, ${counts.espp} lot(s) ESPP, ${YEARS}.`)).toBeInTheDocument();
    expect(screen.getByText(line)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Switch tab" }));
    fireEvent.click(screen.getByRole("button", { name: "Switch tab" }));
    expect(screen.getByText(line)).toBeInTheDocument();
  });

  it("omits the hypothesis line for a demo dossier with none", () => {
    const { container } = render(<DossierContinuity {...panelProps(DEMO_LOTS)} />);
    expect(container.textContent).not.toMatch(/valeur\(s\) à vérifier/);
    expect(screen.getByText(`Dossier chargé : 4 lot(s) RSU, 1 lot(s) ESPP, ${YEARS}.`)).toBeInTheDocument();
  });

  it("states the non-simulable USD lots from the persisted dossier", () => {
    render(<DossierContinuity {...panelProps(DEMO_LOTS)} />);
    expect(screen.getByText("1 lot(s) USD : non simulable tant que non convertie au dossier.")).toBeInTheDocument();
  });

  it("stays absent for an empty dossier with no report", () => {
    const { container } = render(<DossierContinuity {...panelProps([])} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Z0 wording, report and route (AC12-AC14)", () => {
  it.each([
    [false, SESSION, STORED],
    [true, STORED, SESSION],
  ])("follows the persisted flag (%s)", (persisted, shown, hidden) => {
    render(<DossierContinuity {...panelProps(DEMO_LOTS, null, persisted)} />);
    expect(screen.getByText(shown)).toBeInTheDocument();
    expect(screen.queryByText(hidden)).toBeNull();
  });

  it("states the committed counts and the skipped-id detail after a commit", () => {
    const report = summaryOf(payload(), ["L-1"], 2);
    render(<DossierContinuity {...panelProps(DEMO_LOTS, report)} />);
    expect(screen.getByText("Import ajouté : 1 lot(s) RSU, 1 lot(s) ESPP.")).toBeInTheDocument();
    expect(screen.getByText("0 vente(s) après horizon, 0 année(s) de plus-values, 2 ligne(s) rejetée(s) ou en conflit, 1 lot(s) ignoré(s), identifiant déjà présent : L-1.")).toBeInTheDocument();
  });

  it("states that nothing was added only when ids were skipped", () => {
    const report = summaryOf({ ...payload(), lots: [] }, ["L-1", "L-2"], 0);
    render(<DossierContinuity {...panelProps(DEMO_LOTS, report)} />);
    expect(screen.getByText("Aucun lot ajouté : identifiant(s) déjà présent(s).")).toBeInTheDocument();
    expect(screen.getByText("0 vente(s) après horizon, 0 année(s) de plus-values, 2 lot(s) ignoré(s), identifiant déjà présent : L-1, L-2.")).toBeInTheDocument();
  });

  it("prints no added/skipped claim for a commit with neither", () => {
    const report = summaryOf({ ...payload(), lots: [] }, [], 0);
    render(<DossierContinuity {...panelProps(DEMO_LOTS, report)} />);
    expect(screen.queryByText(/Import ajouté|Aucun lot ajouté/)).toBeNull();
    expect(screen.getByText("0 vente(s) après horizon, 0 année(s) de plus-values.")).toBeInTheDocument();
  });

  it("states both re-import caveats with a loaded dossier", () => {
    render(<DossierContinuity {...panelProps(DEMO_LOTS)} />);
    expect(screen.getByText(/Un nouvel import ne remplace pas un lot déjà présent\./)).toBeInTheDocument();
    expect(screen.getByText(/Les réponses saisies ici ne sont pas conservées : un nouvel import les redemande\./)).toBeInTheDocument();
  });

  it("routes to Diagnostic without changing the location", () => {
    const onDiagnostic = vi.fn();
    const before = window.location.href;
    render(<DossierContinuity {...{ ...panelProps(DEMO_LOTS), onDiagnostic }} />);
    fireEvent.click(screen.getByRole("button", { name: "Voir le diagnostic" }));
    expect(onDiagnostic).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe(before);
  });
});
