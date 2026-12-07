# gate.ts

Pure logic of the Z2 gate (docs/design-import-ux-redesign.md rev 2.1 §3 B/C). `Gate` is the single object the
completion builds: `bloquant` holds every ready-gating row, `aVerifier` holds the advisory inventory, and
`ready` is `bloquant.length === 0`. `checkKey` stays on `CommitGate` so its acknowledgement surface is preserved.

`gapRowOf` is total over the eight blocking classes of `assemble.ts` (`currentPricePerShare`,
`discountTaxedViaPayroll`, `purchasePricePerShare`, `marketValueAtPurchasePerShare`, `acknowledgement`,
`qualifiedGain`, `residual sale price <date>`, `performanceBudgetConsumed`) and throws on an unmapped class.
File-side gaps carry no link; zone rows carry the id of their target field. `checkRowOf` binds a failing check's ack
to its name and numbers; `droppedLineItems` gives one row and one ack per rejected or kept-conflict line, keyed by
its SOURCE-keyed label (admitted file, sheet plus the mapper's source-file line when present): two rejections of one
sheet, or of the same sheet name from two admitted files, carry distinct labels and therefore independent acks.
Changing the source asks again; renumbering the report's ordinal does not change a label. Its links target the `line-rejected-<n>` / `line-conflict-<n>` rows of `ChecksReport`, numbered
from the same source lists.

`revealField` is the DOM half of M1: it opens every closed `<details>` ancestor, focuses the target, scrolls it
into view with `behavior: "auto"` and marks it with `outline-2 outline-ink` until the field's next change.
The `href="#…"` on the links is a no-JS fallback only.
