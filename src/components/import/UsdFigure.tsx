import { convertAmount } from "../../fx/convert";
import { lookupFxRate, type FxStore } from "../../fx/store";
import type { FxRate } from "../../fx/types";
import { formatDate } from "../../util/format";
import Amount from "../Amount";
import { IMPORT_CURRENCY } from "./importFx";

interface UsdFigureProps {
  value: number;
  date: string;
  fx: FxStore;
}

const NOTE = "mt-1 font-serif text-note italic text-ink-muted";
const DAY_NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

// The legend of a rate, worded as Diagnostic's rateSentence (FX §4.4). A manual rate is never called BCE.
export function rateLegend(rate: FxRate, todayIso: string): string {
  const effective = formatDate(rate.effectiveDate);
  if (rate.source === "manual") return `taux saisi manuellement, du ${effective}`;
  if (rate.provisional) {
    if (rate.requestedDate === todayIso) return `taux du jour non encore publié ; dernier taux publié du ${effective}`;
    return `dernier taux publié du ${effective} ; le taux du ${formatDate(rate.requestedDate)} n’est pas confirmé (non encore observé, ou jour non coté)`;
  }
  if (rate.effectiveDate === rate.requestedDate) {
    return rate.requestedDate === todayIso ? `taux du jour, publié le ${effective}` : `taux BCE du ${effective}`;
  }
  const weekday = DAY_NAMES[new Date(`${rate.requestedDate}T12:00:00Z`).getUTCDay()];
  return `taux BCE du ${effective} (${weekday} ${formatDate(rate.requestedDate)}, jour non coté)`;
}

// One displayed USD amount. Converted: the EUR figure, the imported USD kept beside it (a verification table).
// Pending or excluded: the gross USD figure and the reason. A missing rate is never a 0.
export default function UsdFigure({ value, date, fx }: UsdFigureProps) {
  const conversion = convertAmount(value, IMPORT_CURRENCY, date, (currency, day) => lookupFxRate(fx, currency, day));
  if (conversion.eur !== null && conversion.fx !== null) {
    return (
      <span>
        <Amount value={conversion.eur} unit="€" fractionDigits={2} />
        <p className={NOTE}>
          importé : <Amount value={value} unit="USD" fractionDigits={2} /> ; {rateLegend(conversion.fx, fx.todayIso)}, taux <Amount value={conversion.fx.rate} fractionDigits={4} /> € par USD
        </p>
      </span>
    );
  }
  return (
    <span>
      <Amount value={value} unit="USD" fractionDigits={2} />
      <p className={NOTE}>{conversion.reason}</p>
    </span>
  );
}

// The notice of a proposed value that is not a vest price: the caller passes the vest notice only for a vest price (§5.3 b).
export const RAW_PROPOSAL_NOTICE = "proposition du fichier : valeur brute en USD, non convertie en EUR.";

// A proposed price: a raw suggestion, not a data value, so never an EUR figure. Its notice is the caller's (per field).
export function UsdProposal({ value, notice }: { value: number; notice: string }) {
  return (
    <span>
      <Amount value={value} unit="USD" fractionDigits={2} />
      <p className={NOTE}>{notice}</p>
    </span>
  );
}
