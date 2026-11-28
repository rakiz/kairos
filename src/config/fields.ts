export type Obj = Record<string, unknown>;

import { isIsoDate } from "../util/guards";

// Dedicated error class (the only class of the config layer): callers match it with instanceof.
export class TaxRulesError extends Error {
  readonly path: string;

  constructor(path: string, reason: string) {
    super(`TaxRulesError at ${path}: ${reason}`);
    this.name = "TaxRulesError";
    this.path = path;
  }
}

export interface NumberRange {
  min?: number;
  max?: number;
  exclusiveMin?: number;
  integer?: boolean;
}

export const ROOT = "$";

export function join(path: string, key: string): string {
  return path === ROOT ? key : `${path}.${key}`;
}

export function asObject(value: unknown, path: string, keys: readonly string[]): Obj {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TaxRulesError(path, "expected an object");
  }
  const obj: Obj = { ...value };
  for (const key of Object.keys(obj)) {
    if (!keys.includes(key)) throw new TaxRulesError(join(path, key), "unknown key");
  }
  return obj;
}

// Fetches a required key; `path` is the parent object's path.
export function required(obj: Obj, path: string, key: string): unknown {
  if (!(key in obj)) throw new TaxRulesError(join(path, key), "missing key");
  return obj[key];
}

export function asNumber(value: unknown, path: string, range: NumberRange = {}): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TaxRulesError(path, "expected a finite number");
  }
  if (range.min !== undefined && value < range.min) {
    throw new TaxRulesError(path, `must be >= ${range.min}`);
  }
  if (range.max !== undefined && value > range.max) {
    throw new TaxRulesError(path, `must be <= ${range.max}`);
  }
  if (range.exclusiveMin !== undefined && value <= range.exclusiveMin) {
    throw new TaxRulesError(path, `must be > ${range.exclusiveMin}`);
  }
  if (range.integer && !Number.isInteger(value)) {
    throw new TaxRulesError(path, "must be an integer");
  }
  return value;
}

export function asRate(value: unknown, path: string): number {
  return asNumber(value, path, { min: 0, max: 1 });
}

export function asEur(value: unknown, path: string): number {
  return asNumber(value, path, { min: 0 });
}

export function asString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new TaxRulesError(path, "expected a non-empty string");
  }
  return value;
}

export function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new TaxRulesError(path, "expected a boolean");
  return value;
}

export function asOneOf<T extends string>(value: unknown, path: string, allowed: readonly T[]): T {
  const hit = allowed.find((candidate) => candidate === value);
  if (hit === undefined) {
    throw new TaxRulesError(path, `expected one of ${allowed.join(", ")}`);
  }
  return hit;
}

export function asIsoDate(value: unknown, path: string): string {
  if (typeof value !== "string" || !isIsoDate(value)) {
    throw new TaxRulesError(path, "expected an ISO date yyyy-mm-dd");
  }
  return value;
}

export function asList(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new TaxRulesError(path, "expected an array");
  const items: unknown[] = value;
  return items;
}

export function assertUniqueIds(items: readonly { id: string }[], path: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) throw new TaxRulesError(path, `duplicate id "${item.id}"`);
    seen.add(item.id);
  }
}
