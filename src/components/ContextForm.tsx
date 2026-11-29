// RULE-DEVIATION: UX §8 - validation au submit, pas au blur (formulaire court, erreurs agrégées)
import { useState, type ReactNode } from "react";
import { RULES } from "../data/defaults";
import { validationError } from "../engine/portfolio";
import type { ClientContext, FilingStatus, Lot } from "../types/domain";
import { parseDecimal, quote } from "../util/format";
import { errorLine, explainEngineError } from "../util/engineMessages";
import Amount from "./Amount";

type Regime = "PFU" | "BAREME";

interface ContextFormProps {
  // The EUR lots the engine sees (converted views only).
  lots: readonly Lot[];
  // Dossier lots left out of `lots`: shown as a count, since the engine does not verify them (§4.5).
  unverified?: { pending: number; excluded: number };
  context: ClientContext;
  onSave: (context: ClientContext) => void;
  // Years that get a capital-gains regime field (the import's past-sale years and horizon year). Empty = no field.
  regimeYears?: readonly number[];
  // The import derives esppExcludedFromGrossIncome from the lots: the form does not ask for it.
  hideEsppFlag?: boolean;
  // The import's derived flag (assembled lots): it replaces the form's own flag in the saved context (attempt 9.7).
  esppExcludedFromGrossIncome?: boolean;
}

// Ratios (0.04) are typed and shown as percents (4); the conversion happens only at the edges of this form.
const toPercentText = (ratio: number): string => String(Number((ratio * 100).toFixed(4))).replace(".", ",");

interface FormState {
  filingStatus: FilingStatus;
  householdParts: string;
  annualGrossIncome: string;
  otherInvestableAssets: string;
  expectedStockGrowthPct: string;
  securePct: string;
  mediumPct: string;
  riskyPct: string;
  esppExcludedFromGrossIncome: boolean;
  // Capital-gains regime per year (ClientContext.capitalGainsOptionByYear); a year with no entry shows PFU.
  regimes: Record<number, Regime>;
}

interface FieldError {
  field: string | null;
  text: string;
}

const INPUT =
  "mt-1 w-full border-0 border-b border-ink bg-transparent px-0 py-1.5 font-serif text-table text-ink tabular";
const LABEL = "block font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const ACTION = "cursor-pointer border-b border-ink pb-px font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase";

function formFrom(context: ClientContext): FormState {
  return {
    filingStatus: context.filingStatus,
    householdParts: String(context.householdParts).replace(".", ","),
    annualGrossIncome: String(context.annualGrossIncome),
    otherInvestableAssets: String(context.otherInvestableAssets),
    expectedStockGrowthPct: toPercentText(context.expectedStockGrowthPct),
    securePct: toPercentText(context.yields.securePct),
    mediumPct: toPercentText(context.yields.mediumPct),
    riskyPct: toPercentText(context.yields.riskyPct),
    esppExcludedFromGrossIncome: context.esppExcludedFromGrossIncome,
    regimes: { ...context.capitalGainsOptionByYear },
  };
}

// Label and control, then the hint and the error of this field, under the input.
function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className={LABEL}>{label}</span>
        {children}
      </label>
      {hint !== undefined && <p className="mt-1 mb-0 font-serif text-note italic text-ink-muted">{hint}</p>}
      {error !== undefined && <p role="alert" className="mt-1 mb-0 font-serif text-note text-ink">{errorLine(error)}</p>}
    </div>
  );
}

// Parses a field; the error names the field, the value is never coerced to zero.
function read(text: string, field: string, name: string): number | FieldError {
  const value = parseDecimal(text);
  return value === null ? { field, text: `valeur attendue en nombre pour ${quote(name)}.` } : value;
}

export default function ContextForm({ lots, unverified, context, onSave, regimeYears = [], hideEsppFlag = false, esppExcludedFromGrossIncome }: ContextFormProps) {
  const [form, setForm] = useState<FormState>(() => formFrom(context));
  const [error, setError] = useState<FieldError | null>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const fieldError = (field: string): string | undefined => (error?.field === field ? error.text : undefined);
  const topError = error !== null && error.field === null ? error : null;

  const submit = () => {
    const parsed = {
      householdParts: read(form.householdParts, "householdParts", "Parts du foyer"),
      annualGrossIncome: read(form.annualGrossIncome, "annualGrossIncome", "Revenu brut annuel"),
      otherInvestableAssets: read(form.otherInvestableAssets, "otherInvestableAssets", "Patrimoine hors titres"),
      expectedStockGrowthPct: read(form.expectedStockGrowthPct, "expectedStockGrowthPct", "Croissance attendue"),
      securePct: read(form.securePct, "securePct", "Rendement sécurisé"),
      mediumPct: read(form.mediumPct, "mediumPct", "Rendement médian"),
      riskyPct: read(form.riskyPct, "riskyPct", "Rendement risqué"),
    };
    const firstError = Object.values(parsed).find((value): value is FieldError => typeof value !== "number");
    if (firstError !== undefined) {
      setError(firstError);
      return;
    }
    // Every value is a number here: the loop above returned on any error.
    const n = (key: keyof typeof parsed): number => parsed[key] as number;
    const candidate: ClientContext = {
      ...context,
      filingStatus: form.filingStatus,
      householdParts: n("householdParts"),
      annualGrossIncome: n("annualGrossIncome"),
      otherInvestableAssets: n("otherInvestableAssets"),
      expectedStockGrowthPct: n("expectedStockGrowthPct") / 100,
      yields: {
        securePct: n("securePct") / 100,
        mediumPct: n("mediumPct") / 100,
        riskyPct: n("riskyPct") / 100,
      },
      esppExcludedFromGrossIncome: esppExcludedFromGrossIncome ?? form.esppExcludedFromGrossIncome,
    };
    const regimes: Record<number, Regime> = { ...context.capitalGainsOptionByYear };
    for (const year of regimeYears) regimes[year] = form.regimes[year] ?? "PFU";
    candidate.capitalGainsOptionByYear = regimes;
    const engineError = validationError(lots, candidate, RULES);
    if (engineError !== null) {
      setError(explainEngineError(engineError));
      return;
    }
    setError(null);
    onSave(candidate);
  };

  return (
    <form
      aria-label="Contexte client"
      className="grid grid-cols-3 gap-x-8 gap-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Field label="Situation">
        <select className={INPUT} value={form.filingStatus}
          onChange={(event) => set("filingStatus", event.target.value as FilingStatus)}>
          <option value="single">Personne seule</option>
          <option value="couple">Couple</option>
        </select>
      </Field>
      <Field
        label="Parts du foyer"
        error={fieldError("householdParts")}
        hint={<>Pas de <Amount value={RULES.incomeTax.partStep} fractionDigits={1} /> part.</>}
      >
        <input className={INPUT} inputMode="decimal" value={form.householdParts}
          onChange={(event) => set("householdParts", event.target.value)} />
      </Field>
      <Field label="Revenu brut annuel (€)" error={fieldError("annualGrossIncome")} hint="Hors RSU et ESPP.">
        <input className={INPUT} inputMode="decimal" value={form.annualGrossIncome}
          onChange={(event) => set("annualGrossIncome", event.target.value)} />
      </Field>
      <Field label="Patrimoine hors titres (€)" error={fieldError("otherInvestableAssets")} hint="Base de la concentration.">
        <input className={INPUT} inputMode="decimal" value={form.otherInvestableAssets}
          onChange={(event) => set("otherInvestableAssets", event.target.value)} />
      </Field>
      <Field label="Croissance attendue (%/an)" error={fieldError("expectedStockGrowthPct")} hint="Projection des lots non acquis.">
        <input className={INPUT} inputMode="decimal" value={form.expectedStockGrowthPct}
          onChange={(event) => set("expectedStockGrowthPct", event.target.value)} />
      </Field>
      {!hideEsppFlag && (
      <div>
        <label className="flex items-end gap-3 pb-2 font-serif text-note text-ink">
          <input type="checkbox" className="h-4 w-4 accent-ink" checked={form.esppExcludedFromGrossIncome}
            onChange={(event) => set("esppExcludedFromGrossIncome", event.target.checked)} />
          Revenu brut hors rabais ESPP
        </label>
        {fieldError("esppExcludedFromGrossIncome") !== undefined && (
          <p role="alert" className="mt-1 mb-0 font-serif text-note text-ink">
            {errorLine(fieldError("esppExcludedFromGrossIncome") ?? "")}
          </p>
        )}
      </div>
      )}
      {regimeYears.map((year) => (
        <Field key={year} label={`Régime des plus-values ${year}`} hint="PFU : prélèvement forfaitaire unique ; barème : option pour le barème.">
          <select className={INPUT} value={form.regimes[year] ?? "PFU"}
            onChange={(event) => set("regimes", { ...form.regimes, [year]: event.target.value as Regime })}>
            <option value="PFU">PFU</option>
            <option value="BAREME">Barème</option>
          </select>
        </Field>
      ))}
      <Field label="Rendement sécurisé (%/an)" error={fieldError("securePct")}>
        <input className={INPUT} inputMode="decimal" value={form.securePct}
          onChange={(event) => set("securePct", event.target.value)} />
      </Field>
      <Field label="Rendement médian (%/an)" error={fieldError("mediumPct")}>
        <input className={INPUT} inputMode="decimal" value={form.mediumPct}
          onChange={(event) => set("mediumPct", event.target.value)} />
      </Field>
      <Field label="Rendement risqué (%/an)" error={fieldError("riskyPct")}>
        <input className={INPUT} inputMode="decimal" value={form.riskyPct}
          onChange={(event) => set("riskyPct", event.target.value)} />
      </Field>
      {topError !== null && (
        <p role="alert" className="col-span-3 m-0 font-serif text-note text-ink">{errorLine(topError.text)}</p>
      )}
      {unverified !== undefined && unverified.pending + unverified.excluded > 0 && (
        <p className="col-span-3 m-0 font-serif text-note italic text-ink-muted">
          {unverified.pending + unverified.excluded} lot(s) non converti(s) ({unverified.pending} en attente,{" "}
          {unverified.excluded} exclus), non vérifiés par le moteur.
        </p>
      )}
      <div className="col-span-3">
        <button type="submit" className={ACTION}>Enregistrer le contexte</button>
      </div>
    </form>
  );
}
