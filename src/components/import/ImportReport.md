# ImportReport.tsx

Per-view read-only report of the E*TRADE import (§7.4 step 2): for each assigned file, its view label, sheets, row
counts, record types and header mapping (`HeaderMapping`). A collapsed G&L is shown as dropped with its reason and is
never read (B6). Read-only: the ambiguous-header choices go back to the view through `onOverride`.
