import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RULESETS } from "../config/rulesets";
import { createFxStore } from "../fx/store";
import type { Portfolio } from "../hooks/usePortfolio";
import type { ClientContext, Lot } from "../types/domain";
import { dossierRsu, rwCtx } from "../runway/__fixtures__/rwFixtures";
import Runway, { type RunwayEdits } from "./Runway";

// A gated engine fault makes one strategy fail while the others still project (§9.1 B5).
const gate = vi.hoisted(() => ({ armed: false }));
vi.mock("../engine/simulate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../engine/simulate")>();
  return {
    ...actual,
    simulatePlan: (input: Parameters<typeof actual.simulatePlan>[0], resolve: Parameters<typeof actual.simulatePlan>[1]) => {
      if (gate.armed && input.sales.some((sale) => sale.shares > 1600)) throw new Error("boom: simulated per-strategy engine failure");
      return actual.simulatePlan(input, resolve);
    },
  };
});

const SESSION = "2026-11-30";

// The RW-5 lot: 2 000 shares, vest 200, sellable 2026-01-01, price 200, qualified RSU (§9.1).
function rw5Lot(): Lot {
  return dossierRsu({ id: "Q", label: "Lot Q", shares: 2000, vestPricePerShare: 200, currentPricePerShare: 200, availableFromDate: "2026-01-01" }).lot;
}

// The six mutators of usePortfolio, as spies: the runway path must never call them (RW-11).
function mutatorSpies() {
  return {
    commitImport: vi.fn(),
    addLot: vi.fn(),
    updateLot: vi.fn(),
    removeLot: vi.fn(),
    setClientContext: vi.fn(),
    resetDemo: vi.fn(),
  };
}

function portfolioOf(lots: Lot[], ctx: ClientContext, spies: ReturnType<typeof mutatorSpies>): Portfolio {
  return { ...spies, lots, clientContext: ctx, sales: [], importedIds: new Set() } as unknown as Portfolio;
}

function renderRunway(lots: Lot[], edits: RunwayEdits = {}, ctx = rwCtx()) {
  const fx = createFxStore({ todayIso: SESSION, basis: RULESETS[0].fxRateBasis });
  const onEdit = vi.fn();
  const onStrategy = vi.fn();
  const spies = mutatorSpies();
  const view = render(
    <Runway portfolio={portfolioOf(lots, ctx, spies)} fx={fx} edits={edits} onEdit={onEdit} strategy="regular" onStrategy={onStrategy} />,
  );
  return { ...view, onEdit, onStrategy, spies };
}

describe("Runway: no strategy selected (null)", () => {
  it("shows the strip and the prompt, and no detailed calendar, chart or per-year detail", () => {
    const fx = createFxStore({ todayIso: SESSION, basis: RULESETS[0].fxRateBasis });
    const spies = mutatorSpies();
    const usd = dossierRsu({ id: "U", label: "Lot U", currency: "USD", shares: 100, vestPricePerShare: 50, currentPricePerShare: 60 }).lot;
    render(<Runway portfolio={portfolioOf([rw5Lot(), usd], rwCtx(), spies)} fx={fx} edits={{}} onEdit={vi.fn()} strategy={null} onStrategy={vi.fn()} />);
    expect(screen.getByText("Choisissez une stratégie pour afficher le calendrier détaillé.")).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(radios.some((radio) => (radio as HTMLInputElement).checked)).toBe(false);
    expect(screen.getByRole("table", { name: /Bilan des trois stratégies/ })).toBeInTheDocument();
    expect(screen.getByText(/1 lot\(s\) non simulé\(s\) : /)).toBeInTheDocument();
    expect(screen.queryByText(/^Calendrier : /)).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByText("Détail année par année (règles de chaque année)")).not.toBeInTheDocument();
  });

  it("FATAL is shown with no strategy selected (error line, no projection)", () => {
    const fx = createFxStore({ todayIso: SESSION, basis: RULESETS[0].fxRateBasis });
    render(<Runway portfolio={portfolioOf([rw5Lot()], rwCtx({ annualGrossIncome: -1 }), mutatorSpies())} fx={fx} edits={{}} onEdit={vi.fn()} strategy={null} onStrategy={vi.fn()} />);
    expect(screen.getByText(/Projection non calculée/)).toBeInTheDocument();
    expect(screen.queryByText("Choisissez une stratégie pour afficher le calendrier détaillé.")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

describe("Runway: empty, FATAL and flagged states", () => {
  it("an empty dossier shows « Aucun lot » and no projection", () => {
    renderRunway([]);
    expect(screen.getByText(/Aucun lot/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("a target above the legal threshold shows the error line and no chart", () => {
    renderRunway([rw5Lot()], { targetAnnualAcquisitionGain: 10000000 });
    expect(screen.getByText(/Projection non calculée/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("RW-26: annualGrossIncome -1 is FATAL (error line, no projection); 0 is FLAGGED and the projection runs", () => {
    const fatal = renderRunway([rw5Lot()], {}, rwCtx({ annualGrossIncome: -1 }));
    expect(screen.getByText(/Projection non calculée/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    fatal.unmount();
    renderRunway([rw5Lot()], {}, rwCtx({ annualGrossIncome: 0 }));
    expect(screen.getByText(/revenu hors RSU non renseigné : TMI indicatif/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Gain d'acquisition/ })).toBeInTheDocument();
  });

  it("a non-converted lot is counted as non simulé with its reason", () => {
    const usd = dossierRsu({ id: "U", label: "Lot U", currency: "USD", shares: 100, vestPricePerShare: 50, currentPricePerShare: 60 }).lot;
    renderRunway([rw5Lot(), usd]);
    expect(screen.getByText(/1 lot\(s\) non simulé\(s\) : /)).toBeInTheDocument();
  });
});

describe("Runway: strip counts (RW-5 under B2, RW-4 under B1)", () => {
  it("B2 shows 4 blocked years; B1 shows 1 overshoot year", () => {
    renderRunway([rw5Lot()]);
    const strip = within(screen.getByRole("table", { name: /Bilan des trois stratégies/ }));
    expect(strip.getByRole("row", { name: /B2/ })).toHaveTextContent("4 ans");
    expect(strip.getByRole("row", { name: /B1/ })).toHaveTextContent("1 an");
    expect(screen.queryByText(/Choisissez une stratégie/)).not.toBeInTheDocument();
  });

  it("an errored strategy shows its error line while the others keep their figures", () => {
    gate.armed = true;
    try {
      renderRunway([rw5Lot()]);
      const strip = within(screen.getByRole("table", { name: /Bilan des trois stratégies/ }));
      const b1 = strip.getByRole("row", { name: /B1/ });
      expect(b1).toHaveTextContent(/Erreur\s*:/);
      expect(b1).toHaveTextContent("Saisie incohérente");
      expect(b1.querySelectorAll("td")).toHaveLength(1);
      expect(strip.getByRole("row", { name: /B2/ })).toHaveTextContent("4 ans");
      const regular = strip.getByRole("row", { name: /A « vente régulière/ });
      expect(regular).toHaveTextContent(/ans/);
      expect(regular.querySelectorAll("td")).toHaveLength(6);
    } finally {
      gate.armed = false;
    }
  });
});

describe("Runway: visible figures, hypotheses and flags", () => {
  it("frozen rules are labelled on the rows from 2027", () => {
    renderRunway([rw5Lot()]);
    expect(screen.getByText(/règles 2026 figées \(D9\), appliquées à l'année 2027/)).toBeInTheDocument();
  });

  it("the hypothesis ids H33, H36a, H36b, H41, H42, H44 are visible", () => {
    const { container } = renderRunway([rw5Lot()]);
    for (const id of ["H33", "H36a", "H36b", "H41", "H42", "H44"]) {
      expect(container.textContent).toContain(id);
    }
  });

  it("the refresh grant line and the unmodelled-grant line are visible when a refresh is typed", () => {
    renderRunway([rw5Lot()], { annualGrantValueEur: 120000 });
    expect(screen.getByText(/Renouvellements modélisés : 2027, 2028, 2029, 2030/)).toBeInTheDocument();
    expect(screen.getByText(/renouvellements à partir de 2031 non modélisés \(sortie de l'horizon\)/)).toBeInTheDocument();
  });

  it("both folds (advanced hypotheses and each year) are closed by default", () => {
    renderRunway([rw5Lot()]);
    expect(screen.getByText("Hypothèses avancées").closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("Détail 2026").closest("details")).not.toHaveAttribute("open");
  });
});

describe("Runway: chart", () => {
  it("the chart wrapper is role img with an aria-label and renders with explicit width and height", () => {
    const { container } = renderRunway([rw5Lot()]);
    expect(screen.getByRole("img", { name: /Gain d'acquisition par année, plafond/ })).toBeInTheDocument();
    const surface = container.querySelector("svg.recharts-surface");
    expect(surface?.getAttribute("width")).toBe("760");
    expect(surface?.getAttribute("height")).toBe("300");
  });
});

describe("Runway: read-only and non-advice", () => {
  it("RW-12: no forbidden verb in the rendered text", () => {
    const { container } = renderRunway([rw5Lot()], { annualGrantValueEur: 120000 });
    expect(container.textContent).not.toMatch(/il faut vendre|je recommande|meilleure option|recommandé/i);
    expect(container.textContent).toContain("Ce n'est pas une recommandation : le CGP décide.");
  });

  it("RW-11: no Portfolio mutator is named in the runway sources (all of src/runway/**, and the UI)", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const runwayDir = join(here, "../runway");
    const uiDir = join(here, "runway");
    const runwaySources = readdirSync(runwayDir, { recursive: true }).map(String).filter((name) => /\.tsx?$/.test(name));
    const files = [
      join(here, "Runway.tsx"),
      ...readdirSync(uiDir).filter((name) => name.endsWith(".tsx")).map((name) => join(uiDir, name)),
      ...runwaySources.map((name) => join(runwayDir, name)),
    ];
    const mutator = /\b(addLot|updateLot|removeLot|setClientContext|resetDemo|commitImport)\b/;
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(mutator);
    }
  });

  it("RW-11 runtime: after mount and interaction, none of the six mutator spies was called", () => {
    const { spies, onEdit, onStrategy, container } = renderRunway([rw5Lot()], { annualGrantValueEur: 120000 });
    const target = screen.getByLabelText(/Cible annuelle/);
    fireEvent.change(target, { target: { value: "250000" } });
    fireEvent.blur(target);
    fireEvent.click(screen.getByRole("radio", { name: /B2/ }));
    expect(onEdit).toHaveBeenCalled();
    expect(onStrategy).toHaveBeenCalledWith("waitThenCapped");
    expect(container.textContent).toContain("Calendrier");
    for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
  });
});
