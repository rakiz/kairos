# guards.ts

Shared runtime guards used by both the config layer and the engine, so the engine does not import a utility from `config/`.

- `isObject`: type guard for plain (non-array, non-null) objects.
- `isIsoDate`: strict `yyyy-mm-dd` that round-trips through `Date` (rejects `2026-02-30`).
