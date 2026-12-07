# Fields.tsx

Shared form primitives of the optimizer screen; component-scoped type tokens (copied, not imported from the Runway screen).

- `NumberField`: commits on blur, rejects non-numbers with an explicit French error instead of coercing to zero (DS §2.8), and clamps through a caller-supplied function.
- `NumberListField`: the pace grid, parsed from a comma/semicolon/space-separated list; boundary validation requires finite non-negative, strictly increasing values containing 1 (§8.1, R5).
- `ModifiedNote`: prints the default and, when an edit key is present, the word « modifié » and a « Réinitialiser » text action that removes the key (D15c).
- `AdvancedFold`: the closed-by-default « Hypothèses avancées » details block, matching the sibling screen's pattern.
