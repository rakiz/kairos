import { useState } from "react";
import Callout from "./components/Callout";
import DisclaimerBanner from "./components/DisclaimerBanner";
import KeyFigure from "./components/KeyFigure";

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
              {" · Aucun dossier chargé"}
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
            <>
              <section className="col-span-7">
                <p className={KICKER}>Module 1</p>
                <h2 className={SECTION_TITLE}>Diagnostic de concentration</h2>
                <p className="m-0 max-w-[44ch] font-serif text-deck text-ink-muted">
                  Part du patrimoine financier investi dans les titres de l’employeur, lots
                  acquis et non acquis compris.
                </p>
                <p className="mt-6 mb-0 font-serif text-note italic text-ink-muted">
                  Simulation à venir (Phases 2–3)
                </p>
              </section>
              <div className="col-span-5 grid grid-cols-2">
                <div className="pr-7">
                  <KeyFigure
                    label="Concentration"
                    value="68"
                    unit="%"
                    caption="Valeur factice (placeholder) : RSU et ESPP rapportés au patrimoine."
                  />
                </div>
                <div className="border-l border-hair pl-7">
                  <KeyFigure
                    label="Stock RSU"
                    value="1,2"
                    unit="M€"
                    caption="Valeur factice (placeholder) : RSU seuls, hors ESPP."
                  />
                </div>
              </div>
              <div className="col-span-7">
                {/* chiffres de règles: câblage Phase 2 (D15b) — report enregistré */}
                <Callout
                  label="Repère pédagogique"
                  detail={
                    <p className="m-0">
                      Au-delà du plafond annuel légal de gain d’acquisition, la fraction
                      excédentaire ne bénéficie plus de l’abattement.
                    </p>
                  }
                >
                  <p className="m-0">Pourquoi un plafond annuel sur les cessions ?</p>
                </Callout>
              </div>
            </>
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
