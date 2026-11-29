# cache.ts

Persistence of the FX cache in localStorage under the versioned key `kairos.fx.v1` (FX design §5).

- `readBlob` / `loadCache`: an absent, unparsable or schema-less blob reads as empty; a missing map reads as `{}`;
  `schema > 1` reads as empty AND read-only, so a newer build's data is never overwritten.
- `mergeMaps`: read-modify-write merge of the fresh blob with the in-memory mirror. The fresh blob wins on
  write-once keys; a projection is dropped when an alias exists or when it is for another day than today.
- `persistCache`: writes the merged maps; a failing `setItem` or a read-only blob reports `persisted: false`.
- `putRate` / `putAlias`: write-once helpers, the same value is a no-op, a different value is a conflict.

Tests: `cache.test.ts` (FX design §8.3 oracles).
