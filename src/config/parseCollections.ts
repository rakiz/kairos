import type {
  AllowanceRegime,
  Bracket,
  CehrBand,
  Hypothesis,
  StressScenario,
} from "../types/rules";
import {
  asEur,
  asIsoDate,
  asList,
  asNumber,
  asObject,
  asOneOf,
  asRate,
  asString,
  assertUniqueIds,
  join,
  required,
  TaxRulesError,
} from "./fields";

const HYPOTHESIS_STATUS = ["pending", "validated"] as const;

function parseList<T extends { id: string }>(
  value: unknown,
  path: string,
  parseItem: (item: unknown, itemPath: string) => T,
): T[] {
  const items = asList(value, path).map((item, index) => parseItem(item, `${path}[${index}]`));
  assertUniqueIds(items, path);
  return items;
}

function parseBracket(value: unknown, path: string): Bracket {
  const obj = asObject(value, path, ["id", "upTo", "rate"]);
  const upTo = required(obj, path, "upTo");
  return {
    id: asString(required(obj, path, "id"), join(path, "id")),
    upTo: upTo === null ? null : asEur(upTo, join(path, "upTo")),
    rate: asRate(required(obj, path, "rate"), join(path, "rate")),
  };
}

// Strictly increasing upTo, one open-ended (null) bracket, and it must be the last.
export function parseBrackets(value: unknown, path: string): Bracket[] {
  const brackets = parseList(value, path, parseBracket);
  if (brackets.length === 0) throw new TaxRulesError(path, "at least one bracket required");
  let previous = -Infinity;
  for (const [index, bracket] of brackets.entries()) {
    const at = `${path}[${index}].upTo`;
    if (bracket.upTo === null) {
      if (index !== brackets.length - 1) {
        throw new TaxRulesError(at, "only the last bracket may be open-ended (null)");
      }
      continue;
    }
    if (bracket.upTo <= previous) throw new TaxRulesError(at, "upTo must be strictly increasing");
    previous = bracket.upTo;
  }
  if (brackets[brackets.length - 1].upTo !== null) {
    throw new TaxRulesError(path, "last bracket must be open-ended (upTo null)");
  }
  return brackets;
}

function parseCehrBand(value: unknown, path: string): CehrBand {
  const obj = asObject(value, path, ["id", "from", "rate"]);
  return {
    id: asString(required(obj, path, "id"), join(path, "id")),
    from: asEur(required(obj, path, "from"), join(path, "from")),
    rate: asRate(required(obj, path, "rate"), join(path, "rate")),
  };
}

export function parseCehrBands(value: unknown, path: string): CehrBand[] {
  const bands = parseList(value, path, parseCehrBand);
  for (const [index, band] of bands.entries()) {
    if (index > 0 && band.from <= bands[index - 1].from) {
      throw new TaxRulesError(`${path}[${index}].from`, "from must be strictly increasing");
    }
  }
  return bands;
}

function parseAllowanceRegime(value: unknown, path: string): AllowanceRegime {
  const obj = asObject(value, path, ["id", "ageDateFrom", "ageDateTo", "allowanceRate"]);
  const from = asIsoDate(required(obj, path, "ageDateFrom"), join(path, "ageDateFrom"));
  const toRaw = required(obj, path, "ageDateTo");
  const to = toRaw === null ? null : asIsoDate(toRaw, join(path, "ageDateTo"));
  if (to !== null && to < from) {
    throw new TaxRulesError(join(path, "ageDateTo"), "must not be before ageDateFrom");
  }
  return {
    id: asString(required(obj, path, "id"), join(path, "id")),
    ageDateFrom: from,
    ageDateTo: to,
    allowanceRate: asRate(required(obj, path, "allowanceRate"), join(path, "allowanceRate")),
  };
}

export function parseAllowanceRegimes(value: unknown, path: string): AllowanceRegime[] {
  return parseList(value, path, parseAllowanceRegime);
}

function parseStressScenario(value: unknown, path: string): StressScenario {
  const obj = asObject(value, path, ["id", "priceChangePct"]);
  return {
    id: asString(required(obj, path, "id"), join(path, "id")),
    priceChangePct: asNumber(required(obj, path, "priceChangePct"), join(path, "priceChangePct"), {
      min: -1,
    }),
  };
}

export function parseStressScenarios(value: unknown, path: string): StressScenario[] {
  return parseList(value, path, parseStressScenario);
}

function parseHypothesis(value: unknown, path: string): Hypothesis {
  const obj = asObject(value, path, ["id", "claim", "status", "source"]);
  return {
    id: asString(required(obj, path, "id"), join(path, "id")),
    claim: asString(required(obj, path, "claim"), join(path, "claim")),
    status: asOneOf(required(obj, path, "status"), join(path, "status"), HYPOTHESIS_STATUS),
    source: asString(required(obj, path, "source"), join(path, "source")),
  };
}

export function parseHypotheses(value: unknown, path: string): Hypothesis[] {
  return parseList(value, path, parseHypothesis);
}
