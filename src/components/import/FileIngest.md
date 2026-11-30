# FileIngest.tsx

Drop target of one import field (§7.4 step 1). Reads each dropped `.xlsx` with the slice-1 reader (`readXlsx`) in the
browser and reports the files through `onRead`. A reader failure (`XlsxError`) becomes an error row with its kind and
path, never a thrown error. The component makes no network call and shows no privacy notice (the view shows it once).
Recognition and admission to the field are not done here (see `ImportField`, `fieldAccepts` in `importInput.ts`).
`multiple` only sets the input's multi-select; the admission rule decides which file of a batch is kept.
