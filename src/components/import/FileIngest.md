# FileIngest.tsx

Multi-file drop zone of the E*TRADE import (§7.4 step 1). Reads each dropped `.xlsx` with the slice-1 reader
(`readXlsx`) in the browser and reports the files through `onRead`. A reader failure (`XlsxError`) becomes an error
row with its kind and path, never a thrown error. The privacy notice is shown verbatim (French). The component makes no network call; the preview's displayed-price FX conversion (`LotsTable`/`UsdFigure`, not this component) sends a currency pair and dates to frankfurter.dev (`docs/design-fx-rates.md` §14).
Recognition and role assignment are not done here (see `FileRoles`, `importInput.ts`).
