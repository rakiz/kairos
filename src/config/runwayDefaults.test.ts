import { describe, expect, it } from "vitest";
import json from "./tax-rules-2026.json";
import { TaxRulesError } from "./fields";
import { BUILTIN_RUNWAY_DEFAULTS, parseTaxRules } from "./parseTaxRules";
import { runwayDefaultsOf } from "./resolveRules";
import { RULESETS } from "./rulesets";

// A fresh copy of the bundled JSON, so each test edits its own document.
function clone(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(json)) as Record<string, unknown>;
}

function withRunway(block: unknown): Record<string, unknown> {
  return { ...clone(), runwayDefaults: block };
}

function thrownBy(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  throw new Error("expected the action to throw");
}

function expectTaxRulesError(action: () => unknown, path: string): void {
  const error = thrownBy(action);
  expect(error).toBeInstanceOf(TaxRulesError);
  expect((error as TaxRulesError).path).toBe(path);
}

describe("runwayDefaults block (runway design §8.3)", () => {
  it("parses the bundled block to the built-in copy", () => {
    expect(RULESETS[0].runwayDefaults).toEqual(BUILTIN_RUNWAY_DEFAULTS);
  });

  it("falls back to the built-in copy when the key is absent", () => {
    const withoutKey = clone();
    delete withoutKey.runwayDefaults;
    const absent = parseTaxRules(withoutKey);
    expect(absent.runwayDefaults).toBeUndefined();
    expect(runwayDefaultsOf(absent)).toEqual(BUILTIN_RUNWAY_DEFAULTS);
  });

  it("lets a present key win key by key, keeping the built-in value of the others", () => {
    const rules = parseTaxRules(withRunway({ horizonYears: 7, refreshCadence: { cliffFraction: 0.4 } }));
    expect(rules.runwayDefaults?.horizonYears).toBe(7);
    expect(rules.runwayDefaults?.waitYears).toBe(3);
    expect(rules.runwayDefaults?.refreshCadence).toEqual({
      ...BUILTIN_RUNWAY_DEFAULTS.refreshCadence,
      cliffFraction: 0.4,
    });
  });

  it("treats an empty block as the built-in copy", () => {
    expect(parseTaxRules(withRunway({})).runwayDefaults).toEqual(BUILTIN_RUNWAY_DEFAULTS);
  });

  it("rejects an unknown key inside the block and inside the cadence", () => {
    expectTaxRulesError(() => parseTaxRules(withRunway({ extra: 1 })), "runwayDefaults.extra");
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { extra: 1 } })),
      "runwayDefaults.refreshCadence.extra",
    );
  });

  it("rejects a block that is not an object", () => {
    expectTaxRulesError(() => parseTaxRules(withRunway(3)), "runwayDefaults");
  });

  it("rejects out-of-range or non-integer values", () => {
    expectTaxRulesError(() => parseTaxRules(withRunway({ horizonYears: 16 })), "runwayDefaults.horizonYears");
    expectTaxRulesError(() => parseTaxRules(withRunway({ waitYears: 1.5 })), "runwayDefaults.waitYears");
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { quarterlyMonths: 0 } })),
      "runwayDefaults.refreshCadence.quarterlyMonths",
    );
  });

  it("bounds the month offsets so absurd values fail as a TaxRulesError", () => {
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { cliffMonths: 241 } })),
      "runwayDefaults.refreshCadence.cliffMonths",
    );
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { quarterlyMonths: 1e9 } })),
      "runwayDefaults.refreshCadence.quarterlyMonths",
    );
  });

  it("rejects a grant month-day that is not a real date", () => {
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { grantMonthDay: "02-30" } })),
      "runwayDefaults.refreshCadence.grantMonthDay",
    );
  });

  it("rejects 02-29 as a grant month-day, since it is not a date in every year (D3)", () => {
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { grantMonthDay: "02-29" } })),
      "runwayDefaults.refreshCadence.grantMonthDay",
    );
  });

  it("accepts 02-28 as a grant month-day", () => {
    const parsed = parseTaxRules(withRunway({ refreshCadence: { grantMonthDay: "02-28" } }));
    expect(parsed.runwayDefaults?.refreshCadence.grantMonthDay).toBe("02-28");
  });

  it("keeps the built-in sellable days when the key is absent (D2)", () => {
    const parsed = parseTaxRules(withRunway({ refreshCadence: {} }));
    expect(parsed.runwayDefaults?.refreshCadence.sellableDays).toBe(365);
  });

  it("accepts sellableDays at the bounds 0 and 366 (D2)", () => {
    for (const sellableDays of [0, 366]) {
      const parsed = parseTaxRules(withRunway({ refreshCadence: { sellableDays } }));
      expect(parsed.runwayDefaults?.refreshCadence.sellableDays).toBe(sellableDays);
    }
  });

  it("rejects sellableDays above 366 or non-integer (D2)", () => {
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { sellableDays: 367 } })),
      "runwayDefaults.refreshCadence.sellableDays",
    );
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { sellableDays: 365.5 } })),
      "runwayDefaults.refreshCadence.sellableDays",
    );
  });

  it("rejects a cliff fraction of 1 or more, so the quarterly fraction stays positive", () => {
    expectTaxRulesError(
      () => parseTaxRules(withRunway({ refreshCadence: { cliffFraction: 1 } })),
      "runwayDefaults.refreshCadence.cliffFraction",
    );
  });
});
