# hypotheses.ts

The default values of the E*TRADE import (design-import-completion-ux §4): the values the files cannot supply, each
with the notice the user reads next to it. Pure: no file, no clock, no DOM.

- One function per default, each returning a `HypothesisEntry` (`src/types/domain.ts`): the subject it applies to,
  the field it fills, the kind (`propose` = the mapper's own proposal, `hypothese` = a default rule), the fiscal
  flag and the French notice of §5.3, word for word.
- `qualificationHypothesis(grant)` — (a) the grant is treated as not qualified; fiscal.
- `vestPriceHypothesis(subject, kind)` — (b) the unvested price the mapper proposes, (b') the vested lot with no
  price source at all; fiscal, with a notice per kind. `VEST_PROPOSAL_NOTICE` exports the (b) notice text for views.
- `capitalGainsHypothesis(year)` — (c1) the year stands at 0; no fiscal effect (D3).
- `residualSalePriceHypothesis(subject)` — (d) the price of a sale after the horizon; fiscal.
- `availableFromDateHypothesis(subject, lotKind)` — (e) RSU: vest + 365 days; ESPP: the purchase date; not fiscal. One
  notice per kind (`NOTICE.sellableRsu`, `NOTICE.sellableEspp`, §5.3 e-RSU / e-ESPP, word for word).
- `addDaysIso(iso, days)` — pure UTC calendar arithmetic on `YYYY-MM-DD` (leap-aware); used by the (e) RSU default.
- `grantDateHypothesis(subject)` — (f) the first acquisition date of the grant stands in; not fiscal.
- `discountHypothesis(subject)` — (g) the payroll taxation the mapper proposes; fiscal.
- `earliestVestByGrant(lots)` — the first acquisition date of each grant, the fallback of (f).
- `distinctHypotheses(entries)` and `countHypotheses(entries)` — the counting rule of §3.3: one entry per distinct
  `(field, subject)` pair, the fiscal count following the same rule.

The entries are counted, never rendered here: the summary (wave 2) and the views (waves 3 and 4) read them.
