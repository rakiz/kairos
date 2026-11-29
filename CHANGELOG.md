# Changelog

<!-- Keep a Changelog format (https://keepachangelog.com), newest first.
     Format contract:
     - Task entries accumulate under [Unreleased]: net change vs the last
       released version (the [X.Y.Z] entry below it), not vs the state before
       the task. An entry is added when a task is done, never before; for a
       versionless project a date + summary line is enough.
     - A change undone within the same unreleased batch is not mentioned — edit
       the [Unreleased] entry to the net effect. Only a revert of something
       already released is mentioned, in the new version's entry.
     - Versioning is decided at DELIVERY, never during development: entries
       accumulate under [Unreleased], the VERSION number is never bumped
       mid-development. At release, the accumulated batch is judged — breaking
       → next major, features → next minor, fixes → next patch — and the
       version is picked then, with VERSION and the tag together at that moment.
       An undelivered version number is meaningless.
     Workflow rules: dev-workflow skill §1 (task complete) and §6 (releases). -->

## [Unreleased]

### Added

- Phase 2 wave 3 — E*TRADE import (D12): native `.xlsx` reader with zero dependency (DecompressionStream, CRC-32, fail-closed on malformed or hostile files: DOCTYPE/ENTITY rejected before DOMParser, zip64/encrypted refused, 20 MB caps), pure mapper of the five export views (header rows located by scanning, sales matched per (grant, date) group at 1e-6, residual taxonomy, per-snapshot canonical account price, per-year realizedGains with blocking incomplete years, lot-quantity rounding before commit, §5.6 reconciliation checks), lot assembly with the D19 per-lot fields (performanceBudgetConsumed derived through the engine's cession functions), and the import UI (drop zone with the notice that files never leave the browser, per-view report, manual completion with blocking gates, commit gated on acknowledged checks). Imported lots are read-only in the CRUD (B5); USD lots commit flagged « non simulable tant que non converti » (B6, simulation gate deferred to the first simulation trigger). 362 tests green (29 files, integration test asserting the real export structure runs locally, skipped in CI).
- Engine — D19 cession regime (LF 2025): cession gains route salary-category by default, PFU for the fraction ≤ 3× the financial performance (no-risk + >2 yr, or no function counterpart); per-lot `financialPerformance`/`performanceBudgetConsumed`, barème option on the PFU-eligible part; hypotheses H20–H29; 157 tests at delivery.
- Phase 2 waves 1–2 — editorial shell (direction A: design tokens, self-hosted fonts, permanent banner, tabs) and lot CRUD + ClientContext form + demo dataset « Cas type Tech » + diagnostic.

- Phase 1 — foundations: deployable React/Vite/TS/Tailwind shell for GitHub Pages (base `/RSU_ESPP/`, state-based tabs, permanent non-advice banner, Pages deploy workflow) and the typed 2026 tax engine: externalized `tax-rules-2026.json` (brackets placeholder revenus 2025, hypotheses H1–H19 first-class, schemaVersion 1), strict runtime-validated loader with rule overrides (DeepPartial + per-id patch / replaceAll, revalidated), `rulesForYear` 3-level resolution (exact → latest ≤ year → nearest frozen + `noRulesForYear`), pure engine (qualified acquisition gain split against the 300 kEUR cap, non-qualified vesting salary, ESPP discount, lossTreatment realizedCap/vestBasis, simulated household scale, CEHR on RFR, PFU vs barème double computation, CSG-deductible N+1 carry), and 86 green tests (13 hand-computed reference cases T1–T13 + validation contracts). Design contract: `docs/design-tax-engine.md`, validated by a deep (opus) review gate before implementation.

<!-- Task entry example (copy the matching subheading:

### Added

- Short summary of the net change.

-->

<!-- Release template to copy when releasing:

## [X.Y.Z] - YYYY-MM-DD

### Added

### Changed

### Fixed

-->
