import { formatAmount, formatDate } from "../util/format";

interface AmountProps {
  // Displayed number, already in the unit shown (a percentage is passed as 22.1, not 0.221).
  value?: number;
  // Calendar date (yyyy-mm-dd), shown as dd/mm/yyyy. Used instead of value.
  iso?: string;
  // Usual vocabulary: "€", "%", "USD", "sh" (shares), "ans" (years). Any ISO code works.
  unit?: string;
  fractionDigits?: number;
}

// Every amount, percentage, count and date shown in the UI goes through this component (DESIGN_SYSTEM §2.7):
// tabular figures, French separators, and a no-break space before the unit.
export default function Amount({ value, iso, unit, fractionDigits = 0 }: AmountProps) {
  const text = iso !== undefined ? formatDate(iso) : formatAmount(value ?? 0, fractionDigits);
  return (
    <span className="tabular whitespace-nowrap">
      {text}
      {unit !== undefined && <>{"\u202F"}{unit}</>}
    </span>
  );
}
