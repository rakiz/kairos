# CompletionFields.test.tsx

Component tests of `NumberEntry` (attempt 9.9): validation is on blur (UX_PRINCIPLES.md:60) — typing an invalid value
shows no error, blur shows it, a correction + blur clears it, retyping after a blurred error hides it until the next
blur; the parsed value is reported on change and an invalid one is never coerced. Fabricated values only.
