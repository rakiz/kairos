# rulesets.ts

Composition root of the config layer. Parses the bundled `tax-rules-2026.json` into `RULESETS`.
It is the only module that imports the JSON; the engine receives rules as arguments (D15b).
