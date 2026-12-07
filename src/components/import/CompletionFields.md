# CompletionFields.tsx

Shared primitives of the completion form: `NumberEntry` (decimal comma or point, error text under the field, the value
is never coerced to zero; validation on blur, UX_PRINCIPLES.md:60 — no error mid-typing), `TextEntry`, `Acknowledge` (an explicit checkbox, never pre-ticked), and the field styles
of the wave-2 forms (`INPUT`, `LABEL`, `NOTE`, `KICKER`).

`NumberEntry` and `Acknowledge` take an optional `id` on their input: zone links target that id and `revealField`
focuses it once the field sits inside a collapsed disclosure.

`Zone` (wave 3): the closed `<details>` wrapper of a completion zone, with a count badge in its summary. It carries the
zone `id` that the summary links target; it is never rendered with `open`.
