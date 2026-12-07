# RemainingGaps.tsx

The additive budget entry (D19) of Z2: for a lot whose pre-horizon part is unpriced, an inline `NumberEntry` entered
on top of the derived budget. It needs no zone link — the input sits inside the gate. The blocking gap that drives
it is a Bloquant row built by `gapRowOf` in `gate.ts`; this module only renders the input and its notice.
