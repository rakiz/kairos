# LotForm.tsx

Add or edit form for one lot (RSU or ESPP), inline under the lot table. Props: `initial?` (edit mode),
`otherLots` (the EUR views of the other lots), `context`, `fx` (the FX store), `onSave`, `onCancel`.

- Type is fixed in edit mode. Fields follow the type (RSU: status, qualified flag, grant and vest dates,
  vest price; ESPP: purchase date, purchase price, market value at purchase, payroll discount flag).
- Holder, sold shares and inert fields are not shown: they keep the edited lot's value, or a neutral default.
  `availableFromDate` is derived from the vest or purchase date (engine rule, validate.ts).
- Numbers stay text until submit. An empty or non-numeric value is an error under its field.
- Prices (current, vest, purchase, market value at purchase) must be strictly positive here; the engine accepts zero.
- Errors sit under the field they concern (`role="alert"`); a whole-dossier message sits at the foot of the form.
  The engine message goes through `util/engineMessages.ts` (French, field mapped), nothing is silent (R7).
- Unvested RSU: the « Cours à l’acquisition » field carries the hypothesis hint (the current price stands in).
- Edit mode: the form pre-fills from the lot; save replaces that lot by id, never adds one.
- Validation runs on submit, not on blur.
  RULE-DEVIATION: UX §8 - validation au submit, pas au blur (short form, aggregated errors); marked in the source.
- Lot ids are `crypto.randomUUID()`, local, no network.
- Save of a non-EUR candidate (§4.5): the candidate is converted through `toReportedLot`, then validated in EUR together with `otherLots`. A pending rate disables the button (« Conversion en attente du taux BCE… ») until `resolveMany` settles; an unavailable rate refuses the save with its reason. The RAW candidate is saved, never the EUR view. A cancel during the wait prevents the save.
