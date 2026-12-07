# HeaderMapping.tsx

Header table of one sheet (§7.4 step 2): header, column letter, status. A duplicated header is an ambiguous header
(M3): a select lists its candidate columns and the choice goes to `onOverride(key, column)`, where the key is the
mapper's override key (`importInput.overrideKey`: sheet signature + `::` + lower-cased header). The mapper applies
the override on its next run.

W4 (§3 D): `proposals` supplies the mapper's column proposal for an unchosen duplicate. The select value is
`overrides[key] ?? proposals[key] ?? ""`; when it comes from the proposal only, the visible text
« Colonne {L} (proposée) — à vérifier » is rendered beside it (never tooltip-only). A manual pick wins and removes
the mark.
