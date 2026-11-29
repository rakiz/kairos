# CompletionForm.tsx

Composition of the completion form (§7.4.7): the blocking sections (qualification, lot fields, years and sales) first,
then the optional lot fields and the seven ClientContext fields, each in a disclosure. The seven fields are reused from the
wave-2 `ContextForm` (its own validation), marked "requis avant simulation" and not blocking the commit.
