import { useState } from "react";
import Amount from "./components/Amount";
import DisclaimerBanner from "./components/DisclaimerBanner";
import Diagnostic from "./components/Diagnostic";
import { usePortfolio } from "./hooks/usePortfolio";

const TABS = ["Diagnostic", "Runway", "Comparateur", "Scénarios"] as const;
type Tab = (typeof TABS)[number];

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

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("Diagnostic");
  // Held here, not in the Diagnostic tab, so the dossier survives a tab switch.
  const portfolio = usePortfolio();

  return (
    <div className="min-h-screen">
      <DisclaimerBanner />
      <div className="mx-auto max-w-page px-14 max-md:px-4">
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
              {portfolio.lots.length === 0 ? (
                " · Aucun dossier chargé"
              ) : (
                <>
                  {" · Dossier chargé, "}
                  <Amount value={portfolio.lots.length} />
                  {portfolio.lots.length === 1 ? " lot" : " lots"}
                </>
              )}
            </p>
          </div>
        </header>

        <nav className="flex gap-8 border-b border-hair" aria-label="Modules">
          {TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                aria-current={isActive ? "page" : undefined}
                className={isActive ? TAB_ACTIVE : TAB_INACTIVE}
              >
                {tab}
              </button>
            );
          })}
        </nav>

        <main className="grid grid-cols-12 gap-x-14 gap-y-11 py-11">
          {activeTab === "Diagnostic" ? (
            <Diagnostic portfolio={portfolio} />
          ) : (
            <section className="col-span-7">
              <p className={KICKER}>Module à venir</p>
              <h2 className={SECTION_TITLE}>{activeTab}</h2>
              <p className="m-0 font-serif text-note italic text-ink-muted">
                {`Module ${activeTab} — Phase suivante`}
              </p>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
