// Immutable record write for the completion form. An entry cleared to undefined is removed, so an empty field stays
// a blocking gap.
export function withEntry<T>(record: Record<string, T> | undefined, key: string, value: T | undefined): Record<string, T> {
  const next = { ...record };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}
