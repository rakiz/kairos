// French copy and the file-to-input pipeline of the E*TRADE import view (design-etrade-import §7.4 steps 1 to 6).
// Pure: no DOM, no file access.

import { recogniseFile, type FileRecognition, type ViewSlot } from "./recognise";
import type { EtradeInput, FieldStatus } from "./etrade";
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
  "manual-price": "prix manuel requis (après horizon)",
};

// Rejected rows (etrade.md): a lot rejection has view "lot"; a snapshot rejection has view "holding" and no row.
export function rejectedLabel(entry: { view: string; sheet: string; rowNumber: number }): string {
  if (entry.view === "lot") return `Lot ${entry.sheet}`;
  if (entry.view === "holding") return "Instantané de détention";
  return entry.rowNumber > 0 ? `${entry.sheet}, ligne ${entry.rowNumber}` : entry.sheet;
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

// Default roles (order-independent): the files are visited by name, so the same files give the same roles whichever
// order they arrive in. A file with one candidate takes it (a slot taken once); the two holding candidates go to the
// first and second holding file by name; a set-aside file (dropped) or an unknown file stays unassigned.
export function defaultRoles(files: IngestedFile[]): Roles {
  const roles: Roles = {};
  const taken = new Set<ViewSlot>();
  let holdingCount = 0;
  const ordered = files.filter((file) => file.workbook !== undefined).sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : left.id - right.id));
  for (const file of ordered) {
    const { candidates } = recogniseFile(file.name, file.workbook as XlsxWorkbook);
    const isHolding = candidates.length === 2 && candidates.includes("holdingStatus") && candidates.includes("byStatus");
    if (isHolding) {
      roles[file.id] = holdingCount === 0 ? "holdingStatus" : holdingCount === 1 ? "byStatus" : null;
      holdingCount += 1;
      continue;
    }
    const only = candidates.length === 1 ? candidates[0] : null;
    roles[file.id] = only !== null && !taken.has(only) ? only : null;
    if (only !== null) taken.add(only);
  }
  return roles;
}

export function recognitionsOf(files: IngestedFile[]): Map<number, FileRecognition> {
  const out = new Map<number, FileRecognition>();
  for (const file of files) if (file.workbook !== undefined) out.set(file.id, recogniseFile(file.name, file.workbook));
  return out;
}

function pick(files: IngestedFile[], roles: Roles, slot: ViewSlot): XlsxWorkbook | undefined {
  return files.find((file) => roles[file.id] === slot && file.workbook !== undefined)?.workbook;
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
    dropped,
    snapshot,
    horizonDate,
    columnOverrides,
  };
}

// Override key of the mapper (etrade.md): headerSignature + "::" + normalised header name; value = column letter.
export function overrideKey(signature: string, header: string): string {
  return `${signature}::${header.trim().toLowerCase()}`;
}
