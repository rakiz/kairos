import type { PendingField } from "../../io/assemble";
import type { EtradeImportResult } from "../../io/etrade";
import { rejectedLabel } from "../../io/importInput";
import { keptConflicts } from "./ChecksReport";

export interface GateLink {
  label: string;
  id: string;
}

export interface GateAck {
  key: string;
  label: string;
  id?: string;
}

export interface GateRow {
  key: string;
  text: string;
  link?: GateLink;
  ack?: GateAck;
}

export interface AVerifierLine {
  key: string;
  text: string;
  id: string;
  count: number;
}

export interface Gate {
  bloquant: GateRow[];
  aVerifier: AVerifierLine[];
  ready: boolean;
}

type FailingCheck = EtradeImportResult["checks"][number];

const ACK_CHECK_LABEL = "J'ai pris connaissance de cet écart.";
const ACK_LINE_LABEL = "J'ai pris connaissance de cette ligne.";
const RESIDUAL_PREFIX = "residual sale price ";
const HIGHLIGHT = ["outline-2", "outline-ink"];

const FIELD_LABEL: Record<string, string> = {
  currentPricePerShare: "prix actuel",
  purchasePricePerShare: "prix d'achat",
  marketValueAtPurchasePerShare: "valeur marchande à l'achat",
  discountTaxedViaPayroll: "rabais ESPP",
  acknowledgement: "accord de l'année incomplète",
  qualifiedGain: "plus-value qualifiée",
  performanceBudgetConsumed: "complément au budget déjà dérivé",
};

const rowKey = (gap: PendingField): string => `${gap.subject}|${gap.field}`;

function yearOf(subject: string): string {
  const year = subject.startsWith("year ") ? subject.slice(5) : "";
  if (!/^\d{4}$/.test(year)) throw new Error(`Sujet d'année inattendu : ${subject}`);
  return year;
}

function zoneRow(gap: PendingField, label: string, zone: string, id: string): GateRow {
  return { key: rowKey(gap), text: `Bloquant — ${label}, ${gap.subject}.`, link: { label: `Renseigner dans ${zone}`, id } };
}

function fileSideRow(gap: PendingField, label: string): GateRow {
  return { key: rowKey(gap), text: `Corriger dans le fichier source : ${gap.subject}, ${label}.` };
}

// Every ready-gating PendingField class from assemble.ts maps to one row; an unknown class is a defect, not a silent row.
export function gapRowOf(gap: PendingField): GateRow {
  switch (gap.field) {
    case "currentPricePerShare":
      return fileSideRow(gap, FIELD_LABEL.currentPricePerShare);
    case "discountTaxedViaPayroll":
      return zoneRow(gap, FIELD_LABEL.discountTaxedViaPayroll, "les lots", `field-discount-${gap.subject}`);
    case "purchasePricePerShare":
      return fileSideRow(gap, FIELD_LABEL.purchasePricePerShare);
    case "marketValueAtPurchasePerShare":
      return fileSideRow(gap, FIELD_LABEL.marketValueAtPurchasePerShare);
    case "acknowledgement":
      return zoneRow(gap, FIELD_LABEL.acknowledgement, "les années", `field-year-${yearOf(gap.subject)}-ack`);
    case "qualifiedGain":
      return zoneRow(gap, FIELD_LABEL.qualifiedGain, "les années", `field-year-${yearOf(gap.subject)}-qualified`);
    case "performanceBudgetConsumed":
      return { key: rowKey(gap), text: `Bloquant — ${FIELD_LABEL.performanceBudgetConsumed}, ${gap.subject}.` };
    default:
      if (!gap.field.startsWith(RESIDUAL_PREFIX)) throw new Error(`Classe bloquante non mappée : ${gap.field}`);
      return zoneRow(gap, "prix de vente après horizon", "les années", `field-sale-${gap.subject}|${gap.field.slice(RESIDUAL_PREFIX.length)}`);
  }
}

// The ack is bound to name and numbers: a re-run with other numbers asks again without being a new row.
export function checkRowOf(check: FailingCheck, key: string, index: number): GateRow {
  return {
    key,
    text: `${check.name}: attendu ${check.expected}, relevé ${check.actual}, écart.`,
    ack: { key, label: ACK_CHECK_LABEL, id: `ack-check-${index}` },
  };
}

// Each dropped line owns its row and its ack; the key is its source-keyed label (rev 2.1 §3 B): two rejections of one
// sheet have distinct labels, and a change of report order does not re-ask. A changed SOURCE asks again.
export function droppedLineItems(result: EtradeImportResult): GateRow[] {
  const rejected = result.rejected.map((entry, index) => ({
    key: rejectedLabel(entry),
    text: `Ligne rejetée : ${rejectedLabel(entry)}.`,
    id: `line-rejected-${index}`,
  }));
  const conflicts = keptConflicts(result).map((conflict, index) => ({
    key: conflict.subject,
    text: `Conflit : ${conflict.subject}.`,
    id: `line-conflict-${index}`,
  }));
  return [...rejected, ...conflicts].map((line) => ({
    key: line.key,
    text: line.text,
    link: { label: "Voir dans les rejets et conflits", id: line.id },
    ack: { key: line.key, label: ACK_LINE_LABEL },
  }));
}

const awaitingChange = new WeakSet<HTMLElement>();

function highlightUntilChange(target: HTMLElement): void {
  target.classList.add(...HIGHLIGHT);
  if (awaitingChange.has(target)) return;
  awaitingChange.add(target);
  const clear = () => {
    target.classList.remove(...HIGHLIGHT);
    target.removeEventListener("input", clear);
    target.removeEventListener("change", clear);
    awaitingChange.delete(target);
  };
  target.addEventListener("input", clear);
  target.addEventListener("change", clear);
}

// Zone links open their closed disclosures before focusing: a fragment jump alone cannot reveal a collapsed field.
export function revealField(id: string): void {
  const target = document.getElementById(id);
  if (target === null) return;
  for (let node: HTMLElement | null = target; node !== null; node = node.parentElement) {
    if (node.tagName === "DETAILS") (node as HTMLDetailsElement).open = true;
  }
  target.focus();
  if (typeof target.scrollIntoView === "function") target.scrollIntoView({ behavior: "auto", block: "nearest" });
  highlightUntilChange(target);
}
