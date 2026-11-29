import { describe, expect, it } from "vitest";
import { parseFxResponse } from "./parse";

describe("parseFxResponse", () => {
  it("reads the probed USD body: effective date before the requested Saturday", () => {
    const body = { date: "2026-11-27", base: "USD", quote: "EUR", rate: 0.91266 };
    expect(parseFxResponse(body, "USD", "2026-11-28")).toEqual({
      ok: true,
      effectiveDate: "2026-11-27",
      rate: 0.91266,
    });
  });

  it("accepts the two-field body without base or quote", () => {
    const body = { date: "1999-01-04", rate: 0.84825 };
    expect(parseFxResponse(body, "USD", "1999-01-04")).toEqual({
      ok: true,
      effectiveDate: "1999-01-04",
      rate: 0.84825,
    });
  });

  it("ignores the providers field of the expand=providers variant", () => {
    const body = {
      date: "2025-01-31",
      base: "USD",
      quote: "EUR",
      rate: 0.96219,
      providers: [{ provider: "ecb", date: "2025-01-31", rate: 0.96219 }],
    };
    expect(parseFxResponse(body, "USD", "2025-02-01")).toEqual({
      ok: true,
      effectiveDate: "2025-01-31",
      rate: 0.96219,
    });
  });

  it.each([
    ["rate as a string", { date: "2026-11-27", rate: "0.91266" }],
    ["rate zero", { date: "2026-11-27", rate: 0 }],
    ["missing date", { rate: 0.91266 }],
    ["date after the requested date", { date: "2026-11-29", rate: 0.91266 }],
    ["base different from the currency", { date: "2026-11-27", base: "GBP", quote: "EUR", rate: 0.91266 }],
    ["quote different from EUR", { date: "2026-11-27", base: "USD", quote: "GBP", rate: 0.91266 }],
    ["non-ISO date", { date: "27/11/2026", rate: 0.91266 }],
    ["null body", null],
    ["string body (captive portal text)", "<html>"],
  ])("rejects %s as malformed-response", (_label, body) => {
    expect(parseFxResponse(body, "USD", "2026-11-28")).toEqual({
      ok: false,
      kind: "malformed-response",
    });
  });
});
