# E*TRADE import completion — UX and default-values contract (D12 follow-up), rev 5

Status: design contract, rev 5 (attempt 1.5: RSU sellable default upgraded to vest + 365 days, verified on the user's exports; dedicated wave, §13; attempt 2.3: round-2 review conditional GO closed — N1–N11 and the citation slips, see §12) · Date: 2026-11-30 · Scope (ALL touched files): io — `src/io/assemble.ts` (precedence, defaults, `hypotheses`, the blocking list), `src/io/completion.ts` (commitPayload, summaryOf, comment at :46), `src/io/importInput.ts` (RESIDUAL_LABEL, labels), new `src/io/hypotheses.ts` (+ `.md`, `.test.ts`); types — `src/types/domain.ts` (D2: `HypothesisEntry`, `HypothesisField`, optional fields on `LotCommon` and `RealizedGains`); tests — `src/io/assemble.test.ts`, `src/io/completion.test.ts`, `src/components/import/ImportCompletion.test.tsx`, new `src/io/__fixtures__/cleanDossier.ts` (+ `.md`); components — `src/components/import/*` (ImportCompletion, CompletionForm, LotBlockingFields → split, QualifiedGrants → rewritten, YearsAndSales, CommitGate, ChecksReport, TrackedCell, UsdFigure, LotsTable, EtradeImportView, new `formEntries.ts`); wave 4 — `src/components/Diagnostic.tsx`, `src/components/LotTable.tsx`. amended 2026-11-30: `src/io/etrade.ts` (mapper: sellable = First Sellable Date only); `EtradeInput` unchanged.
Contract amended: `docs/design-etrade-import.md` — by POINTERS in §11 (that document is NOT edited).
Data rule: no client row, lot value or identifier is cited. File facts are counts or column names. Counts were taken on the local, git-ignored `samples/etrade/` by reading the cell grid; no value was printed.
Verification status: every code and doc citation was re-read in attempt 2.3. The real-dossier composition (§4.2) is derived by reading the code path, NOT executed; wave 1 asserts it (A2).

## 0. Decisions at a glance

| # | Question | Decision (one line) |
|---|---|---|
| U1 | Blocking contract | Only what the files cannot supply stays blocking: a past-sale price or acquisition value missing from the files for a pre-horizon sale (year incomplete, budget addend), a null ESPP purchase price or market value, no snapshot price at all, a rejected required view. The failing-check acknowledgement is separate (§4.4). |
| U2 | Keystone | One entry type `HypothesisEntry { subject, field, kind, fiscal, notice }` with `field: HypothesisField` (a union) in `src/types/domain.ts`; `AssembledImport.hypotheses` is typed with it (§3). |
| U3 | Counting and persistence | Count = distinct (field, subject) pairs. A grant-subject entry (isQualified) is attached to EVERY lot of its grant, so it persists with each lot (§5.4). |
| U4 | Precedence | For the exposed fields: USER entry > MAPPER value > DEFAULT (§5.1). Assembler signature unchanged. |
| U5 | Fiscal defaults | Vest price (b, including the vested no-source fallback), payroll discount (g), residual sale price (d) and qualification (a) are FISCAL. The summary names them (§4, §6). |
| U6 | Expected blockers, real dossier | 3 blocking entries after defaults: the incomplete year's `qualifiedGain`, that year's `acknowledgement`, one lot's `performanceBudgetConsumed`. A2 asserts the composition, not just the count (§4.2). |
| U7 | Summary | One line PER HYPOTHESIS KIND with its count; the sellable lines split by lot kind (RSU: observed plan restriction; ESPP: blackout caveat, §13); fiscal lines named; each line links to its zone (§6.1). |
| U8 | Two counts at commit | Blocking count (data) and failing-check acknowledgement count are separate, both shown (§4.4). |
| U9 | Post-commit correction | Imported lots are read-only; correction = remove the lot, then re-import; manual answers are NOT persisted (§5.5). |
| U10 | Waves | 4 waves, each green and committable. The assembler contract and its pinned tests (including `completion.test.ts:64` and `ImportCompletion.test.tsx`) are rewritten in WAVE 1 (§7.1, N2). |

## 1. Goal

Once the three files are admitted, the CGP is asked only for what the files cannot supply and that the defaults cannot honestly provide: every other missing value is a named default with its notice, listed in the summary. The commit is enabled when the blocking entries are zero and the failing checks are acknowledged.

Verifiable form: on the clean fixture (built in wave 1, §8) the vested tranche carries a PRICED past sale, so `canCommit === true` with zero manual input is meaningful; every default appears as one hypothesis entry with its notice; the blocking entries are zero. On the REAL dossier (default horizon = today, default snapshot = `identities[0]`, `EtradeImportView.tsx:57`), the blocking entries are exactly the 3 of §4.2, each asserted by field and subject (A2).

## 2. Current state (grounded)

- Blocking today: §7.4 step 7 (`design-etrade-import.md:299`, header); its sub-items a–g are at `:300`–`:306`; the optional line is `:307`; step 8 is `:308`. Enforcement: `assemble.ts:260-262` (`canCommit`), `:265-267` (`committedLots`).
- Mapper proposals the assembler ignores today:
  - Unvested vest price: `vestPriceOf` puts the canonical account price in `proposal` (`src/io/etrade.ts:866`); the assembler blocks until accepted (`assemble.ts:84-90`, `rsuPrices`).
  - Vested lot with no price source: `value` null, `proposal` null (`etrade.ts:877`, "no vest price source"). Blocking today (`assemble.ts:84-90`).
  - Discount: the mapper proposes `true` when the contribution source is not `Employee Contribution` (`etrade.ts:953-956`); blocking until accepted (`assemble.ts:152`, `:164`).
- Mapper value wins over the user where the user can correct: `assemble.ts:86` (`valueOrNull(parsed.vestPricePerShare) ?? accepted`), `:93` (`valueOrNull(sellable) ?? manual.sellableFromByLot`), `:152` (`valueOrNull(parsed.discountTaxedViaPayroll) ?? accepted`). Changed in §5.1.
- `isQualified` has no source: the mapper sets `manual-required` with no proposal (`etrade.ts:908`). The m-QP display-only rule is `design-etrade-import.md:78`; the BenefitHistory mapping is `:87`. Real-file check: on G&L_Expanded the column is empty for all 25 RS rows (ESPP rows: 0 of 13); BenefitHistory carries it on the ESPP sheet only (10 of 32 populated), with no RS column.
- `isQualified` does not feed the year gain: `realizedGainsOf` uses acquisition FMVs only; the engine reads `isQualified` for the basis cap (`src/engine/gains.ts:15-17`).
- Year incompleteness (N5, precise): `realizedGainsOf` returns a line's gain as `null` when EITHER the sale price is null OR the acquisition FMV of its lot is null (`src/io/etrade.ts:1166`, `acquired === null`); a year is incomplete when any of its lines is null (`etrade.ts:1167`). The acquisition FMV comes from the MAPPER's lot value (`acquisitionOf`, `etrade.ts:1181`). The assembler does NOT recompute a year: `realizedOf` keeps the mapper's verdict and takes `qualifiedGain` from the mapper or from the manual entry (`assemble.ts:190-195`). So a canonical fallback on the lot (verdict b, N8) does not make an incomplete year complete.
- Residuals: a pre-horizon unassigned sale is `derived-residual` with price `null` (`etrade.ts:1023`, `date < horizon`); a post-horizon one is `manual-price` (same line). The residual line makes its year incomplete (`etrade.ts:1166`) and its lot's budget unpriced (`assemble.ts:237`).
- ESPP sellable is always `manual-required` (`etrade.ts:947`). The holding files carry RSU rows only (0 ESPP plan-type mentions in the Blocked and Unvested sheets, both snapshots).
- RSU sellable precedence is in the mapper and is First Sellable Date only (`etrade.ts:843-848`); blank → `manual-required`, and the assembler default applies (vest + 365 RSU, purchase date ESPP).
- `capitalGains`: manual slot on every year (`etrade.ts:1175`; open item c, `design-etrade-import.md:319`). The only reader is the finiteness check `validate.ts:89`; no engine formula reads it.
- Post-horizon residual: blocking today (`design-etrade-import.md:179`; `assemble.ts:salePending`, `:213-216`).
- Fiscal reach of the vest price (N3): the acquisition basis of an RSU sale (`src/engine/gains.ts:17`, `rsuBasisPerShare`), the non-qualified vest-time gain (`gains.ts:37-38`, `nonQualifiedVestGain`), the D19 performance base (`src/engine/cession.ts:11`). Fiscal reach of the sale price: the PFU gain of a sale (`gains.ts:48-56`, `capitalGainOnSale`).
- Grant date: BenefitHistory (`etrade.ts:906`); absent → `manual-required`. The only engine read is the ISO check at `validate.ts:32`.
- FX: `requiredRateDates` asks for the acquisition date, which for an unvested lot is the FUTURE vest date (`src/fx/pairs.ts:10-16`); a future date is excluded with `REASON_FUTURE_DATE` (`src/fx/convert.ts:23`, `:39-40`).
- Stale copy against the FX design (conversion at the view, per date, `convert.ts:46-53`): `UsdFigure.tsx:59` (« le taux sera pris à la validation »); the `LotsTable.tsx` refused note (« la conversion FX se fait à l'ajout »).
- Domain `Lot` has no provenance (`src/types/domain.ts:12`, `LotCommon`). The store is in-memory (`src/hooks/usePortfolio.ts:38`); `commitImport` skips an id already present (`usePortfolio.ts:72-84`); `removeLot` exists (`usePortfolio.ts:60`).
- Commit report: `ImportCompletion.tsx:49-50` filters `payload` by `added` (`outcome.added`); `summaryOf` is called there; the summary renders at `EtradeImportView.tsx:98-104`. Summary fields already present: `skippedLotIds`, `skippedYears`, `rsuLots`, `esppLots`, `sales`, `realizedYears`.
- LotsTable: computes its own `assembleEtradeImport(result, {}, RULES)` at `LotsTable.tsx:57`; rendered in the preview at `EtradeImportView.tsx:119`.
- Read-zone components: `ChecksReport.tsx` (réconciliation, résiduels, rejets et conflits; `RESIDUAL_LABEL` import at `:2`); `TrackedCell.tsx:19-23` (`à saisir` + proposition).
- Pinned tests: `assemble.test.ts:137-277`, `completion.test.ts:64`, `ImportCompletion.test.tsx:46-130`. `src/io/__fixtures__/` holds only `xlsxWriter.ts` (+ `.md`): no clean-dossier fixture exists.

## 3. Keystone type, vocabulary and counting rule

### 3.1 The shape (in `src/types/domain.ts`)

```ts
// The hypothesis fields: exhaustive over the verdicts of §4 that default (a, b, c1, d, e, f, g, and the vested fallback).
export type HypothesisField =
  | "isQualified"
  | "vestPricePerShare"
  | "capitalGains"
  | "residualSalePrice"
  | "availableFromDate"
  | "grantDate"
  | "discountTaxedViaPayroll";

export interface HypothesisEntry {
  // Counting unit (§3.3): a lot id ("<grant>:<vestDate>" or "ESPP:<purchaseDate>"), a grant number (isQualified),
  // a year ("2023"), or a sale key ("<lotId>|<saleDate>").
  subject: string;
  field: HypothesisField;
  // "hypothese": chosen by a default rule. "propose": the mapper's own proposal from the files.
  kind: "hypothese" | "propose";
  // True when a wrong value changes the simulation's tax treatment (§4).
  fiscal: boolean;
  // French notice (§5.3).
  notice: string;
}
```

- `LotCommon` gains `hypotheses?: HypothesisEntry[]`; `RealizedGains` gains `hypotheses?: HypothesisEntry[]` (year entries, subject = year).
- `AssembledImport.hypotheses: HypothesisEntry[]`.

### 3.2 One vocabulary for ids (N7): field ids of the blocking side

Blocking gaps keep their `PendingField` strings (`assemble.ts:204-215`, UI matches them). The mapping to one vocabulary:

| Blocking entry (PendingField.field) | Subject | Vocabulary id | Blocking? |
|---|---|---|---|
| `acknowledgement` | `year YYYY` | `yearAcknowledgement` | yes (year) |
| `qualifiedGain` | `year YYYY` | `yearQualifiedGain` | yes (year) |
| `performanceBudgetConsumed` | lot id | `budgetAddend` | yes (lot) |
| `residual sale price <date>` | lot id | `residualSalePrice` (sale key `<lotId>\|<date>`) | NO after this design (hypothesis) |
| `capitalGains` | `year YYYY` | `capitalGains` | NO after this design (hypothesis, D3) |
| `isQualified` | grant number | `isQualified` | NO after this design (hypothesis) |
| `vestPricePerShare` | lot id | `vestPricePerShare` | NO after this design (propose / hypothesis) |
| `availableFromDate` | lot id | `availableFromDate` | NO after this design (propose / hypothesis) |
| `grantDate` | lot id | `grantDate` | NO after this design (hypothesis) |
| `discountTaxedViaPayroll` | lot id | `discountTaxedViaPayroll` | NO after this design (propose) |
| `purchasePricePerShare`, `marketValueAtPurchasePerShare`, `currentPricePerShare` | lot id | same | yes (file-side, §4 h, j) |

The `HypothesisField` union (§3.1) is the set of the NOT-blocking ids. The blocking ids are used only by the blocker list (§6.3). `PendingField.field` strings are not renamed in this design.

### 3.3 Counting rule

- Count = number of DISTINCT (field, subject) pairs in `AssembledImport.hypotheses`. The summary counts this list. Persisted copies (§5.4) are never counted again.
- `isQualified`: subject = grant number, so ONE entry per grant. The entry exists while the answer is the default. Answering the grant removes the entry. The unit is the grant either way.
- `availableFromDate`, `vestPricePerShare`, `discountTaxedViaPayroll`, `grantDate`: subject = lot id, one entry per lot (`ManualInputs` keys them by lot id: `sellableFromByLot`, `grantDateByLot`).
- `residualSalePrice`: subject = sale key. `capitalGains`: subject = year.
- `fiscal` is counted with the same rule; the summary names fiscal lines.

### 3.4 Waves consume this shape

Wave 1 produces `hypotheses`; wave 2 persists it (§5.4) and counts it in `ImportSummary`; wave 3 groups it for the summary zone; wave 4 renders it. No wave declares a second shape.

## 4. Verdicts per §7.4.7 item

Rule: a field stays blocking only when no honest default exists. A default that could be wrong in a way the file cannot reveal is a hypothesis. A past-sale value is not in the files and no proxy is honest.

| §7.4.7 item | Verdict | Default (kind, fiscal) | Why |
|---|---|---|---|
| a. `isQualified` per grant | DEFAULT | `false` (`hypothese`, FISCAL) | Column empty in the real files (§2); changes the basis cap (`gains.ts:15-17`). |
| b. unvested vest price | DEFAULT | canonical account price (`propose`, FISCAL) | The mapper's proposal (`etrade.ts:866`). Feeds the acquisition basis (`gains.ts:17`, `:55`), the non-qualified vest-time gain (`gains.ts:37-38`), the D19 base (`cession.ts:11`). |
| b′. vested lot with no price source | DEFAULT | canonical account price (`hypothese`, FISCAL) | `etrade.ts:877`: no source at all. Same fiscal reach as b; the kind is `hypothese` because the mapper proposed nothing (N8). |
| c1. `capitalGains` per year | DEFAULT (approved, D3) | `0` (`hypothese`, not fiscal, « sans effet ») | No engine reader (§2). Editable. |
| c2. `qualifiedGain` complete year | NO CHANGE | derived | Computed by the mapper (`etrade.ts:1162-1180`). |
| c3. `qualifiedGain` + `acknowledgement` of an incomplete year | BLOCKING | none | The year is incomplete when a pre-horizon line lacks its sale price OR its acquisition FMV (`etrade.ts:1166`). The assembler does not recompute the year (§2). |
| d. post-horizon residual sale price | DEFAULT | canonical account price (`hypothese`, FISCAL) | The price of a simulated sale: PFU gain (`gains.ts:48-56`). Supersedes the blocking of `design-etrade-import.md:179`. |
| e. sellable date | DEFAULT | blocked-row date when present (`imported`, mapper); else vest + 365 days (RSU, H44, observed on 29 of 29 populated tranches) or purchase date (ESPP, no restriction recorded) (`hypothese`, not fiscal) | Precedence in the mapper (§2). Blackout windows deferred (§10); the RSU default is specified in §13. |
| f. grant date | DEFAULT (approved, Q-C) | earliest vest date of the same grant (`hypothese`, not fiscal) | No engine formula reads it. |
| g. `discountTaxedViaPayroll` | DEFAULT | mapper proposal `true` (`propose`, FISCAL) | Excluded from gross income when true (`validate.ts:83-84`). |
| h. ESPP purchase price or market value null | BLOCKING (file-side) | none | Critical purchase value. Rare: the BenefitHistory fallback covers it. |
| i. unpriced pre-horizon budget part | BLOCKING | none | `assemble.ts:237`: a past sale's price. |
| j. no snapshot price at all | BLOCKING (file-side) | none | Holding files absent or price-less. |
| optional fields | UNCHANGED | empty | `design-etrade-import.md:307`. |

### 4.1 Mechanism of the pre-horizon residual (one residual, three blocking entries)

A pre-horizon unassigned sale becomes a `derived-residual` line with price `null` (`etrade.ts:1023`). That line:
- makes its year INCOMPLETE (`etrade.ts:1166`), so `realizedPending` emits two blocking entries for the year: `qualifiedGain` and `acknowledgement` (`assemble.ts:204-208`);
- makes its lot's pre-horizon quantity partly unpriced, so `applyBudget` emits one blocking entry `performanceBudgetConsumed` (`assemble.ts:237`).

### 4.2 Expected blocking entries on the real dossier (N5: composition, not only count)

- Year 2023 (the year with the pre-horizon residual): `qualifiedGain` (1) and `acknowledgement` (1). Both are year entries.
- One lot: `performanceBudgetConsumed` (1), the lot holding the residual.
- Total: 3. The composition is asserted by (field, subject) in A2.
- Every other field is a default (no blocking entry). In particular no vested lot lacks a price source: if the real dossier has one, the composition changes, A2 fails, and the wave stops.

### 4.3 Status of this number

Derived by reading the code path of §4.1. Not executed in this round. The residual count and the year set of the real dossier are NOT re-derived here. A2 asserts them on the real dossier (§8).

### 4.4 Two counts at the commit (N6)

- The 3 blocking entries of §4.2 EXCLUDE the failing-check acknowledgements (k): those are a separate, integrity-only gate (`CommitGate`, « Contrôles en écart », its own message).
- The year `acknowledgement` of §4.2 is a blocking DATA entry (the incomplete year, `assemble.ts:204-208`), not a failing-check acknowledgement. It is in the 3.
- The summary shows both numbers: « {b} élément(s) bloquant(s) » and « {a} contrôle(s) en écart à acquitter ». The commit needs both to be zero.

## 5. Carrying defaults

### 5.1 Precedence (B5) — a behaviour change of the assembler

For the fields the correction UI exposes (sellable date, discount, vest price): USER entry > MAPPER value > DEFAULT.
- vest price: `accepted ?? valueOrNull(parsed) ?? canonical` (today `assemble.ts:86` is `mapper ?? accepted`);
- sellable: `manual.sellableFromByLot ?? valueOrNull(sellable) ?? vest + 365 days (RSU) / purchase date (ESPP)` (today `assemble.ts:126-132`, §13);
- discount: `manual.discountTaxedByLot ?? valueOrNull(parsed) ?? proposal` (today `:152`).
Signature unchanged. A user entry removes the hypothesis mark of that field. The mapper is untouched. Listed in §11.

### 5.2 Kinds (N8 complete)

- `propose` — the mapper's own proposal from the files: (b) the unvested vest price (`etrade.ts:866`), (g) the discount proposal (`etrade.ts:953-956`).
- `hypothese` — chosen by a default rule: (a) isQualified, (b′) the vested lot with no price source (`etrade.ts:877`), (c1) capitalGains, (d) residual sale price, (e) sellable fallback, (f) grant date.
- Fiscal: (a), (b), (b′), (d), (g). Not fiscal: (c1), (e), (f).
- Labels: `proposé` (propose), `hypothèse` (hypothese). `importé` and `dérivé` are unchanged. The mapper's `FieldStatus` (`etrade.ts:13`) is NOT extended.

### 5.3 Notice copy (French)

- a: « Qualification non connue : attribution traitée comme non qualifiée (hypothèse fiscale). Modifiable. »
- b: « prix proposé = valeur comptable actuelle, pas un prix de vest ; base de calcul fiscale. Modifiable. »
- b′: « Aucun prix de vest dans les fichiers : valeur comptable actuelle appliquée (hypothèse fiscale). Modifiable. »
- c1: « Plus-values en capital non calculées par l'import : 0 proposé, sans effet sur la simulation actuelle. Modifiable. »
- d: « Prix de vente futur = valeur comptable actuelle, pas un prix de vente attendu (hypothèse fiscale). Modifiable. »
- e-RSU: « Disponible à partir du : vente possible un an après l'acquisition (vest + 365 jours), restriction du plan observée sur vos exports — modifiable. »
- e-ESPP: « Disponible à partir du : date d'achat proposée ; aucune restriction enregistrée dans vos exports, fenêtres de vente non connues — modifiable. »
- f: « Date d'attribution non trouvée : première date d'acquisition proposée. »
- g: « Rabais ESPP supposé soumis à la paie (hypothèse fiscale). Modifiable. »

### 5.4 Persistence after commit (D2, W2, W3; N1 grant entries)

- Lot entries: `commitPayload` sets `LotCommon.hypotheses` for each committed lot to the assembled entries whose subject is that lot id, OR that lot's sale keys, OR that lot's GRANT (for `isQualified`). A grant entry is therefore persisted on EVERY lot of its grant (N1). Both kinds persist (`propose` and `hypothese`, W2).
- Year entries: the `capitalGains` entries ride `RealizedGains.hypotheses` through `mergeRealizedGains` (`completion.ts:92`, the object is kept). Diagnostic does not show realizedGains: the year marker stays visible in the completion summary only (W3, stated).
- Diagnostic (wave 4) shows « hypothèses du lot : … » with kinds and the fiscal marker, from `LotCommon.hypotheses`.
- The engine does not read `hypotheses` (no reader in `src/engine`). `convertFields` spreads the lot (`convert.ts:48-49`), so the list survives conversion.
- Counts: the summary counts the assembled list (§3.3), not the persisted copies.

### 5.5 Post-commit correction path (W4; N4)

- Imported lots are read-only in the lot form (`design-etrade-import.md` §5.2, R2-B5).
- Correction after commit = `removeLot(id)` (`usePortfolio.ts:60`), then re-import. A re-import without removal is skipped by id (`usePortfolio.ts:72-84`).
- Hypotheses are re-derived from the files on re-import. Manual answers are NOT persisted (completion state is component state, `ImportCompletion.tsx:22-25`) and must be re-entered.
- The commit summary states `skippedLotIds.length` (already in `ImportSummary`) next to the added counts. No new assembled count is added and `summaryOf`'s signature is unchanged.

### 5.6 FX interplay (R4, restated)

The defaulted vest price (b) and the defaulted vested price (b′) have NO simulation effect ONLY while the lot is FX-excluded: an UNVESTED lot's acquisition date is its future vest date; `requiredRateDates` asks for it (`src/fx/pairs.ts:10-16`); a future date is excluded (`src/fx/convert.ts:39-40`). That exclusion is an FX GAP (the lot cannot be converted until its vest date has a published rate), not a design property. The moment the FX layer handles a future acquisition date (or the lot is vested), the defaulted vest price enters the simulation with its FISCAL reach (§4 b). The incomplete-year acknowledgement zone is linked from the summary when it exists.

## 6. Screen organisation and summary zone

> *SUPERSEDED (2026-12-07, rev 1) : see docs/design-import-ux-redesign.md §3 A/B and §0 — the zones by question, the gate at the top of the completion and the summary replace §6 intro, §6.1 and §6.3. §6.2 is AMENDED (order, Z0-Z2). §6.4, §6.5 and the data contracts of §3-§5 stand.*

### 6.1 Summary zone (always visible)

> *SUPERSEDED (2026-12-07, rev 1) : see docs/design-import-ux-redesign.md §3 B — the Z2 gate's « À vérifier » group replaces this summary zone.*

One line PER HYPOTHESIS KIND (field), with its count and a link to its zone. Lines (French):
- « Disponible à partir du : {n} lots RSU, vest + 365 jours (restriction du plan) » and « Disponible à partir du : {m} lots ESPP, date d'achat (fenêtres non connues) » — one line per lot kind, each linking to the lots zone (§13).
- « Qualification : {k} attributions non qualifiées par défaut — hypothèse fiscale » (fiscal; links to the qualification zone).
- « Prix de vest futur : {n} tranches au prix comptable actuel — proposition, base fiscale » (fiscal; links to the lots zone).
- « Prix de vest absent du fichier : {n} lots au prix comptable actuel — hypothèse fiscale » (fiscal, vested fallback; links to the lots zone; omitted when n = 0).
- « Rabais ESPP soumis à la paie : {n} achats — hypothèse fiscale » (fiscal; lots zone).
- « Date d'attribution : {n} lots, première date d'acquisition » (lots zone).
- « Plus-values en capital : {n} années à 0 — sans effet sur la simulation » (years zone).
- « Prix de vente après horizon : {n} ventes au prix comptable actuel — hypothèse fiscale » (fiscal; years zone).
- Blocking line: « {b} élément(s) bloquant(s) » with one line per blocker (§6.3), each linking to its zone.
- Failing-check line: « {a} contrôle(s) en écart à acquitter » (§4.4; links to the commit zone).
- Dropped line: « {d} ligne(s) rejetée(s) ou en conflit, détail replié » (links to the rejects zone).

The counts come from ONE computed object (W6). The CommitGate message reads the same `blockingCount`, so the two cannot disagree.

### 6.2 Closed zones (`<details>`, all closed by default)

1. « Qualification des attributions (défaut : non qualifiée) » — a bulk action « Toutes qualifiées » / « Toutes non qualifiées », then per-grant radios. Count badge.
2. « Lots à corriger » — one `<details>` per grant; a dense table per grant: date d'acquisition, quantité, disponible à partir du (input, badge), prix de vest (every RSU tranche: a vested fallback is a correctable fiscal hypothesis, b′), date d'attribution, and per ESPP purchase the discount select. Inline inputs.
3. « Années et ventes après horizon » — per year: `qualifiedGain` derived, or entry + acknowledgement (incomplete years only), capitalGains entry with « sans effet » notice; residual sale prices (editable, `hypothese`).
4. « Données lues dans les fichiers » — the read view: `LotsTable` rows (N11 below) and `ChecksReport`'s réconciliation and résiduels sections.
5. « Lignes rejetées et conflits (r / c) » — one combined r+c count badge; one line explaining that the information IS in the files but is malformed or disagrees between two views (refusal to guess); the list. This is `ChecksReport`'s third section.
6. « Champs facultatifs » — existing.
7. « Contexte client » — existing ContextSection.
8. « Contrôles en écart (n) » — inside the commit zone: failing checks with their acknowledgements (integrity, detail folded).

### 6.3 RemainingGaps (W5)

> *SUPERSEDED (2026-12-07, rev 1) : see docs/design-import-ux-redesign.md §3 B — the Z2 gate replaces RemainingGaps (merged into the gate).*

- File-side classes (h, j): « À compléter dans le fichier source : {subject}, {field}. » with NO zone link.
- Year entries (c3): link to the years zone's acknowledgement.
- Budget addend (i): edited IN PLACE in RemainingGaps (no link).

### 6.4 Counts

`ImportSummary` keeps its fields and gains `hypothesisCount` (distinct pairs), `fiscalCount`, `droppedLines` (rejected + conflicts). The added/skipped picture uses `skippedLotIds.length` (N4).

### 6.5 Horizon date

Explanation under the input at `EtradeImportView.tsx:108-110`: « Date d'horizon : les ventes antérieures sont des ventes passées (plus-values figées) ; à partir de cette date, elles sont simulées (prix requis). Par défaut : aujourd'hui. » Placement: the file zone, below the required drops.

### 6.6 Layout

Per-file blocks in `ImportField.tsx` / `FileIngest.tsx` on a three-column grid from `md`. The completion uses the full width; table cells use the input class of `CompletionFields.tsx` without `w-full` in narrow cells.

## 7. Code shape and waves

Stable signatures: `assembleEtradeImport(result, manual, rules)`, `canCommit`, `committedLots`, `commitPayload`, `summaryOf`. `AssembledImport` gains `hypotheses`. `ManualInputs` unchanged. The mapper and `EtradeInput` unchanged.

New io module: `src/io/hypotheses.ts` (+ `.md`, `.test.ts`): one pure function per default, each ≤ 25 lines (R4).
UI helper (W1): `withEntry` moves from `LotBlockingFields.tsx` to `src/components/import/formEntries.ts` (+ `.md`). io stays DOM-free.

### 7.1 Wave 1 — io defaults AND their pinned tests (green, committable) (N2)

- `src/types/domain.ts`: `HypothesisField`, `HypothesisEntry`, optional `hypotheses` on `LotCommon` and `RealizedGains` (types only).
- `src/io/hypotheses.ts`: defaults (a, b, b′, c1, d, e, f, g).
- `src/io/assemble.ts`: precedence (§5.1); defaults wired; `AssembledImport.hypotheses`; blocking narrowed to §4 (c3, h, i, j).
- `src/io/__fixtures__/cleanDossier.ts` (+ `.md`), on top of `xlsxWriter.ts` (N10): minimal G&L + BenefitHistory + holding files with: one unvested tranche (no vest FMV), one vested tranche with a PRICED past sale, one ESPP purchase. ≤ 150 lines.
- Pinned tests rewritten IN THIS WAVE (N2): `assemble.test.ts` (§8 list), `completion.test.ts:64` (the default capitalGains lands as 0 with its entry; `completion.ts` is not yet changed, so the test asserts `assemble`'s output through `commitPayload`'s existing path), and `ImportCompletion.test.tsx:46-130` (the gate opens with zero manual edits on the clean fixture; a failing check still needs its acknowledgement; the proposal buttons, still rendered by the old UI, now act on an already-applied default).
- New acceptance: A1, A2, A3, A4 (§8).
- Green: `npm test` (every file), typecheck.

### 7.2 Wave 2 — completion summary and persistence (green, committable)

- `completion.ts`: `commitPayload` sets `LotCommon.hypotheses` (N1 rule) and `RealizedGains.hypotheses`; `summaryOf` gains `hypothesisCount`, `fiscalCount`, `droppedLines` — its signature is unchanged (its arguments are extended by the caller's data, N4).
- Comment at `completion.ts:46` (« ClientContext requires finite numbers, never a zero ») amended: « a zero only where a hypothesis entry says so (capitalGains, D3) » (W8).
- Tests: A5 (persistence incl. grant entries on every lot of the grant).

### 7.3 Wave 3 — UI regroup (green, committable)

> *SUPERSEDED (2026-12-07, rev 1) : see docs/design-import-ux-redesign.md §6 (waves W1-W3) — the gate rewrite, the continuity panel and the zone order replace this wave's list.*

- `ImportCompletion.tsx`: computes ONE summary object (W6), passes `blockingCount` to `CommitGate`; the added filter at `:49-50` is kept.
- `CompletionForm.tsx`: section order of §6.2.
- `LotBlockingFields.tsx`: SPLIT and DELETED. Parts go to `LotCorrections.tsx` (per-grant `<details>` table, replacing VestProposals, DiscountProposals, SellableDates, GrantDates) and `RemainingGaps.tsx` (§6.3). `BudgetAddends` goes to `RemainingGaps`. `withEntry` → `formEntries.ts`.
- `QualifiedGrants.tsx`: REWRITTEN as `QualificationPanel.tsx`.
- `YearsAndSales.tsx`: REWRITTEN.
- `CommitGate.tsx`: failing checks folded in `<details>`; message reads `blockingCount`; separate ack count (§4.4).
- `TrackedCell.tsx` (N11): new optional prop `effective`. Wiring: the read view (`LotsTable`) computes `assembleEtradeImport(result, {}, RULES)` (as today, `LotsTable.tsx:57`) and, for each row, passes the ASSEMBLED value of each field as `effective` to `TrackedCell`. `TrackedCell` shows `effective` with its badge (`proposé` / `hypothèse`) when `field.value === null` and `effective !== undefined`; otherwise its current branch (`à saisir` + proposition, lines 19-23). The mapper's `Tracked` value is never overwritten.
- `ChecksReport.tsx`: réconciliation and résiduels sections move into the closed « Données lues » zone; rejets et conflits move into the closed « Lignes rejetées et conflits » zone with the explanation line and count badges.
- `importInput.ts`: `RESIDUAL_LABEL["manual-price"]` (`:38`, « prix manuel requis (après horizon) ») becomes « prix de vente après horizon : hypothèse au prix comptable actuel, modifiable ». `derived-residual` unchanged.
- `UsdFigure.tsx`: `UsdProposal` copy (`:59`) replaced by the hypothesis notice; the stale FX statement removed. The notice is per field: the (b) vest notice (`VEST_PROPOSAL_NOTICE`, `hypotheses.ts`) on the vest price only; a neutral raw-value notice on the current price and the ESPP market value.
- `LotsTable.tsx`: refused note corrected (wave 4 owns the review, §5.6).
- `EtradeImportView.tsx`: horizon explanation (§6.5); the `LotsTable` render (`:119`) stays in the preview; the read zone is a closed `<details>` wrapper around it.
- New: `HypothesisSummary.tsx`, `LotCorrections.tsx`, `RemainingGaps.tsx`, `QualificationPanel.tsx`, `ReadFieldsZone.tsx`, `formEntries.ts` — each with a `.md`.
- Tests: `ImportCompletion.test.tsx` already rewritten in wave 1 (N2); this wave adds the summary-line and zone-closed assertions (A6); `import.test.tsx` horizon and layout; `LotsTable.test.tsx` kept.

### 7.4 Wave 4 — Diagnostic captions and stale copy (green, committable)

- `Diagnostic.tsx` and `LotTable.tsx`: « hypothèses du lot : … » with kinds and the fiscal marker (A7). A grant entry shows on every lot of its grant.
- `LotsTable.tsx` refused note corrected; `UsdFigure.tsx` FX statements checked against `convert.ts:46-53`.

## 8. Tests

Pinned tests rewritten IN WAVE 1 (N2), not weakened:
- `assemble.test.ts:137` (isQualified blocks) → defaults to non-qualified, one entry per grant, fiscal.
- `assemble.test.ts:143` (vest proposal blocks) → applies the account price as `propose`, fiscal; a manual value wins (§5.1).
- `assemble.test.ts:159` (sellable blocks) → vest + 365 days (RSU) / purchase date (ESPP) as `hypothese` (§13); the mapper's blocked-row date wins; a manual date wins over the mapper.
- `assemble.test.ts:171-180` (post-horizon residual with no price blocks) → the sale takes the canonical price as `hypothese`, fiscal; not blocking.
- `assemble.test.ts:236` (capitalGains blocks) → 0 as `hypothese`, not fiscal.
- `assemble.test.ts:247` (discount proposal blocks) → applies the proposal as `propose`, fiscal; the manual `false` wins.
- `assemble.test.ts:262` (grant date blocks) → earliest vest date of the grant, `hypothese`.
- `assemble.test.ts:271-277` (committed set, zero manual input) → the RSU lot of the clean fixture is committed; a lot with a budget addend is not.
- `completion.test.ts:64` → the default capitalGains lands with its entry.
- `ImportCompletion.test.tsx:46-130` → the gate opens with zero manual edits on the clean fixture; the failing-check acknowledgement is still needed.

Kept: incomplete-year gating (`assemble.test.ts:183`), budget addend (`:204-234`), the derived budget (`:216`), mapper, reader and FX tests.

Acceptance:
- A1 (wave 1) clean fixture, zero manual input: `canCommit === true`; `hypotheses` non-empty; the fiscal count equals the grant count + the vest-price entries of the unvested lots + the payroll-ESPP proposals (computed from the fixture).
- A2 (wave 1) REAL dossier, counts and compositions only (`it.skipIf` when `samples/etrade/` is absent): the blocking entries are exactly the 3 of §4.2, asserted by (field, subject): `yearQualifiedGain` for 2023, `yearAcknowledgement` for 2023, `budgetAddend` for one lot. Printed output: counts only.
- A3 (wave 1) each default has its entry; no entry for a user-supplied value.
- A4 (wave 1) sellable precedence: blocked-row date present → no entry; absent → RSU vest + 365 days, ESPP purchase date, as `hypothese` (re-pinned by §13).
- A5 (wave 2) `commitPayload`: committed lots = non-blocked lots; every grant entry is on every lot of its grant (N1); year entries on the year.
- A6 (wave 3) summary lines per kind with counts; the sellable lines per lot kind (§13); every zone closed by default (no `open` attribute); the gate opens after the failing-check acknowledgement; the commit message count equals `blockingCount`.
  *SUPERSEDED (2026-12-07, rev 1) : see docs/design-import-ux-redesign.md §5 (AC1-AC7 and AC9-AC18) — A6 is replaced by the testable criteria of that document.*
- A7 (wave 4) a committed lot with entries shows its caption in the Diagnostic lot row; a grant entry shows on each lot of the grant.

## 9. Risks, deviations and blast radius

### 9.1 Deviations (status)

- D1 — DEFERRED. The mapper would read `Qualified Plan?` and set `isQualified.proposal` on a populated G&L RS row. Not built: the real export has no populated RS value (§2). Touches `src/io/etrade.ts`. Trigger to reopen: an export whose RS rows populate `Qualified Plan?`, or a BenefitHistory RS sheet carrying it.
- D2 — APPROVED. Domain `hypotheses` on lots and years (§3, §5.4), committed in wave 2, displayed in wave 4.
- D3 — APPROVED. capitalGains default `0` as a hypothesis « sans effet », editable. Relaxes the R2-B4 spirit for this field only. Revisit if an engine reads capitalGains (open item c, `design-etrade-import.md:319`).
- Q-C — APPROVED. Grant-date default = earliest vest date of the grant (§4 f).

### 9.2 Risks

- R1 Fiscal (highest): the fiscal lines now include the vest prices of the unvested lots (b, b′), the payroll discounts (g), the residual sale prices (d), and qualification (a). Their total is large and is shown as a named fiscal line each. Mitigation: the fiscal count in the summary, the bulk action on qualification, the notices, the Diagnostic caption (wave 4). Never auto-ticked.
- R2 Fiscal: discount default `true` changes `esppExcludedFromGrossIncome` (`validate.ts:83-84`). Same mitigation.
- R3 Blackout: a sellable hypothesis earlier than the real release lets a post-horizon sale validate against a date the lot cannot yet be sold (`validate.ts:118`). Mitigation (rev 5): the RSU default follows the observed restriction, so the blackout caveat applies to ESPP and the sale windows stay deferred (§10); the summary line, the per-row notice, the badge, the deferred refinement (§10).
- R4 FX (restated, N3): the defaulted vest price has no simulation effect ONLY while the lot is FX-excluded (`convert.ts:39-40`, future acquisition date, `pairs.ts:10-16`). That is an FX gap, not a design property; the value's fiscal reach (§4 b) returns the moment the lot is converted. Not fixed here.
- R5 Silent zero: capitalGains `0` (D3). Mitigation: the « sans effet » line, the editable entry, the summary line.
- R6 Hidden detail: a blocker inside a closed zone. Mitigation: every blocker is a summary line with a link (§6.3).
- R7 ESPP blocked-row date: not available (holding files RSU-only, §2); the ESPP default is the purchase date.
- R8 Manual precedence (§5.1): a user value overrides the mapper's sellable date and discount value. The mapper's value remains in the read zone and the conflicts list.
- R9 Post-commit: manual answers lost on re-import (§5.5). Stated in the completion view before commit.
- R10 Vested no-source fallback (b′): a vested lot's acquisition value becomes the canonical price (fiscal). It does NOT repair an incomplete year (§2, §4 c3). A2 asserts that the real dossier has no such lot; if it has one, the composition changes and the wave stops.

### 9.3 Blast radius

- `assemble.ts` callers: `LotsTable.tsx:57` (calls with `{}`; its `nonSimulableLots` reads currency only, so unaffected); `ImportCompletion.tsx`.
- `completion.ts`: `EtradeImportView` summary (`:98-104`); `usePortfolio.commitImport`.
- `domain.ts`: optional fields only; no engine reader.
- No persisted app data (in-memory store, `usePortfolio.ts:38`): no migration. Rollback: revert the wave's commit.

## 10. Deferred refinements (recorded, not designed)

- availableFromDate sale windows: the plan opens sale windows quarterly, about one week after earnings announcements, for about six weeks. A dedicated `[CGP]` hypothesis could prefill sellable dates from the window openings, replacing the vest/purchase date of §4 e. Trigger: the CGP provides the plan's window calendar (or the source of the earnings dates). Source of the dates: the plan's communication, not the files. Not designed here.
- Annual refresh-grant pipeline (out of scope): a rough yearly RSU refresh amount to be tracked as a TODO.md Phase-3 entry; it affects Modules 2, 3 and 4 and the D19 budget. Trigger: Phase 3 planning.
- ESPP blocked-row sellable date: needs an ESPP-bearing holding export.
- `Qualified Plan?` RS column: D1, trigger in §9.1.

## 11. Amendments to `docs/design-etrade-import.md` (pointers; that document is NOT edited — these supersede)

- §7.1 (`:244`, the W5 wording): superseded for the defaulted fields: a proposal is applied as `propose` and shown; a defaulted field is not blocking (§4, §5.2).
- §5.1 (`:112`, "blocking until accepted or edited"): superseded: the vest-price proposal is the default (b), not blocking.
- §7.2 (`:275`, the blocking descriptions incl. isQualified, vestPrice, availableFromDate, discount): superseded by §4.
- §5.7 (`:179`, post-horizon residual blocking): superseded: the residual sale takes the canonical price as a hypothesis (d).
- §8 open item (c) (`:319`, capitalGains manual slot): superseded: default 0 as a hypothesis (D3); still an editable field.
- §7.4 step 4 (`:296`): statuses `proposé` and `hypothèse` added; `manual-required` means a blocking class of §4 only.
- §7.4 step 7a (`:300`) and §8 Q1: isQualified is a default (`false`, fiscal), not blocking.
- §7.4 step 7b (`:301`): the unvested vest price is a default (`propose`, fiscal), not blocking.
- §7.4 step 7c (`:302`) and §0 addendum (`:45-46`): capitalGains is a default (`0`, `hypothese`, D3); the incomplete-year rule is UNCHANGED (§4 c3).
- §7.4 step 7d (`:303`): the residual sale price is a default (fiscal), not blocking.
- §7.4 step 7e (`:304`) and §5.2: the sellable date falls back to vest + 365 days (RSU) / purchase date (ESPP) as `hypothese` (rev 5, §13).
- §7.4 step 7f (`:305`): the grant date falls back to the earliest vest date as `hypothese`.
- §7.4 step 7g (`:306`): the discount is a default (`propose`, fiscal), not "never assumed".
- §7.4 step 7 blocking list (header `:299`, items `:300`–`:307`): the remaining blocking classes are §4 c3, h, i, j; the failing-check acknowledgement (k) is a separate gate (§4.4).
- §7.4 step 8 (`:308`): the gate keeps "blocking set empty AND failing checks acknowledged"; the acknowledgement is folded in a `<details>`.
- §5.8 table (`:185-200`) and the future vest price row: isQualified, realizedGains/capitalGains and future vest price change to the defaults above.
- §0 addendum (slice-3, `:45-46`): superseded for capitalGains and the discount proposal.
- §7.4 PRECEDENCE (B5, new): the user's entry wins over the mapper's value for sellable date, discount and unvested vest price (§5.1).
- §2 (`:78`, m-QP rule) and §3 (`:87`, BenefitHistory `Qualified Plan?`): the display-only rule stands for the real files; D1 is the deferred path.

## 12. Review closure (attempt 2.3)

- N1 grant entries persisted on every lot of the grant: §5.4 (rule), §3.3 (counting uses the assembled list, not the copies), A5, A7.
- N2 tests moved into wave 1: §7.1 (completion.test.ts:64, ImportCompletion.test.tsx:46-130, assemble.test.ts), §8; wave 3 keeps only the layout and zone assertions (A6).
- N3 fiscal vest price (b) and residual price (d): §4 table, §5.2, §5.3 notices, R1, R4 restated (FX gap, not a design property; §5.6).
- N4 `assembledLots` dropped: §5.5, §6.4, §7.2 use `skippedLotIds.length`; `summaryOf` keeps its signature.
- N5 incompleteness criterion (sale price OR acquisition FMV, `etrade.ts:1166`) and A2 composition: §2, §4.1, §4.2, §8 A2; the assembler does not recompute years (§2).
- N6 the 3 blockers exclude failing-check acknowledgements; two-count structure: §4.4, §6.1.
- N7 `HypothesisField` union and one vocabulary mapped to PendingField strings: §3.1, §3.2.
- N8 vested no-source fallback as `hypothese`: §4 (b′), §5.2.
- N9 duplicated « {n} lots » removed from the sellable line: §6.1.

## 13. Sellable default upgrade (attempt 1.5, rev 5)

Facts (probe, read-only, counts and day differences only, attempt 1.5): on the Blocked sheets of both holding snapshots, First Sellable Date = Vest Date + 365 days on 29 of 29 populated RSU tranches (15 + 14); Transferable Date = First Sellable Date on those rows; 27 tranches (10 + 17) have blank sellable columns (older tranches: an export threshold on vest recency, not a different rule). ESPP First Sellable and Transferable read "NA": no recorded restriction.

Verdict (rev 5):
- RSU with no recorded sellable date: default `vest + 365 days` (H44 of the runway design, [CGP], data-backed), kind `hypothese`, fiscal `false`. The notice changes (e-RSU, §5.3).
- ESPP: the purchase date stays the default; the notice changes (e-ESPP, §5.3).
- Precedence unchanged: USER > MAPPER > DEFAULT (§5.1). An imported First Sellable Date still wins.
- Composition unchanged: sellable is not a blocking field; the real-dossier composition of §4.2 does not move.

Where it lands (dedicated small wave IMP-5, after UX Import 2 wave 4; this wave is the only code change of rev 5):
- `src/io/hypotheses.ts`: `availableFromDateHypothesis(subject, lotKind)` takes the lot kind (RSU or ESPP); the notice constant `NOTICE.sellable` (`:14`) is split into `NOTICE.sellableRsu` and `NOTICE.sellableEspp`; a pure helper `addDaysIso(iso, days)` (UTC arithmetic; oracle: `addDaysIso("2024-02-29", 365)` = `"2025-02-28"`).
- `src/io/assemble.ts`: `sellableOf` (`:126-132`) takes the lot kind; its fallback is `addDaysIso(vestDate, 365)` for RSU and the purchase date for ESPP. The two callers (`:257` RSU, `:271` ESPP) pass the kind.
- `src/components/import/HypothesisSummary.tsx` (UX Import 2 wave 3 file): one summary line per lot kind for the sellable field, copy only.
- `.md` companions of `hypotheses.ts`, `assemble.ts`, `HypothesisSummary.tsx`.

Tests re-pinned (the old default is removed, not weakened):
- `src/io/hypotheses.test.ts:23` (the `NOTICE.sellable` constant), `:72-73` (the expected entry of `availableFromDateHypothesis`), `:90` (identity) → the RSU and ESPP constants and the new signature.
- `src/io/assemble.test.ts:82` (the notice constant) and the default case of the sellable test (`:159` in the rev-2 pin list): RSU default = vest + 365 days; ESPP default = purchase date. The mapper-given cases (`:98`, `:112`) stay.
- `src/components/import/ImportCompletion.test.tsx`: the blackout assertion → the per-kind wording.
- New: `addDaysIso` (the leap oracle above); RSU default equals vest + 365 days on the clean fixture; ESPP default equals the purchase date.

Acceptance (A4, re-pinned): a blocked-row sellable date present → imported, no entry; absent on RSU → `vest + 365 days` as `hypothese` with the e-RSU notice; absent on ESPP → purchase date as `hypothese` with the e-ESPP notice. Green: `npm test` (every file).

Consequences recorded:
- The runway's real-dossier view (runway rev 3.2, §3.8, §12) consumes this default; the runway's own waves 1–2 use explicit fixture dates and are not affected.
- The regular strategy of the runway then sells at vest + 1 year. The user's observed RSU sales happen 18 to 48 months after vest (user report): the runway's calendar is a rule, not a prediction (runway R-o).
- The blackout caveat is kept for ESPP (no restriction recorded, sale windows unknown). The sale windows stay deferred (§10).
- N10 the clean fixture carries a priced past sale; §1 reworded: §1, §7.1.
- N11 TrackedCell `effective` wiring: §7.3 (LotsTable computes the assembly and passes the assembled value; TrackedCell uses it when the mapper value is null).
- Citation slips: §7.4 sub-items at `:300`–`:306` (header `:299`, optional `:307`), added-filter `ImportCompletion.tsx:49-50`, commit summary `EtradeImportView.tsx:98-104`, LotsTable render `EtradeImportView.tsx:119` (§2, §7.3, §11).
