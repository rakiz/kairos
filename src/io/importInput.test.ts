import { describe, expect, it } from "vitest";
import { admitFiles, entryStatus, fieldAccepts, inputFrom, overrideKey, rolesOf, todayIso, withProposals, type FieldEntry, type IngestedFile } from "./importInput";
import { headerSignature, holdingIdentities, mapEtradeWorkbooks } from "./etrade";
import { readXlsx } from "./xlsx";
import { benefitEsppSheet, benefitRestrictedSheet, benefitTypeSheet, buildXlsx, glExpandedSheet, holdingBlockedSheet, holdingUnvestedSheet, layoutSheet, type LayoutRow } from "./__fixtures__/xlsxWriter";

// Every value below is fabricated.
async function fileOf(id: number, name: string, sheets: Parameters<typeof buildXlsx>[0]["sheets"]): Promise<IngestedFile> {
  return { id, name, workbook: await readXlsx(await buildXlsx({ sheets })) };
}

describe("fieldAccepts (the per-field gate)", () => {
  it("admits a G&L file to the G&L field and a benefit file to the benefit field", async () => {
    expect(fieldAccepts("gl", await fileOf(1, "gl.xlsx", [glExpandedSheet([])]))).toEqual({ accepted: true });
    expect(fieldAccepts("benefit", await fileOf(2, "bh.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet([])]))).toEqual({ accepted: true });
  });

  it("rejects a benefit file in the G&L field, naming the view it looks like", async () => {
    const verdict = fieldAccepts("gl", await fileOf(1, "bh.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet([])]));
    expect(verdict).toEqual({ accepted: false, reason: { kind: "wrong-view", detected: ["benefit"] } });
  });

  it("rejects a collapsed variant with its dropped reason, in every field", async () => {
    const collapsed = await fileOf(1, "bh-collapsed.xlsx", [benefitTypeSheet([])]);
    expect(fieldAccepts("benefit", collapsed)).toEqual({ accepted: false, reason: { kind: "set-aside", reason: "subset-of-expanded" } });
    const crossCheck = await fileOf(2, "G&L_Collapsed.xlsx", [layoutSheet("G&L_Collapsed", ["Record Type", "Plan Type", "Quantity", "Date Sold", "Capital Gains Status"], [])]);
    expect(fieldAccepts("gl", crossCheck)).toEqual({ accepted: false, reason: { kind: "set-aside", reason: "cross-check-only" } });
  });

  it("rejects an unknown file and an unreadable file", async () => {
    const unknown = await fileOf(1, "mystery.xlsx", [layoutSheet("Notes", ["Note"], [{ Note: "free" }])]);
    expect(fieldAccepts("gl", unknown)).toEqual({ accepted: false, reason: { kind: "unrecognised" } });
    const unreadable: IngestedFile = { id: 2, name: "broken.xlsx", error: { kind: "not-a-zip", path: "broken.xlsx" } };
    expect(fieldAccepts("snapshot", unreadable)).toEqual({ accepted: false, reason: { kind: "unreadable", error: { kind: "not-a-zip", path: "broken.xlsx" } } });
  });

  it("admits a holding file and a benefit-type cross-check to the snapshot field, and rejects a G&L file there", async () => {
    expect(fieldAccepts("snapshot", await fileOf(1, "holding.xlsx", [holdingBlockedSheet([]), holdingUnvestedSheet([])]))).toEqual({ accepted: true });
    expect(fieldAccepts("snapshot", await fileOf(2, "rs-type.xlsx", [benefitRestrictedSheet([])]))).toEqual({ accepted: true });
    expect(fieldAccepts("snapshot", await fileOf(3, "gl.xlsx", [glExpandedSheet([])]))).toEqual({ accepted: false, reason: { kind: "wrong-view", detected: ["gl"] } });
  });
});

describe("admitFiles and rolesOf", () => {
  it("replaces the G&L file on a new admitted drop (latest wins) and keeps the rejection visible", async () => {
    const first = await fileOf(1, "gl-1.xlsx", [glExpandedSheet([])]);
    const second = await fileOf(2, "gl-2.xlsx", [glExpandedSheet([])]);
    const wrong = await fileOf(3, "bh.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet([])]);
    const entries = admitFiles([], "gl", [first]);
    const after = admitFiles(entries, "gl", [second, wrong]);
    expect(after.filter((entry) => entry.reject === null).map((entry) => entry.file.name)).toEqual(["gl-2.xlsx"]);
    expect(after.filter((entry) => entry.reject !== null).map((entry) => entry.file.name)).toEqual(["gl-1.xlsx", "bh.xlsx"]);
  });

  it("caps the snapshot field at 2 holding files and 1 benefit-type cross-check", async () => {
    const pair = (id: number, name: string) => fileOf(id, name, [holdingBlockedSheet([]), holdingUnvestedSheet([])]);
    const entries = admitFiles([], "snapshot", [await pair(1, "a.xlsx"), await pair(2, "b.xlsx"), await pair(3, "c.xlsx")]);
    expect(entries.map((entry) => entry.reject?.kind ?? "ok")).toEqual(["ok", "ok", "snapshot-full"]);
    const types = admitFiles([], "snapshot", [await fileOf(4, "t1.xlsx", [benefitRestrictedSheet([])]), await fileOf(5, "t2.xlsx", [benefitRestrictedSheet([])])]);
    expect(types.map((entry) => entry.reject?.kind ?? "ok")).toEqual(["ok", "snapshot-full"]);
  });

  it("assigns the snapshot pair principal then alternatif by name, whatever the arrival order", async () => {
    const pair = (id: number, name: string) => fileOf(id, name, [holdingBlockedSheet([]), holdingUnvestedSheet([])]);
    const entries = admitFiles([], "snapshot", [await pair(1, "z-alt.xlsx"), await pair(2, "a-main.xlsx")]);
    const roles = rolesOf(entries);
    expect(roles).toEqual({ 1: "byStatus", 2: "holdingStatus" });
  });

  it("gives an admitted file its status as words and an unadmitted file its reason", async () => {
    const entries: FieldEntry[] = admitFiles([], "gl", [await fileOf(1, "bh.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet([])]), await fileOf(2, "gl.xlsx", [glExpandedSheet([])])]);
    const roles = rolesOf(entries);
    expect(entryStatus(entries[0], roles)).toBe("Ressemble à « Historique des avantages » : ce fichier n'entre pas dans ce champ.");
    expect(entryStatus(entries[1], roles)).toBe("Reconnu : G&L étendu (principal)");
  });
});

describe("entryStatus of an unreadable file", () => {
  it("renders the reader error label and the path, and never a verdict", () => {
    const entry: FieldEntry = { field: "snapshot", file: { id: 1, name: "broken.xlsx", error: { kind: "not-a-zip", path: "broken.xlsx" } }, reject: { kind: "unreadable", error: { kind: "not-a-zip", path: "broken.xlsx" } } };
    expect(entryStatus(entry, {})).toBe("Lecture impossible : Ce fichier n'est pas un classeur Excel valide. (broken.xlsx)");
  });
});

describe("entryStatus of a replaced file", () => {
  it("keeps the replaced G&L file listed as « Remplacé » (a drop is never silent)", async () => {
    const entries = admitFiles(admitFiles([], "gl", [await fileOf(1, "gl-1.xlsx", [glExpandedSheet([])])]), "gl", [await fileOf(2, "gl-2.xlsx", [glExpandedSheet([])])]);
    const roles = rolesOf(entries);
    expect(entryStatus(entries[0], roles)).toBe("Remplacé par un fichier plus récent.");
    expect(entryStatus(entries[1], roles)).toBe("Reconnu : G&L étendu (principal)");
  });
});

describe("inputFrom", () => {
  it("passes the workbook of each role and echoes a set-aside file with its reason", async () => {
    const files = [
      await fileOf(1, "gl.xlsx", [glExpandedSheet([])]),
      await fileOf(2, "G&L_Collapsed.xlsx", [layoutSheet("G&L_Collapsed", ["Record Type", "Plan Type", "Quantity", "Date Sold", "Capital Gains Status"], [])]),
      await fileOf(3, "BenefitHistory - collapsed.xlsx", [benefitTypeSheet([])]),
    ];
    const input = inputFrom(files, { 1: "gl", 2: "glCollapsed", 3: null }, { k: "C" }, "snap", "2026-12-31");
    expect(input.gl).toBe(files[0].workbook);
    expect(input.benefit).toBeUndefined();
    expect(input.dropped).toEqual([
      { file: "G&L_Collapsed.xlsx", reason: "cross-check-only" },
      { file: "BenefitHistory - collapsed.xlsx", reason: "subset-of-expanded" },
    ]);
    expect(input).toMatchObject({ snapshot: "snap", horizonDate: "2026-12-31", columnOverrides: { k: "C" } });
  });

  it("stamps the name of the workbook-bearing role-holder and never the workbook-less one before it", async () => {
    const files = [
      { id: 1, name: "ghost.xlsx" }, // holds the role but carries no workbook: never picked, never stamped
      await fileOf(2, "gl.xlsx", [glExpandedSheet([])]),
    ];
    const input = inputFrom(files, { 1: "gl", 2: "gl" }, {}, "snap", "2026-12-31");
    expect(input.gl).toBe(files[1].workbook);
    expect(input.glFileName).toBe("gl.xlsx");
    expect(input).toMatchObject({ snapshot: "snap", horizonDate: "2026-12-31" });
  });
});

describe("overrideKey and todayIso", () => {
  it("keys an override by signature and lower-cased header, as the mapper reads it", () => {
    expect(overrideKey("Blocked|Record Type|Vest Date", " Vest Date ")).toBe("Blocked|Record Type|Vest Date::vest date");
  });

  it("gives the local calendar date as an ISO string", () => {
    expect(todayIso(new Date(2026, 10, 9, 12))).toBe("2026-11-09");
  });
});

describe("withProposals: end-to-end duplicate mapping (AC10, DEV-1)", () => {
  // "Unvested Qty." in columns A (80), B (70) and C; A is common to every ambiguous record, hence the proposal.
  const HEADERS = ["Unvested Qty.", "Unvested Qty.", "Unvested Qty.", "Record Type", "Grant Number", "Grant Date", "Vest Date", "Est. Market Value", "Market Value at Release"];
  const KEY = `${headerSignature("Unvested", HEADERS)}::unvested qty.`;
  const row = (a: number | null, b: number | null, c: number | null): LayoutRow => [a, b, c, "Grant", "G-1001", "15-MAR-2021", "--", 3200, "--"];
  const filesOf = async (rows: LayoutRow[]): Promise<IngestedFile[]> => [
    await fileOf(1, "gl.xlsx", [glExpandedSheet([])]),
    await fileOf(2, "bh.xlsx", [benefitEsppSheet([]), benefitRestrictedSheet([])]),
    await fileOf(3, "holding.xlsx", [layoutSheet("Unvested", HEADERS, rows)]),
  ];
  const ROLES = { 1: "gl" as const, 2: "benefit" as const, 3: "holdingStatus" as const };

  it("reads the proposed leftmost column with no conflict, and the user's pick when one exists", async () => {
    const files = await filesOf([row(80, 70, null)]);
    const mapped = withProposals(files, ROLES, {}, "G-1001|80", "2024-01-01");
    expect(mapped.proposals[KEY]).toBe("A");
    expect(holdingIdentities(mapped.input)).toEqual(["G-1001|80"]);
    const result = mapEtradeWorkbooks(mapped.input);
    expect(result.conflicts.filter((conflict) => conflict.subject === "Unvested!unvested qty.")).toEqual([]);
    expect(result.rejected.filter((rejection) => rejection.view === "holding" && rejection.sheet === "Unvested")).toEqual([]);

    const picked = withProposals(files, ROLES, { [KEY]: "B" }, "G-1001|70", "2024-01-01");
    expect(holdingIdentities(picked.input)).toEqual(["G-1001|70"]);
  });

  it("keeps the existing conflict and the null field when the columns share no common column", async () => {
    const files = await filesOf([row(80, 70, null), row(90, null, 60), row(null, 100, 50)]);
    const mapped = withProposals(files, ROLES, {}, "G-1001|80", "2024-01-01");
    expect(mapped.proposals).toEqual({});
    expect(holdingIdentities(mapped.input)).toEqual([""]);
    const result = mapEtradeWorkbooks(mapped.input);
    expect(result.conflicts).toContainEqual({ subject: "Unvested!unvested qty.", detail: 'record "grant": two columns populated and no column override (M3)' });
    expect(result.rejected).toContainEqual(expect.objectContaining({ view: "holding", sheet: "Unvested", reason: expect.stringContaining("unvested quantity") }));
  });

  it("reuses the memoised header pass and lets an override change win without re-deriving it", async () => {
    const files = await filesOf([row(80, 70, null)]);
    const { proposals } = withProposals(files, ROLES, {}, "G-1001|80", "2024-01-01");
    const memo = { [KEY]: "B" }; // supplied by the view's useMemo on files + horizon
    const reused = withProposals(files, ROLES, {}, "G-1001|70", "2024-01-01", memo);
    expect(reused.proposals).toBe(memo);
    expect(holdingIdentities(reused.input)).toEqual(["G-1001|70"]);
    const won = withProposals(files, ROLES, { [KEY]: "A" }, "G-1001|80", "2024-01-01", memo);
    expect(holdingIdentities(won.input)).toEqual(["G-1001|80"]);
    expect(proposals[KEY]).toBe("A");
  });
});
