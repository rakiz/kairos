// RULE-DEVIATION: UX §8 - validation au submit, pas au blur (formulaire court, erreurs agrégées)
import { useEffect, useRef, useState, type ReactNode } from "react";
import { RULES } from "../data/defaults";
import { validationError } from "../engine/portfolio";
import { toReportedLot } from "../fx/convert";
import { requiredPairs } from "../fx/pairs";
import { type FxStore, lookupFxRate } from "../fx/store";
import type { ClientContext, EsppLot, Lot, RsuLot } from "../types/domain";
import { parseDecimal, quote } from "../util/format";
import { errorLine, explainEngineError } from "../util/engineMessages";

interface LotFormProps {
  // Absent in add mode.
  initial?: Lot;
  // The EUR views of the other lots: the candidate is validated together with them, in EUR.
  otherLots: readonly Lot[];
  context: ClientContext;
  // Converts the candidate through the same rule as the dossier (§4.5): the raw candidate is what gets saved.
  fx: FxStore;
  onSave: (lot: Lot) => void;
  onCancel: () => void;
}

// Text state of the form: numbers stay strings until submit, so an invalid value is reported, not coerced.
interface FormState {
  kind: "RSU" | "ESPP";
  label: string;
  currency: string;
  shares: string;
  status: "vested" | "unvested";
  isQualified: boolean;
  grantDate: string;
  vestDate: string;
  vestPrice: string;
  purchaseDate: string;
  purchasePrice: string;
  marketAtPurchase: string;
  discountPayroll: boolean;
  currentPrice: string;
}

// An error tied to the field that caused it (field null = shown at the top of the form).
interface FieldError {
  field: string | null;
  text: string;
}

const INPUT =
  "mt-1 w-full border-0 border-b border-ink bg-transparent px-0 py-1.5 font-serif text-table text-ink tabular";
const LABEL = "block font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const ACTION = "cursor-pointer border-b border-ink pb-px font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase";

function emptyForm(): FormState {
  return {
    kind: "RSU", label: "", currency: "EUR", shares: "", status: "vested", isQualified: true,
    grantDate: "", vestDate: "", vestPrice: "", purchaseDate: "", purchasePrice: "", marketAtPurchase: "",
    discountPayroll: RULES.espp.discountTaxedViaPayrollDefault, currentPrice: "",
  };
}

function formFrom(lot: Lot): FormState {
  const base = { ...emptyForm(), kind: lot.kind, label: lot.label, currency: lot.currency,
    shares: String(lot.shares), currentPrice: String(lot.currentPricePerShare) };
  if (lot.kind === "RSU") {
    return { ...base, status: lot.status, isQualified: lot.isQualified, grantDate: lot.grantDate,
      vestDate: lot.vestDate, vestPrice: String(lot.vestPricePerShare) };
  }
  return { ...base, purchaseDate: lot.purchaseDate, purchasePrice: String(lot.purchasePricePerShare),
    marketAtPurchase: String(lot.marketValueAtPurchasePerShare), discountPayroll: lot.discountTaxedViaPayroll };
}

type Built = { lot: Lot } | { error: FieldError };

// Parses a number field. Prices must be strictly positive here (the engine accepts zero).
function readNumber(text: string, field: string, name: string, strictlyPositive: boolean): number | FieldError {
  const value = parseDecimal(text);
  if (value === null) return { field, text: `valeur attendue en nombre pour ${quote(name)}.` };
  if (strictlyPositive && value <= 0) return { field, text: `valeur strictement positive attendue pour ${quote(name)}.` };
  return value;
}

function readRequired(text: string, field: string, name: string): FieldError | null {
  return text.trim() === "" ? { field, text: `${quote(name)} est requis.` } : null;
}

// Builds the domain object. Fields the form does not show (holder, sold shares, inert fields) keep
// their value from the lot being edited, or the neutral default for a new lot.
function buildLot(form: FormState, initial: Lot | undefined): Built {
  const required = readRequired(form.label, "label", "Libellé")
    ?? readRequired(form.currency, "currency", "Devise")
    ?? readRequired(form.shares, "shares", "Parts");
  if (required) return { error: required };
  if (!/^[A-Z]{3}$/.test(form.currency.trim())) {
    return { error: { field: "currency", text: "devise attendue, code à trois lettres (ex. EUR)." } };
  }
  const shares = readNumber(form.shares, "shares", "Parts", false);
  const current = readNumber(form.currentPrice, "currentPrice", "Cours de référence", true);
  if (typeof shares !== "number") return { error: shares };
  if (typeof current !== "number") return { error: current };
  const base = {
    id: initial?.id ?? crypto.randomUUID(),
    label: form.label.trim(),
    holder: initial?.holder ?? "client",
    currency: form.currency.trim(),
    shares,
    soldShares: initial?.soldShares ?? 0,
    currentPricePerShare: current,
  };

  if (form.kind === "RSU") {
    const missing = readRequired(form.grantDate, "grantDate", "Date d’attribution")
      ?? readRequired(form.vestDate, "vestDate", "Date d’acquisition");
    if (missing) return { error: missing };
    const vest = readNumber(form.vestPrice, "vestPrice", "Cours à l’acquisition", true);
    if (typeof vest !== "number") return { error: vest };
    const rsu: RsuLot = {
      ...base, kind: "RSU", status: form.status, isQualified: form.isQualified,
      grantDate: form.grantDate, vestDate: form.vestDate, availableFromDate: form.vestDate,
      ageDate: null, purchasePricePerShare: null, plannedSaleYear: null, vestPricePerShare: vest,
    };
    return { lot: rsu };
  }

  const missing = readRequired(form.purchaseDate, "purchaseDate", "Date d’achat");
  if (missing) return { error: missing };
  const purchase = readNumber(form.purchasePrice, "purchasePrice", "Prix payé", true);
  if (typeof purchase !== "number") return { error: purchase };
  const market = readNumber(form.marketAtPurchase, "marketAtPurchase", "Juste valeur à l’achat", true);
  if (typeof market !== "number") return { error: market };
  const espp: EsppLot = {
    ...base, kind: "ESPP", purchaseDate: form.purchaseDate, availableFromDate: form.purchaseDate,
    purchasePricePerShare: purchase, marketValueAtPurchasePerShare: market,
    offeringStartFmv: null, discountTaxedViaPayroll: form.discountPayroll,
  };
  return { lot: espp };
}

// Label, control, then the hint and the error of this field, under the input.
function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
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

export default function LotForm({ initial, otherLots, context, fx, onSave, onCancel }: LotFormProps) {
  const [form, setForm] = useState<FormState>(() => (initial ? formFrom(initial) : emptyForm()));
  const [error, setError] = useState<FieldError | null>(null);
  const [awaiting, setAwaiting] = useState(false);
  // A pending conversion may settle after the user cancelled: the save must then not happen.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  // The error goes under its field when this form shows that field, else at the top of the form.
  const fieldError = (field: string): string | undefined => (error?.field === field ? error.text : undefined);
  const topError = error !== null && (error.field === null || !SHOWN_FIELDS.includes(error.field)) ? error : null;
  const unvested = form.kind === "RSU" && form.status === "unvested";

  // The engine's own rules decide on the EUR view of the candidate (ANTI_PATTERNS B22, D15b, §4.5).
  const decide = (lot: Lot) => {
    const view = toReportedLot(lot, (currency, date) => lookupFxRate(fx, currency, date), fx.todayIso);
    if (view.lot === null) {
      setError({ field: null, text: view.reason ?? "conversion en attente du taux BCE" });
      return;
    }
    const engineError = validationError([...otherLots, view.lot], context, RULES);
    if (engineError !== null) {
      setError(explainEngineError(engineError));
      return;
    }
    setError(null);
    onSave(lot);
  };

  const submit = () => {
    const built = buildLot(form, initial);
    if ("error" in built) {
      setError(built.error);
      return;
    }
    const view = toReportedLot(built.lot, (currency, date) => lookupFxRate(fx, currency, date), fx.todayIso);
    if (view.status !== "pending") {
      decide(built.lot);
      return;
    }
    setAwaiting(true);
    void fx.resolveMany(requiredPairs([built.lot], fx.todayIso), { basis: fx.basis }).then(() => {
      if (!alive.current) return;
      setAwaiting(false);
      decide(built.lot);
    });
  };

  return (
    <form
      className="border-t border-ink pt-6"
      aria-label={initial ? "Modifier le lot" : "Ajouter un lot"}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p className={LABEL}>{initial ? "Modifier le lot" : "Ajouter un lot"}</p>
      <div className="mt-4 grid grid-cols-3 gap-x-8 gap-y-5">
        <Field label="Type">
          <select className={INPUT} value={form.kind} disabled={initial !== undefined}
            onChange={(event) => set("kind", event.target.value as FormState["kind"])}>
            <option value="RSU">RSU</option>
            <option value="ESPP">ESPP</option>
          </select>
        </Field>
        <Field label="Libellé" error={fieldError("label")}>
          <input className={INPUT} value={form.label} onChange={(event) => set("label", event.target.value)} />
        </Field>
        <Field label="Devise (ISO)" error={fieldError("currency")}>
          <input className={INPUT} value={form.currency} maxLength={3}
            onChange={(event) => set("currency", event.target.value.toUpperCase())} />
        </Field>
        <Field label="Parts" error={fieldError("shares")}>
          <input className={INPUT} inputMode="decimal" value={form.shares}
            onChange={(event) => set("shares", event.target.value)} />
        </Field>
        <Field label="Cours de référence (par action)" error={fieldError("currentPrice")}>
          <input className={INPUT} inputMode="decimal" value={form.currentPrice}
            onChange={(event) => set("currentPrice", event.target.value)} />
        </Field>
        {form.kind === "RSU" ? (
          <Field label="Statut">
            <select className={INPUT} value={form.status}
              onChange={(event) => set("status", event.target.value as FormState["status"])}>
              <option value="vested">Acquis</option>
              <option value="unvested">Non acquis</option>
            </select>
          </Field>
        ) : (
          <div />
        )}
        {form.kind === "RSU" ? (
          <>
            <Field label="Date d’attribution" error={fieldError("grantDate")}>
              <input className={INPUT} type="date" value={form.grantDate}
                onChange={(event) => set("grantDate", event.target.value)} />
            </Field>
            <Field label="Date d’acquisition" error={fieldError("vestDate")}>
              <input className={INPUT} type="date" value={form.vestDate}
                onChange={(event) => set("vestDate", event.target.value)} />
            </Field>
            <Field
              label="Cours à l’acquisition (par action)"
              error={fieldError("vestPrice")}
              hint={unvested
                ? "Hypothèse : inconnu avant acquisition, le cours de référence sert de base d’acquisition."
                : undefined}
            >
              <input className={INPUT} inputMode="decimal" value={form.vestPrice}
                onChange={(event) => set("vestPrice", event.target.value)} />
            </Field>
            <label className="flex items-end gap-3 pb-2 font-serif text-note text-ink">
              <input type="checkbox" className="h-4 w-4 accent-ink" checked={form.isQualified}
                onChange={(event) => set("isQualified", event.target.checked)} />
              Plan qualifié
            </label>
          </>
        ) : (
          <>
            <Field label="Date d’achat" error={fieldError("purchaseDate")}>
              <input className={INPUT} type="date" value={form.purchaseDate}
                onChange={(event) => set("purchaseDate", event.target.value)} />
            </Field>
            <Field label="Prix payé (par action)" error={fieldError("purchasePrice")}>
              <input className={INPUT} inputMode="decimal" value={form.purchasePrice}
                onChange={(event) => set("purchasePrice", event.target.value)} />
            </Field>
            <Field label="Juste valeur à l’achat (par action)" error={fieldError("marketAtPurchase")}>
              <input className={INPUT} inputMode="decimal" value={form.marketAtPurchase}
                onChange={(event) => set("marketAtPurchase", event.target.value)} />
            </Field>
            <label className="flex items-end gap-3 pb-2 font-serif text-note text-ink">
              <input type="checkbox" className="h-4 w-4 accent-ink" checked={form.discountPayroll}
                onChange={(event) => set("discountPayroll", event.target.checked)} />
              Rabais prélevé sur la paie
            </label>
          </>
        )}
      </div>
      {topError !== null && (
        <p role="alert" className="mt-4 mb-0 font-serif text-note text-ink">{errorLine(topError.text)}</p>
      )}
      <div className="mt-6 flex gap-6">
        <button type="submit" className={ACTION} disabled={awaiting}>
          {awaiting ? "Conversion en attente du taux BCE…" : "Enregistrer le lot"}
        </button>
        <button type="button" onClick={onCancel} className="cursor-pointer border-b border-hair pb-px font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase">
          Annuler
        </button>
      </div>
    </form>
  );
}

// Fields rendered by this form: a field error for any other name is shown at the top.
const SHOWN_FIELDS = [
  "label", "currency", "shares", "currentPrice", "grantDate", "vestDate", "vestPrice",
  "purchaseDate", "purchasePrice", "marketAtPurchase",
];
