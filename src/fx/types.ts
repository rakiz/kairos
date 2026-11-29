export type FxRateBasis = "spotAtDate";
export type FxSource = "ecb" | "manual";
export type FxProvenance = "cache" | "fetched" | "manual";

export interface FxRate {
  currency: string;
  rate: number;
  requestedDate: string;
  effectiveDate: string;
  basis: FxRateBasis;
  source: FxSource;
  provenance: FxProvenance;
  provisional: boolean;
}

export type FxErrorKind =
  | "invalid-input"
  | "future-date"
  | "before-series"
  | "offline"
  | "timeout"
  | "http-error"
  | "malformed-response"
  | "cache-conflict";

export interface FxError {
  kind: FxErrorKind;
  currency: string;
  requestedDate: string;
  detail?: string;
}

export type FxResult = { ok: true; fx: FxRate } | { ok: false; error: FxError };
