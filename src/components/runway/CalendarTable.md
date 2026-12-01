# CalendarTable.tsx

Calendar of the selected strategy (design-runway §7.2 item 6). Rows are the LEDGER entries (dossier lots and refresh tranches, the refresh ones tagged « ordre de grandeur »); cells are the fraction of the held shares sold in the year (`soldProjected / heldShares`), « — » when nothing is sold. The last column is the remaining shares at the end. Below the table: the hypotheses of the dossier lots (`lot.hypotheses`, the fiscal ones named) and the ordering notice (heuristic).

Reads the result's LEDGER only; never the engine copy (R3).
