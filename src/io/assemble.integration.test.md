# assemble.integration.test.ts

The real dossier (design-import-completion-ux §8, A2): the blocking entries the defaults leave behind. Skipped when
`samples/etrade/` is absent, so it is skipped in CI by construction.

- The dossier is built the way the view builds it: every file of the samples routed to the field its recognition
  implies, the default horizon (today) and the default snapshot (the first identity).
- Asserts: exactly three blocking entries, composed of `yearAcknowledgement` and `yearQualifiedGain` for the same
  year and one `budgetAddend` on a lot of the dossier; every other gap became a default, and the entries of the
  defaults are distinct `(field, subject)` pairs.
- Counts and composition only: no value and no identifier of the files is read, printed or asserted. The year is
  the one the design names (§4.2); the lot of the budget addend is matched against the assembled ids, never quoted.
- The horizon is today, so the composition follows the dossier's own past sales; a change of the composition fails
  the test, which is what the design asks for (§4.2).
