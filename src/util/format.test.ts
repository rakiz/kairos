import { describe, expect, it } from "vitest";
import { formatAmount, formatDate, formatEur, formatMoney, formatPercent, parseDecimal } from "./format";

describe("format", () => {
  it("formats amounts in fr-FR with narrow no-break space separators", () => {
    expect(formatAmount(255500)).toBe("255\u202F500");
    expect(formatAmount(180.25, 2)).toBe("180,25");
  });

  it("puts a narrow no-break space before the euro sign", () => {
    expect(formatEur(255500)).toBe("255\u202F500\u202F€");
  });

  it("shows non-EUR amounts with their ISO code, not a euro sign", () => {
    expect(formatMoney(95000, "USD")).toBe("95\u202F000\u202FUSD");
    expect(formatMoney(95000, "EUR")).toBe("95\u202F000\u202F€");
  });

  it("formats a ratio as a percent number with one decimal", () => {
    expect(formatPercent(0.221)).toBe("22,1");
  });

  it("formats ISO dates as dd/mm/yyyy", () => {
    expect(formatDate("2026-11-27")).toBe("27/11/2026");
  });

  it("parses decimal comma and point, and refuses empty or non-numeric input", () => {
    expect(parseDecimal("12,5")).toBe(12.5);
    expect(parseDecimal("12.5")).toBe(12.5);
    expect(parseDecimal(" 1\u202F000 ")).toBe(1000);
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });
});
