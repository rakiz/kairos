# LotsTable.tsx

Parsed lots of the E*TRADE import (§7.4 step 4): one row per RSU and ESPP lot of the mapper result, each field
through `TrackedCell`. Every imported lot is USD (Q5): the lots refused as non simulable are named under the table
(`nonSimulableLots` over the assembled lots, B6). No simulation gate is built here (no trigger exists yet, Phase 3).
Amounts go through `Amount` (tabular figures). No FX: the preview receives no `fx` prop and makes no request. The guard sentence reads « non simulable tant que non convertie au dossier ; la conversion FX se fait à l’ajout ; simulation non branchée » (tests: `LotsTable.test.tsx`).
