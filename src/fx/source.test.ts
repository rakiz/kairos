import { describe, expect, it } from "vitest";
import { FX_API_BASE, FX_SERIES_START, fxRateUrl } from "./source";

describe("fxRateUrl", () => {
  it("builds the exact provider-route URL with a lowercase pair", () => {
    expect(fxRateUrl("USD", "2026-11-28")).toBe(
      "https://api.frankfurter.dev/v2/providers/ecb/rate/usd/eur?date=2026-11-28",
    );
  });

  it("uses the provider route, never the blended route", () => {
    expect(fxRateUrl("USD", "2026-11-28")).toContain("/providers/ecb/rate/");
    expect(fxRateUrl("USD", "2026-11-28").startsWith(`${FX_API_BASE}/rate/`)).toBe(false);
  });

  it("differs from the plain URL only by the expand parameter", () => {
    const plain = fxRateUrl("USD", "2026-11-28");
    expect(fxRateUrl("USD", "2026-11-28", { expandProviders: true })).toBe(`${plain}&expand=providers`);
  });

  it("keeps the series start the API serves", () => {
    expect(FX_SERIES_START).toBe("1999-01-04");
  });
});
