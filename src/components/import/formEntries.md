# formEntries.ts

Pure helper of the completion form (design-import-completion-ux §7.3): `withEntry` writes one key of a per-lot or
per-year record immutably. Moved out of `LotBlockingFields.tsx`, which is deleted; no DOM, no import of the io layer.
