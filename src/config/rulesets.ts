import taxRules2026 from "./tax-rules-2026.json";
import { parseTaxRules } from "./parseTaxRules";
import type { TaxRules } from "../types/rules";

// Composition root: the only module that reads the JSON files. The engine never imports them (D15b).
export const RULESETS: readonly TaxRules[] = [parseTaxRules(taxRules2026)];
