import { describe, expect, it } from "vitest";
import json from "./tax-rules-2026.json";
import { TaxRulesError } from "./fields";
import { parseTaxRules } from "./parseTaxRules";
import { applyRuleOverrides, rulesForYear } from "./resolveRules";
import { RULESETS } from "./rulesets";
import type { RuleOverrides, TaxRules } from "../types/rules";

const BASE: TaxRules = RULESETS[0];

// Returns the thrown value so each test can assert its class and JSON path.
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

describe("parseTaxRules (design §5.1)", () => {
  it("accepts the bundled 2026 ruleset with its 46 pending hypotheses", () => {
    const rules = parseTaxRules(json);
    expect(rules.taxYear).toBe(2026);
    expect(rules.hypotheses).toHaveLength(46);
    expect(rules.hypotheses.every((hypothesis) => hypothesis.status === "pending")).toBe(true);
  });

  it("rejects a rate outside [0, 1] with its JSON path", () => {
    const raw = { ...json, socialLevies: { ...json.socialLevies, capitalGainsRate: 1.5 } };
    expectTaxRulesError(() => parseTaxRules(raw), "socialLevies.capitalGainsRate");
  });

  it("rejects an upTo that is not strictly increasing", () => {
    const scale = [...json.incomeTax.scalePerPart];
    scale[2] = { ...scale[2], upTo: 20000 };
    const raw = { ...json, incomeTax: { ...json.incomeTax, scalePerPart: scale } };
    expectTaxRulesError(() => parseTaxRules(raw), "incomeTax.scalePerPart[2].upTo");
  });

  it("rejects two open-ended (null) brackets", () => {
    const scale = [
      ...json.incomeTax.scalePerPart.slice(0, 4),
      { id: "t5", upTo: null, rate: 0.45 },
      { id: "t6", upTo: null, rate: 0.5 },
    ];
    const raw = { ...json, incomeTax: { ...json.incomeTax, scalePerPart: scale } };
    expectTaxRulesError(() => parseTaxRules(raw), "incomeTax.scalePerPart[4].upTo");
  });

  it("rejects CEHR thresholds that are not strictly increasing", () => {
    const raw = {
      ...json,
      cehr: { ...json.cehr, single: [{ id: "c1", from: 500000, rate: 0.03 }, { id: "c2", from: 250000, rate: 0.04 }] },
    };
    expectTaxRulesError(() => parseTaxRules(raw), "cehr.single[1].from");
  });

  it("rejects an unknown key, naming it in the path", () => {
    expectTaxRulesError(() => parseTaxRules({ ...json, extra: 1 }), "extra");
  });

  it("rejects an invalid enum value", () => {
    const raw = { ...json, capitalGains: { regimeDefault: "FOO" } };
    expectTaxRulesError(() => parseTaxRules(raw), "capitalGains.regimeDefault");
  });

  it("rejects a missing required key", () => {
    const { taxYear: _taxYear, ...rest } = json;
    expectTaxRulesError(() => parseTaxRules(rest), "taxYear");
  });

  it("rejects a duplicate hypothesis id", () => {
    const hypotheses = [json.hypotheses[0], json.hypotheses[0]];
    expectTaxRulesError(() => parseTaxRules({ ...json, hypotheses }), "hypotheses");
  });

  it("accepts the cessionRegime block (D19) and exposes its values", () => {
    expect(BASE.cessionRegime).toEqual({
      applicableFromYear: 2025,
      performanceMultiple: 3,
      riskLossHoldingYears: 2,
      salaryPart: { csgCrdsRate: 0.097, employeeContributionRate: 0.1 },
    });
  });

  it("rejects a non-integer applicableFromYear", () => {
    const raw = { ...json, cessionRegime: { ...json.cessionRegime, applicableFromYear: 2025.5 } };
    expectTaxRulesError(() => parseTaxRules(raw), "cessionRegime.applicableFromYear");
  });

  it("rejects a negative performanceMultiple", () => {
    const raw = { ...json, cessionRegime: { ...json.cessionRegime, performanceMultiple: -1 } };
    expectTaxRulesError(() => parseTaxRules(raw), "cessionRegime.performanceMultiple");
  });

  it("rejects a riskLossHoldingYears of zero", () => {
    const raw = { ...json, cessionRegime: { ...json.cessionRegime, riskLossHoldingYears: 0 } };
    expectTaxRulesError(() => parseTaxRules(raw), "cessionRegime.riskLossHoldingYears");
  });

  it("rejects an unknown key inside cessionRegime", () => {
    const raw = { ...json, cessionRegime: { ...json.cessionRegime, extra: 1 } };
    expectTaxRulesError(() => parseTaxRules(raw), "cessionRegime.extra");
  });

  it("rejects an ISO-invalid allowance date", () => {
    const regimes = [{ id: "age", ageDateFrom: "2026-02-30", ageDateTo: null, allowanceRate: 0.5 }];
    const raw = { ...json, qualifiedPlan: { ...json.qualifiedPlan, allowanceRegimes: regimes } };
    expectTaxRulesError(() => parseTaxRules(raw), "qualifiedPlan.allowanceRegimes[0].ageDateFrom");
  });
});

describe("applyRuleOverrides (D15c)", () => {
  it("applies a scalar and leaves the base object untouched", () => {
    const effective = applyRuleOverrides(BASE, { legalThreshold: 250000 });
    expect(effective.rules.legalThreshold).toBe(250000);
    expect(effective.overriddenPaths).toEqual(["legalThreshold"]);
    expect(BASE.legalThreshold).toBe(300000);
  });

  it("patches one bracket by id and keeps the others", () => {
    const effective = applyRuleOverrides(BASE, {
      incomeTax: { scalePerPart: [{ id: "t2", rate: 0.12 }] },
    });
    const scale = effective.rules.incomeTax.scalePerPart;
    expect(scale).toHaveLength(5);
    expect(scale.find((bracket) => bracket.id === "t2")?.rate).toBe(0.12);
    expect(scale.find((bracket) => bracket.id === "t3")?.rate).toBe(0.3);
    expect(effective.overriddenPaths).toEqual(["incomeTax.scalePerPart"]);
  });

  it("rejects a patch whose id does not exist, with the collection path", () => {
    expectTaxRulesError(
      () => applyRuleOverrides(BASE, { incomeTax: { scalePerPart: [{ id: "t9", rate: 0.5 }] } }),
      "incomeTax.scalePerPart",
    );
  });

  it("replaceAll inserts a new bracket when the order stays valid", () => {
    const scale = BASE.incomeTax.scalePerPart;
    const replaced = [scale[0], scale[1], { id: "t2b", upTo: 40000, rate: 0.2 }, ...scale.slice(2)];
    const effective = applyRuleOverrides(BASE, { incomeTax: { scalePerPart: { replaceAll: replaced } } });
    expect(effective.rules.incomeTax.scalePerPart).toHaveLength(6);
  });

  it("replaceAll with an out-of-order scale is rejected", () => {
    const scale = BASE.incomeTax.scalePerPart;
    const broken = [scale[0], { id: "x", upTo: 5000, rate: 0.2 }, ...scale.slice(1)];
    expectTaxRulesError(
      () => applyRuleOverrides(BASE, { incomeTax: { scalePerPart: { replaceAll: broken } } }),
      "incomeTax.scalePerPart[1].upTo",
    );
  });

  it("rejects an unknown key in the override, with its path", () => {
    const overrides = { legalThreshold: 250000, foo: 1 } as unknown as RuleOverrides;
    expectTaxRulesError(() => applyRuleOverrides(BASE, overrides), "foo");
  });

  it("refuses schemaVersion and taxYear overrides", () => {
    expectTaxRulesError(
      () => applyRuleOverrides(BASE, { schemaVersion: 2 } as unknown as RuleOverrides),
      "schemaVersion",
    );
    expectTaxRulesError(() => applyRuleOverrides(BASE, { taxYear: 2027 }), "taxYear");
  });

  it("refuses prototype-polluting keys explicitly, with their path", () => {
    const polluting: unknown = JSON.parse('{"__proto__": {"polluted": true}}');
    expectTaxRulesError(() => applyRuleOverrides(BASE, polluting as RuleOverrides), "__proto__");
    expect(Object.prototype).not.toHaveProperty("polluted");
  });
});

describe("rulesForYear (design §4.3)", () => {
  it("returns the exact year, not frozen", () => {
    expect(rulesForYear(RULESETS, 2026)).toMatchObject({ taxYear: 2026, frozenAssumption: false, noRulesForYear: false });
  });

  it("uses the latest ruleset before a later year, frozen", () => {
    expect(rulesForYear(RULESETS, 2027)).toMatchObject({ taxYear: 2026, frozenAssumption: true, noRulesForYear: false });
  });

  it("falls back to the earliest available ruleset for a past year, flagged noRulesForYear", () => {
    expect(rulesForYear(RULESETS, 2025)).toMatchObject({ taxYear: 2026, frozenAssumption: true, noRulesForYear: true });
  });

  it("picks the most recent ruleset at or before the year among several", () => {
    const next: TaxRules = { ...BASE, taxYear: 2027 };
    expect(rulesForYear([BASE, next], 2028).taxYear).toBe(2027);
    expect(rulesForYear([BASE, next], 2026).taxYear).toBe(2026);
  });

  it("throws TaxRulesError on an empty list", () => {
    expectTaxRulesError(() => rulesForYear([], 2026), "rulesets");
  });
});
