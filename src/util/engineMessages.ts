import { formatAmount, quote } from "./format";

// Engine errors are English and name internal ids. The UI shows French, so each known message maps to a
// French sentence and to the form field it concerns (null = whole-dossier message).
export interface EngineError {
  field: string | null;
  text: string;
}

const MAP: ReadonlyArray<readonly [RegExp, (match: RegExpMatchArray) => EngineError]> = [
  [/shares must be an integer > 0/, () => ({ field: "shares", text: "Parts\u00A0: nombre entier supérieur à 0." })],
  [/prices must be finite/, () => ({ field: null, text: "Cours\u00A0: montant positif attendu." })],
  [/dates must be ISO/, () => ({ field: null, text: "Dates\u00A0: format attendu jj/mm/aaaa." })],
  [/availableFromDate must equal (\w+)/, (m) => ({
    field: null,
    text: `Date de disponibilité\u00A0: doit égaler la date ${m[1] === "vestDate" ? "d’acquisition" : "d’achat"}.`,
  })],
  [/householdParts must be >= (\d+)/, (m) => ({
    field: "householdParts",
    text: `Parts du foyer\u00A0: au moins ${m[1]} pour cette situation.`,
  })],
  [/householdParts must be a multiple of ([\d.]+)/, (m) => ({
    field: "householdParts",
    text: `Parts du foyer\u00A0: multiple de ${formatAmount(Number(m[1]), 1)}.`,
  })],
  [/annualGrossIncome must be/, () => ({ field: "annualGrossIncome", text: "Revenu brut\u00A0: montant positif attendu." })],
  [/esppExcludedFromGrossIncome must be true/, () => ({
    field: "esppExcludedFromGrossIncome",
    text: `Cocher ${quote("Revenu brut hors rabais ESPP")}\u00A0: un rabais ESPP prélevé sur la paie est présent.`,
  })],
];

export function explainEngineError(engineMessage: string): EngineError {
  for (const [pattern, render] of MAP) {
    const match = engineMessage.match(pattern);
    if (match !== null) return render(match);
  }
  return { field: null, text: "Saisie incohérente\u00A0: vérifier les champs." };
}

// Prefix of every error line shown to the user (no-break space before the colon, UX_PRINCIPLES §10).
export function errorLine(text: string): string {
  return `Erreur\u00A0: ${text}`;
}
