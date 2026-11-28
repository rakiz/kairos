# usePortfolio.test.tsx

Tests the hook with `renderHook`: initial state (empty lots, yields from the rules), add / update /
remove by id, update of an unknown id ignored, context replacement, demo load replacing the dossier. The
yields are checked against `RULES.yieldDefaults` and against the pinned triplet 3 / 5 / 7 %.
