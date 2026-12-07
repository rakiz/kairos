import type { RankedCandidate, ResolvedSettings } from "../../optimizer/optimize";
import type { YearPlanResult } from "../../types/api";
import { formatAmount, formatYear } from "../../util/format";
import Amount from "../Amount";
import Percent from "./Percent";

const NOTE = "m-0 font-serif text-note italic text-ink-muted";
const ACTION = "border-0 bg-transparent p-0 font-sans text-label font-semibold tracking-[0.12em] text-ink underline uppercase cursor-pointer";

// The engine's last row is the CSG row (§3.1). A missing carried span end is a bug, never a fallback.
function CsgLine({ rows, E, spanEnd }: { rows: readonly YearPlanResult[]; E: number; spanEnd: number }) {
  if (!Number.isFinite(spanEnd)) throw new Error("RankedCandidate.spanEnd is required for the CSG line");
  if (spanEnd > E + 2) return <p className={NOTE}>{`hors horizon : ligne ${spanEnd} non comptée`}</p>;
  const last = rows.find((entry) => entry.year === spanEnd);
  if (last === undefined) throw new Error(`Missing CSG row ${spanEnd} in the carried result`);
  return (
    <p className={NOTE}>
      {`Ligne CSG (dernière ligne du moteur) : ${last.year}, impôt `}
      <Amount value={last.result.totalTax} unit="€" fractionDigits={2} />
      <span>{` (règles ${last.result.rulesTaxYear}${last.result.frozenAssumption ? ", figées" : ""}).`}</span>
    </p>
  );
}

// H54: the net liquidation is a scoring event at E+1; its price and tax are extrapolated by E+1 − session.
function ValuationLine({ ranked, E, start, terminalValuation }: {
  ranked: RankedCandidate;
  E: number;
  start: number;
  terminalValuation: ResolvedSettings["terminalValuation"];
}) {
  const sellableResidual = ranked.residualShares - ranked.unsellableShares;
  if (sellableResidual <= 0) return null;
  if (terminalValuation === "grossResidual") {
    return <p className={NOTE}>valeur brute, pro-détention : <Amount value={ranked.residualValueAtE} unit="€" /> au prix de référence de {E}.</p>;
  }
  const row = ranked.rows.find((entry) => entry.year === E + 1);
  if (row === undefined) throw new Error(`Missing valuation row ${E + 1} under netLiquidation`);
  return (
    <div className="flex flex-col gap-1">
      <p className={NOTE}>
        {`valorisation au 1er janvier `}<Amount value={E + 1} />{` : vente fictive de `}
        <Amount value={sellableResidual} unit="actions" fractionDigits={2} />
        {` au cours de `}<Amount value={E + 1} />{` (cours de référence H31), impôt moteur `}
        <Amount value={row.result.totalTax} unit="€" fractionDigits={2} />
        {` sous les règles figées de `}<Amount value={row.result.rulesTaxYear} />{`, non vendue`}
        {`; prix et impôt extrapolés ${E + 1 - start} ans au-delà de la session.`}
      </p>
      {row.result.cehr > 0 && (
        <p className={NOTE}>{`CEHR de la valorisation `}<Amount value={row.result.cehr} unit="€" fractionDigits={2} />{` (hors garde-fou, compté dans W)`}</p>
      )}
    </div>
  );
}

// Plan-only row sums and the carried TMI: no fiscal derivation in the screen (§6.6).
function Figures({ ranked, start, E }: { ranked: RankedCandidate; start: number; E: number }) {
  const rows = ranked.rows.filter((entry) => entry.year >= start && entry.year <= E);
  const tax = rows.reduce((sum, entry) => sum + entry.result.totalTax, 0);
  const cehr = rows.reduce((sum, entry) => sum + entry.result.cehr, 0);
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 font-serif text-note text-ink">
      <li>{`part des actions vendues sur les ${E - start + 1} prochaines années : `}<Percent value={ranked.conversion} /></li>
      <li>{`actions encore détenues fin ${E} (valeur brute au prix de référence) : `}
        <Amount value={ranked.residualShares} unit="actions" fractionDigits={2} />
        {` — `}<Amount value={ranked.residualValueAtE} unit="€" /></li>
      <li>{`part de l'action MDB dans l'actif à ${E} : `}<Percent value={ranked.deconcentration} /></li>
      <li>{`impôt cumulé des années de ${start} à ${E} (plan seul; la liquidation fictive est en ligne de valorisation) : `}
        <Amount value={tax} unit="€" fractionDigits={2} /></li>
      <li>{`TMI maximal : `}{ranked.tmiMax === null ? "—" : <Percent value={ranked.tmiMax} />}</li>
      <li>{`CEHR cumulé : `}<Amount value={cehr} unit="€" fractionDigits={2} /></li>
    </ul>
  );
}

// Active guardrails and the palier boundary are printed next to each plan (U1, §3.4).
function Guardrails({ settings, palierInert }: { settings: ResolvedSettings; palierInert: boolean }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 font-serif text-note text-ink">
      {settings.avoidCehr && <li>Garde-fou actif : éviter la surtaxe CEHR.</li>}
      {settings.tmiCeiling !== null && (
        <li>{`Garde-fou actif : plafond de TMI `}<Percent value={settings.tmiCeiling} />.</li>
      )}
      {settings.maxYearShare !== null && (
        <li>{`Palier actif : au plus `}<Percent value={settings.maxYearShare} />{` des actions encore détenues en début d'année.`}</li>
      )}
      {palierInert && <li>Palier inerte pour les rythmes en euros : la valeur cessible dépasse le seuil (R-21).</li>}
    </ul>
  );
}

// One plan: figures carried by the result, lines, flags and a text selection action. No rank badge (R-18).
export default function CandidateCard({ ranked, r, settings, start, E, palierInert, selected, onSelect }: {
  ranked: RankedCandidate;
  r: number;
  settings: ResolvedSettings;
  start: number;
  E: number;
  palierInert: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="border-b border-hair py-4">
      <p className="m-0 font-serif text-table">
        {`Capital net investi, valeur de `}<Amount value={E} />{` (rendement `}
        <Percent value={r} />{` par an) : `}
        <Amount value={ranked.w} unit="€" fractionDigits={2} />
      </p>
      <p className={NOTE}>
        {`flux nets d'impôt actualisés, y compris la vente fictive des actions restantes au 1er janvier `}<Amount value={E + 1} />
      </p>
      <Figures ranked={ranked} start={start} E={E} />
      <CsgLine rows={ranked.rows} E={E} spanEnd={ranked.spanEnd} />
      <ValuationLine ranked={ranked} E={E} start={start} terminalValuation={settings.terminalValuation} />
      <Guardrails settings={settings} palierInert={palierInert} />
      {ranked.label !== null && <p className="font-serif text-note text-ink">{ranked.label}</p>}
      {ranked.palierBindingYears.length > 0 && (
        <p className={NOTE}>{`Palier atteint en ${ranked.palierBindingYears.map(formatYear).join(", ")}.`}</p>
      )}
      {ranked.freshSharesSoldByYear.length > 0 && (
        <p className={NOTE}>
          {`hors palier : actions acquises dans l'année : `}
          {ranked.freshSharesSoldByYear
            .map(({ year, shares }) => `${formatYear(year)} (${formatAmount(shares)}\u202Factions)`)
            .join(", ")}
          {`.`}
        </p>
      )}
      {ranked.unsellableShares > 0 && (
        <p className={NOTE}>{`non vendable dans l'horizon : `}<Amount value={ranked.unsellableShares} unit="actions" fractionDigits={2} /></p>
      )}
      <button type="button" className={ACTION} aria-pressed={selected} onClick={onSelect}>
        {selected ? "Masquer le calendrier" : "Afficher le calendrier"}
      </button>
    </li>
  );
}
