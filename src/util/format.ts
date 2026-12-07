// French display helpers. Every space-like separator is normalised to U+202F (narrow no-break space),
// so amounts never wrap before their unit (DESIGN_SYSTEM §2.7, UX_PRINCIPLES §10).

const NARROW_NBSP = "\u202F";

const numberFormat = (fractionDigits: number): Intl.NumberFormat =>
  new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });

function normaliseSpaces(text: string): string {
  return text.replace(/[\u00A0\u202F]/g, NARROW_NBSP);
}

// Amount without unit, e.g. "255 500" or "180,25".
export function formatAmount(value: number, fractionDigits = 0): string {
  return normaliseSpaces(numberFormat(fractionDigits).format(value));
}

// Year without grouping, e.g. "2027" (never "2 027").
export function formatYear(year: number): string {
  return String(year);
}

// Amount in euros, e.g. "255 500 €".
export function formatEur(value: number, fractionDigits = 0): string {
  return `${formatAmount(value, fractionDigits)}${NARROW_NBSP}€`;
}

// Ratio (0.221) to percent without unit, e.g. "22,1" (unit % added by the caller).
export function formatPercent(ratio: number, fractionDigits = 1): string {
  return formatAmount(ratio * 100, fractionDigits);
}

// Digits needed to show a ratio as a percent without asserting a false integer (e.g. 0.045 -> 1 digit).
export function percentFractionDigits(ratio: number): number {
  const percent = ratio * 100;
  if (Math.abs(percent - Math.round(percent)) < 1e-9) return 0;
  return Math.abs(percent - Math.round(percent * 10) / 10) < 1e-9 ? 1 : 2;
}

// yyyy-mm-dd to dd/mm/yyyy (UX_PRINCIPLES §10).
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

// Parses a French or English decimal typed by the user. Returns null when empty or not a finite number,
// so the caller can show an explicit error instead of coercing to zero (UX_PRINCIPLES §7).
export function parseDecimal(text: string): number | null {
  const cleaned = normaliseSpaces(text).replace(/\s/g, "").replace(",", ".");
  if (cleaned === "") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

// Amount in the lot's currency: euros get the € sign, any other ISO code is shown as-is (conversion is wave 4).
export function formatMoney(value: number, currency: string, fractionDigits = 0): string {
  return currency === "EUR"
    ? formatEur(value, fractionDigits)
    : `${formatAmount(value, fractionDigits)}${NARROW_NBSP}${currency}`;
}

// French quotation marks with inner no-break spaces (UX_PRINCIPLES §10).
export function quote(text: string): string {
  return `«\u00A0${text}\u00A0»`;
}
