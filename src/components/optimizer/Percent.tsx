import { percentFractionDigits } from "../../util/format";
import Amount from "../Amount";

// A ratio displayed as a percent: the digit count follows the value, so 0.045 shows 4,5 % (§9.3).
export default function Percent({ value }: { value: number }) {
  return <Amount value={value * 100} unit="%" fractionDigits={percentFractionDigits(value)} />;
}
