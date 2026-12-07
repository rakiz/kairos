import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RULESETS } from "../config/rulesets";
import { createFxStore } from "../fx/store";
import type { Portfolio } from "../hooks/usePortfolio";
import { optimize, type OptimizeResult, type ProfileResult, type RankedCandidate } from "../optimizer/optimize";
import { dossierRsu, rwCtx } from "../runway/__fixtures__/rwFixtures";
import type { YearPlanResult, YearTaxResult } from "../types/api";
import type { ClientContext, Lot } from "../types/domain";
import Optimizer, { type OptimizerEdits, type OptimizerSelection } from "./Optimizer";

// The engine-level oracles are tested in O2; this mock isolates the screen (§10, wave O3).
vi.mock("../optimizer/optimize", () => ({ optimize: vi.fn() }));
const optimizeMock = vi.mocked(optimize);
const SESSION = "2026-11-30";
const CAPTION = "Les plans ne vendent pas les mêmes quantités : comparez aussi la part vendue et la part restante avant de comparer les capitaux. Classement selon le capital net investi : ce n'est pas une recommandation, le CGP décide.";
const NOTICE = "Heuristique pédagogique, non optimale : le plan est le meilleur trouvé par recherche locale sur une grille de rythmes, pas un optimum prouvé.";

function mutatorSpies() {
  return { commitImport: vi.fn(), addLot: vi.fn(), updateLot: vi.fn(), removeLot: vi.fn(), setClientContext: vi.fn(), resetDemo: vi.fn() };
}

function portfolioOf(lots: Lot[], ctx: ClientContext, spies = mutatorSpies()): Portfolio {
  return { ...spies, lots, clientContext: ctx, sales: [], importedIds: new Set() } as unknown as Portfolio;
}

function lot(): Lot {
  return dossierRsu({ id: "Q", label: "Lot Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" }).lot;
}

const row = (year: number, totalTax: number, cehr = 0): YearPlanResult => ({
  year,
  result: {
    year, rulesTaxYear: 2026, frozenAssumption: true, noRulesForYear: false,
    householdTaxableBase: 100000, totalTax, cehr, proceeds: totalTax + 1000,
  } as YearTaxResult,
  pendingCsgCarry: 0,
});

function rankedOf(overrides: Partial<RankedCandidate> = {}): RankedCandidate {
  return {
    origin: "search-S1",
    candidate: {
      paceByYear: new Map([[2026, 0.25]]),
      perTypeSaleDate: new Map(),
      tranches: [{ lotId: "Q", label: "Lot Q", year: 2026, saleDate: "2026-06-01", shares: 500, fractionOfHeld: 0.25, reason: "optimized" }],
      origin: "search-S1",
    },
    w: 390000,
    feasible: true,
    violation: null,
    label: null,
    conversion: 0.25,
    residualShares: 1500,
    residualValueAtE: 300000,
    deconcentration: 0.5,
    unsellableShares: 0,
    rows: [row(2026, 1200), row(2035, 800), row(2036, 2400, 300), row(2037, -120)],
    spanEnd: 2037,
    palierBindingYears: [2027],
    freshSharesSoldByYear: [{ year: 2026, shares: 500 }],
    tmiMax: 0.3,
    ...overrides,
  };
}

function profileOf(id: ProfileResult["id"], r: number, overrides: Partial<ProfileResult> = {}): ProfileResult {
  const best = rankedOf();
  return {
    id, r, status: "ok", f2Message: null, f3Rule: null, f4: [],
    p1FailureYear: null, p1Label: null,
    ownFinals: { S0: null, S1: null },
    candidates: [best], reportedBest: best,
    ...overrides,
  };
}

function resultOf(overrides: Partial<OptimizeResult> = {}): OptimizeResult {
  return {
    status: "ok", message: null, start: 2026, E: 2035,
    settings: {
      avoidCehr: true, tmiCeiling: null, maxYearShare: 0.25, terminalValuation: "netLiquidation",
      paceSteps: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5], maxPasses: 4, maxEvaluationsPerSeed: 1536,
    },
    seeds: { s0Violation: null, s1Built: true },
    p1FailureYear: null,
    r21: { v: 300000, threshold: 1200000, palierInert: false },
    runwayErrors: {},
    profiles: [profileOf("secure", 0.03), profileOf("medium", 0.05), profileOf("risky", 0.07)],
    evaluationsTotal: 42,
    refresh: { modelledGrants: [], grantsRoundedToZero: [], unmodelledGrantsFrom: null },
    ...overrides,
  };
}

function Harness({ initialResult = null, ctx = rwCtx(), edits = {}, spies = mutatorSpies(), onEdit }: {
  initialResult?: OptimizeResult | null;
  ctx?: ClientContext;
  edits?: OptimizerEdits;
  spies?: ReturnType<typeof mutatorSpies>;
  onEdit?: (next: OptimizerEdits) => void;
}) {
  const [result, setResult] = useState<OptimizeResult | null>(initialResult);
  const [selection, setSelection] = useState<OptimizerSelection | null>(null);
  const [editState, setEditState] = useState<OptimizerEdits>(edits);
  const fx = createFxStore({ todayIso: SESSION, basis: RULESETS[0].fxRateBasis });
  return (
    <Optimizer
      portfolio={portfolioOf([lot()], ctx, spies)}
      fx={fx}
      runwayEdits={{}}
      edits={editState}
      onEdit={(next) => { setEditState(next); onEdit?.(next); }}
      result={result}
      onResult={setResult}
      selection={selection}
      onSelection={setSelection}
    />
  );
}

beforeEach(() => optimizeMock.mockReset());

describe("Optimizer screen (§9.3)", () => {
  it("starts with no result, no preselection and the prompt line gating the calendar", () => {
    render(<Harness initialResult={resultOf()} />);
    expect(screen.getByText("Choisissez un plan pour afficher son calendrier détaillé.")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: /Calendrier détaillé du plan choisi/ })).not.toBeInTheDocument();
    expect(screen.getAllByText(/Capital net investi/)).toHaveLength(3);
    fireEvent.click(screen.getAllByRole("button", { name: "Afficher le calendrier" })[0]);
    expect(screen.getByRole("table", { name: /Calendrier détaillé du plan choisi/ })).toBeInTheDocument();
    expect(screen.queryByText("Choisissez un plan pour afficher son calendrier détaillé.")).not.toBeInTheDocument();
  });

  it("shows the notice, the caption, the price basis and the three profile columns", () => {
    render(<Harness initialResult={resultOf()} />);
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByText(CAPTION)).toBeInTheDocument();
    expect(screen.getByText(/Trajectoire de cours de référence/)).toHaveTextContent(/les baisses de cours ne sont pas modélisées ici/);
    for (const [name, yieldPct] of [["Sécurisé", "3"], ["Modéré", "5"], ["Risqué", "7"]] as const) {
      const column = screen.getByRole("region", { name });
      expect(within(column).getByRole("heading", { level: 3 })).toHaveTextContent(new RegExp(`${yieldPct}\\s*%`));
      expect(within(column).getByText(/Capital net investi, valeur de/)).toBeInTheDocument();
    }
  });

  it("uses no forbidden verb, no rank badge and no « à l'horizon » copy", () => {
    const { container } = render(<Harness initialResult={resultOf()} />);
    expect(container.textContent).not.toMatch(/il faut vendre|je recommande|meilleure option|recommandé|\brang\b/i);
    expect(container.textContent).not.toMatch(/à l'horizon/i);
    expect(container.querySelectorAll("[data-rank]")).toHaveLength(0);
    expect(screen.getAllByText("plan identique pour les trois profils")).toHaveLength(3);
  });

  it("renders the CSG row line, the valuation line and the identical-plan line", () => {
    render(<Harness initialResult={resultOf()} />);
    expect(screen.getAllByText(/Ligne CSG \(dernière ligne du moteur\) : 2037/)).toHaveLength(3);
    const valuationLines = screen.getAllByText(/valorisation au 1er janvier/);
    expect(valuationLines).toHaveLength(3);
    for (const line of valuationLines) {
      expect(line).toHaveTextContent(/sous les règles figées de/);
      expect(line).toHaveTextContent(/prix et impôt extrapolés/);
    }
    expect(screen.getAllByText(/CEHR de la valorisation/)).toHaveLength(3);
    expect(screen.getAllByText(/hors palier : actions acquises dans l'année : 2026 \(500\sactions\)/)).toHaveLength(3);
    expect(screen.getAllByText("Palier atteint en 2027.")).toHaveLength(3);
  });

  it("renders the hors-horizon CSG variant when the engine's last row exceeds E+2", () => {
    const best = rankedOf({
      rows: [row(2026, 1200), row(2036, 2400), row(2038, 10)],
      spanEnd: 2039,
      candidate: {
        paceByYear: new Map([[2038, 1]]),
        perTypeSaleDate: new Map(),
        tranches: [{ lotId: "Q", label: "Lot Q", year: 2038, saleDate: "2038-06-01", shares: 500, fractionOfHeld: 1, reason: "optimized" }],
        origin: "search-S1",
      },
    });
    const result = resultOf({ profiles: [profileOf("secure", 0.03, { candidates: [best], reportedBest: best })] });
    render(<Harness initialResult={result} />);
    expect(screen.getByText("hors horizon : ligne 2039 non comptée")).toBeInTheDocument();
  });

  it("renders F2, F3, F4, F5 and the infeasibility labels from the canned result", () => {
    const best = rankedOf({
      label: "hors garde-fous : CEHR, première année 2028",
      violation: { rule: "CEHR", year: 2028 },
      feasible: false,
      unsellableShares: 120,
    });
    const result = resultOf({
      refresh: { modelledGrants: [2027], grantsRoundedToZero: [2027], unmodelledGrantsFrom: 2032 },
      profiles: [
        profileOf("secure", 0.03, { status: "f2", f2Message: "panne moteur", candidates: [], reportedBest: null }),
        profileOf("medium", 0.05, { status: "f3", f3Rule: "TMI", candidates: [], reportedBest: null }),
        profileOf("risky", 0.07, { f4: ["S1"], p1Label: "métrique non comparable : CEHR des autres revenus, année 2030", candidates: [best], reportedBest: best }),
      ],
    });
    const { container } = render(<Harness initialResult={result} ctx={{ ...rwCtx(), annualGrossIncome: 0 }} />);
    expect(screen.getByText("revenu hors RSU non renseigné : TMI indicatif")).toBeInTheDocument();
    expect(screen.getByText("renouvellement 2027 arrondi à 0 action : la valeur saisie ne donne aucune action.")).toBeInTheDocument();
    expect(screen.getByText("renouvellements à partir de 2032 non modélisés (sortie de l'horizon).")).toBeInTheDocument();
    expect(screen.getByText(/Erreur de calcul pour ce profil : panne moteur/)).toBeInTheDocument();
    expect(screen.getByText("aucun plan ne respecte les garde-fous actifs : TMI")).toBeInTheDocument();
    expect(screen.getByText(/recherche interrompue au budget de/)).toHaveTextContent(/évaluations pour la graine S1/);
    expect(screen.getByText("métrique non comparable : CEHR des autres revenus, année 2030")).toBeInTheDocument();
    expect(screen.getByText("hors garde-fous : CEHR, première année 2028")).toBeInTheDocument();
    expect(container.textContent).toMatch(/non vendable dans l'horizon : 120/);
  });

  it("F1 is global: a fatal result shows one error line and no profile column", () => {
    render(<Harness initialResult={resultOf({ status: "fatal", message: "Invalid runway parameters" })} />);
    expect(screen.getByText("Optimisation non calculée : la saisie ou le dossier est invalide.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Sécurisé" })).not.toBeInTheDocument();
  });

  it("hides the valuation line when no sellable share remains at E", () => {
    const best = rankedOf({ residualShares: 120, unsellableShares: 120 });
    const result = resultOf({ profiles: [profileOf("secure", 0.03, { candidates: [best], reportedBest: best })] });
    render(<Harness initialResult={result} />);
    expect(screen.queryByText(/valorisation au 1er janvier/)).not.toBeInTheDocument();
    expect(screen.getByText(/Ligne CSG \(dernière ligne du moteur\) : 2037/)).toBeInTheDocument();
  });

  it("shows « valeur brute, pro-détention » only under gross residual", () => {
    const settings = { ...resultOf().settings, terminalValuation: "grossResidual" as const };
    render(<Harness initialResult={resultOf({ settings })} />);
    expect(screen.getAllByText(/valeur brute, pro-détention/)).toHaveLength(3);
    expect(screen.queryByText(/valorisation au 1er janvier/)).not.toBeInTheDocument();
  });

  it("CSG line under grossResidual with refresh reads the carried span end, not the last row", () => {
    const best = rankedOf({ rows: [row(2032, 240), row(2027, 120)], spanEnd: 2032 });
    const settings = { ...resultOf().settings, terminalValuation: "grossResidual" as const };
    const result = resultOf({
      settings,
      refresh: { modelledGrants: [2027, 2028], grantsRoundedToZero: [], unmodelledGrantsFrom: 2031 },
      profiles: [profileOf("secure", 0.03, { candidates: [best], reportedBest: best })],
    });
    render(<Harness initialResult={result} />);
    expect(screen.getByText(/Ligne CSG \(dernière ligne du moteur\) : 2032/)).toBeInTheDocument();
    expect(screen.queryByText(/Ligne CSG \(dernière ligne du moteur\) : 2027/)).not.toBeInTheDocument();
    expect(screen.getByText(/Renouvellements modélisés/)).toBeInTheDocument();
  });
});

describe("Optimizer run and inputs", () => {
  it("shows the busy line before the click, then the results, and never runs on mount", () => {
    optimizeMock.mockReturnValue(resultOf());
    render(<Harness />);
    expect(optimizeMock).not.toHaveBeenCalled();
    expect(screen.getByText("calcul en cours")).toBeInTheDocument();
    expect(screen.queryAllByText(/Capital net investi/)).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Lancer l'optimisation" }));
    expect(optimizeMock).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText(/Capital net investi/)).toHaveLength(3);
    expect(screen.queryByText("calcul en cours")).not.toBeInTheDocument();
  });

  it("commits a main-panel edit and resets an advanced edit through the absent-key convention", () => {
    const onEdit = vi.fn();
    const spies = mutatorSpies();
    optimizeMock.mockReturnValue(resultOf());
    render(<Harness onEdit={onEdit} spies={spies} edits={{ maxPasses: 2 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Lancer l'optimisation" }));
    fireEvent.click(screen.getByText("Hypothèses avancées"));
    const reset = screen.getAllByRole("button", { name: "Réinitialiser" });
    expect(reset).toHaveLength(1);
    fireEvent.click(reset[0]);
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ maxPasses: undefined }));
    fireEvent.change(screen.getByLabelText("Éviter la surtaxe CEHR"), { target: { value: "no" } });
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ avoidCehr: false }));
    for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
  });

  it("OPT-10: no Portfolio mutator is named in the optimizer UI sources", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const dir = join(here, "optimizer");
    const files = [join(here, "Optimizer.tsx"), ...readdirSync(dir).filter((name) => name.endsWith(".tsx")).map((name) => join(dir, name))];
    const mutator = /\b(addLot|updateLot|removeLot|setClientContext|resetDemo|commitImport)\b/;
    for (const file of files) expect(readFileSync(file, "utf8"), file).not.toMatch(mutator);
  });
});
