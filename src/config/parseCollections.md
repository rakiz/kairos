# parseCollections.ts

Parsers for the list-valued sections of the rules: income-tax brackets, CEHR bands,
allowance regimes, stress scenarios and hypotheses.

- Each list is strict per item and has unique ids (`parseList`).
- Brackets: strictly increasing `upTo`, a single open-ended (`null`) bracket, placed last.
- CEHR bands: strictly increasing `from`.
- Allowance regimes: `ageDateTo` not before `ageDateFrom` when set.
