# importInput.test.ts

Tests for `importInput.ts`: default roles (single candidate, the holding pair in order, unknown and read-error files
left unassigned), the mapper input built from the roles (collapsed G&L echoed as dropped), the override key format,
and the local ISO date. Fabricated workbooks through the fixture writer.

attempt 9.6: `defaultRoles` gives the same roles whichever order the files arrive in; `inputFrom` echoes the set-aside files with their reasons.
