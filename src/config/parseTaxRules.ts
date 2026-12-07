import type { OptimizerDefaults, RefreshCadence, RunwayDefaults, TaxRules } from "../types/rules";
import type { CapitalGainsRegime } from "../types/domain";
import { isIsoDate } from "../util/guards";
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
  "stressScenarios", "fxRateBasis", "hypotheses", "runwayDefaults", "optimizerDefaults",
] as const;
const LOSS = ["realizedCap", "vestBasis"] as const;
const QUALIFIED_BASE = ["gross", "afterAllowance"] as const;
const CSG_TIMING = ["nPlusOne", "none"] as const;
const REGIMES: readonly CapitalGainsRegime[] = ["PFU", "BAREME"];
const FX_BASIS = ["spotAtDate"] as const;
const TERMINAL_VALUATIONS = ["netLiquidation", "grossResidual"] as const;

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

// Runway planning defaults (runway design §8.3). Used when the JSON key is absent, and key by key
// for the keys a present block leaves out.
export const BUILTIN_RUNWAY_DEFAULTS: RunwayDefaults = {
  horizonYears: 10,
  waitYears: 3,
  refreshCadence: {
    grantMonthDay: "06-15",
    cliffMonths: 12,
    cliffFraction: 0.25,
    quarterlyTranches: 12,
    quarterlyMonths: 3,
    sellableDays: 365,
  },
};

// Bounds the refresh loop of the runway (R2); no real plan has more quarterly tranches.
const MAX_QUARTERLY_TRANCHES = 60;
// Twenty years: keeps the calendar arithmetic of a refresh far from the date range limits.
const MAX_MONTHS = 240;
// A sale-delay bound of one leap year: the sellable restriction is at most 366 days.
const MAX_SELLABLE_DAYS = 366;
const CADENCE_KEYS = [
  "grantMonthDay", "cliffMonths", "cliffFraction", "quarterlyTranches", "quarterlyMonths", "sellableDays",
] as const;
const RUNWAY_KEYS = ["horizonYears", "waitYears", "refreshCadence"] as const;

// A key present in the object wins; an absent key takes the built-in value.
function pick(obj: Obj, key: string, fallback: unknown): unknown {
  return key in obj ? obj[key] : fallback;
}

// 02-29 exists in leap years only: a recurring grant date must fall on every year of the window.
function parseGrantMonthDay(value: unknown, path: string): string {
  const text = asString(value, path);
  if (!/^\d{2}-\d{2}$/.test(text) || !isIsoDate(`2000-${text}`)) {
    throw new TaxRulesError(path, "expected a month-day MM-DD");
  }
  if (text === "02-29") throw new TaxRulesError(path, "02-29 is not a date in every year; use 02-28 or 03-01");
  return text;
}

// The cliff and quarterly fractions must sum to 1: the quarterly fraction is derived from them (§8.3).
function parseCliffFraction(value: unknown, path: string): number {
  const fraction = asNumber(value, path, { exclusiveMin: 0 });
  if (fraction >= 1) throw new TaxRulesError(path, "must be < 1");
  return fraction;
}

function parseRefreshCadence(value: unknown, path: string): RefreshCadence {
  const obj = asObject(value, path, CADENCE_KEYS);
  const base = BUILTIN_RUNWAY_DEFAULTS.refreshCadence;
  const at = (key: keyof RefreshCadence): string => join(path, key);
  return {
    grantMonthDay: parseGrantMonthDay(pick(obj, "grantMonthDay", base.grantMonthDay), at("grantMonthDay")),
    cliffMonths: asNumber(pick(obj, "cliffMonths", base.cliffMonths), at("cliffMonths"), {
      min: 1,
      max: MAX_MONTHS,
      integer: true,
    }),
    cliffFraction: parseCliffFraction(pick(obj, "cliffFraction", base.cliffFraction), at("cliffFraction")),
    quarterlyTranches: asNumber(
      pick(obj, "quarterlyTranches", base.quarterlyTranches),
      at("quarterlyTranches"),
      { min: 1, max: MAX_QUARTERLY_TRANCHES, integer: true },
    ),
    quarterlyMonths: asNumber(pick(obj, "quarterlyMonths", base.quarterlyMonths), at("quarterlyMonths"), {
      min: 1,
      max: MAX_MONTHS,
      integer: true,
    }),
    sellableDays: asNumber(pick(obj, "sellableDays", base.sellableDays), at("sellableDays"), {
      min: 0,
      max: MAX_SELLABLE_DAYS,
      integer: true,
    }),
  };
}

export function parseRunwayDefaults(value: unknown, path: string): RunwayDefaults {
  const obj = asObject(value, path, RUNWAY_KEYS);
  const base = BUILTIN_RUNWAY_DEFAULTS;
  const cadence = pick(obj, "refreshCadence", {});
  return {
    horizonYears: asNumber(pick(obj, "horizonYears", base.horizonYears), join(path, "horizonYears"), {
      min: 1,
      max: 15,
      integer: true,
    }),
    waitYears: asNumber(pick(obj, "waitYears", base.waitYears), join(path, "waitYears"), {
      min: 0,
      integer: true,
    }),
    refreshCadence: parseRefreshCadence(cadence, join(path, "refreshCadence")),
  };
}


// Optimizer planning and solver defaults (optimizer design §8.1, DV-1). Editorial, not tax law.
// Frozen by wave S (report §6): maxEvaluationsPerSeed = 2 × the §5.4 per-seed bound.
export const BUILTIN_OPTIMIZER_DEFAULTS: OptimizerDefaults = {
  paceSteps: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5],
  maxPasses: 4,
  maxEvaluationsPerSeed: 1536,
  avoidCehrDefault: true,
  tmiCeilingDefault: null,
  maxYearShareDefault: 0.25,
  terminalValuationDefault: "netLiquidation",
};
const OPTIMIZER_KEYS = [
  "paceSteps", "maxPasses", "maxEvaluationsPerSeed", "avoidCehrDefault",
  "tmiCeilingDefault", "maxYearShareDefault", "terminalValuationDefault",
] as const;

function parsePaceSteps(value: unknown, path: string): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TaxRulesError(path, "expected a non-empty array");
  }
  const steps: unknown[] = value;
  const parsed = steps.map((item, index) => asNumber(item, `${path}[${index}]`, { min: 0 }));
  for (let index = 1; index < parsed.length; index += 1) {
    if (parsed[index] <= parsed[index - 1]) {
      throw new TaxRulesError(`${path}[${index}]`, "must be strictly increasing");
    }
  }
  if (!parsed.includes(1)) throw new TaxRulesError(path, "must contain 1");
  return parsed;
}

// `inclusiveMax` distinguishes the TMI ceiling (0, 1) from the palier fraction (0, 1].
function parseNullableRate(value: unknown, path: string, inclusiveMax: boolean): number | null {
  if (value === null) return null;
  const rate = asNumber(value, path, { exclusiveMin: 0 });
  if (inclusiveMax ? rate > 1 : rate >= 1) {
    throw new TaxRulesError(path, inclusiveMax ? "must be <= 1" : "must be < 1");
  }
  return rate;
}

export function parseOptimizerDefaults(value: unknown, path: string): OptimizerDefaults {
  const obj = asObject(value, path, OPTIMIZER_KEYS);
  const base = BUILTIN_OPTIMIZER_DEFAULTS;
  return {
    paceSteps: parsePaceSteps(pick(obj, "paceSteps", base.paceSteps), join(path, "paceSteps")),
    maxPasses: asNumber(pick(obj, "maxPasses", base.maxPasses), join(path, "maxPasses"), {
      min: 1,
      integer: true,
    }),
    maxEvaluationsPerSeed: asNumber(
      pick(obj, "maxEvaluationsPerSeed", base.maxEvaluationsPerSeed),
      join(path, "maxEvaluationsPerSeed"),
      { min: 1, integer: true },
    ),
    avoidCehrDefault: asBoolean(
      pick(obj, "avoidCehrDefault", base.avoidCehrDefault),
      join(path, "avoidCehrDefault"),
    ),
    tmiCeilingDefault: parseNullableRate(
      pick(obj, "tmiCeilingDefault", base.tmiCeilingDefault),
      join(path, "tmiCeilingDefault"),
      false,
    ),
    maxYearShareDefault: parseNullableRate(
      pick(obj, "maxYearShareDefault", base.maxYearShareDefault),
      join(path, "maxYearShareDefault"),
      true,
    ),
    terminalValuationDefault: asOneOf(
      pick(obj, "terminalValuationDefault", base.terminalValuationDefault),
      join(path, "terminalValuationDefault"),
      TERMINAL_VALUATIONS,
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
    ...("runwayDefaults" in obj
      ? { runwayDefaults: parseRunwayDefaults(obj.runwayDefaults, "runwayDefaults") }
      : {}),
    ...("optimizerDefaults" in obj
      ? { optimizerDefaults: parseOptimizerDefaults(obj.optimizerDefaults, "optimizerDefaults") }
      : {}),
  };
}
