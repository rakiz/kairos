import { describe, expect, it } from "vitest";
import type { ParsedRsuLot } from "./etrade";
import {
  addDaysIso,
  availableFromDateHypothesis,
  capitalGainsHypothesis,
  countHypotheses,
  discountHypothesis,
  distinctHypotheses,
  earliestVestByGrant,
  grantDateHypothesis,
  qualificationHypothesis,
  residualSalePriceHypothesis,
  vestPriceHypothesis,
} from "./hypotheses";

// The notices of the defaults (design-import-completion-ux §5.3), quoted here so the copy is pinned.
const NOTICE = {
  qualification: "Qualification non connue : attribution traitée comme non qualifiée (hypothèse fiscale). Modifiable.",
  vestProposal: "prix proposé = valeur comptable actuelle, pas un prix de vest ; base de calcul fiscale. Modifiable.",
  vestFallback: "Aucun prix de vest dans les fichiers : valeur comptable actuelle appliquée (hypothèse fiscale). Modifiable.",
  capitalGains: "Plus-values en capital non calculées par l'import : 0 proposé, sans effet sur la simulation actuelle. Modifiable.",
  residualSale: "Prix de vente futur = valeur comptable actuelle, pas un prix de vente attendu (hypothèse fiscale). Modifiable.",
  sellableRsu: "Disponible à partir du : vente possible un an après l'acquisition (vest + 365 jours), restriction du plan observée sur vos exports — modifiable.",
  sellableEspp: "Disponible à partir du : date d'achat proposée ; aucune restriction enregistrée dans vos exports, fenêtres de vente non connues — modifiable.",
  grantDate: "Date d'attribution non trouvée : première date d'acquisition proposée.",
  discount: "Rabais ESPP supposé soumis à la paie (hypothèse fiscale). Modifiable.",
};

function tranche(grantNumber: string, vestDate: string): ParsedRsuLot {
  return {
    grantNumber,
    vestDate,
    shares: 10,
    soldBeforeHorizon: 0,
    sellableFromDate: { value: null, proposal: null, status: "manual-required", source: "fabricated" },
    vestPricePerShare: { value: null, proposal: null, status: "manual-required", source: "fabricated" },
    grantDate: { value: null, proposal: null, status: "manual-required", source: "fabricated" },
    currentPricePerShare: { value: null, proposal: null, status: "manual-required", source: "fabricated" },
    isQualified: { value: null, proposal: null, status: "manual-required", source: "fabricated" },
    status: "vested",
  };
}

describe("hypotheses: the entries of the defaults", () => {
  it("names the qualification of a grant, fiscal, as a hypothesis", () => {
    expect(qualificationHypothesis("G-100")).toEqual({
      subject: "G-100", field: "isQualified", kind: "hypothese", fiscal: true, notice: NOTICE.qualification,
    });
  });

  it("tells the mapper's proposal from the fallback of a vested lot with no price source", () => {
    expect(vestPriceHypothesis("G-100:2024-03-01", "propose")).toEqual({
      subject: "G-100:2024-03-01", field: "vestPricePerShare", kind: "propose", fiscal: true, notice: NOTICE.vestProposal,
    });
    expect(vestPriceHypothesis("G-100:2024-03-01", "hypothese")).toEqual({
      subject: "G-100:2024-03-01", field: "vestPricePerShare", kind: "hypothese", fiscal: true, notice: NOTICE.vestFallback,
    });
  });

  it("names the capital gains of a year without a fiscal effect", () => {
    expect(capitalGainsHypothesis(2023)).toEqual({
      subject: "2023", field: "capitalGains", kind: "hypothese", fiscal: false, notice: NOTICE.capitalGains,
    });
  });

  it("names the price of a sale after the horizon, fiscal", () => {
    expect(residualSalePriceHypothesis("G-100:2024-03-01|2026-09-01")).toEqual({
      subject: "G-100:2024-03-01|2026-09-01", field: "residualSalePrice", kind: "hypothese", fiscal: true, notice: NOTICE.residualSale,
    });
  });

  it("names the sellable date per lot kind and the grant date, none of them fiscal", () => {
    expect(availableFromDateHypothesis("G-100:2024-03-01", "RSU")).toEqual({
      subject: "G-100:2024-03-01", field: "availableFromDate", kind: "hypothese", fiscal: false, notice: NOTICE.sellableRsu,
    });
    expect(availableFromDateHypothesis("ESPP:2025-06-30", "ESPP")).toEqual({
      subject: "ESPP:2025-06-30", field: "availableFromDate", kind: "hypothese", fiscal: false, notice: NOTICE.sellableEspp,
    });
    expect(grantDateHypothesis("G-100:2024-03-01")).toEqual({
      subject: "G-100:2024-03-01", field: "grantDate", kind: "hypothese", fiscal: false, notice: NOTICE.grantDate,
    });
  });

  it("names the payroll taxation of an ESPP discount as the mapper's proposal, fiscal", () => {
    expect(discountHypothesis("ESPP:2025-06-30")).toEqual({
      subject: "ESPP:2025-06-30", field: "discountTaxedViaPayroll", kind: "propose", fiscal: true, notice: NOTICE.discount,
    });
  });
});

describe("hypotheses: addDaysIso (design-import-completion-ux §13)", () => {
  it("adds calendar days in UTC, honouring leap years", () => {
    expect(addDaysIso("2024-02-29", 365)).toBe("2025-02-28");
    expect(addDaysIso("2024-03-01", 365)).toBe("2025-03-01");
    expect(addDaysIso("2025-01-31", 1)).toBe("2025-02-01");
    expect(addDaysIso("2026-05-15", 0)).toBe("2026-05-15");
  });
});

describe("hypotheses: the counting rule (§3.3)", () => {
  it("counts distinct (field, subject) pairs, whatever the list holds", () => {
    const entry = qualificationHypothesis("G-100");
    const other = availableFromDateHypothesis("G-100:2024-03-01", "RSU");
    const list = [entry, entry, other];
    expect(distinctHypotheses(list)).toEqual([entry, other]);
    expect(countHypotheses(list)).toEqual({ total: 2, fiscal: 1 });
  });

  it("counts the fiscal entries with the same rule", () => {
    const entries = [qualificationHypothesis("G-100"), qualificationHypothesis("G-100"), capitalGainsHypothesis(2023)];
    expect(countHypotheses(entries)).toEqual({ total: 2, fiscal: 1 });
  });
});

describe("hypotheses: the first acquisition date of a grant", () => {
  it("keeps the earliest vest date of each grant", () => {
    const earliest = earliestVestByGrant([
      tranche("G-100", "2024-03-01"),
      tranche("G-100", "2023-01-01"),
      tranche("G-200", "2025-06-01"),
    ]);
    expect(earliest.get("G-100")).toBe("2023-01-01");
    expect(earliest.get("G-200")).toBe("2025-06-01");
  });

  it("is empty without any lot", () => {
    expect(earliestVestByGrant([]).size).toBe(0);
  });
});
