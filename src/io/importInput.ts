// French copy and the file-to-input pipeline of the E*TRADE import view (design-etrade-import §7.4 steps 1 to 6).
// Pure: no DOM, no file access.

import { recogniseFile, type DroppedReason, type FileRecognition, type ViewSlot } from "./recognise";
import { proposedDuplicateColumns, type EtradeInput, type FieldStatus } from "./etrade";
import type { XlsxWorkbook } from "./xlsx";

export const PRIVACY_NOTICE = "Les fichiers restent dans votre navigateur. La conversion FX des prix affichés envoie seulement la paire de devises et les dates (ni montant ni identité) à frankfurter.dev.";

export interface IngestedFile {
  id: number;
  name: string;
  workbook?: XlsxWorkbook;
  error?: { kind: string; path: string };
}

export const VIEW_LABEL: Record<ViewSlot, string> = {
  gl: "G&L étendu (principal)",
  benefit: "Historique des avantages",
  holdingStatus: "Détention, instantané principal",
  byStatus: "Détention, instantané alternatif",
  holdingBenefitType: "Contrôle croisé par type d'avantage",
  glCollapsed: "G&L réduit (contrôle croisé, jamais lu)",
};

export const STATUS_LABEL: Record<FieldStatus, string> = {
  imported: "importé",
  derived: "dérivé",
  "derived-residual": "résiduel dérivé",
  unreconciled: "non réconcilié",
  "manual-required": "à saisir",
  "manual-optional": "facultatif",
};

export const RESIDUAL_LABEL: Record<"derived-residual" | "unreconciled" | "manual-price", string> = {
  "derived-residual": "résiduel dérivé (avant horizon, tranche unique)",
  unreconciled: "non réconcilié",
  "manual-price": "prix de vente après horizon : hypothèse au prix comptable actuel, modifiable",
};

// Rejected rows (etrade.md): the label is the SOURCE identity — the admitted file, the sheet and its source-file
// line — never the row's position in the report, so two rejections of one sheet stay distinct, including when the
// same sheet name comes from two admitted files (two holding files, or Restricted Stock on both sides).
const REJECT_VIEW_LABEL: Record<string, string> = {
  gl: "G&L étendu",
  benefit: "Historique des avantages",
  holding: "Instantané de détention",
  holdingBenefitType: "Contrôle croisé par type d'avantage",
  lot: "Lot",
};

export function rejectedLabel(entry: { view: string; sheet: string; rowNumber: number; fileName?: string }): string {
  const source = entry.sheet || REJECT_VIEW_LABEL[entry.view] || entry.view;
  const line = entry.rowNumber > 0 ? `, ligne ${entry.rowNumber}` : "";
  const file = entry.fileName === undefined ? "" : `${entry.fileName} — `;
  if (entry.view === "lot") return `Lot ${source}${line}`;
  if (entry.view === "holding") return `${file}Instantané de détention (${source})${line}`;
  return `${file}${source}${line}`;
}

// Mark-carrying statuses: the value is derived, so its source is shown on focus.
export const DERIVED_STATUSES: FieldStatus[] = ["derived", "derived-residual", "unreconciled"];

export const XLSX_ERROR_LABEL: Record<string, string> = {
  "not-a-zip": "Ce fichier n'est pas un classeur Excel valide.",
  "unsupported-zip": "Format d'archive non pris en charge.",
  "missing-part": "Une partie du classeur est absente.",
  "bad-checksum": "Le fichier est altéré (somme de contrôle).",
  "too-large": "Le fichier est trop volumineux.",
  "unsupported-browser": "Ce navigateur ne peut pas lire ce fichier.",
  "malformed-xml": "Le contenu du classeur est illisible.",
};

export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export type Roles = Record<number, ViewSlot | null>;

export type Field = "gl" | "benefit" | "snapshot";

export const FIELD_LABEL: Record<Field, string> = {
  gl: "G&L étendu",
  benefit: "Historique des avantages",
  snapshot: "Instantané de détention",
};

export const FIELD_HINT: Record<Field, string> = {
  gl: "Export G&L_Expanded (une feuille G&L étendue).",
  benefit: "Export BenefitHistory (feuilles ESPP et Restricted Stock).",
  snapshot: "Détention : jusqu'à 2 instantanés (feuilles Blocked et Unvested), et au plus 1 contrôle croisé par type d'avantage.",
};

// Why a file is not admitted to a field. Each rejection is visible and the file never enters the mapper input.
export type FieldReject =
  | { kind: "unreadable"; error: { kind: string; path: string } }
  | { kind: "unrecognised" }
  | { kind: "wrong-view"; detected: ViewSlot[] }
  | { kind: "set-aside"; reason: DroppedReason }
  | { kind: "snapshot-full"; cap: "pair" | "benefitType" }
  | { kind: "replaced" };

export type FieldVerdict = { accepted: true } | { accepted: false; reason: FieldReject };

// One file in one field. `reject` is null when the file is admitted to the field.
export interface FieldEntry {
  field: Field;
  file: IngestedFile;
  reject: FieldReject | null;
}

const FIELD_VIEWS: Record<Field, ViewSlot[]> = {
  gl: ["gl"],
  benefit: ["benefit"],
  snapshot: ["holdingStatus", "byStatus", "holdingBenefitType"],
};

// The field gate (design-etrade-import §7.4 step 1): a file is admitted only when its recognised views include one of
// the field's views. Set-aside and unknown files are never routed to another field. Pure: no DOM.
export function fieldAccepts(field: Field, file: IngestedFile): FieldVerdict {
  if (file.error !== undefined) return { accepted: false, reason: { kind: "unreadable", error: file.error } };
  if (file.workbook === undefined) return { accepted: false, reason: { kind: "unrecognised" } };
  const recognition = recogniseFile(file.name, file.workbook);
  if (recognition.dropped !== null) return { accepted: false, reason: { kind: "set-aside", reason: recognition.dropped } };
  if (recognition.candidates.length === 0) return { accepted: false, reason: { kind: "unrecognised" } };
  if (recognition.candidates.some((slot) => FIELD_VIEWS[field].includes(slot))) return { accepted: true };
  return { accepted: false, reason: { kind: "wrong-view", detected: recognition.candidates } };
}

// Snapshot family caps: at most 2 holding files (Blocked + Unvested) and 1 benefit-type cross-check.
const SNAPSHOT_CAPS = { pair: 2, benefitType: 1 } as const;

// "pair" = the holding file (holdingStatus + byStatus); "benefitType" = the holding-by-benefit-type cross-check.
export function snapshotKindOf(file: IngestedFile): "pair" | "benefitType" {
  const candidates = file.workbook === undefined ? [] : recogniseFile(file.name, file.workbook).candidates;
  return candidates.includes("holdingBenefitType") ? "benefitType" : "pair";
}

// Admits one file to a field. G&L and benefit hold one file: an admitted file replaces the previous one (latest wins),
// and the replaced file stays listed as « Remplacé ».
// The snapshot field admits up to its caps; a rejected file stays listed with its reason.
function admitOne(entries: FieldEntry[], field: Field, file: IngestedFile): FieldEntry[] {
  const verdict = fieldAccepts(field, file);
  if (!verdict.accepted) return [...entries, { field, file, reject: verdict.reason }];
  if (field === "snapshot") {
    const kind = snapshotKindOf(file);
    const admitted = entries.filter((entry) => entry.field === "snapshot" && entry.reject === null && snapshotKindOf(entry.file) === kind);
    const reject: FieldReject | null = admitted.length >= SNAPSHOT_CAPS[kind] ? { kind: "snapshot-full", cap: kind } : null;
    return [...entries, { field, file, reject }];
  }
  const kept = entries.map((entry): FieldEntry => (entry.field === field && entry.reject === null ? { ...entry, reject: { kind: "replaced" } } : entry));
  return [...kept, { field, file, reject: null }];
}

export function admitFiles(entries: FieldEntry[], field: Field, files: IngestedFile[]): FieldEntry[] {
  return files.reduce<FieldEntry[]>((current, file) => admitOne(current, field, file), entries);
}

const REJECT_LABEL: Record<Exclude<FieldReject["kind"], "unreadable" | "set-aside" | "snapshot-full">, string> = {
  unrecognised: "Format non reconnu : ce fichier n'est pas un export E*TRADE attendu.",
  "wrong-view": "ce fichier n'entre pas dans ce champ.",
  replaced: "Remplacé par un fichier plus récent.",
};

const SNAPSHOT_FULL_LABEL: Record<"pair" | "benefitType", string> = {
  pair: "Limite atteinte : 2 instantanés de détention au plus.",
  benefitType: "Limite atteinte : 1 contrôle croisé par type d'avantage au plus.",
};

const SET_ASIDE_LABEL: Record<DroppedReason, string> = {
  "subset-of-expanded": "sous-ensemble d'une vue étendue",
  "cross-check-only": "G&L réduit, contrôle croisé uniquement",
};

// The status line of one file in its field, as words. An admitted file shows the view it takes (`roles`).
export function entryStatus(entry: FieldEntry, roles: Roles): string {
  const reject = entry.reject;
  if (reject === null) {
    const slot = roles[entry.file.id];
    return slot ? `Reconnu : ${VIEW_LABEL[slot]}` : "Reconnu";
  }
  if (reject.kind === "unreadable") return `Lecture impossible : ${XLSX_ERROR_LABEL[reject.error.kind] ?? "erreur de lecture"} (${reject.error.path})`;
  if (reject.kind === "set-aside") return `Écarté, jamais lu : ${SET_ASIDE_LABEL[reject.reason]}.`;
  if (reject.kind === "wrong-view") return `Ressemble à « ${reject.detected.map((slot) => VIEW_LABEL[slot]).join(" ou ")} » : ${REJECT_LABEL["wrong-view"]}`;
  if (reject.kind === "snapshot-full") return SNAPSHOT_FULL_LABEL[reject.cap];
  return REJECT_LABEL[reject.kind];
}

// Roles of the admitted files, derived from their fields. The snapshot pair goes to principal then alternatif by name
// (order-independent: the same files give the same roles whichever order they arrive in).
export function rolesOf(entries: FieldEntry[]): Roles {
  const admitted = entries.filter((entry) => entry.reject === null);
  const roles: Roles = {};
  for (const entry of admitted) {
    if (entry.field === "gl") roles[entry.file.id] = "gl";
    if (entry.field === "benefit") roles[entry.file.id] = "benefit";
    if (entry.field === "snapshot" && snapshotKindOf(entry.file) === "benefitType") roles[entry.file.id] = "holdingBenefitType";
  }
  const pairs = admitted
    .filter((entry) => entry.field === "snapshot" && snapshotKindOf(entry.file) === "pair")
    .map((entry) => entry.file)
    .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : left.id - right.id));
  pairs.forEach((file, index) => {
    roles[file.id] = index === 0 ? "holdingStatus" : "byStatus";
  });
  return roles;
}

// The admitted files only: a rejected file never reaches the mapper input.
export function admittedFiles(entries: FieldEntry[]): IngestedFile[] {
  return entries.filter((entry) => entry.reject === null).map((entry) => entry.file);
}

export function recognitionsOf(files: IngestedFile[]): Map<number, FileRecognition> {
  const out = new Map<number, FileRecognition>();
  for (const file of files) if (file.workbook !== undefined) out.set(file.id, recogniseFile(file.name, file.workbook));
  return out;
}

function pick(files: IngestedFile[], roles: Roles, slot: ViewSlot): XlsxWorkbook | undefined {
  return files.find((file) => roles[file.id] === slot && file.workbook !== undefined)?.workbook;
}

// The admitted file of a slot: the same predicate as pick() — the first file holding the role that HAS a
// workbook. Files without a workbook are never stamped.
function pickName(files: IngestedFile[], roles: Roles, slot: ViewSlot): string | undefined {
  return files.find((file) => roles[file.id] === slot && file.workbook !== undefined)?.name;
}

// The mapper input for the current roles. Files with no role are not read. A set-aside file (recognition `dropped`)
// is echoed with its reason: a collapsed variant (subset-of-expanded) or the collapsed G&L (cross-check-only, B6).
export function inputFrom(
  files: IngestedFile[],
  roles: Roles,
  columnOverrides: Record<string, string>,
  snapshot: string,
  horizonDate: string,
): EtradeInput {
  const dropped = files.flatMap((file) => {
    if (file.workbook === undefined) return [];
    const { dropped: reason } = recogniseFile(file.name, file.workbook);
    const unread = roles[file.id] === null || roles[file.id] === undefined || roles[file.id] === "glCollapsed";
    return reason !== null && unread ? [{ file: file.name, reason }] : [];
  });
  return {
    gl: pick(files, roles, "gl"),
    benefit: pick(files, roles, "benefit"),
    holdingStatus: pick(files, roles, "holdingStatus"),
    byStatus: pick(files, roles, "byStatus"),
    holdingBenefitType: pick(files, roles, "holdingBenefitType"),
    glFileName: pickName(files, roles, "gl"),
    benefitFileName: pickName(files, roles, "benefit"),
    holdingStatusFileName: pickName(files, roles, "holdingStatus"),
    byStatusFileName: pickName(files, roles, "byStatus"),
    holdingBenefitTypeFileName: pickName(files, roles, "holdingBenefitType"),
    dropped,
    snapshot,
    horizonDate,
    columnOverrides,
  };
}

// DEV-1 (design §3 D): the user's explicit pick wins; otherwise the mapper reads the proposed column. The
// proposals are derived from the files, never persisted. `proposals` lets the view pass its memoised header pass
// (keyed on files + horizon) so an override change does not re-run it.
export function withProposals(
  files: IngestedFile[],
  roles: Roles,
  userOverrides: Record<string, string>,
  snapshot: string,
  horizonDate: string,
  proposals?: Record<string, string>,
): { input: EtradeInput; proposals: Record<string, string> } {
  const base = inputFrom(files, roles, {}, snapshot, horizonDate);
  const found = proposals ?? proposedDuplicateColumns(base);
  return {
    input: inputFrom(files, roles, { ...found, ...userOverrides }, snapshot, horizonDate),
    proposals: found,
  };
}

// Override key of the mapper (etrade.md): headerSignature + "::" + normalised header name; value = column letter.
export function overrideKey(signature: string, header: string): string {
  return `${signature}::${header.trim().toLowerCase()}`;
}
