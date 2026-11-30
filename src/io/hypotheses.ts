// Default values of the E*TRADE import (design-import-completion-ux §4): the values the files cannot supply, each
// with its notice. Pure: no file, no clock, no DOM.

import type { HypothesisEntry } from "../types/domain";
import type { ParsedRsuLot } from "./etrade";

// The notices of the defaults (§5.3), word for word: they are what the user reads next to the value it may correct.
const NOTICE = {
  qualification: "Qualification non connue : attribution traitée comme non qualifiée (hypothèse fiscale). Modifiable.",
  vestProposal: "prix proposé = valeur comptable actuelle, pas un prix de vest ; base de calcul fiscale. Modifiable.",
  vestFallback: "Aucun prix de vest dans les fichiers : valeur comptable actuelle appliquée (hypothèse fiscale). Modifiable.",
  capitalGains: "Plus-values en capital non calculées par l'import : 0 proposé, sans effet sur la simulation actuelle. Modifiable.",
  residualSale: "Prix de vente futur = valeur comptable actuelle, pas un prix de vente attendu (hypothèse fiscale). Modifiable.",
  sellableRsu: "Disponible à partir du : vente possible un an après l'acquisition (vest + 365 jours), restriction du plan observée sur vos exports — modifiable.",
  sellableEspp: "Disponible à partir du : date d'achat proposée ; aucune restriction enregistrée dans vos exports, fenêtres de vente non connues — modifiable.",
  grantDate: "Date d'attribution non trouvée : première date d'acquisition proposée.",
  discount: "Rabais ESPP supposé soumis à la paie (hypothèse fiscale). Modifiable.",
} as const;

// (a) The qualification of a grant is not exported: the grant is treated as not qualified.
export function qualificationHypothesis(grant: string): HypothesisEntry {
  return { subject: grant, field: "isQualified", kind: "hypothese", fiscal: true, notice: NOTICE.qualification };
}

// The notice of a mapper vest-price proposal (§5.3 b), exported so the view shows the same words the corrections show.
export const VEST_PROPOSAL_NOTICE = NOTICE.vestProposal;

// (b) the unvested vest price, proposed by the mapper; (b') the vested lot with no price source at all.
export function vestPriceHypothesis(subject: string, kind: "propose" | "hypothese"): HypothesisEntry {
  const notice = kind === "propose" ? NOTICE.vestProposal : NOTICE.vestFallback;
  return { subject, field: "vestPricePerShare", kind, fiscal: true, notice };
}

// (c1) The capital gains of a year: no formula in the import, and no effect on the simulation (D3).
export function capitalGainsHypothesis(year: number): HypothesisEntry {
  return { subject: String(year), field: "capitalGains", kind: "hypothese", fiscal: false, notice: NOTICE.capitalGains };
}

// (d) The price of a sale after the horizon: the account price stands in for a price nobody has.
export function residualSalePriceHypothesis(subject: string): HypothesisEntry {
  return { subject, field: "residualSalePrice", kind: "hypothese", fiscal: true, notice: NOTICE.residualSale };
}

// (e) The sellable date of a lot the files date no: RSU takes vest + 365 days (the plan's observed restriction),
// ESPP takes the purchase date (no restriction recorded). Neither is fiscal.
export function availableFromDateHypothesis(subject: string, lotKind: "RSU" | "ESPP"): HypothesisEntry {
  const notice = lotKind === "RSU" ? NOTICE.sellableRsu : NOTICE.sellableEspp;
  return { subject, field: "availableFromDate", kind: "hypothese", fiscal: false, notice };
}

// Calendar arithmetic on an ISO date (YYYY-MM-DD), in UTC: no clock, no local time zone. Leap years are honoured
// by the Date calendar itself (addDaysIso("2024-02-29", 365) = "2025-02-28").
export function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}

// (f) The grant date of a grant the files date no: its first acquisition date stands in.
export function grantDateHypothesis(subject: string): HypothesisEntry {
  return { subject, field: "grantDate", kind: "hypothese", fiscal: false, notice: NOTICE.grantDate };
}

// (g) The payroll taxation of an ESPP discount: the mapper proposes it when the contribution is not an employee one.
export function discountHypothesis(subject: string): HypothesisEntry {
  return { subject, field: "discountTaxedViaPayroll", kind: "propose", fiscal: true, notice: NOTICE.discount };
}

// The first acquisition date of each grant (§4 f): the date the grant-date default falls back to.
export function earliestVestByGrant(lots: readonly ParsedRsuLot[]): Map<string, string> {
  const earliest = new Map<string, string>();
  for (const lot of lots) {
    const known = earliest.get(lot.grantNumber);
    if (known === undefined || lot.vestDate < known) earliest.set(lot.grantNumber, lot.vestDate);
  }
  return earliest;
}

// The counting rule (§3.3): one entry per distinct (field, subject) pair, whatever the list it counts holds.
export function distinctHypotheses(entries: readonly HypothesisEntry[]): HypothesisEntry[] {
  const seen = new Set<string>();
  const out: HypothesisEntry[] = [];
  for (const entry of entries) {
    const key = `${entry.field}|${entry.subject}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out;
}

// The counts of a hypothesis list: the distinct pairs and the fiscal ones among them (§3.3).
export function countHypotheses(entries: readonly HypothesisEntry[]): { total: number; fiscal: number } {
  const distinct = distinctHypotheses(entries);
  return { total: distinct.length, fiscal: distinct.filter((entry) => entry.fiscal).length };
}
