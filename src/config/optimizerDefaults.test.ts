import { describe, expect, it } from "vitest";
import json from "./tax-rules-2026.json";
import { TaxRulesError } from "./fields";
import { BUILTIN_OPTIMIZER_DEFAULTS, parseTaxRules } from "./parseTaxRules";
import { optimizerDefaultsOf } from "./resolveRules";
import { RULESETS } from "./rulesets";

// A fresh copy of the bundled JSON, so each test edits its own document.
function clone(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(json)) as Record<string, unknown>;
}

function withOptimizer(block: unknown): Record<string, unknown> {
  return { ...clone(), optimizerDefaults: block };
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

describe("optimizerDefaults block (optimizer design §8.1, DV-1)", () => {
  it("parses the bundled block to the built-in copy", () => {
    expect(RULESETS[0].optimizerDefaults).toEqual(BUILTIN_OPTIMIZER_DEFAULTS);
  });

  it("falls back to the built-in copy when the key is absent", () => {
    const withoutKey = clone();
    delete withoutKey.optimizerDefaults;
    const absent = parseTaxRules(withoutKey);
    expect(absent.optimizerDefaults).toBeUndefined();
    expect(optimizerDefaultsOf(absent)).toEqual(BUILTIN_OPTIMIZER_DEFAULTS);
  });

  it("lets a present key win key by key, keeping the built-in value of the others", () => {
    const rules = parseTaxRules(
      withOptimizer({ maxPasses: 2, terminalValuationDefault: "grossResidual" }),
    );
    expect(rules.optimizerDefaults?.maxPasses).toBe(2);
    expect(rules.optimizerDefaults?.terminalValuationDefault).toBe("grossResidual");
    expect(rules.optimizerDefaults?.maxEvaluationsPerSeed).toBe(1536);
    expect(rules.optimizerDefaults?.paceSteps).toEqual([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5]);
  });

  it("treats an empty block as the built-in copy", () => {
    expect(parseTaxRules(withOptimizer({})).optimizerDefaults).toEqual(BUILTIN_OPTIMIZER_DEFAULTS);
  });

  it("rejects an unknown key inside the block", () => {
    expectTaxRulesError(() => parseTaxRules(withOptimizer({ extra: 1 })), "optimizerDefaults.extra");
  });

  it("rejects a block that is not an object", () => {
    expectTaxRulesError(() => parseTaxRules(withOptimizer(3)), "optimizerDefaults");
  });

  it("rejects an empty or non-array paceSteps", () => {
    expectTaxRulesError(() => parseTaxRules(withOptimizer({ paceSteps: [] })), "optimizerDefaults.paceSteps");
    expectTaxRulesError(() => parseTaxRules(withOptimizer({ paceSteps: 1 })), "optimizerDefaults.paceSteps");
  });

  it("rejects a paceSteps entry that is negative or non-finite", () => {
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ paceSteps: [0, 1, Number.NaN] })),
      "optimizerDefaults.paceSteps[2]",
    );
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ paceSteps: [-0.5, 1] })),
      "optimizerDefaults.paceSteps[0]",
    );
  });

  it("rejects a paceSteps list that is not strictly increasing", () => {
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ paceSteps: [0, 1, 0.75, 1.5] })),
      "optimizerDefaults.paceSteps[2]",
    );
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ paceSteps: [0, 1, 1] })),
      "optimizerDefaults.paceSteps[2]",
    );
  });

  it("rejects a paceSteps list that does not contain 1", () => {
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ paceSteps: [0, 0.5, 1.5] })),
      "optimizerDefaults.paceSteps",
    );
  });

  it("rejects out-of-range or non-integer maxPasses / maxEvaluationsPerSeed", () => {
    expectTaxRulesError(() => parseTaxRules(withOptimizer({ maxPasses: 0 })), "optimizerDefaults.maxPasses");
    expectTaxRulesError(() => parseTaxRules(withOptimizer({ maxPasses: 1.5 })), "optimizerDefaults.maxPasses");
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ maxEvaluationsPerSeed: 0 })),
      "optimizerDefaults.maxEvaluationsPerSeed",
    );
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ maxEvaluationsPerSeed: 2.5 })),
      "optimizerDefaults.maxEvaluationsPerSeed",
    );
  });

  it("rejects a non-boolean avoidCehrDefault", () => {
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ avoidCehrDefault: "yes" })),
      "optimizerDefaults.avoidCehrDefault",
    );
  });

  it("accepts null for tmiCeilingDefault and rejects values outside (0, 1)", () => {
    expect(parseTaxRules(withOptimizer({ tmiCeilingDefault: null })).optimizerDefaults?.tmiCeilingDefault).toBeNull();
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ tmiCeilingDefault: 0 })),
      "optimizerDefaults.tmiCeilingDefault",
    );
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ tmiCeilingDefault: 1 })),
      "optimizerDefaults.tmiCeilingDefault",
    );
    expect(
      parseTaxRules(withOptimizer({ tmiCeilingDefault: 0.3 })).optimizerDefaults?.tmiCeilingDefault,
    ).toBe(0.3);
  });

  it("accepts null for maxYearShareDefault, 1 as the bound, and rejects values outside (0, 1]", () => {
    expect(parseTaxRules(withOptimizer({ maxYearShareDefault: null })).optimizerDefaults?.maxYearShareDefault).toBeNull();
    expect(parseTaxRules(withOptimizer({ maxYearShareDefault: 1 })).optimizerDefaults?.maxYearShareDefault).toBe(1);
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ maxYearShareDefault: 0 })),
      "optimizerDefaults.maxYearShareDefault",
    );
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ maxYearShareDefault: 1.5 })),
      "optimizerDefaults.maxYearShareDefault",
    );
  });

  it("rejects an unknown terminalValuationDefault", () => {
    expectTaxRulesError(
      () => parseTaxRules(withOptimizer({ terminalValuationDefault: "gross" })),
      "optimizerDefaults.terminalValuationDefault",
    );
  });
});
