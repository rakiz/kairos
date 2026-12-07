import type { ResolvedSettings } from "../../optimizer/optimize";
import type { RunwayParams } from "../../runway/types";
import type { OptimizerDefaults } from "../../types/rules";
import { formatEur, formatPercent, percentFractionDigits } from "../../util/format";
import { AdvancedFold, ModifiedNote, NumberField, NumberListField } from "./Fields";
import type { OptimizerEdits } from "../Optimizer";

const SUB = "m-0 mb-3 font-sans text-label tracking-[0.12em] text-ink-muted uppercase";
const NOTE = "m-0 font-serif text-note italic text-ink-muted";
const FIELD_SELECT = "w-64 border-b border-ink bg-transparent font-serif text-table outline-none";

// Options of the palier come from the rules default (and the current edit), never from a literal in the JSX.
function shareChoices(defaultShare: number | null, current: number | null): number[] {
  const base = defaultShare ?? 1;
  const choices = [base, Math.min(1, base * 2), 1, ...(current === null ? [] : [current])];
  return [...new Set(choices)].sort((a, b) => a - b);
}

type Setter = (patch: OptimizerEdits) => void;

// The four CGP-facing choices (§8.3). Absent keys follow optimizerDefaultsOf(rules) (D15c).
function CehInput({ modified, value, fallback, set }: { modified: boolean; value: boolean; fallback: boolean; set: Setter }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="optimizer-cehr" className={SUB}>Éviter la surtaxe CEHR</label>
      <select id="optimizer-cehr" value={value ? "yes" : "no"} onChange={(event) => set({ avoidCehr: event.currentTarget.value === "yes" })} className={FIELD_SELECT}>
        <option value="yes">oui</option>
        <option value="no">non</option>
      </select>
      <ModifiedNote modified={modified} note={`valeur par défaut : ${fallback ? "oui" : "non"}`} onReset={() => set({ avoidCehr: undefined })} />
    </div>
  );
}

function TmiInput({ modified, value, rates, fallback, set }: { modified: boolean; value: number | null; rates: readonly number[]; fallback: number | null; set: Setter }) {
  const options = [...new Set([...rates, ...(value === null ? [] : [value])])].sort((a, b) => a - b);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="optimizer-tmi" className={SUB}>Plafond de TMI</label>
      <select
        id="optimizer-tmi"
        value={value === null ? "none" : String(value)}
        onChange={(event) => set({ tmiCeiling: event.currentTarget.value === "none" ? null : Number(event.currentTarget.value) })}
        className={FIELD_SELECT}
      >
        <option value="none">aucun</option>
        {options.map((rate) => <option key={rate} value={rate}>{`${formatPercent(rate, percentFractionDigits(rate))} %`}</option>)}
      </select>
      <ModifiedNote modified={modified} note={`valeur par défaut : ${fallback === null ? "aucun" : `${formatPercent(fallback, percentFractionDigits(fallback))} %`}`} onReset={() => set({ tmiCeiling: undefined })} />
    </div>
  );
}

function PalierInput({ modified, value, fallback, set }: { modified: boolean; value: number | null; fallback: number | null; set: Setter }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="optimizer-palier" className={SUB}>Palier</label>
      <select
        id="optimizer-palier"
        value={value === null ? "none" : String(value)}
        onChange={(event) => set({ maxYearShare: event.currentTarget.value === "none" ? null : Number(event.currentTarget.value) })}
        className={FIELD_SELECT}
      >
        <option value="none">aucun</option>
        {shareChoices(fallback, value).map((share) => (
          <option key={share} value={share}>{`au plus ${formatPercent(share, percentFractionDigits(share))} % des actions encore détenues en début d'année`}</option>
        ))}
      </select>
      <ModifiedNote modified={modified} note={`valeur par défaut : ${fallback === null ? "aucun" : `${formatPercent(fallback, percentFractionDigits(fallback))} %`}`} onReset={() => set({ maxYearShare: undefined })} />
    </div>
  );
}

function ValuationInput({ modified, value, fallback, set }: { modified: boolean; value: ResolvedSettings["terminalValuation"]; fallback: ResolvedSettings["terminalValuation"]; set: Setter }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="optimizer-valuation" className={SUB}>Valorisation des actions restantes</label>
      <select id="optimizer-valuation" value={value} onChange={(event) => set({ terminalValuation: event.currentTarget.value as ResolvedSettings["terminalValuation"] })} className={FIELD_SELECT}>
        <option value="netLiquidation">liquidation nette (défaut)</option>
        <option value="grossResidual">valeur brute (pro-détention)</option>
      </select>
      <ModifiedNote modified={modified} note={`valeur par défaut : ${fallback === "netLiquidation" ? "liquidation nette" : "valeur brute (pro-détention)"}`} onReset={() => set({ terminalValuation: undefined })} />
    </div>
  );
}

function MainInputs({ edits, set, defaults, rates, settings }: {
  edits: OptimizerEdits;
  set: Setter;
  defaults: OptimizerDefaults;
  rates: readonly number[];
  settings: ResolvedSettings;
}) {
  return (
    <>
      <CehInput modified={edits.avoidCehr !== undefined} value={settings.avoidCehr} fallback={defaults.avoidCehrDefault} set={set} />
      <TmiInput modified={edits.tmiCeiling !== undefined} value={settings.tmiCeiling} rates={rates} fallback={defaults.tmiCeilingDefault} set={set} />
      <PalierInput modified={edits.maxYearShare !== undefined} value={settings.maxYearShare} fallback={defaults.maxYearShareDefault} set={set} />
      <ValuationInput modified={edits.terminalValuation !== undefined} value={settings.terminalValuation} fallback={defaults.terminalValuationDefault} set={set} />
    </>
  );
}

// Solver values are hypotheses, not planning choices (§8.3): same badge and reset as the main panel.
function AdvancedInputs({ edits, set, defaults, settings }: {
  edits: OptimizerEdits;
  set: (patch: OptimizerEdits) => void;
  defaults: OptimizerDefaults;
  settings: ResolvedSettings;
}) {
  return (
    <>
      <NumberListField
        id="optimizer-steps"
        label="Rythmes de la grille"
        value={settings.paceSteps}
        note={`valeur par défaut : ${defaults.paceSteps.join(", ")} · grille croissante contenant 1`}
        onCommit={(paceSteps) => set({ paceSteps })}
      />
      <ModifiedNote modified={edits.paceSteps !== undefined} note="grille de recherche" onReset={() => set({ paceSteps: undefined })} />
      <NumberField
        id="optimizer-passes"
        label="Nombre de passes maximum"
        value={settings.maxPasses}
        note={`valeur par défaut : ${defaults.maxPasses}`}
        clamp={(value) => Math.max(1, Math.floor(value))}
        onCommit={(maxPasses) => set({ maxPasses })}
      />
      <ModifiedNote modified={edits.maxPasses !== undefined} note="arrêt de la recherche" onReset={() => set({ maxPasses: undefined })} />
      <NumberField
        id="optimizer-budget"
        label="Évaluations maximum par graine"
        value={settings.maxEvaluationsPerSeed}
        note={`valeur par défaut : ${defaults.maxEvaluationsPerSeed}`}
        clamp={(value) => Math.max(1, Math.floor(value))}
        onCommit={(maxEvaluationsPerSeed) => set({ maxEvaluationsPerSeed })}
      />
      <ModifiedNote modified={edits.maxEvaluationsPerSeed !== undefined} note="budget par graine" onReset={() => set({ maxEvaluationsPerSeed: undefined })} />
    </>
  );
}

// One input block: the four main choices, the fold, and the shared-input reminder (§6.5).
export default function OptimizerInputs({ edits, set, defaults, rates, settings, params }: {
  edits: OptimizerEdits;
  set: (patch: OptimizerEdits) => void;
  defaults: OptimizerDefaults;
  rates: readonly number[];
  settings: ResolvedSettings;
  params: RunwayParams;
}) {
  return (
    <div className="grid grid-cols-2 gap-6">
      <MainInputs edits={edits} set={set} defaults={defaults} rates={rates} settings={settings} />
      <AdvancedFold>
        <AdvancedInputs edits={edits} set={set} defaults={defaults} settings={settings} />
      </AdvancedFold>
      <p className={`col-span-2 ${NOTE}`}>
        {`Entrées partagées avec le Runway : cible ${formatEur(params.targetAnnualAcquisitionGain)}, ordre ${params.ordering === "fifo" ? "FIFO" : "faible gain d'acquisition d'abord"}, horizon ${params.horizonYears} ans, jour de session ${params.sessionDayIso}.`}
      </p>
      <p className={`col-span-2 ${NOTE}`}>Le rythme de vente remplace l'attente par tranche : ce paramètre du Runway n'est pas utilisé ici.</p>
    </div>
  );
}
