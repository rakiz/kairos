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
