# LotForm.test.tsx

Tests of the non-EUR save gate (design-fx-rates.md §4.5, §8.8).

- The engine's `validationError` is observed through a `vi.mock` wrapper: across a save of a USD candidate, every lot it receives is EUR (the converted view), and the raw candidate is what `onSave` receives.
- While the candidate's rate is pending, the save button is disabled (« Conversion en attente du taux BCE… »), nothing is saved and the engine is not called.
- An excluded candidate (rate unavailable) is refused with its reason under the form; `onSave` and the engine are not reached.
