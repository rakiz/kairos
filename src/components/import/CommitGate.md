# CommitGate.tsx

The commit zone (design-import-completion-ux §4.4 N6, §7.3). Two counts with two sentences: the blocking data count
("N champ(s) bloquant(s) restant(s).") and the unacknowledged failing checks ("N contrôle(s) en écart à acquitter.").
The failing checks sit in a closed `<details>` with their count badge; each acknowledgement is an explicit checkbox
inside it. The commit button is enabled only when there is no blocking entry AND every failing check is acknowledged.
`checkKey` binds an acknowledgement to the check's name and numbers: a re-run that changes the numbers asks again.
