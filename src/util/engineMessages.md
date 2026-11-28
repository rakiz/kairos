# engineMessages.ts

Translates the English messages of `validateSimulationInput` (engine, `engine/validate.ts`) into French
for the UI (ANTI_PATTERNS 17). The engine stays language-free; this module is the only translation point.

`explainEngineError(message)` returns `{ field, text }`:
- `field` names the form field concerned (`shares`, `householdParts`, `annualGrossIncome`,
  `esppExcludedFromGrossIncome`), so the form shows the message under that input; `null` = whole dossier.
- Unknown messages fall back to a generic French line (the raw text is never shown).
Tests: `engineMessages.test.ts`.
