# cache.test.ts

Covers the localStorage FX cache. `putRate` is write-once (same value a no-op, different value a
conflict with the stored value intact); a round trip returns the identical double. An unparsable,
schema-less or schema-0 blob reads as empty and is overwritten as schema 1; a schema-2 blob is
read empty and read-only, its raw string untouched by a write. Two-tab merge keeps disjoint
entries; a throwing `setItem` reports `persisted: false`; projection and manual merges pick the
newer observation / later `enteredAt` and drop stale or aliased projections.
