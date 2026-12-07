# Import tab UX redesign — design contract, rev 2.1

Status: design contract, rev 2.1 (attempt 2.3: the r2 review's five points and one citation slip, nothing else; rev 2 = attempt 2.2, Q1-Q4 applied, Q3 = the mapper FOLLOWS the leftmost-common-column proposal) · Date: 2026-12-07 · DESIGN ONLY: no code in this document.
Base: `docs/design-import-completion-ux.md` **rev 5** (header line 3; the brief and INPROGRESS.md say rev 4, Q5 open, no effect on steps).
Recommendation: a NEW document, not a rev 6 of the 429-line contract; the data contracts of rev 5 §3-§5 are untouched. Rev 5 carries SUPERSEDED pointers at §6, §7.3, §8 A6 (added in attempt 2). `docs/design-etrade-import.md` §2 l.78 (M3) gets an AMENDED pointer (W5, Q3).
Verification status: every citation below was re-read in attempt 2.2 after editing (see §10). Nothing executed. The real-dossier composition is inherited from rev 5 §4.2, not re-derived. The « à vérifier » copy and the zone copy are PROPOSALS pending user review.
Pain (TODO.md:48, user 2026-11-30/12-01 and 2026-12-07): « bazarre monstre »; the commit gate is opaque (blocking vs advisory indistinguishable, failing checks folded); duplicate-column mapping not pre-configured; plausible values not pre-filled and marked « à vérifier »; the disabled-button reason not unmissable; after a commit the loaded dossier looks lost.

## 0. Decisions and amendment map

| # | Question | Decision (rev 2) |
|---|---|---|
| A | Structure | One page, 7 zones by question (§3 A). The gate is in the flow, under the files, above the corrections (Q1: not sticky). The rev-1 separate summary zone is MERGED into the gate's « À vérifier » group (M2). |
| B | Gate | Two groups only: « Bloquant » (every ready-gating row, each with field, subject, zone link and one action) and « À vérifier » (advisory, never gates). Zone links OPEN and FOCUS the target (M1). |
| C | Pre-filled proposals | Every rev-5 default is pre-filled with « à vérifier ». The 8 blocking classes stay blocking (M6). No bulk acknowledgement (Q2). |
| D | Duplicate columns | REAL (Q3): the mapper reads the leftmost-common-column proposal through `inputFrom` / `columnOverrides`; user overrides win; when no common column exists there is NO proposal and the existing conflict stays (M3). |
| E | Continuity | Z0 is sourced from PERSISTED hypotheses on the portfolio (completion.ts:58, :67), not from the session gate (M4). `DOSSIER_PERSISTED` flag drives the wording (M7). Report lifted to App. |
| F | Fence | `EtradeInput` and `mapEtradeWorkbooks` output unchanged; additive helper and collector only (M3, DEV-1). `assemble.ts` blocking set and defaults unchanged. Engine, FX, other tabs, localStorage untouched. |
| Q1 | Sticky gate | NO. In-flow panel. |
| Q2 | Bulk acknowledgement | NO. Each « à vérifier » value stands on its row. Dropped lines keep their own pre-commit confirmation (M5). |
| Q3 | Duplicate proposal | YES. Mapper follows the proposal. Amends M3 (`design-etrade-import.md:78`) by pointer. |
| Q4 | Clear the dossier | NO. Out of scope. |

Amendment map against rev 5 (and design-etrade-import M3):

| Rev-5 / source section | Verdict | Lands in |
|---|---|---|
| rev 5 §0 U7 (summary lines), U8 (two counts) | AMENDS | §3 B (one gate, two groups) |
| rev 5 §1 goal, §3 types, §4 verdicts, §4.2 composition, §5.1-5.4 | UNCHANGED | — |
| rev 5 §4.4 two counts | AMENDS | §3 B: counts in one gate; dropped lines join the blocking group (M5) |
| rev 5 §5.5 post-commit path | AMENDS | §3 E (Z0, route, re-import caveat) |
| rev 5 §6 intro, §6.1 summary zone | REPLACES | §3 A, §3 B (the « À vérifier » group) |
| rev 5 §6.2 closed zones 1-8 | AMENDS | §3 A (order, closed state kept) |
| rev 5 §6.3 RemainingGaps | REPLACES | merged into the gate (§3 B) |
| rev 5 §6.4 counts, §6.5 horizon | UNCHANGED (§6.4 gains one gate object) | §3 B |
| rev 5 §6.6 layout | AMENDS | §3 A: gate above the fold once Z1 collapses |
| rev 5 §7.1 wave 1, §7.2 wave 2 | UNCHANGED | — |
| rev 5 §7.3 wave 3 UI regroup | REPLACED | §6 W1-W3 |
| rev 5 §7.4 wave 4 Diagnostic captions | UNCHANGED | — |
| rev 5 §8 A1-A5, A7 | UNCHANGED | — |
| rev 5 §8 A6 | REPLACED | §5 |
| rev 5 §9.2 R6 (blocker in a closed zone) | RESOLVED | §3 B: every blocker is in the open gate |
| rev 5 §10-§13 | UNCHANGED | — |
| design-etrade-import §2 l.78, M3 « resolution by user choice, never by position » | AMENDED (Q3) | §3 D; pointer in W4 |

## 1. Goal

On every import state, the Import tab names each item that blocks the commit (a blocking field, an unacknowledged failing check, an unconfirmed dropped line) with its field, its subject, a link that opens and focuses the field, and one action; « Valider l'import » is enabled exactly when that group is empty. Defaulted values are listed as « à vérifier » and never gate. After a commit, the loaded dossier stays stated and routed on the Import tab, including after a tab switch, and the statement says whether it is session-only.

## 2. Current state (grounded)

Tab inventory in render order (`src/components/import/EtradeImportView.tsx`):

| Element | Lines | Answers | Rev 2 owner |
|---|---|---|---|
| Kicker « Import E*TRADE », intro deck | `:86`, `:88` | what is this | Z1 head |
| « Charger le cas type » (CasTypeButton) | `:89` (`CasTypeButton.tsx`) | can I try demo data | Z1 (kept, not removed) |
| Demo status « Cas type chargé — N lots. Consultez l'onglet Diagnostic. » | `:91-95` (`demoLoaded` state `:48`) | did the demo load | Z1 (kept, restored) |
| PRIVACY_NOTICE | `:96`, text `src/io/importInput.ts:8` | where the files go; FX network statement | Z1, text UNCHANGED (fx-owned) |
| Post-commit « Import ajouté : … » report | `:97-104` (state `summary` `:47`) | what the commit added | replaced by Z0 (lifted to App, §3 E) |
| Three drops gl / benefit / snapshot | `:105-107`, `ImportField.tsx`, `FileIngest.tsx` | which files | Z1; collapse once admitted |
| Horizon input | `:108-111` | which horizon | Z1 |
| Horizon explanation, « Ajoutez au moins… » hint | `:112`, `:113` | why, and what is missing | Z1 |
| ImportReport (sheets, rows, header mapping) | `:116`, `ImportReport.tsx`, `HeaderMapping.tsx:51-55` (select, `Choisir` `:52`) | is my file read correctly | Z5 (closed); duplicate proposal lands here (§3 D) |
| SnapshotSelector (with `result.conflicts`) | `:117` | which holding snapshot | Z1, with its own conflicts |
| ReadFieldsZone (LotsTable, reconciliation, residuals) | `:119`, `ReadFieldsZone.tsx` | what the files say | Z5 (closed) |
| Completion slot | `:121-123` | — | Z2 onward |

Completion (`ImportCompletion.tsx`): state `:30-33` (manual answers are component-local: lost on re-import, rev 5 U9); readiness `:37-41` (`blockingCount`, `failing`, `ready = canCommit(assembled) && every failing acked`); commit `:59-62` (`report` then `reset`); mounted parts `:67` HypothesisSummary, `:68` RemainingGaps, `:69` CompletionForm, `CommitGate` below.

CommitGate (`CommitGate.tsx`): `:23` unacknowledged count; `:27` « N champ(s) bloquant(s) restant(s). »; `:28` closed `<details id="zone-checks">`; `:34` « Aucun contrôle en écart. »; `:38` Acknowledge label; `:43` « N contrôle(s) en écart à acquitter. »; `:44` button « Valider l'import ». The readiness inputs are exactly: the blocking count (`:27`), the unacknowledged failing checks (`:23`, `:43`), ; the `ready` prop itself is computed at `ImportCompletion.tsx:41`. No dropped line gates today.

Blocking classes (M6, every literal PendingField that can block; `assemble.ts`): `currentPricePerShare` (`:209`), `discountTaxedViaPayroll` (`:285`), `purchasePricePerShare` (`:286`), `marketValueAtPurchasePerShare` (`:287`), `acknowledgement` (`:363`), `qualifiedGain` (`:364`), `residual sale price <date>` (`:372`), `performanceBudgetConsumed` (`:394`). `pendingIf` (`:95`) is the only producer.

Post-commit facts:
- `App.tsx:122` mounts `EtradeImportView` only on the Import tab: its state (`summary`, entries) is lost on each tab switch. The dossier is in `usePortfolio` (`src/hooks/usePortfolio.ts:21` interface, `:39` hook), which survives.
- The header already reads the dossier (`App.tsx:76-79`): « Aucun dossier chargé » / « Dossier chargé, N lots ». Not on the Import tab, not routed.
- `usePortfolio.ts:72-84` skips an id already present.
- Hypotheses are PERSISTED: `completion.ts:58` (year entries on `RealizedGains`), `:67` (lot entries); `distinctHypotheses` dedupes by `field|subject` (`hypotheses.ts:80-86`).
- USD flag: `nonSimulableLots` (`assemble.ts:454`); guard text « Devise USD : non simulable tant que non convertie au dossier » (`LotsTable.tsx:90`), inside the read zone.

Duplicate columns (mapper):
- `etrade.ts:193-198` (`field`): one populated column → read; two populated → read only through `table.choice`; no choice → `null`.
- `etrade.ts:234-251` (`resolveDuplicates`): for each duplicated name and record type with ≥ 2 populated columns, `overrideFor` (`:225-231`) reads `ctx.overrides["<signature>::<name>"]`; if that letter is not populated for the record, `choice` is null and a conflict is pushed (`:245-247`: « two columns populated and no column override (M3) »).
- Inputs: `inputFrom(files, roles, columnOverrides, snapshot, horizon)` (`importInput.ts:215-221`, passed as `columnOverrides` at `:237`); the view passes its `overrides` state at `EtradeImportView.tsx:54` and `:56`.
- Key format: `overrideKey` (`importInput.ts:242`) = `signature::name` (lowercase), the same key `resolveDuplicates` reads (`etrade.ts:235`).
- Six sheets are opened through `openTable` (`etrade.ts:384`, `:497`, `:534`, `:631`, `:669`, `:696`). `mapEtradeWorkbooks` runs `parseGlView`, `parseBenefitView`, `chooseHolding`, `parseBenefitTypeGrants` (`etrade.ts:1192-1195`).
- design-etrade-import.md:78: M3 « resolution is by user choice, never by position »; in the sample, no duplicate is populated twice within one record type (not re-measured here; W4's golden test asserts the sample output does not change).

## 3. Settled decisions

### A. Structure — seven zones, by question

| Zone (id) | Question | Content | Open state |
|---|---|---|---|
| Z0 Dossier (`zone-dossier`) | Is my dossier still loaded? | Persisted statement + last commit report (E). Shown only when `lots` or past-sale years exist or a report exists. | open |
| Z1 Fichiers (`zone-files`) | What did I give the tool? | Kicker, intro, CasTypeButton and demo status (`:89`, `:91-95`), PRIVACY_NOTICE (`:96`), three drops (`:105-107`), horizon (`:108-113`), SnapshotSelector with its conflicts (`:117`). Once gl and benefit are admitted, ONLY the three drops collapse to « Fichiers : {n} reconnus. » + « Modifier les fichiers ». | open |
| Z2 Validation (`zone-commit`) | What blocks, where, what do I do? | The gate (B). In the flow, not sticky (Q1). | open |
| Z3 Corriger (`zone-years`, `zone-lots`, `zone-qualification`) | Where do I correct? | Qualification, lots per grant, years and residual sales (rev-5 §6.2 zones 1-3). | closed |
| Z4 Rejets et conflits (`zone-rejects`) | Which lines were dropped? | Rejected rows and kept conflicts (`ChecksReport.tsx:49-55`). | closed |
| Z5 Lecture (`zone-read`) | What do the files say? | ImportReport (headers, duplicate proposal, D), LotsTable with its USD guard (`LotsTable.tsx:90`), reconciliation, residuals. | closed |
| Z6 Facultatif et contexte | Anything optional? | OptionalFields, ContextSection (`CompletionForm.tsx:41`, `:43`). | closed |

Rev-1 zone « Synthèse » is MERGED into Z2 (B). The rev-1 zone « Éléments bloquants » above the form is removed (merged into Z2).

Empty states (named): Z0 — no line (zone absent). Z2 Bloquant — « Tout est renseigné. Vous pouvez valider l'import. » Z2 À vérifier — « Aucune valeur à vérifier. ». Z4 — « Aucun rejet, aucun conflit. » (`ChecksReport.tsx:66`, kept). Z5 residuals — « Aucun résiduel. » (`ChecksReport.tsx:33`, kept). Z3 with no lot and no past-sale year — « Aucun lot ni année à corriger. » (new). Z6 — optional fields keep their own text; ContextSection keeps « Non enregistré : … » (`ContextSection.tsx`).

Paths: Quick — Z1, then Z2 shows only the blockers, then « Valider l'import »; Z2's À vérifier group is read, not acted on. Targeted — a Z2 link opens and focuses the field (M1), back to Z2 where the count drops. Full review — open Z3-Z5.

### B. The gate (Z2): two groups, one count source

Model (M2): one gate object computed once in `ImportCompletion` from `assembled`, `failing`, `droppedLines`, `acks`: `{ bloquant: Row[], aVerifier: Hypothesis[] , ready }`. `ready = bloquant.length === 0` (replaces `ImportCompletion.tsx:41`). The readiness inputs, each with a declared group:

| Ready-gating class | Source | Group | Row content |
|---|---|---|---|
| The 8 blocking PendingField classes (M6) | `assemble.ts:209, :285-287, :363-364, :372, :394` | « Bloquant » | one row per PendingField (§3 C map) |
| Unacknowledged failing check | `CommitGate.tsx:23`, `:43`; `ImportCompletion.tsx:39` | « Bloquant » | check name, expected/actual, inline Acknowledge (`:38` label, verbatim) |
| Unconfirmed dropped line (NEW gate, M5, Q2 per-line, UX_PRINCIPLES.md:52) | `ChecksReport.tsx:49-55` (`keptConflicts`, `droppedLinesOf`) | « Bloquant » | ONE ROW PER dropped line (rejected row or kept conflict), each with its own Acknowledge checkbox (one checkbox per line, not one for the set); link to its Z4 row; key = the line label, so a changed line asks again |
| Hypothesis (defaulted value) | `assembled.hypotheses`, distinct `field|subject` (`hypotheses.ts:80-86`) | « À vérifier » | one line per (field, lot kind) with the rev-5 §6.1 copy and prefix « À vérifier : »; inventory: RSU sellable, ESPP sellable « À vérifier : {m} lots ESPP, date d'achat (fenêtres non connues) » (rev-5 §6.1:218, `HypothesisSummary.tsx:25`, `sellable-espp`), qualification, future vest price, absent vest price, ESPP discount, grant date, capital gains, residual sale prices; link to the first input of the field; NEVER gates |

- Heading of the group: « Validation bloquée : {n} élément(s) à renseigner ou à confirmer. » with `n = bloquant.length` (AC7: the only place this count appears).
- Each Bloquant row: « Bloquant — {field label}, {subject}. » + link « Renseigner dans {zone name} » (or « Voir dans {zone name} ») + the one action. File-side rows (currentPricePerShare, purchasePricePerShare, marketValueAtPurchasePerShare): NO link, « Corriger dans le fichier source : {subject}, {field}. » (no zone exists to open).
- Budget addend (`performanceBudgetConsumed`): the input stays inline in Z2 (today `RemainingGaps.tsx` `BudgetAddends`, `:38`), so it needs no link.
- Failing checks are OPEN while unacknowledged (no `<details>`, rev-1 `CommitGate.tsx:28` fold removed).
- The disabled reason is text, not a tooltip (ANTI_PATTERNS #27): the heading and the first Bloquant row are above the button, and no `title` attribute carries the reason.
- Colour: no red or oxblood (ANTI_PATTERNS #19, #20; ART_DIRECTION oxblood is reserved to the 300 k€ threshold). The group is marked by its heading word, an ink rule, and « Bloquant » as text.
- Re-import caveat (rev 5 R9, U9): a non-gating note under the À vérifier group: « Les réponses saisies ici ne sont pas conservées : un nouvel import les redemande. Un lot déjà présent n'est pas remplacé (identifiant). » (`usePortfolio.ts:72-84`).
- Button: « Valider l'import » (`CommitGate.tsx:44`), `disabled={!ready}`.

Zone links (M1): each link is a text link whose action `revealField(id)` (pure helper, DOM-side): (1) sets `open` on every `<details>` ancestor of the target; (2) focuses the target (`focus()`); (3) scrolls it into view with `behavior: "auto"` (no motion, ANTI_PATTERNS #16); (4) adds the class `outline-2 outline-ink` until the next change to that field. Targets carry ids: `field-year-{Y}-ack`, `field-year-{Y}-qualified`, `field-sale-{lotId}|{date}`, `field-discount-{lotId}`. The `href="#…"` stays as a no-JS fallback only. Rev-1 hash links did not open closed `<details>`; this replaces them.

Named link targets (each link is revealed by `revealField`; each target is an input, or a `tabIndex={-1}` row): year blocker → `field-year-{Y}-ack` / `field-year-{Y}-qualified`; ESPP discount → `field-discount-{lotId}`; residual sale → `field-sale-{lotId}|{saleDate}`; dropped line → `line-rejected-{n}` / `line-conflict-{n}` (Z4 rows); À vérifier line → `field-{field}-{first subject}` (first hypothesis of that field in `assembled.hypotheses` order); failing check → inline `ack-check-{n}` in Z2, no link; file-side gap → no link.

### C. Pre-filled proposals and the honesty of defaults

- Pre-filled with the mark « à vérifier » (one prefix on the existing kind word): « à vérifier — proposé », « à vérifier — hypothèse fiscale », « à vérifier — hypothèse ». Covers every rev-5 default: a `isQualified`, b unvested vest price, b′ vested fallback, c1 `capitalGains` (`0`), d residual sale price, e sellable date, f grant date, g discount. Notices are rev-5 §5.3, unchanged.
- The 8 blocking classes (M6) stay blocking and are never pre-filled: the year `acknowledgement` and `qualifiedGain` of an incomplete year (rev 5 §4.2, c3), `performanceBudgetConsumed` (i), the sale without any price (`residual sale price`), the ESPP discount with no proposal (`discountTaxedViaPayroll`, `:285`), and the three file-side gaps (h, j).
- Row mapping (M6): `gapRowOf(gap)` is total over the 8 classes; an unknown class is a test failure, not a silent row.
- Masking risk (rev-5 R1, unchanged): fiscal defaults are the largest class. Mitigations: the fiscal count (Z2 À vérifier line), the mark on the row (Z3), the Diagnostic caption (rev-5 A7), no auto-acknowledgement.
- Quick path needs no acknowledgement of defaults (Q2). The count is stated in the À vérifier group only.

### D. Column mapping — the mapper follows the proposal (Q3, amends M3)

Proposal rule, per duplicated header of a sheet (key `signature::name`):
1. Collect, per record type R, the populated columns P_R of the header (as `resolveDuplicates` does, `etrade.ts:238-242`), for every R with |P_R| ≥ 2.
2. If at least one R is ambiguous and the intersection of all P_R is non-empty, the proposal is the LEFTMOST column of the intersection (file order), written as a column letter. It is NOT « the first populated column » of a record: a record with one populated column needs no proposal and is outside the rule.
3. Otherwise there is NO proposal for that header. The existing conflict behaviour stays (`etrade.ts:245-247`): the field is null and a conflict is reported.
4. Records with a single populated column need no override (`etrade.ts:195-196`) and are unaffected.

The mapper reads it: `inputFrom` receives `effective = { ...proposals, ...userOverrides }` (user wins). `overrideFor` (`etrade.ts:225-231`) then returns the proposed column, which is populated for every ambiguous record by construction (step 2), so no conflict arises for that header. The snapshot identities (`holdingIdentities`) now derive with the proposals applied, so they mirror what the mapper reads — intended (review r1).

Cases (testable):
- Proposal exists, user made no choice: the value is read from the proposed column (step 2); no M3 conflict; header mapping shows « Colonne {L} (proposée) — à vérifier ».
- Proposal exists, user changed the select: the user letter is read; the mark disappears.
- No common column (step 3): no proposal; the select shows « Choisir » as today; the M3 conflict is reported in Z4 and counted as a dropped line, which gates (B, M5).
- Explicit `columnOverrides` absent from the user: the proposal alone decides. The proposal is never persisted; it is recomputed from the files (`reset()` clears user overrides, `EtradeImportView.tsx:78-82`).

Concrete code shape (additive, no `EtradeInput` change):
- `etrade.ts`: `Context` (`:201-206`) gains an optional `proposals: Record<string, string>` collector; `resolveDuplicates` (`:234-251`) fills it per step 2.
- `etrade.ts` (new, next to `mapEtradeWorkbooks` `:1189`): `proposedDuplicateColumns(input: EtradeInput): Record<string, string>`; runs the four parse entry points of `mapEtradeWorkbooks` (`:1192-1195`) with an empty overrides record and returns the collector. The letter conversion uses the existing `columnLetter` (`recognise.ts`, already imported by `HeaderMapping.tsx:1`). The derivation is a HEADER-ONLY pass, not a second full mapper run: it calls `openTable` (`etrade.ts:254-266`) for the six table openings, with their sheet names and header lists (`etrade.ts:384-696`) extracted into one shared list used by both the six call sites and the helper (mechanical; AC15 golden). It scans populated cells as `resolveDuplicates` already does and parses no lot.
- `importInput.ts` (pure, new): `withProposals(files, roles, userOverrides, snapshot, horizon)` returns `{ input, proposals }`; it calls `inputFrom` with the base record, then `proposedDuplicateColumns`, then `inputFrom` with the effective record. The proposals are memoized on the admitted files and the horizon date (`useMemo` in `EtradeImportView`, keyed on `admitted` and `horizonDate`, NOT on `overrides`): an override change re-runs the full mapper once and not the header pass; a file change re-runs the header pass once. No second full mapper run per change. `EtradeImportView` calls it (replaces the direct `inputFrom` calls `:54`, `:56`), which keeps the R4 deviation (`EtradeImportView.tsx:1`) from growing.
- `HeaderMapping.tsx`: receives `proposals`; the select value is `overrides[key] ?? proposals[key] ?? ""`; the label appends « — à vérifier » when the value comes from the proposal.

Fence: the rev-1 claim « mapper unchanged » is withdrawn. Changed: `etrade.ts` (Context field, `resolveDuplicates` collector, one new export), `importInput.ts` (one new pure function), `HeaderMapping.tsx`, `EtradeImportView.tsx`. Unchanged: `EtradeInput`, `mapEtradeWorkbooks` output for any input with no populated duplicate, and every check and conflict rule.

Fail-closed: a proposal is a proposal. It changes only which column is READ; it does not commit anything, does not clear a blocker, and does not acknowledge a check. The gate is unchanged.

### E. Post-commit continuity

- Source: `usePortfolio` (lots, `clientContext`). Z0 never reads the view's state.
- Z0 content, all counts from the persisted dossier:
  - `lots` by kind (RSU, ESPP), `clientContext.realizedGains` years.
  - Hypotheses: `distinctHypotheses([...lots.flatMap(l => l.hypotheses ?? []), ...clientContext.realizedGains.flatMap(g => g.hypotheses ?? [])])`. Grant entries are copied to each lot of their grant (completion.ts:67); the dedupe by `field|subject` counts each once. A demo dossier has none, and the line is omitted.
  - Non-simulable count: `nonSimulableLots(lots).length` (`assemble.ts:454`).
- The session gate object is NOT a source (M4). After a commit the session and persisted counts can differ only by a value the user changed after the commit; that is expected.
- Report: `report` moves from the view to `App` (`App.tsx` state, passed through `completionSlot` at `EtradeImportView.tsx:122`). The report shows, in Z0: added lots and years, skipped ids, dropped lines (rev-1 `:99-102` wording kept). A commit that adds no lot says « Aucun lot ajouté : identifiant(s) déjà présent(s). » (AC13).
- Route: « Voir le diagnostic » sets the active tab (`App.tsx:41` `setActiveTab`); no URL (ANTI_PATTERNS #25).
- Session statement (M7): Z0 receives `persisted: boolean` from a named constant `DOSSIER_PERSISTED = false`, exported from `usePortfolio.ts` (new export). Wording by that boolean: false → « Session seule : un rechargement de la page efface ce dossier. »; true → « Enregistré sur cet appareil. » (proposal). localStorage (TODO Phase 2, `TODO.md:51`) flips the constant and lands inside `usePortfolio`; the UI reads the flag only.
- Re-import (rev 5 U9): Z0 adds « Un nouvel import ne remplace pas un lot déjà présent. » when `lots.length > 0`.

### F. Scope fence (DEV-1 covers the mapper path)

In scope: `EtradeImportView.tsx` (Z1 collapse, Z0 slot, lifted report, `withProposals`); `ImportCompletion.tsx` (gate object, readiness `:41`); `CommitGate.tsx` (rewritten as Z2); `RemainingGaps.tsx` (merged, `GapLines` and `BudgetAddends` kept inline); `HypothesisSummary.tsx` (À vérifier group, `:20` `summaryLines`, `:33` blocking line removed, `:46` empty state); `CompletionFields.tsx` (`NumberEntry` and `Acknowledge`: optional `id` prop, additive); `LotCorrections.tsx`, `YearsAndSales.tsx` (marks, ids); `ChecksReport.tsx` (rejects row ids); `HeaderMapping.tsx`; `importInput.ts` (`withProposals`); `etrade.ts` (Context collector, `resolveDuplicates`, `proposedDuplicateColumns`); `App.tsx` (report state, Z0 props, route); `usePortfolio.ts` (`DOSSIER_PERSISTED`).
Unchanged: `PRIVACY_NOTICE` (`importInput.ts:8`, byte-identical); `EtradeInput`; `mapEtradeWorkbooks` output for inputs without a populated duplicate; `assemble.ts` defaults and blocking set; `hypotheses.ts` defaults and notices (the mark prefix is in components); `src/engine/*`; FX; Diagnostic, Runway, Optimiseur; `ContextForm`; `SPEC.md`.

## 4. Screen copy (French; « » = proposal pending user review)

- Z0: « Dossier chargé : {n} lot(s) RSU, {m} lot(s) ESPP, {k} année(s) de plus-values. » · « {h} valeur(s) à vérifier, dont {f} à effet fiscal. » (omitted when h = 0) · session note (C/E) · « Un nouvel import ne remplace pas un lot déjà présent. » · after commit: « Import ajouté : {a} lot(s) RSU, {b} lot(s) ESPP. » / « Aucun lot ajouté : identifiant(s) déjà présent(s). » · USD: « {x} lot(s) USD : non simulable tant que non convertie au dossier. » · action « Voir le diagnostic ».
- Z1: « Fichiers : {n} reconnus. » · « Modifier les fichiers ». The demo status and PRIVACY_NOTICE are unchanged.
- Z2 heading: « Validation bloquée : {n} élément(s) à renseigner ou à confirmer. » · row: « Bloquant — {field label}, {subject}. » · links: « Renseigner dans {zone} » or « Voir dans {zone} » · file-side: « Corriger dans le fichier source : {subject}, {field}. » · failing row: « {check}: attendu {x}, relevé {y}, écart. » + « J'ai pris connaissance de cet écart. » (verbatim, `CommitGate.tsx:38`) · dropped row, one per line: « Ligne rejetée : {label}. » or « Conflit : {subject}. » + « J'ai pris connaissance de cette ligne. » · empty: « Tout est renseigné. Vous pouvez valider l'import. » + « {h} valeur(s) à vérifier seront enregistrées comme hypothèses. » · group « À vérifier » heading, lines « À vérifier : {n} lots RSU, vest + 365 jours (restriction du plan) » (rev-5 §6.1 wording) · empty: « Aucune valeur à vérifier. » · button « Valider l'import ».
- Z3 marks: « à vérifier — proposé », « à vérifier — hypothèse fiscale », « à vérifier — hypothèse » (rev-5 notices unchanged). Empty: « Aucun lot ni année à corriger. »
- Z5 header select: « Colonne {L} (proposée) — à vérifier ».
- Removed copy: « {n} champ(s) bloquant(s) restant(s). », « {n} contrôle(s) en écart à acquitter. », « Aucun élément bloquant. », « Aucune hypothèse ni blocage. ».

## 5. Acceptance criteria (testable)

- AC1 Placement: `#zone-commit` renders after Z1 and before Z3 in DOM order, has no `<details>` ancestor and no sticky/fixed class.
- AC2 Reveal (M1): clicking the link of a year blocker: every `<details>` ancestor of `field-year-{Y}-ack` has `open`; the field is `document.activeElement`; it carries the highlight class. Real-layout visibility is a manual check at 1440×900 (W3).
- AC3 Reason text: with `ready === false`, the heading (exact string, §4) and the first Bloquant row are in the DOM; no element of the gate has a `title` attribute.
- AC4 Failing checks open: with ≥ 1 unacknowledged failing check, its row is reachable with no closed ancestor.
- AC5 Groups (M2): exactly two group headings « Bloquant » and « À vérifier ». `bloquant.length` equals blocking PendingField count + unacknowledged failing checks + the number of unacknowledged dropped lines (one row each). « À vérifier » rows never change `disabled`. No red or oxblood token inside Z2.
- AC6 Empty state: zero Bloquant rows → « Tout est renseigné. Vous pouvez valider l'import. » and enabled button; zero hypotheses → « Aucune valeur à vérifier. ».
- AC7 One count source: the string « élément(s) à renseigner ou à confirmer » appears once on the screen; its number equals `bloquant.length`.
- AC8 Defaults never block: applying every default class (rev-5 a, b, b′, c1, d, e, f, g) leaves the blocking list identical to rev 5 on the clean fixture and on the real composition (rev-5 A1, A2).
- AC9 Marks: every defaulted value row has the text « à vérifier » beside the value; fiscal rows also show « hypothèse fiscale ».
- AC10 Duplicate, end-to-end (Q3): a fixture sheet with a duplicated header populated in columns A and B of the same record type, and A's value in the mapped field. Assert: (a) `proposedDuplicateColumns(input)` maps `signature::name` to `"A"`; (b) `mapEtradeWorkbooks(withProposals(...).input)` reads A's value with no M3 conflict; (c) with user override `B`, B's value is read; (d) with no proposal (a column with no common first column) the conflict is reported and the field is null. The golden test asserts the samples' output does not change.
- AC11 Persisted sourcing (M4): after a commit, Z0's hypothesis count equals `distinctHypotheses` over the stored lots and realized-gain entries; the same numbers after switching to Diagnostic and back.
- AC12 Route: « Voir le diagnostic » sets the active tab to Diagnostic; `location` unchanged.
- AC13 Skipped-only commit: a commit whose ids all exist shows « Aucun lot ajouté : identifiant(s) déjà présent(s). ».
- AC14 Flag (M7): Z0 rendered with `persisted={false}` shows « Session seule : un rechargement de la page efface ce dossier. »; with `persisted={true}` shows « Enregistré sur cet appareil. » and not the session sentence. The test passes the prop; it does not grep sources.
- AC15 Fence: `EtradeInput` type unchanged; `mapEtradeWorkbooks` output unchanged for an input with no populated duplicate (golden); the diff of `etrade.ts` adds only the Context field, the collector lines in `resolveDuplicates`, and `proposedDuplicateColumns`.
- AC16 Closed state: Z3, Z4, Z5, Z6 carry no `open` attribute on first render.
- AC17 Copy: every string of §4 appears verbatim where listed; `PRIVACY_NOTICE` equals `importInput.ts:8` (identity test).
- AC18 Composition (M6): a synthetic `AssembledImport` with one PendingField per blocking class (the 8 of §2) renders one Bloquant row per entry; `gapRowOf` throws in tests for an unmapped class.
- AC19 Dropped lines (M5, Q2 per-line): each dropped line is one Bloquant row with its own Acknowledge checkbox; `ready` is false until EVERY such checkbox is checked; a line whose label changes re-asks its own checkbox (key = the line label); a line that disappears drops its row.
- AC20 Tests: `npm test` and typecheck green. Assertions naming removed copy or folded checks are REWRITTEN in the wave that removes them (list in §8), never deleted.

## 6. Waves (each green and committable)

- W1 — Gate (pains 1, 3). Gate object in `ImportCompletion`; `CommitGate` rewritten as Z2 with the two groups, rows, links, reveal (`revealField`), the dropped-line Acknowledge (new gate class), file-side rows; `RemainingGaps` folded (`BudgetAddends` kept); `HypothesisSummary` reduced to the À vérifier group; `gapRowOf` and the composition test (AC18). Covers AC1-AC8, AC19. Callers: `checkKey` (`CommitGate.tsx:7`, imported by `ImportCompletion`), `summaryLines` (`HypothesisSummary.tsx:20`). Rewrites: `ImportCompletion.test.tsx:45` (`Aucun contrôle en écart.`), `import.test.tsx` count and fold assertions.
- W2 — Continuity (pain 4). `DOSSIER_PERSISTED` in `usePortfolio.ts`; Z0 in `App`; report lifted from `EtradeImportView` (`:47`, `:97-104` removed); demo status `:91-95` and PRIVACY_NOTICE `:96` UNTOUCHED; route; skipped-only copy; re-import note. Covers AC11-AC14.
- W3 — Layout and marks (pains 1, 2). Z1 collapse; Z3-Z6 order and closed state (`CompletionForm.tsx:35-43`); « à vérifier » marks (`LotCorrections.tsx:26`, `YearsAndSales.tsx`); ids on fields (`CompletionFields.tsx` `NumberEntry` `:9-30`, `Acknowledge` `:55`). Covers AC9, AC16, AC17. Manual check: AC1 and the gate above the fold at 1440×900 with Z1 collapsed.
- W4 — Duplicate proposal (pain 3, Q3). `etrade.ts`: Context collector, `resolveDuplicates` fill, `proposedDuplicateColumns`, with `.md` and tests (AC10, AC15); `importInput.ts` `withProposals`; `HeaderMapping` select value and mark; `EtradeImportView` calls `withProposals`. Dependency: none on W1-W3; may land before them. DEV-1 recorded in the commit.
- W5 — Docs. Pointers: rev 5 (§6, §7.3, §8 A6 already added in attempt 2; add §6.1 and §6.3 pointers to the Z2 section here); `design-etrade-import.md` §2 l.78 (M3) AMENDED pointer to this document §3 D; `.md` companions for new components. `INPROGRESS.md` and `TODO.md:48` are the orchestrator's.

## 7. Deviations (RULES protocol) and risks

- DEV-1 (Q3, amends M3): the mapper reads a leftmost-common-column proposal when no user override exists. Reason: real pre-configuration requested by the user; visible (« à vérifier »), overridable, and the mapper reads only the inputs it is given. Scope: `inputFrom` / `columnOverrides` path (`importInput.ts:215-237`, `EtradeImportView.tsx:54-56`), the additive `etrade.ts` helper and collector (`:201-206`, `:234-251`, `:1189`), `HeaderMapping`, tests. Reviewer accepts or refuses.
- DEV-2 (pre-existing, not widened): SPEC.md D12 says remaining gaps are « completed by HAND … never invented » (`SPEC.md:149`); rev-5 defaults already exceed it; this design adds no new invented value. SPEC pointer in a later docs pass.
- DEV-3 (R4): `EtradeImportView` already carries the R4 deviation (`:1`). W4 moves the input computation into `withProposals`; W2 removes the status block; no growth.
- R-1 Gate moved up: longer first screen; mitigated by the Z1 collapse; manual check W3.
- R-2 Report lifted to App: one more state in App; no effect in the engine.
- R-3 Duplicate proposal (rewritten): the proposal is applied only when a column is populated in every ambiguous record of the header (§3 D step 2). When no such column exists there is no proposal and the existing conflict is reported, counted as a dropped line, and gates until confirmed (AC19). A wrong-but-populated proposal stays visible as « à vérifier » in Z5 and in the header select; the user changes it, and the value shows in Z3 and Z5.
- R-4 Plausible defaults mask errors: rev-5 R1, unchanged; marks on each row, Z2 À vérifier line, Diagnostic captions.
- R-5 Session-only loss on reload: stated by Z0 (M7); not fixed (TODO.md:51).
- R-6 « Unmissable » is a judgement: AC1-AC4 make it testable; the 1440×900 view is manual.

## 8. Blast radius

- Callers: `ImportCompletion` (`App.tsx:127-134`); `EtradeImportView` (`App.tsx:124`); `checkKey` (`CommitGate.tsx:7`); `summaryLines` (`HypothesisSummary.tsx:20`); `RemainingGaps` (`ImportCompletion.tsx:68` only); `inputFrom` (`EtradeImportView.tsx:54,56`, `holdingIdentities` `:54`); `Context` constructors (`etrade.ts:717`, `:1191`, new helper).
- Tests touched: `ImportCompletion.test.tsx` (`:45`), `import.test.tsx` (count and fold assertions), `CompletionFields.test.tsx` if `NumberEntry` gains an id prop (additive).
- Data: none persisted (`usePortfolio.ts:38` in-memory). No migration. Rollback: revert the wave's commit; W4 is separable (its helper and collector are additive).

## 9. Open questions

None blocking. Q5 (base revision rev 4 vs rev 5) is a record correction only: this document uses rev 5. Q1-Q4 are decided (§0).

## 10. Verification log (attempt 2.2)

Citations re-read after editing. Corrected from rev 1: `EtradeImportView` intro `:86-88`, demo `:89-95` (kept), privacy `:96`, report `:97-104`, horizon `:108-113`; `ImportCompletion` RemainingGaps `:68`; `assemble.ts` blocking classes `:209, :285-287, :363-364, :372, :394`; `HeaderMapping.tsx:51-55`; `CommitGate.tsx:7, :23, :27, :28, :34, :38, :43, :44`; `HypothesisSummary.tsx:20, :33, :46`; `ChecksReport.tsx:33, :49-55, :66`; `etrade.ts:193-198, :225-231, :234-251, :1192-1195`; `importInput.ts:8, :215-237, :242`; `completion.ts:58, :67`; `hypotheses.ts:80-86`; `usePortfolio.ts:21, :39, :72-84`; `App.tsx:41, :76-79, :122`.
