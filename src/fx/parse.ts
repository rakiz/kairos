const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type FxParseResult =
  | { ok: true; effectiveDate: string; rate: number }
  | { ok: false; kind: "malformed-response" };

// The API's `date` is the effective ECB date and must not be after the requested one; `base`/`quote` are
// optional, checked only when present; extra fields (for example `providers`) are ignored.
export function parseFxResponse(body: unknown, currency: string, requestedDate: string): FxParseResult {
  const malformed: FxParseResult = { ok: false, kind: "malformed-response" };
  if (typeof body !== "object" || body === null) return malformed;
  const record = body as Record<string, unknown>;
  const { date, rate, base, quote } = record;
  if (typeof date !== "string" || !ISO_DATE.test(date) || date > requestedDate) return malformed;
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return malformed;
  if (base !== undefined && (typeof base !== "string" || base.toUpperCase() !== currency.toUpperCase())) {
    return malformed;
  }
  if (quote !== undefined && (typeof quote !== "string" || quote.toUpperCase() !== "EUR")) return malformed;
  return { ok: true, effectiveDate: date, rate };
}
