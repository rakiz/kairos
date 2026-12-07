import { useState, type ReactNode } from "react";
import { RULESETS } from "../config/rulesets";
import { runwayDefaultsOf, rulesForYear } from "../config/resolveRules";
import { toReportedLot } from "../fx/convert";
import { lookupFxRate, type FxStore } from "../fx/store";
import { useFxSnapshot } from "../hooks/useFxRates";
import type { Portfolio } from "../hooks/usePortfolio";
import type { ClientContext, Lot } from "../types/domain";
import type { RulesResolver } from "../types/api";
import type { RefreshCadence, TaxRules } from "../types/rules";
import { formatAmount, formatEur, formatPercent, parseDecimal } from "../util/format";

import { adviceOf } from "../runway/advice";
import { explainEngineError, errorLine } from "../util/engineMessages";
import { compareStrategies, STRATEGIES } from "../runway/compare";
import { refreshLots } from "../runway/refresh";
import { MAX_HORIZON_YEARS } from "../runway/params";
import { isRunwayError, type EngineLot, type Ordering, type RunwayError, type RunwayParams, type Strategy, type StrategyResult } from "../runway/types";
import Amount from "./Amount";

// Narrow no-break space before the unit (UX_PRINCIPLES §10, DS §2.7).
const NNBSP = "\u202F";
import CalendarTable from "./runway/CalendarTable";
import OvershootChart from "./runway/OvershootChart";
import YearDetail from "./runway/YearDetail";

// The CGP's inputs. Absent key = the default is followed (recomputed when the rules or the dossier change); a present key wins.
export interface RunwayEdits {
  targetAnnualAcquisitionGain?: number;
  ordering?: Ordering;
  annualGrantValueEur?: number;
  referencePricePerShare?: number;
  horizonYears?: number;
  waitYears?: number;
}

export interface RunwayProps {
  portfolio: Portfolio;
  fx: FxStore;
  edits: RunwayEdits;
  onEdit: (next: RunwayEdits) => void;
  // The displayed strategy, held by App so a tab switch keeps it (design-runway §7.1). Null until the user picks one.
  strategy: Strategy | null;
  onStrategy: (strategy: Strategy) => void;
}

const KICKER = "m-0 font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const SECTION_TITLE = "mt-3 mb-4 font-serif text-display font-normal tracking-[-0.01em] opsz-72";
const SUB = "m-0 mb-3 font-sans text-label tracking-[0.12em] text-ink-muted uppercase";
const NOTE = "m-0 font-serif text-note italic text-ink-muted";
const FIELD_INPUT = "w-48 border-b border-ink bg-transparent font-serif text-table tabular outline-none";
const CAPTION = "Simulation indicative des cessions possibles sous les paramètres saisis. Ce n'est pas une recommandation : le CGP décide.";
const READ_ONLY_LABEL: Record<Strategy, string> = {
  regular: "A « vente régulière dès l'année 1 »",
  waitLiquidateAll: "B1 « attente puis liquidation »",
  waitThenCapped: "B2 « attente puis rythme plafonné »",
};
const ORDERING_LABEL: Record<Ordering, string> = {
  fifo: "FIFO : date de disponibilité d'abord",
  lowAcquisitionFirst: "Faible gain d'acquisition d'abord",
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function medianOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// The session parameters: each input is the CGP's edit when present, else the default of the rules or the dossier (H33, H41, H42).
export function paramsOf(edits: RunwayEdits, defaults: { legal: number; horizon: number; wait: number; reference: number }, sessionDayIso: string): RunwayParams {
  return {
    targetAnnualAcquisitionGain: edits.targetAnnualAcquisitionGain ?? defaults.legal,
    ordering: edits.ordering ?? "fifo",
    refresh: {
      annualGrantValueEur: edits.annualGrantValueEur ?? 0,
      referencePricePerShare: edits.referencePricePerShare ?? defaults.reference,
    },
    horizonYears: edits.horizonYears ?? defaults.horizon,
    waitYears: edits.waitYears ?? defaults.wait,
    sessionDayIso,
  };
}

// Runs the three strategies. A throw from the engine is reported as the same FATAL outcome for each strategy.
function projectAll(
  lots: readonly EngineLot[],
  params: RunwayParams,
  rules: TaxRules,
  ctx: ClientContext,
  resolve: RulesResolver,
  cadence: RefreshCadence,
): (StrategyResult | RunwayError)[] {
  try {
    return compareStrategies(lots, params, rules, ctx, resolve, cadence);
  } catch (error) {
    return STRATEGIES.map(() => ({ error: messageOf(error) }));
  }
}

// Summed D19 display over the computed rows of a strategy (display sum, no engine change, §7.2 item 6).
function d19TotalsOf(result: StrategyResult): { salary: number; pfu: number } {
  return result.years.reduce(
    (sum, row) => ({
      salary: sum.salary + (row.d19?.salaryGain ?? 0),
      pfu: sum.pfu + (row.d19?.pfuGain ?? 0),
    }),
    { salary: 0, pfu: 0 },
  );
}

// Client-side bounds of the runway inputs (DS §2.8). Integers round half up, then clamp; decimals clamp only.
// A value outside the bounds is brought to the nearest bound, so the engine's FATAL line is a safety net only.
const roundHalfUp = (value: number): number => Math.floor(value + 0.5);
const within = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const CENT = 0.01;

// A numeric input: the value is committed on blur; a non-number is an explicit error, never coerced to zero (DS §2.8).
function NumberField({ id, label, value, fractionDigits = 0, note, clamp, onCommit }: {
  id: string;
  label: string;
  value: number;
  fractionDigits?: number;
  note: string;
  clamp: (value: number) => number;
  onCommit: (value: number) => void;
}) {
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={SUB}>{label}</label>
      <input
        id={id}
        key={value}
        defaultValue={formatAmount(value, fractionDigits)}
        inputMode="decimal"
        className={FIELD_INPUT}
        onBlur={(event) => {
          const parsed = parseDecimal(event.currentTarget.value);
          setInvalid(parsed === null);
          if (parsed === null) return;
          // The bounded value is written back to the field, so the display shows what the calculation uses.
          const bounded = clamp(parsed);
          event.currentTarget.value = formatAmount(bounded, fractionDigits);
          onCommit(bounded);
        }}
      />
      {invalid && <p className="m-0 font-serif text-note text-ink">Erreur : nombre attendu.</p>}
      <p className={NOTE}>{note}</p>
    </div>
  );
}

// The strategy strip: the three projections side by side, figures or each strategy's own error line (§7.2 item 6, §9.1 B5).
function StripTable({ results, lots, indicativeTmi }: { results: readonly (StrategyResult | RunwayError)[]; lots: readonly EngineLot[]; indicativeTmi: boolean }) {
  const { lines } = adviceOf(results, lots);
  const linesByStrategy = new Map(lines.map((line) => [line.strategy, line]));
  return (
    <table className="w-full border-collapse font-serif text-table">
      <caption className="mb-2 text-left font-serif text-note italic text-ink-muted">
        Bilan des trois stratégies sur les années calculées (règles de l'année, figées au-delà de 2026 : D9).
      </caption>
      <thead>
        <tr className="border-b border-hair font-sans text-label tracking-[0.12em] text-ink-muted uppercase">
          <th scope="col" className="px-2 py-2 text-left font-semibold">Stratégie</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">Années bloquées</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">Années au-dessus du plafond</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">TMI max</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">Impôt total</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">D19 salaire</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">D19 PFU</th>
        </tr>
      </thead>
      <tbody>
        {results.map((result, index) => {
          const strategy = STRATEGIES[index];
          if (isRunwayError(result)) {
            return (
              <tr key={strategy} className="border-b border-hair">
                <th scope="row" className="px-2 py-2 text-left font-normal">{READ_ONLY_LABEL[strategy]}</th>
                <td colSpan={6} className="px-2 py-2 font-serif text-note text-ink">{errorLine(explainEngineError(result.error).text)}</td>
              </tr>
            );
          }
          // Safe: adviceOf emits one line for every projected result.
          const line = linesByStrategy.get(result.strategy)!;
          const totals = d19TotalsOf(result);
          return (
            <tr key={strategy} className="border-b border-hair">
              <th scope="row" className="px-2 py-2 text-left font-normal">{READ_ONLY_LABEL[strategy]}</th>
              <td className="px-2 py-2 text-right tabular"><Amount value={line.blockedYears} unit="ans" /></td>
              <td className="px-2 py-2 text-right tabular"><Amount value={line.overshootYears} unit="ans" /></td>
              <td className="px-2 py-2 text-right tabular">
                {line.maxTmi === null ? "—" : <Amount value={line.maxTmi * 100} unit="%" />}
                {indicativeTmi && line.maxTmi !== null && <span className="block font-serif text-note italic text-ink-muted">{"(indicatif)"}</span>}
              </td>
              <td className="px-2 py-2 text-right tabular"><Amount value={line.totalTaxHorizon} unit="€" /></td>
              <td className="px-2 py-2 text-right tabular"><Amount value={totals.salary} unit="€" /></td>
              <td className="px-2 py-2 text-right tabular"><Amount value={totals.pfu} unit="€" /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// Lines that flag a projection without stopping it (§7.2 item 5).
function FlagLines({ items }: { items: readonly string[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 font-serif text-note text-ink">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}

// Folded advanced hypotheses (§7.2 item 3): closed by default; the defaults and their ids are shown.
function AdvancedFold({ children }: { children: ReactNode }) {
  return (
    <details className="border-t border-hair pt-4">
      <summary className="cursor-pointer font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase">
        Hypothèses avancées
      </summary>
      <div className="mt-4 grid grid-cols-2 gap-6">{children}</div>
    </details>
  );
}

// The cadence of the plan, read-only, from the rules JSON (H33).
function CadenceLines({ cadence }: { cadence: RefreshCadence }) {
  return (
    <div className="flex flex-col gap-1 font-serif text-note text-ink">
      <p className={SUB}>Cadence du plan (H33, lue du fichier de règles)</p>
      <p className="m-0">{`Date de grant ${cadence.grantMonthDay} (convention, H33g) ; cliff à ${cadence.cliffMonths} mois : ${formatPercent(cadence.cliffFraction, 0)}${NNBSP}%.`}</p>
      <p className="m-0">{`${cadence.quarterlyTranches} tranches trimestrielles de ${cadence.quarterlyMonths} mois chacune.`}</p>
      <p className="m-0">{`Disponibilité de cession : vente possible ${cadence.sellableDays} jours après chaque vest (H44).`}</p>
    </div>
  );
}

// Empty and FATAL states render the heading only: no projection figure is shown (R12, §7.2 item 4).
function Header({ legal }: { legal: number }) {
  return (
    <section className="col-span-12">
      <p className={KICKER}>Module 2</p>
      <h2 className={SECTION_TITLE}>Calendrier de cession</h2>
      <p className="m-0 font-serif text-deck italic text-ink-muted">
        {`Ordre et fractions de cession sous le plafond de ${formatEur(legal)}`}
      </p>
    </section>
  );
}

// RULE-DEVIATION: R4 - the screen composes the projection, flags and results in one component; splitting it would scatter the single set of computed values (§7.2) - src/components/Runway.tsx:Runway
export default function Runway(props: RunwayProps) {
  const { portfolio, fx, edits, onEdit } = props;
  const { strategy, onStrategy: setStrategy } = props;
  useFxSnapshot(fx);
  const views = portfolio.lots.map((lot) => toReportedLot(lot, (currency, date) => lookupFxRate(fx, currency, date), fx.todayIso));
  const reported: Lot[] = views.flatMap((view) => (view.lot !== null ? [view.lot] : []));
  const notSimulated = portfolio.lots.length - reported.length;
  const reasons = [...new Set(views.flatMap((view) => (view.lot === null && view.reason ? [view.reason] : [])))];
  const resolve: RulesResolver = (year) => rulesForYear(RULESETS, year);
  const sessionRules = resolve(Number(fx.todayIso.slice(0, 4))).rules;
  const defaults = runwayDefaultsOf(sessionRules);
  const rsuPrices = reported.filter((lot) => lot.kind === "RSU").map((lot) => lot.currentPricePerShare);
  const params = paramsOf(edits, {
    legal: sessionRules.legalThreshold,
    horizon: defaults.horizonYears,
    wait: defaults.waitYears,
    reference: medianOf(rsuPrices),
  }, fx.todayIso);
  const set = (patch: RunwayEdits) => onEdit({ ...edits, ...patch });

  if (portfolio.lots.length === 0) {
    return (
      <>
        <Header legal={sessionRules.legalThreshold} />
        <p className="col-span-12 m-0 font-serif text-note italic text-ink-muted">Aucun lot : saisissez ou importez un dossier pour calculer le calendrier.</p>
      </>
    );
  }

  const engine: EngineLot[] = reported.map((lot) => ({ lot, origin: "dossier" }));
  const cadence = defaults.refreshCadence;
  const results = projectAll(engine, params, sessionRules, portfolio.clientContext, resolve, cadence);
  const selected = strategy === null ? null : results[STRATEGIES.indexOf(strategy)] ?? null;
  // FATAL does not depend on the selection (design §7.2 item 4): the selected strategy's error, or the first error among the three.
  const allFailed = results.every(isRunwayError);
  const sharedError = results.find(isRunwayError);
  const fatal = selected !== null && isRunwayError(selected) ? selected.error : allFailed && sharedError !== undefined ? sharedError.error : null;

  return (
    <>
      <div className="col-span-12 flex flex-col gap-8">
        <Header legal={sessionRules.legalThreshold} />
        <p className={NOTE}>{CAPTION}</p>
        <InputsSection
          params={params}
          edits={edits}
          set={set}
          defaults={{ legal: sessionRules.legalThreshold, horizon: defaults.horizonYears, wait: defaults.waitYears, reference: medianOf(rsuPrices) }}
          reportedCount={reported.length}
          ctx={portfolio.clientContext}
          cadence={cadence}
          sessionRules={sessionRules}
          resolve={resolve}
          fx={fx}
        />
      </div>
      {fatal !== null ? (
        <div className="col-span-12 border-l-2 border-ink py-1 pl-5 font-serif text-note text-ink">
          <p className="m-0 font-sans text-label font-semibold tracking-[0.14em] uppercase">Erreur</p>
          <p className="m-0">Projection non calculée : la saisie ou le dossier est invalide.</p>
          <p className="m-0">{errorLine(explainEngineError(fatal).text)}</p>
        </div>
      ) : (
        <ProjectionSection
          result={selected as StrategyResult | null}
          results={results}
          engine={engine}
          strategy={strategy}
          setStrategy={setStrategy}
          reported={reported}
          notSimulated={notSimulated}
          reasons={reasons}
          params={params}
          ctx={portfolio.clientContext}
          cadence={cadence}
          resolve={resolve}
          legal={sessionRules.legalThreshold}
          target={params.targetAnnualAcquisitionGain}
        />
      )}
    </>
  );
}

// The four always-visible inputs and the folded advanced hypotheses (§7.2 items 2 and 3).
// RULE-DEVIATION: R4 - the inputs block lays out the four inputs and the folded hypotheses in one JSX tree (§7.2 items 2-3) - src/components/Runway.tsx:InputsSection
function InputsSection({ params, edits, set, defaults, reportedCount, ctx, cadence, sessionRules, resolve, fx }: {
  params: RunwayParams;
  edits: RunwayEdits;
  set: (patch: RunwayEdits) => void;
  defaults: { legal: number; horizon: number; wait: number; reference: number };
  reportedCount: number;
  ctx: ClientContext;
  cadence: RefreshCadence;
  sessionRules: TaxRules;
  resolve: RulesResolver;
  fx: FxStore;
}) {
  const sessionYear = Number(fx.todayIso.slice(0, 4));
  const frozen = resolve(sessionYear).frozenAssumption;
  return (
    <div className="grid grid-cols-2 gap-6">
      <NumberField
        id="runway-grant"
        label="Renouvellement annuel (EUR de vest)"
        value={params.refresh.annualGrantValueEur}
        note={edits.annualGrantValueEur === undefined ? "valeur par défaut (0 : aucun renouvellement), modifiable · ordre de grandeur, H32" : "ordre de grandeur, H32"}
        clamp={(value) => Math.max(0, value)}
        onCommit={(value) => set({ annualGrantValueEur: value })}
      />
      <NumberField
        id="runway-reference"
        label={`Prix de référence du renouvellement (€ par action)`}
        value={params.refresh.referencePricePerShare}
        fractionDigits={2}
        note={edits.referencePricePerShare === undefined ? `valeur par défaut, modifiable · médiane des prix comptables des RSU${reportedCount === 0 ? " (aucun lot RSU : 0)" : ""}, H42` : "saisi, H42"}
        clamp={(value) => Math.max(CENT, value)}
        onCommit={(value) => set({ referencePricePerShare: value })}
      />
      <NumberField
        id="runway-target"
        label={`Cible annuelle de gain d'acquisition (≤ ${formatEur(sessionRules.legalThreshold)})`}
        value={params.targetAnnualAcquisitionGain}
        note={edits.targetAnnualAcquisitionGain === undefined ? `valeur par défaut, modifiable · plafond légal ${sessionRules.taxYear}, D3` : `saisie, plafond légal ${sessionRules.taxYear}, D3`}
        clamp={(value) => within(value, CENT, defaults.legal)}
        onCommit={(value) => set({ targetAnnualAcquisitionGain: value })}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="runway-ordering" className={SUB}>Ordre des lots</label>
        <select id="runway-ordering" value={params.ordering} onChange={(event) => set({ ordering: event.currentTarget.value as Ordering })} className={FIELD_INPUT}>
          {(Object.keys(ORDERING_LABEL) as Ordering[]).map((ordering) => <option key={ordering} value={ordering}>{ORDERING_LABEL[ordering]}</option>)}
        </select>
        <p className={NOTE}>Heuristique : l'ordre ne départage que les lots qui partagent une même date de cession. Il change l'impôt de l'année, pas le partage sous le plafond (R6, D8).</p>
      </div>
      <AdvancedFold>
        <NumberField
          id="runway-horizon"
          label="Horizon (années, 1 à 15)"
          value={params.horizonYears}
          note={edits.horizonYears === undefined ? "valeur par défaut, modifiable · H41" : "saisi, H41"}
          clamp={(value) => within(roundHalfUp(value), 1, MAX_HORIZON_YEARS)}
          onCommit={(value) => set({ horizonYears: value })}
        />
        <NumberField
          id="runway-wait"
          label="Attente par tranche (années)"
          value={params.waitYears}
          note={edits.waitYears === undefined ? "valeur par défaut, modifiable · H41, ancrée par tranche (date de disponibilité + attente)" : "saisie, H41"}
          clamp={(value) => within(roundHalfUp(value), 0, params.horizonYears - 1)}
          onCommit={(value) => set({ waitYears: value })}
        />
        <CadenceLines cadence={cadence} />
        <div className="flex flex-col gap-1 font-serif text-note text-ink">
          <p className={SUB}>Autres hypothèses</p>
          <p className="m-0">{`Disponibilité des lots du dossier sans date enregistrée : vest + 365 jours pour les RSU (H44), date d'achat pour les ESPP.`}</p>
          <p className="m-0">{`Croissance du cours : ${formatPercent(ctx.expectedStockGrowthPct)}${NNBSP}% par an (saisie dans le contexte client, H31).`}</p>
          <p className="m-0">{`Barème de l'année de session : ${sessionRules.taxYear}${frozen ? " (règles figées)" : ""}.`}</p>
          <p className="m-0">{`ESPP et RSU non qualifiées : vendus en totalité dès leur première année de disponibilité (H36a, H36b).`}</p>
          <p className="m-0">{`Ordre de grandeur des renouvellements, grant au ${cadence.grantMonthDay} (H33).`}</p>
        </div>
      </AdvancedFold>
      <p className={`col-span-2 ${NOTE}`}>{`Valeurs par défaut de référence : horizon ${defaults.horizon} ans, attente ${defaults.wait} ans, plafond ${formatEur(defaults.legal)}.`}</p>
    </div>
  );
}

// RULE-DEVIATION: R4 - one screen section over the computed results (flags, selector, calendar, strip, chart, details) - src/components/Runway.tsx:ProjectionSection
// Selected-strategy calendar, flags, chart, strip and per-year details (§7.2 items 5 to 8).
function ProjectionSection({ result, results, engine, strategy, setStrategy, reported, notSimulated, reasons, params, ctx, cadence, resolve, legal, target }: {
  result: StrategyResult | null;
  results: readonly (StrategyResult | RunwayError)[];
  engine: readonly EngineLot[];
  strategy: Strategy | null;
  setStrategy: (strategy: Strategy) => void;
  reported: readonly Lot[];
  notSimulated: number;
  reasons: readonly string[];
  params: RunwayParams;
  ctx: ClientContext;
  cadence: RefreshCadence;
  resolve: RulesResolver;
  legal: number;
  target: number;
}) {
  const flags: string[] = [];
  if (ctx.annualGrossIncome === 0) flags.push("Attention : revenu hors RSU non renseigné : TMI indicatif.");
  if (notSimulated > 0) flags.push(`${notSimulated} lot(s) non simulé(s) : ${reasons.join(" ; ") || "conversion en attente"}`);
  const refresh = params.refresh.annualGrantValueEur > 0 ? refreshLots(cadence, params, ctx) : null;
  if (refresh !== null) {
    if (refresh.modelledGrants.length > 0) {
      flags.push(`Renouvellements modélisés : ${refresh.modelledGrants.join(", ")} (ordre de grandeur, ${formatEur(params.refresh.annualGrantValueEur)} de vest par grant).`);
    }
    for (const year of refresh.grantsRoundedToZero) flags.push(`renouvellement ${year} arrondi à 0 action : la valeur saisie ne donne aucune action.`);
    if (refresh.unmodelledGrantsFrom !== null) flags.push(`renouvellements à partir de ${refresh.unmodelledGrantsFrom} non modélisés (sortie de l'horizon).`);
  }
  const chartRows = (result?.years ?? []).map((row) => ({ year: row.year, gain: row.row === "computed" ? row.acquisitionGain : null }));
  return (
    <>
      <section className="col-span-12 flex flex-col gap-6">
        <FlagLines items={flags} />
        <fieldset className="m-0 flex flex-wrap gap-6 border-0 p-0 font-sans text-label tracking-[0.12em] uppercase">
          <legend className={SUB}>Stratégie affichée</legend>
          {STRATEGIES.map((option) => (
            <label key={option} className="flex items-center gap-2 text-ink">
              <input type="radio" name="runway-strategy" value={option} checked={strategy === option} onChange={() => setStrategy(option)} />
              {READ_ONLY_LABEL[option]}
            </label>
          ))}
        </fieldset>
        {result === null || strategy === null ? (
          <p className={NOTE}>Choisissez une stratégie pour afficher le calendrier détaillé.</p>
        ) : (
          <div>
            <p className={SUB}>{`Calendrier : ${READ_ONLY_LABEL[strategy]}, années ${result.rowSet.from} à ${result.rowSet.to} calculées`}</p>
            <CalendarTable result={result} lots={reported} />
          </div>
        )}
        <StripTable results={results} lots={engine} indicativeTmi={ctx.annualGrossIncome === 0} />
      </section>
      {result !== null && (
        <>
          <section className="col-span-12">
            <p className={SUB}>Gain d'acquisition et plafond</p>
            <OvershootChart rows={chartRows} legalThreshold={legal} target={target} width={760} height={300} />
          </section>
          <section className="col-span-12 flex flex-col">
            <p className={SUB}>Détail année par année (règles de chaque année)</p>
            {result.years.map((row) => (
              <YearDetail key={row.year} row={row} rulesYear={resolve(row.year).taxYear} />
            ))}
          </section>
        </>
      )}
    </>
  );
}
