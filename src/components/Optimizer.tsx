import { useState } from "react";
import { RULESETS } from "../config/rulesets";
import { optimizerDefaultsOf, runwayDefaultsOf, rulesForYear } from "../config/resolveRules";
import { toReportedLot } from "../fx/convert";
import { lookupFxRate, type FxStore } from "../fx/store";
import { useFxSnapshot } from "../hooks/useFxRates";
import type { Portfolio } from "../hooks/usePortfolio";
import { optimize, type OptimizeInput, type OptimizeResult, type ResolvedSettings } from "../optimizer/optimize";
import { sessionYear } from "../runway/params";
import type { EngineLot, RunwayParams } from "../runway/types";
import type { RulesResolver } from "../types/api";
import type { ClientContext, Lot } from "../types/domain";
import type { OptimizerDefaults, RefreshCadence, TaxRules } from "../types/rules";
import Amount from "./Amount";
import Percent from "./optimizer/Percent";
import { FatalLine, HeuristicNotice, default as RunFlags } from "./optimizer/RunFlags";
import OptimizerInputs from "./optimizer/OptimizerInputs";
import PlanCalendar from "./optimizer/PlanCalendar";
import ProfileColumn, { identicalLabelsOf, PROFILE_LABEL } from "./optimizer/ProfileColumn";
import { medianOf, paramsOf, type RunwayEdits } from "./Runway";
import type { TerminalValuation } from "../optimizer/types";

// The CGP's optimizer inputs. Absent key = optimizerDefaultsOf(rules); a present key wins (D15c).
export interface OptimizerEdits {
  avoidCehr?: boolean;
  tmiCeiling?: number | null;
  maxYearShare?: number | null;
  terminalValuation?: TerminalValuation;
  paceSteps?: number[];
  maxPasses?: number;
  maxEvaluationsPerSeed?: number;
}

// B4 precedent: no plan is preselected; the selection is held by App so a tab switch keeps it.
export interface OptimizerSelection {
  profile: "secure" | "medium" | "risky";
  index: number;
}

export interface OptimizerProps {
  portfolio: Portfolio;
  fx: FxStore;
  runwayEdits: RunwayEdits;
  edits: OptimizerEdits;
  onEdit: (next: OptimizerEdits) => void;
  result: OptimizeResult | null;
  onResult: (result: OptimizeResult) => void;
  selection: OptimizerSelection | null;
  onSelection: (selection: OptimizerSelection | null) => void;
}

const KICKER = "m-0 font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const SECTION_TITLE = "mt-3 mb-4 font-serif text-display font-normal tracking-[-0.01em] opsz-72";
const DECK = "m-0 font-serif text-deck italic text-ink-muted";
const NOTE = "m-0 font-serif text-note italic text-ink-muted";
const ACTION = "border-0 bg-transparent p-0 font-sans text-label font-semibold tracking-[0.12em] text-ink underline uppercase cursor-pointer";
const CAPTION = "Les plans ne vendent pas les mêmes quantités : comparez aussi la part vendue et la part restante avant de comparer les capitaux. Classement selon le capital net investi : ce n'est pas une recommandation, le CGP décide.";

// The same resolution as the engine's run: an absent edit takes the rule's built-in default.
function settingsOf(edits: OptimizerEdits, defaults: OptimizerDefaults): ResolvedSettings {
  return {
    avoidCehr: edits.avoidCehr ?? defaults.avoidCehrDefault,
    tmiCeiling: edits.tmiCeiling !== undefined ? edits.tmiCeiling : defaults.tmiCeilingDefault,
    maxYearShare: edits.maxYearShare !== undefined ? edits.maxYearShare : defaults.maxYearShareDefault,
    terminalValuation: edits.terminalValuation ?? defaults.terminalValuationDefault,
    paceSteps: edits.paceSteps ?? defaults.paceSteps,
    maxPasses: edits.maxPasses ?? defaults.maxPasses,
    maxEvaluationsPerSeed: edits.maxEvaluationsPerSeed ?? defaults.maxEvaluationsPerSeed,
  };
}

// E = the session year + horizon − 1 (§1): the last year of the horizon, named in prose on screen.
function Header({ count, start, E, ctx }: { count: number; start: number; E: number; ctx: ClientContext }) {
  return (
    <section className="col-span-12">
      <p className={KICKER}>Optimisation</p>
      <h2 className={SECTION_TITLE}>Optimiseur de cession</h2>
      <p className={DECK}>
        {`Ventes par paliers qui réduisent la dépendance à l'action MDB, sur les `}<Amount value={count} />
        {` prochaines années (de `}<Amount value={start} />{` à `}<Amount value={E} />{`)`}
      </p>
      <p className={NOTE}>
        {`Trajectoire de cours de référence (croissance `}
        <Percent value={ctx.expectedStockGrowthPct} />
        {` par an) : les baisses de cours ne sont pas modélisées ici ; voir le module de stress.`}
      </p>
    </section>
  );
}

// Results, flags and the selection-gated calendar. Nothing is shown before the click (§5.4).
function ResultsSection({ result, ctx, settings, selection, onSelection, notSimulated, reasons }: {
  result: OptimizeResult | null;
  ctx: ClientContext;
  settings: ResolvedSettings;
  selection: OptimizerSelection | null;
  onSelection: (selection: OptimizerSelection | null) => void;
  notSimulated: number;
  reasons: readonly string[];
}) {
  if (result === null) return null;
  if (result.status === "fatal") return <FatalLine message={result.message ?? "Optimisation non calculée."} />;
  const identical = identicalLabelsOf(result);
  const start = result.start;
  const E = result.E;
  const chosenProfile = selection === null ? null : result.profiles.find((profile) => profile.id === selection.profile) ?? null;
  const chosen = chosenProfile === null || selection === null ? null : chosenProfile.candidates[selection.index] ?? null;
  return (
    <>
      <RunFlags result={result} ctx={ctx} notSimulated={notSimulated} reasons={reasons} />
      <div className="col-span-12 grid grid-cols-3 gap-6">
        {result.profiles.map((profile) => (
          <ProfileColumn
            key={profile.id}
            profile={profile}
            result={result}
            settings={settings}
            start={start}
            E={E}
            selection={selection}
            onSelection={onSelection}
            identicalLabel={identical[profile.id]}
          />
        ))}
      </div>
      <section className="col-span-12 flex flex-col gap-3">
        {chosen === null ? (
          <p className={NOTE}>Choisissez un plan pour afficher son calendrier détaillé.</p>
        ) : (
          <div>
            <p className="m-0 font-sans text-label tracking-[0.12em] text-ink-muted uppercase">
              {`Calendrier : ${PROFILE_LABEL[chosenProfile?.id ?? "secure"]}`}
            </p>
            <PlanCalendar ranked={chosen} />
          </div>
        )}
      </section>
    </>
  );
}

// Dossier views, read-only: the engine copies keep their original soldShares (RW-18).
function dossierOf(portfolio: Portfolio, fx: FxStore): { engine: EngineLot[]; notSimulated: number; reasons: string[]; rsuPrices: number[] } {
  const views = portfolio.lots.map((lot) => toReportedLot(lot, (currency, date) => lookupFxRate(fx, currency, date), fx.todayIso));
  const reported: Lot[] = views.flatMap((view) => (view.lot !== null ? [view.lot] : []));
  return {
    engine: reported.map((lot): EngineLot => ({ lot, origin: "dossier" })),
    notSimulated: portfolio.lots.length - reported.length,
    reasons: [...new Set(views.flatMap((view) => (view.lot === null && view.reason ? [view.reason] : [])))],
    rsuPrices: reported.filter((lot) => lot.kind === "RSU").map((lot) => lot.currentPricePerShare),
  };
}

// The shared planning inputs, all read from the Runway edits (§6.5).
function paramsFor(edits: RunwayEdits, rules: TaxRules, rsuPrices: readonly number[], sessionDayIso: string): RunwayParams {
  return paramsOf(edits, {
    legal: rules.legalThreshold,
    horizon: runwayDefaultsOf(rules).horizonYears,
    wait: 0, // The pace replaces the per-tranche wait (§6.5).
    reference: medianOf(rsuPrices),
  }, sessionDayIso);
}

// One run's input: the same engine copies, refresh cadence and rule resolution for every profile (§3.2).
function inputOf(engine: readonly EngineLot[], params: RunwayParams, rules: TaxRules, ctx: ClientContext, resolve: RulesResolver, cadence: RefreshCadence, settings: ResolvedSettings): OptimizeInput {
  return { lots: engine, params, rules, ctx, resolve, cadence, ...settings };
}

// Inputs and the run action; the busy line is shown until the first result exists (§5.4).
function InputArea({ params, edits, set, defaults, rates, settings, busy, hasResult, run }: {
  params: RunwayParams;
  edits: OptimizerEdits;
  set: (patch: OptimizerEdits) => void;
  defaults: OptimizerDefaults;
  rates: readonly number[];
  settings: ResolvedSettings;
  busy: boolean;
  hasResult: boolean;
  run: () => void;
}) {
  return (
    <>
      <OptimizerInputs edits={edits} set={set} defaults={defaults} rates={rates} settings={settings} params={params} />
      <div className="flex items-center gap-4">
        <button type="button" className={ACTION} onClick={run} disabled={busy}>Lancer l'optimisation</button>
        {(busy || !hasResult) && <p className={NOTE} aria-live="polite">calcul en cours</p>}
      </div>
    </>
  );
}

// The screen itself: no optimize() call on render; the click computes synchronously (§5.4).
export default function Optimizer(props: OptimizerProps) {
  const { portfolio, fx, runwayEdits, edits, onEdit, result, onResult, selection, onSelection } = props;
  const [busy, setBusy] = useState(false);
  useFxSnapshot(fx);
  const { engine, notSimulated, reasons, rsuPrices } = dossierOf(portfolio, fx);
  const resolve: RulesResolver = (year) => rulesForYear(RULESETS, year);
  const sessionRules = resolve(Number(fx.todayIso.slice(0, 4))).rules;
  const defaults = optimizerDefaultsOf(sessionRules);
  const runwayDefaults = runwayDefaultsOf(sessionRules);
  const params = paramsFor(runwayEdits, sessionRules, rsuPrices, fx.todayIso);
  const start = sessionYear(params);
  const E = start + params.horizonYears - 1;
  const settings = settingsOf(edits, defaults);

  const run = (): void => {
    setBusy(true);
    const input = inputOf(engine, params, sessionRules, portfolio.clientContext, resolve, runwayDefaults.refreshCadence, settings);
    onResult(optimize(input));
    onSelection(null);
    setBusy(false);
  };

  return (
    <>
      <div className="col-span-12 flex flex-col gap-6">
        <Header count={params.horizonYears} start={start} E={E} ctx={portfolio.clientContext} />
        <p className={NOTE}>{CAPTION}</p>
        <HeuristicNotice />
        {portfolio.lots.length === 0 ? (
          <p className={NOTE}>Aucun lot : saisissez ou importez un dossier pour lancer l'optimisation.</p>
        ) : (
          <InputArea
            params={params}
            edits={edits}
            set={(patch) => onEdit({ ...edits, ...patch })}
            defaults={defaults}
            rates={[...new Set(sessionRules.incomeTax.scalePerPart.map((bracket) => bracket.rate))]}
            settings={settings}
            busy={busy}
            hasResult={result !== null}
            run={run}
          />
        )}
      </div>
      {portfolio.lots.length > 0 && (
        <ResultsSection
          result={result}
          ctx={portfolio.clientContext}
          settings={result?.settings ?? settings}
          selection={selection}
          onSelection={onSelection}
          notSimulated={notSimulated}
          reasons={reasons}
        />
      )}
    </>
  );
}
