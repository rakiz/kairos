# CommitGate.tsx

Commit gate (§7.4.8): the failing reconciliation checks, each with its own acknowledgement; the commit button is enabled only
when the parent says the blocking fields are set and every failing check is acknowledged. The reason of a closed gate is
written in text (count of blocking fields, unacknowledged checks).

attempt 9.6: `checkKey(check)` = name|expected|actual, the key of an acknowledgement.
