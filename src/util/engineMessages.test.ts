import { describe, expect, it } from "vitest";
import { explainEngineError } from "./engineMessages";

describe("explainEngineError", () => {
  it("maps a share count error to the shares field in French", () => {
    const error = explainEngineError('Invalid simulation input: lot "abc" shares must be an integer > 0');
    expect(error).toEqual({ field: "shares", text: "Parts\u00A0: nombre entier supérieur à 0." });
  });

  it("maps the ESPP payroll rule to its checkbox", () => {
    const error = explainEngineError(
      'Invalid simulation input: esppExcludedFromGrossIncome must be true when an ESPP discount is taxed via payroll',
    );
    expect(error.field).toBe("esppExcludedFromGrossIncome");
    expect(error.text.startsWith("Cocher «\u00A0Revenu brut hors rabais ESPP\u00A0»")).toBe(true);
  });

  it("never shows the raw English text for an unknown message", () => {
    expect(explainEngineError("Invalid simulation input: something new")).toEqual({
      field: null,
      text: "Saisie incohérente\u00A0: vérifier les champs.",
    });
  });
});
