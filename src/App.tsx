import { useState } from "react";
import Amount from "./components/Amount";
import DisclaimerBanner from "./components/DisclaimerBanner";
import Diagnostic from "./components/Diagnostic";
import DossierContinuity from "./components/import/DossierContinuity";
import EtradeImportView from "./components/import/EtradeImportView";
import ImportCompletion from "./components/import/ImportCompletion";
import Optimizer, { type OptimizerEdits, type OptimizerSelection } from "./components/Optimizer";
import Runway, { type RunwayEdits } from "./components/Runway";
import type { OptimizeResult } from "./optimizer/optimize";
import type { Strategy } from "./runway/types";
import { RULESETS } from "./config/rulesets";
import { requiredPairs } from "./fx/pairs";
import { createFxStore, type FxStore } from "./fx/store";
import { useFxRates } from "./hooks/useFxRates";
import { DOSSIER_PERSISTED, usePortfolio, type Portfolio } from "./hooks/usePortfolio";
import type { ImportSummary } from "./io/completion";

// Import leads the flow: it feeds the dossier that the later tabs read.
const TABS = ["Import", "Diagnostic", "Runway", "Optimisation", "Comparateur", "Scénarios"] as const;
type Tab = (typeof TABS)[number];

// The FX day is read once at mount and fixed for the session: the FX store takes it once.
function localIsoToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Underline: the inactive tab carries after:right-full (hidden); the active tab
// carries after:right-0 only. Hover on an inactive tab draws it from the left.
const TAB_BASE =
  "relative pt-3.5 pb-3 font-sans text-label font-semibold tracking-[0.14em] uppercase " +
  "after:absolute after:-bottom-px after:left-0 after:h-[2px] after:bg-ink after:content-[''] " +
  "after:transition-[right] after:duration-[350ms] motion-reduce:after:transition-none";
const TAB_ACTIVE = `${TAB_BASE} text-ink after:right-0`;
const TAB_INACTIVE = `${TAB_BASE} text-ink-muted after:right-full hover:after:right-0`;

const SECTION_TITLE = "mt-3 mb-4 font-serif text-display font-normal tracking-[-0.01em] opsz-72";
const KICKER = "m-0 font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";

// The report lives above the view so it survives the unmount on a tab switch; Z0 is the only reader of the flag.
function ImportSection({ portfolio, fx, report, onReport, loadDemo, onDiagnostic }: {
  portfolio: Portfolio;
  fx: FxStore;
  report: ImportSummary | null;
  onReport: (summary: ImportSummary) => void;
  loadDemo: () => void;
  onDiagnostic: () => void;
}) {
  return (
    <section className="col-span-12">
      <DossierContinuity
        lots={portfolio.lots}
        clientContext={portfolio.clientContext}
        report={report}
        persisted={DOSSIER_PERSISTED}
        onDiagnostic={onDiagnostic}
      />
      <EtradeImportView
        fx={fx}
        demo={{ lotCount: portfolio.lots.length, loadDemo }}
        completionSlot={(state) => (
          <ImportCompletion
            result={state.result}
            clientContext={portfolio.clientContext}
            commitImport={portfolio.commitImport}
            report={onReport}
            reset={state.reset}
          />
        )}
      />
    </section>
  );
}

function AppHeader({ lotCount }: { lotCount: number }) {
  return (
    <header className="border-b border-ink pt-8 pb-4">
      <h1 className="m-0 font-serif text-wordmark font-medium tracking-[-0.025em] opsz-72 lowercase">
        kairos
      </h1>
      <div className="mt-2.5 flex items-baseline justify-between gap-8">
        <p className="m-0 font-serif text-deck italic text-ink-muted">
          Simulateur RSU / ESPP, cadre fiscal <span className="tabular">2026</span>
        </p>
        <p className="m-0 text-right font-serif text-note whitespace-nowrap text-ink-muted">
          <span className="font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase">
            Règles fiscales <span className="tabular">2026</span>
          </span>
          {" · tax-rules-2026.json · Simulation du "}
          <span className="tabular">—</span>
          {lotCount === 0 ? (
            " · Aucun dossier chargé"
          ) : (
            <>
              {" · Dossier chargé, "}
              <Amount value={lotCount} />
              {lotCount === 1 ? " lot" : " lots"}
            </>
          )}
        </p>
      </div>
    </header>
  );
}

function TabBar({ activeTab, onTab }: { activeTab: Tab; onTab: (tab: Tab) => void }) {
  return (
    <nav className="flex gap-8 border-b border-hair" aria-label="Modules">
      {TABS.map((tab) => {
        const isActive = activeTab === tab;
        return (
          <button
            key={tab}
            type="button"
            onClick={() => onTab(tab)}
            aria-current={isActive ? "page" : undefined}
            className={isActive ? TAB_ACTIVE : TAB_INACTIVE}
          >
            {tab}
          </button>
        );
      })}
    </nav>
  );
}

function ComingTab({ label }: { label: string }) {
  return (
    <section className="col-span-7">
      <p className={KICKER}>Module à venir</p>
      <h2 className={SECTION_TITLE}>{label}</h2>
      <p className="m-0 font-serif text-note italic text-ink-muted">
        {`Module ${label} — Phase suivante`}
      </p>
    </section>
  );
}

export default function App({ todayIso }: { todayIso?: string } = {}) {
  const [activeTab, setActiveTab] = useState<Tab>("Import");
  // Held here, not in the Diagnostic tab, so the dossier survives a tab switch.
  const portfolio = usePortfolio();
  // The report survives tab switches; a demo load replaces the dossier and retires it through this one setter.
  const [report, setReport] = useState<ImportSummary | null>(null);
  const loadDemo = () => { portfolio.resetDemo(); setReport(null); };
  // Created once: the store's day (`todayIso`) is fixed at mount, and tests inject it through the prop.
  const [fx] = useState(() =>
    createFxStore({ todayIso: todayIso ?? localIsoToday(), basis: RULESETS[0].fxRateBasis }),
  );
  useFxRates(fx, requiredPairs(portfolio.lots, fx.todayIso), { basis: RULESETS[0].fxRateBasis });
  // Runway inputs live here so a tab switch keeps them (design-runway §7.1).
  const [runwayEdits, setRunwayEdits] = useState<RunwayEdits>({});
  const [runwayStrategy, setRunwayStrategy] = useState<Strategy | null>(null);
  // Optimizer edits, last result and selection live here too: a tab switch keeps the session state (§6.5, B4).
  const [optimizerEdits, setOptimizerEdits] = useState<OptimizerEdits>({});
  const [optimizerResult, setOptimizerResult] = useState<OptimizeResult | null>(null);
  const [optimizerSelection, setOptimizerSelection] = useState<OptimizerSelection | null>(null);
  return (
    <div className="min-h-screen">
      <DisclaimerBanner />
      <div className="mx-auto max-w-page px-14 max-md:px-4">
        <AppHeader lotCount={portfolio.lots.length} />
        <TabBar activeTab={activeTab} onTab={setActiveTab} />

        <main className="grid grid-cols-12 gap-x-14 gap-y-11 py-11">
          {activeTab === "Diagnostic" ? (
            <Diagnostic portfolio={{ ...portfolio, resetDemo: loadDemo }} fx={fx} />
          ) : activeTab === "Runway" ? (
            <Runway portfolio={portfolio} fx={fx} edits={runwayEdits} onEdit={setRunwayEdits} strategy={runwayStrategy} onStrategy={setRunwayStrategy} />
          ) : activeTab === "Optimisation" ? (
            <Optimizer
              portfolio={portfolio}
              fx={fx}
              runwayEdits={runwayEdits}
              edits={optimizerEdits}
              onEdit={setOptimizerEdits}
              result={optimizerResult}
              onResult={setOptimizerResult}
              selection={optimizerSelection}
              onSelection={setOptimizerSelection}
            />
          ) : activeTab === "Import" ? (
            <ImportSection
              portfolio={portfolio}
              fx={fx}
              report={report}
              onReport={setReport}
              loadDemo={loadDemo}
              onDiagnostic={() => setActiveTab("Diagnostic")}
            />
          ) : (
            <ComingTab label={activeTab} />
          )}
        </main>
      </div>
    </div>
  );
}
