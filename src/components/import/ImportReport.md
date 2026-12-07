# ImportReport.tsx

Per-view read-only report of the E*TRADE import (§7.4 step 2): for each assigned file, its view label, sheets, row
counts, record types and header mapping (`HeaderMapping`). Only admitted files reach this report: a collapsed G&L is set
aside by the field gate before it (B6). Read-only: the ambiguous-header choices go back to the view through `onOverride`.
W4: passes `proposals` from the view to each `HeaderMapping` so an unchosen duplicate shows its §3 D column proposal.
