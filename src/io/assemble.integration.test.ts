/// <reference types="node" />
// The real dossier (design-import-completion-ux §8, A2): the blocking entries the defaults leave behind. Counts and
// composition only: no value and no identifier of the files is read, printed or asserted. Skipped when
// samples/etrade/ is absent, which is always the case in CI (samples/ is git-ignored).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { RULES } from "../data/defaults";
import { assembleEtradeImport } from "./assemble";
import { holdingIdentities, mapEtradeWorkbooks, type EtradeImportResult } from "./etrade";
import { admittedFiles, admitFiles, inputFrom, rolesOf, todayIso, type Field, type FieldEntry } from "./importInput";
import { recogniseFile } from "./recognise";
import { readXlsx, type XlsxWorkbook } from "./xlsx";

// Vitest runs from the project root (npm run test), so the samples path is resolved from the cwd.
const SAMPLES_DIR = resolve(process.cwd(), "samples/etrade");
const SAMPLES_PRESENT = existsSync(SAMPLES_DIR);

// The one vocabulary of the blocking ids (§3.2): the PendingField strings mapped to the ids of the design.
const VOCABULARY: Record<string, string> = {
  acknowledgement: "yearAcknowledgement",
  qualifiedGain: "yearQualifiedGain",
  performanceBudgetConsumed: "budgetAddend",
  purchasePricePerShare: "purchasePricePerShare",
  marketValueAtPurchasePerShare: "marketValueAtPurchasePerShare",
  currentPricePerShare: "currentPricePerShare",
};

async function readAll(): Promise<{ name: string; workbook: XlsxWorkbook }[]> {
  const names = readdirSync(SAMPLES_DIR).filter((name) => name.toLowerCase().endsWith(".xlsx")).sort();
  const out: { name: string; workbook: XlsxWorkbook }[] = [];
  for (const name of names) {
    out.push({ name, workbook: await readXlsx(new Uint8Array(readFileSync(`${SAMPLES_DIR}/${name}`))) });
  }
  return out;
}

// The field a file belongs to, from its recognition: the view routes every file to the field that can read it.
function fieldOf(name: string, workbook: XlsxWorkbook): Field {
  const { candidates } = recogniseFile(name, workbook);
  if (candidates.includes("gl")) return "gl";
  if (candidates.includes("benefit")) return "benefit";
  return "snapshot";
}

// The real dossier as the view builds it: the files in their field, the default horizon (today) and the default
// snapshot (the first identity).
async function realDossier(): Promise<EtradeImportResult> {
  const files = await readAll();
  const ingested = files.map((file, index) => ({ id: index + 1, name: file.name, workbook: file.workbook }));
  let entries: FieldEntry[] = [];
  for (const file of ingested) {
    entries = admitFiles(entries, fieldOf(file.name, file.workbook), [file]);
  }
  const roles = rolesOf(entries);
  const admitted = admittedFiles(entries);
  const horizonDate = todayIso();
  const identities = holdingIdentities(inputFrom(admitted, roles, {}, "", horizonDate));
  return mapEtradeWorkbooks(inputFrom(admitted, roles, {}, identities[0] ?? "", horizonDate));
}

describe.skipIf(!SAMPLES_PRESENT)("the real dossier: the blocking entries the defaults leave (A2)", () => {
  it("leaves exactly the three entries of §4.2, by field and subject", async () => {
    const assembled = assembleEtradeImport(await realDossier(), {}, RULES);
    const blocking = assembled.pending.filter((gap) => gap.blocking);
    expect(blocking).toHaveLength(3);
    expect(blocking.map((gap) => VOCABULARY[gap.field] ?? gap.field).sort()).toEqual([
      "budgetAddend",
      "yearAcknowledgement",
      "yearQualifiedGain",
    ]);
    const years = blocking.filter((gap) => gap.field === "acknowledgement" || gap.field === "qualifiedGain");
    expect(years.map((gap) => gap.subject).sort()).toEqual(["year 2023", "year 2023"]);
    // The budget addend belongs to a lot of the dossier: its id is never read, only matched.
    const budget = blocking.find((gap) => gap.field === "performanceBudgetConsumed");
    expect(assembled.lots.map((entry) => entry.lot.id)).toContain(budget?.subject);
  });

  it("turns every other gap into a default, with its entry", async () => {
    const assembled = assembleEtradeImport(await realDossier(), {}, RULES);
    expect(assembled.pending.filter((gap) => gap.blocking)).toHaveLength(3);
    expect(assembled.hypotheses.length).toBeGreaterThan(0);
    const distinct = new Set(assembled.hypotheses.map((entry) => `${entry.field}|${entry.subject}`));
    expect(distinct.size).toBe(assembled.hypotheses.length);
  });
});
