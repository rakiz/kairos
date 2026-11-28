import type { TaxRules } from "../types/rules";
import type { CapitalGainsRegime } from "../types/domain";
import {
  asBoolean,
  asNumber,
  asObject,
  asOneOf,
  asRate,
  asString,
  join,
  ROOT,
  required,
  TaxRulesError,
  type Obj,
} from "./fields";
import {
  parseAllowanceRegimes,
  parseBrackets,
  parseCehrBands,
  parseHypotheses,
  parseStressScenarios,
} from "./parseCollections";

const TOP_KEYS = [
  "schemaVersion", "taxYear", "sources", "legalThreshold", "qualifiedPlan", "socialLevies",
  "flatTax", "capitalGains", "cessionRegime", "csgDeductible", "incomeTax", "cehr", "espp", "yieldDefaults", "pedagogy",
  "stressScenarios", "fxRateBasis", "hypotheses",
] as const;
const LOSS = ["realizedCap", "vestBasis"] as const;
const QUALIFIED_BASE = ["gross", "afterAllowance"] as const;
const CSG_TIMING = ["nPlusOne", "none"] as const;
const REGIMES: readonly CapitalGainsRegime[] = ["PFU", "BAREME"];
const FX_BASIS = ["spotAtDate"] as const;

function parseSources(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TaxRulesError(path, "expected a non-empty array of strings");
  }
  return value.map((source, index) => asString(source, `${path}[${index}]`));
}

function parseQualifiedPlan(value: unknown, path: string): TaxRules["qualifiedPlan"] {
  const obj = asObject(value, path, ["allowanceRate", "allowanceRegimes", "lossTreatment"]);
  return {
    allowanceRate: asRate(required(obj, path, "allowanceRate"), join(path, "allowanceRate")),
    allowanceRegimes: parseAllowanceRegimes(
      required(obj, path, "allowanceRegimes"),
      join(path, "allowanceRegimes"),
    ),
    lossTreatment: asOneOf(required(obj, path, "lossTreatment"), join(path, "lossTreatment"), LOSS),
  };
}

function parseActivity(value: unknown, path: string): TaxRules["socialLevies"]["activity"]["nonQualified"] {
  const obj = asObject(value, path, ["csgCrdsRate", "employeeContributionRate"]);
  return {
    csgCrdsRate: asRate(required(obj, path, "csgCrdsRate"), join(path, "csgCrdsRate")),
    employeeContributionRate: asRate(
      required(obj, path, "employeeContributionRate"),
      join(path, "employeeContributionRate"),
    ),
  };
}

function parseSocialLevies(value: unknown, path: string): TaxRules["socialLevies"] {
  const obj = asObject(value, path, [
    "capitalGainsRate", "qualifiedFractionRate", "qualifiedBase", "activity",
  ]);
  const activity = asObject(required(obj, path, "activity"), join(path, "activity"), [
    "qualifiedOverCap", "nonQualified",
  ]);
  const activityPath = join(path, "activity");
  return {
    capitalGainsRate: asRate(required(obj, path, "capitalGainsRate"), join(path, "capitalGainsRate")),
    qualifiedFractionRate: asRate(
      required(obj, path, "qualifiedFractionRate"),
      join(path, "qualifiedFractionRate"),
    ),
    qualifiedBase: asOneOf(
      required(obj, path, "qualifiedBase"),
      join(path, "qualifiedBase"),
      QUALIFIED_BASE,
    ),
    activity: {
      qualifiedOverCap: parseActivity(
        required(activity, activityPath, "qualifiedOverCap"),
        join(activityPath, "qualifiedOverCap"),
      ),
      nonQualified: parseActivity(
        required(activity, activityPath, "nonQualified"),
        join(activityPath, "nonQualified"),
      ),
    },
  };
}

// D19 (design §5.1): integer year, finite multiple >= 0, holding years > 0, salary-part rates in [0, 1].
function parseCessionRegime(value: unknown, path: string): TaxRules["cessionRegime"] {
  const obj = asObject(value, path, [
    "applicableFromYear", "performanceMultiple", "riskLossHoldingYears", "salaryPart",
  ]);
  return {
    applicableFromYear: asNumber(required(obj, path, "applicableFromYear"), join(path, "applicableFromYear"), {
      integer: true,
    }),
    performanceMultiple: asNumber(required(obj, path, "performanceMultiple"), join(path, "performanceMultiple"), {
      min: 0,
    }),
    riskLossHoldingYears: asNumber(required(obj, path, "riskLossHoldingYears"), join(path, "riskLossHoldingYears"), {
      exclusiveMin: 0,
    }),
    salaryPart: parseActivity(required(obj, path, "salaryPart"), join(path, "salaryPart")),
  };
}

function parseBaseParts(value: unknown, path: string): Record<"single" | "couple", number> {
  const obj = asObject(value, path, ["single", "couple"]);
  const part = (key: "single" | "couple"): number =>
    asNumber(required(obj, path, key), join(path, key), { min: 1, integer: true });
  return { single: part("single"), couple: part("couple") };
}

function parseIncomeTax(value: unknown, path: string): TaxRules["incomeTax"] {
  const obj = asObject(value, path, [
    "scalePerPart", "flatProfessionalDeductionRate", "partStep", "baseParts",
  ]);
  return {
    scalePerPart: parseBrackets(required(obj, path, "scalePerPart"), join(path, "scalePerPart")),
    flatProfessionalDeductionRate: asRate(
      required(obj, path, "flatProfessionalDeductionRate"),
      join(path, "flatProfessionalDeductionRate"),
    ),
    partStep: asNumber(required(obj, path, "partStep"), join(path, "partStep"), {
      exclusiveMin: 0,
      max: 1,
    }),
    baseParts: parseBaseParts(required(obj, path, "baseParts"), join(path, "baseParts")),
  };
}

function parseCehr(value: unknown, path: string): TaxRules["cehr"] {
  const obj = asObject(value, path, ["single", "couple"]);
  return {
    single: parseCehrBands(required(obj, path, "single"), join(path, "single")),
    couple: parseCehrBands(required(obj, path, "couple"), join(path, "couple")),
  };
}

function parseYieldDefaults(value: unknown, path: string): TaxRules["yieldDefaults"] {
  const obj = asObject(value, path, ["securePct", "mediumPct", "riskyPct"]);
  const rate = (key: "securePct" | "mediumPct" | "riskyPct"): number =>
    asRate(required(obj, path, key), join(path, key));
  return { securePct: rate("securePct"), mediumPct: rate("mediumPct"), riskyPct: rate("riskyPct") };
}

// Editorial reading thresholds, not tax parameters (UI sensitisation only).
function parsePedagogy(value: unknown, path: string): TaxRules["pedagogy"] {
  const obj = asObject(value, path, ["concentrationAlertRatio"]);
  return {
    concentrationAlertRatio: asRate(
      required(obj, path, "concentrationAlertRatio"),
      join(path, "concentrationAlertRatio"),
    ),
  };
}

// Top-level parser: every object is strict (unknown keys rejected), every rate in [0, 1].
export function parseTaxRules(data: unknown): TaxRules {
  const obj: Obj = asObject(data, ROOT, TOP_KEYS);
  if (required(obj, ROOT, "schemaVersion") !== 1) {
    throw new TaxRulesError("schemaVersion", "must be 1");
  }
  const flatTax = asObject(required(obj, ROOT, "flatTax"), "flatTax", ["incomeTaxRate"]);
  const capitalGains = asObject(required(obj, ROOT, "capitalGains"), "capitalGains", ["regimeDefault"]);
  const csg = asObject(required(obj, ROOT, "csgDeductible"), "csgDeductible", ["rate", "timing"]);
  const espp = asObject(required(obj, ROOT, "espp"), "espp", ["discountTaxedViaPayrollDefault"]);
  const stress = required(obj, ROOT, "stressScenarios");
  return {
    schemaVersion: 1,
    taxYear: asNumber(required(obj, ROOT, "taxYear"), "taxYear", { integer: true }),
    sources: parseSources(required(obj, ROOT, "sources"), "sources"),
    legalThreshold: asNumber(required(obj, ROOT, "legalThreshold"), "legalThreshold", {
      exclusiveMin: 0,
    }),
    qualifiedPlan: parseQualifiedPlan(required(obj, ROOT, "qualifiedPlan"), "qualifiedPlan"),
    socialLevies: parseSocialLevies(required(obj, ROOT, "socialLevies"), "socialLevies"),
    flatTax: {
      incomeTaxRate: asRate(required(flatTax, "flatTax", "incomeTaxRate"), "flatTax.incomeTaxRate"),
    },
    capitalGains: {
      regimeDefault: asOneOf(
        required(capitalGains, "capitalGains", "regimeDefault"),
        "capitalGains.regimeDefault",
        REGIMES,
      ),
    },
    cessionRegime: parseCessionRegime(required(obj, ROOT, "cessionRegime"), "cessionRegime"),
    csgDeductible: {
      rate: asRate(required(csg, "csgDeductible", "rate"), "csgDeductible.rate"),
      timing: asOneOf(required(csg, "csgDeductible", "timing"), "csgDeductible.timing", CSG_TIMING),
    },
    incomeTax: parseIncomeTax(required(obj, ROOT, "incomeTax"), "incomeTax"),
    cehr: parseCehr(required(obj, ROOT, "cehr"), "cehr"),
    espp: {
      discountTaxedViaPayrollDefault: asBoolean(
        required(espp, "espp", "discountTaxedViaPayrollDefault"),
        "espp.discountTaxedViaPayrollDefault",
      ),
    },
    yieldDefaults: parseYieldDefaults(required(obj, ROOT, "yieldDefaults"), "yieldDefaults"),
    pedagogy: parsePedagogy(required(obj, ROOT, "pedagogy"), "pedagogy"),
    stressScenarios: parseStressScenarios(stress, "stressScenarios"),
    fxRateBasis: asOneOf(required(obj, ROOT, "fxRateBasis"), "fxRateBasis", FX_BASIS),
    hypotheses: parseHypotheses(required(obj, ROOT, "hypotheses"), "hypotheses"),
  };
}
