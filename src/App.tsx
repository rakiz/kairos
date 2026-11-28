import { useState } from "react";
import DisclaimerBanner from "./components/DisclaimerBanner";

const TABS = ["Diagnostic", "Runway", "Comparateur", "Scénarios"] as const;
type Tab = (typeof TABS)[number];

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("Diagnostic");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <DisclaimerBanner />
      <main className="mx-auto max-w-5xl p-6">
        <h1 className="text-2xl font-semibold">Simulateur RSU/ESPP</h1>
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Modules">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              aria-current={activeTab === tab ? "page" : undefined}
              className={
                activeTab === tab
                  ? "rounded border border-slate-700 bg-slate-700 px-3 py-1 text-sm text-white"
                  : "rounded border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-100"
              }
            >
              {tab}
            </button>
          ))}
        </nav>
        <section className="mt-6 rounded border border-dashed border-slate-300 bg-white p-6 text-slate-600">
          {activeTab === "Diagnostic"
            ? "Simulation à venir (Phases 2–3)"
            : `Module ${activeTab} — Phase suivante`}
        </section>
      </main>
    </div>
  );
}
