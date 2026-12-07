import type { EffectiveRules, OptimizerDefaults, RuleOverrides, RunwayDefaults, TaxRules } from "../types/rules";
import type { ResolvedYearRules } from "../types/api";
import { isObject } from "../util/guards";
import { join, ROOT, TaxRulesError, type Obj } from "./fields";
import { BUILTIN_OPTIMIZER_DEFAULTS, BUILTIN_RUNWAY_DEFAULTS, parseTaxRules } from "./parseTaxRules";

// Keys that would reach Object.prototype through a plain-object merge: refused explicitly (R7).
const FORBIDDEN_KEYS: readonly string[] = ["__proto__", "constructor", "prototype"];

function idOf(value: unknown): string | undefined {
  return isObject(value) && typeof value.id === "string" ? value.id : undefined;
}

function patchById(base: unknown[], patch: unknown[], path: string): unknown[] {
  for (const entry of patch) {
    const id = idOf(entry);
    if (id === undefined || !base.some((candidate) => idOf(candidate) === id)) {
      throw new TaxRulesError(path, `unknown id "${String(id)}" in patch (use replaceAll to insert)`);
    }
  }
  return base.map((entry) => {
    const hit = patch.find((candidate) => idOf(candidate) === idOf(entry));
    return isObject(hit) && isObject(entry) ? { ...entry, ...hit } : entry;
  });
}

function mergeCollection(base: unknown[], patch: unknown, path: string, paths: string[]): unknown {
  paths.push(path);
  if (isObject(patch) && "replaceAll" in patch) return patch.replaceAll;
  if (!Array.isArray(patch)) {
    throw new TaxRulesError(path, "collection override must be an array or { replaceAll }");
  }
  const items: unknown[] = patch;
  // Collections of plain values (e.g. sources) have no ids: the patch replaces them.
  if (!base.every((entry) => idOf(entry) !== undefined)) return items;
  return patchById(base, items, path);
}

// Deep merge: objects merge key by key, scalars replace, collections merge by id.
function mergeNode(base: unknown, patch: unknown, path: string, paths: string[]): unknown {
  if (patch === undefined) return base;
  if (Array.isArray(base)) {
    const items: unknown[] = base;
    return mergeCollection(items, patch, path, paths);
  }
  if (isObject(base) && isObject(patch)) {
    const merged: Obj = { ...base };
    for (const key of Object.keys(patch)) {
      if (FORBIDDEN_KEYS.includes(key)) throw new TaxRulesError(join(path, key), "forbidden key");
      merged[key] = mergeNode(base[key], patch[key], join(path, key), paths);
    }
    return merged;
  }
  paths.push(path);
  return patch;
}

// D15c: the base object is never mutated; the merged result is re-validated (TaxRulesError on failure).
export function applyRuleOverrides(base: TaxRules, overrides: RuleOverrides): EffectiveRules {
  if (typeof overrides !== "object" || overrides === null) {
    throw new TaxRulesError("overrides", "expected an object");
  }
  if (overrides.schemaVersion !== undefined) {
    throw new TaxRulesError("schemaVersion", "not overridable");
  }
  if (overrides.taxYear !== undefined) {
    throw new TaxRulesError("taxYear", "not overridable");
  }
  const overriddenPaths: string[] = [];
  const merged = mergeNode(base, overrides, ROOT, overriddenPaths);
  return { rules: parseTaxRules(merged), overriddenPaths };
}

function latest(rulesets: readonly TaxRules[]): TaxRules {
  return rulesets.reduce((best, candidate) => (candidate.taxYear > best.taxYear ? candidate : best));
}

// Design §4.3: exact year, else the latest ruleset before it (frozen), else the earliest-available
// fallback flagged noRulesForYear. Never throws for a past year; an empty list is a TaxRulesError.
export function rulesForYear(rulesets: readonly TaxRules[], year: number): ResolvedYearRules {
  if (rulesets.length === 0) throw new TaxRulesError("rulesets", "no ruleset available");
  const atOrBefore = rulesets.filter((rules) => rules.taxYear <= year);
  const rules = latest(atOrBefore.length > 0 ? atOrBefore : rulesets);
  return {
    rules,
    taxYear: rules.taxYear,
    frozenAssumption: rules.taxYear !== year,
    noRulesForYear: atOrBefore.length === 0,
  };
}

// Runway planning defaults of a ruleset: the JSON block when present, else the built-in copy (runway design §8.3).
export function runwayDefaultsOf(rules: TaxRules): RunwayDefaults {
  return rules.runwayDefaults ?? BUILTIN_RUNWAY_DEFAULTS;
}

// Optimizer planning defaults of a ruleset: the JSON block when present, else the built-in copy
// (optimizer design §8.1). A present block is merged key by key with the built-in copy at parse time.
export function optimizerDefaultsOf(rules: TaxRules): OptimizerDefaults {
  return rules.optimizerDefaults ?? BUILTIN_OPTIMIZER_DEFAULTS;
}
