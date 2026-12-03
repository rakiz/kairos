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

- Module 2 runway (Calendrier de cession, contract `docs/design-runway.md` rev 3.3): engine-free projection module `src/runway/` (refresh cadence from the rules, cap-room schedule with per-tranche wait, ledger, D19 per-year display, projection through the existing `simulatePlan`), the Runway screen with the three strategies (regular, B1 wait-then-liquidate, B2 wait-then-capped-pace) and no strategy preselected, the overshoot chart (Recharts 3.11.3, pinned; bundle grows accordingly). The E*TRADE sellable-date mapping is fixed. Read-only advice, no tax math outside the engine. 620 tests green (49 files).
- UX Import 2 — completion that fills itself in: the assembler applies reviewed defaults with uncertainty notices instead of blocking — sellable date = blocked-row date, else vest/purchase hypothesis with a blackout caveat at summary level; grant date = earliest vest of the grant; qualification defaults non-qualifiée per grant with a bulk « Toutes les attributions sont : … » action and folded per-grant overrides; unvested vest price = the file's own canonical proposal; vested no-source lot = canonical hypothesis; post-horizon residual sale price = canonical hypothesis; annual `capitalGains` = 0 « sans effet ». Manual answers win over the mapper (precedence manual > mapper > default); blocking narrows to what cannot honestly default (incomplete-year `qualifiedGain` + its acknowledgement + the D19 budget addend, ESPP purchase/market-value nulls, unpriced pre-horizon budget, no-account-price cases) — the user's real dossier keeps exactly 3. Provenance persists on the committed lots (`hypotheses`, both kinds) and on `RealizedGains`, and shows in the Diagnostic as lot captions (« proposée/hypothèse (fiscale) : … »). The completion screen regroups: a visible summary (one line per hypothesis kind with counts, fiscal lines named, blackout caveat, dropped-lines count always visible, failing-check line = the unacknowledged count), progressive disclosure (read-only file data, per-lot corrections in a dense per-grant table, rejects/conflicts/checks behind count badges — the failing-check acknowledgement gate kept), horizon date explained in one line; rejected lines/conflicts explained (malformed or disagreeing sources — the tool refuses to guess) and folded. Mapper (`mapEtradeWorkbooks`/`EtradeInput`) unchanged. Contract: `docs/design-import-completion-ux.md` rev 4 (two independent design-review rounds; SUPERSEDED pointers in `docs/design-etrade-import.md`). 514 tests green (40 files).
- UX Import — flow-ordered navigation + per-file import screen: tabs reordered `Import → Diagnostic → Runway → Comparateur → Scénarios` with Import as the default tab; the Import screen replaces the general drop zone with one field per file — « G&L étendu » (required, 1 file), « Historique des avantages » (required, 1 file), « Instantané de détention » (optional, up to 2 ByStatus instantanés by name order + 1 ByBenefitType cross-check); fail-closed per-field recognition (pure `fieldAccepts`/`admitFiles` gate in `src/io/importInput.ts`): an unaccepted file never reaches the mapper input — a wrong-family file is rejected naming the detected view, collapsed variants show « Écarté, jamais lu », unknown files « Format non reconnu », unreadable files keep their XLSX labels, a replaced file stays listed (« Remplacé »); the manual « Vue » override and the `defaultRoles` auto-assignment are removed (user arbitration: strict fail-closed); « Charger le cas type » lands on the Import screen (same demo source and replace-confirm pattern as Diagnostic, visible « Cas type chargé » status); PRIVACY_NOTICE rendered once on the screen; the mapper contract (`mapEtradeWorkbooks`/`EtradeInput`), SnapshotSelector and the commit flow are unchanged; `docs/design-etrade-import.md` §7.4 aligned. 480 tests green (38 files). Design: DESIGNS entry 2026-11-30 (two reviewed waves, user arbitrations in the decision log).
- Phase 2 wave 4 — FX rates (D11): frankfurter/ECB rate layer (`src/fx/` + `src/hooks/useFxRates.ts`) — validate → pre-series short-circuit → permanent cache → one GET → typed errors (never 0, never a silent fallback, ANTI_PATTERNS #22); published rates cached permanently write-once in localStorage (`kairos.fx.v1`, schema-versioned, read-merge-write, read-only if a newer schema), separate session-day projection that revalidates after the ~16:00 CET ECB publication (finality horizon 3 days); manual-entry data path (UI deferred, O4); React binding via `useSyncExternalStore` (single-flight survives unmount, StrictMode-safe, retry cadence from `max(observedAt, lastAttemptAt)`). USD lots now enter the Diagnostic totals converted at the ECB rate of each amount's own date (current prices at today's rate, labelled « taux du jour »), with visible basis captions (effective date + rate + source, « samedi, jour non coté », pending/excluded states), LotForm save refused while a needed rate is unavailable (engine gate §4.5 — no raw lot reaches `validationError`), ContextForm unverified-lots note, « Cache local indisponible » notice. The E*TRADE import preview converts its DISPLAYED parsed lines the same way (RSU vest price at vestDate, current price at today, ESPP market value at purchaseDate; a manual proposal is never converted — raw USD + « proposition non validée »; `nonSimulableLots` guard unchanged). SPEC.md/PRODUCT.md local-first promise amended to the single FX GET surface (currency pair + lot-derived dates, `credentials:"omit"`, no other client value) — ANTI_PATTERNS #23 deviation recorded (docs/design-fx-rates.md §14). 464 tests green (38 files). Design contract: `docs/design-fx-rates.md` rev 6 (four design-review rounds + user arbitrations O1–O5, F1–F3).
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
