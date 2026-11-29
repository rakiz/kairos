export const FX_API_BASE = "https://api.frankfurter.dev/v2";
export const FX_PROVIDER = "ecb";
// First date the ECB series serves; earlier requests are answered 404 by the API.
export const FX_SERIES_START = "1999-01-04";

export interface FxRateUrlOptions {
  expandProviders?: boolean;
}

// The provider route is the only route used: the blended route is not the ECB reference rate.
// `expand=providers` is an alternate URL with a distinct edge-cache key, same rate.
export function fxRateUrl(currency: string, date: string, options: FxRateUrlOptions = {}): string {
  const pair = `${currency.toLowerCase()}/eur`;
  const expand = options.expandProviders ? "&expand=providers" : "";
  return `${FX_API_BASE}/providers/${FX_PROVIDER}/rate/${pair}?date=${date}${expand}`;
}
