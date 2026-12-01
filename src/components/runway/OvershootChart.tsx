import { Bar, BarChart, CartesianGrid, LabelList, ReferenceLine, XAxis, YAxis } from "recharts";
import { formatAmount, formatEur } from "../../util/format";

const INK = "#1A1A18";
const PAPER = "#f6f3ea";
const INK_MUTED = "#55524a";
const HAIR = "#c9c2b0";
const OXBLOOD = "#8a2f26";
const SERIF = "'Newsreader Variable', Georgia, serif";
const SANS = "'Libre Franklin Variable', Arial, sans-serif";

export interface ChartRow {
  year: number;
  // Acquisition gain of a computed row; null on a stock-only row (a gap).
  gain: number | null;
}

interface ChartProps {
  rows: readonly ChartRow[];
  legalThreshold: number;
  target: number;
  width: number;
  height: number;
}

// Recharts passes the label geometry as strings or numbers; it is read back as numbers.
interface LabelGeometry {
  x?: string | number;
  y?: string | number;
  width?: string | number;
  height?: string | number;
  value?: unknown;
}

// Value label: inside the bar top in paper when the bar is tall enough, otherwise above it in ink (DS §2.5).
function valueLabel({ x = 0, y = 0, width = 0, height = 0, value }: LabelGeometry) {
  if (typeof value !== "number") return null;
  const left = Number(x);
  const top = Number(y);
  const inside = Number(height) >= 24;
  return (
    <text
      x={left + Number(width) / 2}
      y={inside ? top + 16 : top - 6}
      textAnchor="middle"
      fill={inside ? PAPER : INK}
      style={{ fontFamily: SERIF, fontVariantNumeric: "tabular-nums", fontSize: 13 }}
    >
      {formatAmount(value)}
    </text>
  );
}

function ariaOf(rows: readonly ChartRow[], target: number, legalThreshold: number): string {
  const values = rows.map((row) => (row.gain === null ? `${row.year} : hors calcul` : `${row.year} : ${formatEur(row.gain)}`));
  return `Gain d'acquisition par année, plafond ${formatEur(legalThreshold)}, cible ${formatEur(target)} ; ${values.join(" ; ")}`;
}

// Acquisition gain per computed row against the legal threshold (oxblood, solid) and the target (ink, dashed) (§7.3).
export default function OvershootChart({ rows, legalThreshold, target, width, height }: ChartProps) {
  const data = rows.map((row) => ({ year: String(row.year), gain: row.gain }));
  return (
    <div role="img" aria-label={ariaOf(rows, target, legalThreshold)} className="overflow-x-auto">
      <BarChart width={width} height={height} data={data} margin={{ top: 24, right: 96, bottom: 8, left: 8 }}>
        <CartesianGrid horizontal vertical={false} stroke={HAIR} strokeDasharray="2 4" />
        <XAxis dataKey="year" tick={{ fill: INK_MUTED, fontSize: 12, fontFamily: SANS }} stroke={INK_MUTED} />
        <YAxis tick={{ fill: INK_MUTED, fontSize: 13, fontFamily: SERIF }} stroke={INK_MUTED} tickFormatter={(value: number) => formatAmount(value)} />
        <Bar dataKey="gain" fill={INK} isAnimationActive={false}>
          <LabelList dataKey="gain" content={valueLabel} />
        </Bar>
        <ReferenceLine
          y={legalThreshold}
          stroke={OXBLOOD}
          strokeWidth={1.5}
          label={{ value: `Plafond ${legalThreshold / 1000}\u202Fk€`, fill: OXBLOOD, position: "insideTopRight", fontFamily: SANS, fontSize: 12 }}
        />
        <ReferenceLine y={target} stroke={INK} strokeDasharray="6 4" />
      </BarChart>
    </div>
  );
}
