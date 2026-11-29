# FileIngest.tsx

Multi-file drop zone of the E*TRADE import (§7.4 step 1). Reads each dropped `.xlsx` with the slice-1 reader
(`readXlsx`) in the browser and reports the files through `onRead`. A reader failure (`XlsxError`) becomes an error
row with its kind and path, never a thrown error. The privacy notice is shown verbatim (French). No network call.
Recognition and role assignment are not done here (see `FileRoles`, `importInput.ts`).
