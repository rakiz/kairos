import { describe, expect, it } from "vitest";
import { RULES } from "../data/defaults";
import type { RsuLot } from "../types/domain";
import type { EtradeImportResult, ParsedEsppLot, ParsedRsuLot, Tracked } from "./etrade";
import { cleanDossierResult } from "./__fixtures__/cleanDossier";
import { countHypotheses } from "./hypotheses";
import {
  assembleEtradeImport,
  canCommit,
  committedLots,
  isEsppLotId,
  nonSimulableLots,
  performanceBudgetConsumedOf,
  type ManualInputs,
} from "./assemble";

function tracked<T>(value: T | null, status: Tracked<T>["status"] = "imported", proposal: T | null = null): Tracked<T> {
  return { value, proposal, status, source: "fabricated" };
}

function rsu(overrides: Partial<ParsedRsuLot> = {}): ParsedRsuLot {
  return {
    grantNumber: "G-100",
    vestDate: "2024-03-01",
    shares: 100,
    soldBeforeHorizon: 0,
    sellableFromDate: tracked("2024-03-02"),
    vestPricePerShare: tracked(10),
    grantDate: tracked("2023-03-01"),
    currentPricePerShare: tracked(20, "derived"),
    isQualified: tracked<boolean>(null, "manual-required"),
    status: "vested",
    ...overrides,
  };
}

function espp(overrides: Partial<ParsedEsppLot> = {}): ParsedEsppLot {
  return {
    purchaseDate: "2025-06-30",
    shares: 40,
    soldBeforeHorizon: 0,
    sellableFromDate: tracked("2025-07-01"),
    purchasePricePerShare: tracked(15),
    marketValueAtPurchasePerShare: tracked(18),
    offeringStartFmv: tracked(17),
    discountTaxedViaPayroll: tracked(true, "derived"),
    ...overrides,
  };
}

function result(overrides: Partial<EtradeImportResult> = {}): EtradeImportResult {
  return {
    horizonStartYear: 2026,
    accountPricePerShare: tracked(20, "derived"),
    rsuLots: [rsu()],
    esppLots: [espp()],
    sales: [],
    preHorizonSales: [],
    residuals: [],
    realizedGains: [],
    rejected: [],
    checks: [],
    conflicts: [],
    dropped: [],
    ...overrides,
  };
}

const COMPLETE_MANUAL: ManualInputs = { isQualified: { "G-100": true } };
const assemble = (mapped: EtradeImportResult, manual: ManualInputs) => assembleEtradeImport(mapped, manual, RULES);

function priced(shares: number, saleDate: string, price: number, lotKey = "G-100:2024-03-01") {
  return { lotKey, saleDate, shares, salePricePerShare: tracked(price) };
}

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

describe("isEsppLotId: the id scheme (assemble)", () => {
  it("accepts an ESPP id and rejects RSU ids, including an RSU id whose grant number starts with ESPP:", () => {
    expect(isEsppLotId("ESPP:2024-09-15")).toBe(true);
    expect(isEsppLotId("G-100:2024-03-01")).toBe(false);
    // Grant number "ESPP:X": the RSU id is "ESPP:X:2024-03-01", which a prefix test would take for an ESPP lot.
    expect(isEsppLotId("ESPP:X:2024-03-01")).toBe(false);
  });
});

describe("assembleEtradeImport: values", () => {
  it("builds RSU and ESPP lots with the §7.2 identities and fields", () => {
    const assembled = assemble(result(), COMPLETE_MANUAL);
    const [rsuEntry, esppEntry] = assembled.lots;
    expect(rsuEntry.lot).toMatchObject({
      id: "G-100:2024-03-01",
      label: "G-100",
      kind: "RSU",
      currency: "USD",
      shares: 100,
      soldShares: 0,
      availableFromDate: "2024-03-02",
      vestPricePerShare: 10,
      currentPricePerShare: 20,
      isQualified: true,
      ageDate: null,
      purchasePricePerShare: null,
      plannedSaleYear: null,
      financialPerformance: null,
      lossRiskAbsent: false,
    });
    expect(esppEntry.lot).toMatchObject({
      id: "ESPP:2025-06-30",
      kind: "ESPP",
      purchaseDate: "2025-06-30",
      availableFromDate: "2025-07-01",
      discountTaxedViaPayroll: true,
      currentPricePerShare: 20,
    });
    expect(rsuEntry.currencyFlag).toBe(true);
    expect(assembled.esppExcludedFromGrossIncome).toBe(true);
  });

  it("is deterministic and keeps ids stable across runs", () => {
    const first = assemble(result(), COMPLETE_MANUAL).lots.map((entry) => entry.lot.id);
    const second = assemble(result(), COMPLETE_MANUAL).lots.map((entry) => entry.lot.id);
    expect(second).toEqual(first);
  });

  it("carries the priced sales and the realized-gain entries of the mapper result", () => {
    const assembled = assemble(
      result({
        sales: [{ lotKey: "G-100:2024-03-01", saleDate: "2026-05-10", shares: 10, salePricePerShare: tracked(25) }],
        realizedGains: [
          {
            year: 2025,
            qualifiedGain: tracked(500, "derived"),
            capitalGains: tracked<number>(null, "manual-required"),
            complete: true,
          },
        ],
      }),
      { ...COMPLETE_MANUAL, capitalGainsByYear: { 2025: 0 } },
    );
    expect(assembled.sales).toEqual([
      { lotId: "G-100:2024-03-01", saleDate: "2026-05-10", shares: 10, salePricePerShare: 25 },
    ]);
    expect(assembled.realizedGains[0]).toMatchObject({ year: 2025, qualifiedGain: 500, capitalGains: 0, complete: true, acknowledged: false });
    // The year was answered by the user: it carries no hypothesis of its own.
    expect(assembled.realizedGains[0].hypotheses).toEqual([]);
    expect(canCommit(assembled)).toBe(true);
  });
});

describe("assembleEtradeImport: defaults (design-import-completion-ux §4)", () => {
  it("treats an unanswered grant as not qualified, with one fiscal entry per grant", () => {
    const assembled = assemble(result(), {});
    expect(assembled.lots[0].lot).toMatchObject({ isQualified: false });
    expect(assembled.hypotheses.filter((entry) => entry.field === "isQualified")).toEqual([
      { subject: "G-100", field: "isQualified", kind: "hypothese", fiscal: true, notice: NOTICE.qualification },
    ]);
    expect(canCommit(assembled)).toBe(true);
  });

  it("applies the mapper's proposal to an unvested vest price, and the user's value wins", () => {
    const unvested = rsu({ status: "unvested", vestPricePerShare: tracked(null, "manual-required", 19), currentPricePerShare: tracked(19, "derived") });
    const applied = assemble(result({ rsuLots: [unvested], esppLots: [] }), COMPLETE_MANUAL);
    expect(applied.lots[0].lot).toMatchObject({ status: "unvested", vestPricePerShare: 19 });
    expect(applied.hypotheses).toContainEqual({
      subject: "G-100:2024-03-01", field: "vestPricePerShare", kind: "propose", fiscal: true, notice: NOTICE.vestProposal,
    });
    expect(canCommit(applied)).toBe(true);
    const edited = assemble(result({ rsuLots: [unvested], esppLots: [] }), { ...COMPLETE_MANUAL, vestPriceByLot: { "G-100:2024-03-01": 21 } });
    expect(edited.lots[0].lot).toMatchObject({ vestPricePerShare: 21 });
    expect(edited.hypotheses.filter((entry) => entry.field === "vestPricePerShare")).toEqual([]);
    // The user's price wins over the mapper's value.
    const overMapper = assemble(result({ rsuLots: [rsu()], esppLots: [] }), { ...COMPLETE_MANUAL, vestPriceByLot: { "G-100:2024-03-01": 12 } });
    expect(overMapper.lots[0].lot).toMatchObject({ vestPricePerShare: 12 });
    expect(overMapper.hypotheses.filter((entry) => entry.field === "vestPricePerShare")).toEqual([]);
  });

  it("falls back to the account price for a vested lot with no price source, as a fiscal hypothesis", () => {
    const sourceLess = rsu({ vestPricePerShare: tracked<number>(null, "manual-required") });
    const assembled = assemble(result({ rsuLots: [sourceLess], esppLots: [] }), COMPLETE_MANUAL);
    expect(assembled.lots[0].lot).toMatchObject({ vestPricePerShare: 20 });
    expect(assembled.hypotheses).toContainEqual({
      subject: "G-100:2024-03-01", field: "vestPricePerShare", kind: "hypothese", fiscal: true, notice: NOTICE.vestFallback,
    });
    expect(canCommit(assembled)).toBe(true);
  });

  it("falls back to vest + 365 days for an RSU with no sellable date in the files, and the user's date wins", () => {
    const missing = rsu({ sellableFromDate: tracked<string>(null, "manual-required") });
    const defaulted = assemble(result({ rsuLots: [missing], esppLots: [] }), COMPLETE_MANUAL);
    expect(defaulted.lots[0].lot.availableFromDate).toBe("2025-03-01");
    expect(defaulted.hypotheses).toContainEqual({
      subject: "G-100:2024-03-01", field: "availableFromDate", kind: "hypothese", fiscal: false, notice: NOTICE.sellableRsu,
    });
    expect(canCommit(defaulted)).toBe(true);
    const entered = assemble(result({ rsuLots: [missing], esppLots: [] }), { ...COMPLETE_MANUAL, sellableFromByLot: { "G-100:2024-03-01": "2024-04-01" } });
    expect(entered.lots[0].lot.availableFromDate).toBe("2024-04-01");
    expect(entered.hypotheses.filter((entry) => entry.field === "availableFromDate")).toEqual([]);
    // The user's date wins over the mapper's, and the mapper's date carries no entry.
    const overMapper = assemble(result({ rsuLots: [rsu()], esppLots: [] }), { ...COMPLETE_MANUAL, sellableFromByLot: { "G-100:2024-03-01": "2024-04-01" } });
    expect(overMapper.lots[0].lot.availableFromDate).toBe("2024-04-01");
    expect(overMapper.hypotheses.filter((entry) => entry.field === "availableFromDate")).toEqual([]);
  });

  it("prices a sale after the horizon with the account price, as a fiscal hypothesis, and never blocks", () => {
    const sale = { lotKey: "G-100:2024-03-01", saleDate: "2026-09-01", shares: 5, salePricePerShare: tracked<number>(null, "manual-required") };
    const applied = assemble(result({ sales: [sale] }), COMPLETE_MANUAL);
    expect(applied.sales[0].salePricePerShare).toBe(20);
    expect(applied.hypotheses).toContainEqual({
      subject: "G-100:2024-03-01|2026-09-01", field: "residualSalePrice", kind: "hypothese", fiscal: true, notice: NOTICE.residualSale,
    });
    expect(canCommit(applied)).toBe(true);
    const entered = assemble(result({ sales: [sale] }), { ...COMPLETE_MANUAL, residualSalePrice: { "G-100:2024-03-01|2026-09-01": 30 } });
    expect(entered.sales[0].salePricePerShare).toBe(30);
    expect(entered.hypotheses.filter((entry) => entry.field === "residualSalePrice")).toEqual([]);
  });

  it("defaults the capital gains of a year to 0, as a hypothesis with no fiscal effect", () => {
    const complete = result({
      realizedGains: [{ year: 2025, qualifiedGain: tracked(500, "derived"), capitalGains: tracked<number>(null, "manual-required"), complete: true }],
    });
    const defaulted = assemble(complete, COMPLETE_MANUAL);
    expect(defaulted.realizedGains[0]).toMatchObject({ qualifiedGain: 500, capitalGains: 0, complete: true });
    expect(defaulted.hypotheses).toContainEqual({
      subject: "2025", field: "capitalGains", kind: "hypothese", fiscal: false, notice: NOTICE.capitalGains,
    });
    expect(canCommit(defaulted)).toBe(true);
    const entered = assemble(complete, { ...COMPLETE_MANUAL, capitalGainsByYear: { 2025: 120 } });
    expect(entered.realizedGains[0]).toMatchObject({ capitalGains: 120 });
    expect(entered.hypotheses.filter((entry) => entry.field === "capitalGains")).toEqual([]);
  });

  it("applies the payroll proposal of an ESPP discount, and the user's answer wins", () => {
    const proposal = espp({ discountTaxedViaPayroll: tracked<boolean>(null, "manual-required", true) });
    const applied = assemble(result({ rsuLots: [], esppLots: [proposal] }), {});
    expect(applied.lots[0].lot).toMatchObject({ discountTaxedViaPayroll: true });
    expect(applied.hypotheses).toContainEqual({
      subject: "ESPP:2025-06-30", field: "discountTaxedViaPayroll", kind: "propose", fiscal: true, notice: NOTICE.discount,
    });
    expect(canCommit(applied)).toBe(true);
    const refused = assemble(result({ rsuLots: [], esppLots: [proposal] }), { discountTaxedByLot: { "ESPP:2025-06-30": false } });
    expect(refused.lots[0].lot).toMatchObject({ discountTaxedViaPayroll: false });
    expect(refused.hypotheses.filter((entry) => entry.field === "discountTaxedViaPayroll")).toEqual([]);
    // The user's answer wins over the mapper's value.
    const overMapper = assemble(result({ rsuLots: [], esppLots: [espp()] }), { discountTaxedByLot: { "ESPP:2025-06-30": false } });
    expect(overMapper.lots[0].lot).toMatchObject({ discountTaxedViaPayroll: false });
    expect(overMapper.hypotheses.filter((entry) => entry.field === "discountTaxedViaPayroll")).toEqual([]);
  });

  it("falls back to the first acquisition date of the grant when no grant date is in the files", () => {
    const missing = rsu({ grantDate: tracked<string>(null, "manual-required") });
    const earlier = rsu({ vestDate: "2023-01-01", grantDate: tracked<string>(null, "manual-required") });
    const defaulted = assemble(result({ rsuLots: [missing, earlier], esppLots: [] }), COMPLETE_MANUAL);
    const grantDates = defaulted.lots.flatMap((entry) => (entry.lot.kind === "RSU" ? [entry.lot.grantDate] : []));
    expect(grantDates).toEqual(["2023-01-01", "2023-01-01"]);
    expect(defaulted.hypotheses.filter((entry) => entry.field === "grantDate")).toEqual([
      { subject: "G-100:2024-03-01", field: "grantDate", kind: "hypothese", fiscal: false, notice: NOTICE.grantDate },
      { subject: "G-100:2023-01-01", field: "grantDate", kind: "hypothese", fiscal: false, notice: NOTICE.grantDate },
    ]);
    expect(canCommit(defaulted)).toBe(true);
  });
});

describe("assembleEtradeImport: blocking gaps", () => {
  it("blocks an incomplete year until it is acknowledged and given its qualified gain", () => {
    const incomplete = result({
      realizedGains: [
        { year: 2025, qualifiedGain: tracked<number>(null, "manual-required"), capitalGains: tracked<number>(null, "manual-required"), complete: false },
      ],
    });
    expect(canCommit(assemble(incomplete, COMPLETE_MANUAL))).toBe(false);
    const acknowledgedOnly = assemble(incomplete, { ...COMPLETE_MANUAL, acknowledgedYears: [2025] });
    expect(canCommit(acknowledgedOnly)).toBe(false);
    const done = assemble(incomplete, { ...COMPLETE_MANUAL, acknowledgedYears: [2025], qualifiedGainByYear: { 2025: 300 } });
    expect(done.realizedGains[0]).toMatchObject({ qualifiedGain: 300, capitalGains: 0, complete: false, acknowledged: true });
    expect(canCommit(done)).toBe(true);
  });

  it("blocks an ESPP purchase price or market value the files do not carry", () => {
    const blind = espp({ purchasePricePerShare: tracked<number>(null, "manual-required") });
    const assembled = assemble(result({ rsuLots: [], esppLots: [blind] }), {});
    expect(assembled.pending).toContainEqual({ subject: "ESPP:2025-06-30", field: "purchasePricePerShare", blocking: true });
    expect(canCommit(assembled)).toBe(false);
  });

  it("blocks the payroll taxation of a discount when the files say nothing about it", () => {
    const silent = espp({ discountTaxedViaPayroll: tracked<boolean>(null, "manual-required", null) });
    const assembled = assemble(result({ rsuLots: [], esppLots: [silent] }), {});
    expect(assembled.pending).toContainEqual({ subject: "ESPP:2025-06-30", field: "discountTaxedViaPayroll", blocking: true });
    expect(assembled.hypotheses.filter((entry) => entry.field === "discountTaxedViaPayroll")).toEqual([]);
    expect(assembled.lots[0].lot).toMatchObject({ discountTaxedViaPayroll: false });
    expect(canCommit(assembled)).toBe(false);
  });

  it("blocks a sale after the horizon when no account price can stand in for its price", () => {
    const sale = { lotKey: "G-100:2024-03-01", saleDate: "2026-09-01", shares: 5, salePricePerShare: tracked<number>(null, "manual-required") };
    const priceless = result({ accountPricePerShare: tracked<number>(null, "manual-required"), rsuLots: [], esppLots: [], sales: [sale] });
    const assembled = assemble(priceless, {});
    expect(assembled.sales[0].salePricePerShare).toBeNull();
    expect(assembled.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "residual sale price 2026-09-01", blocking: true });
    expect(assembled.hypotheses.filter((entry) => entry.field === "residualSalePrice")).toEqual([]);
    expect(canCommit(assembled)).toBe(false);
  });

  it("blocks a lot whose snapshot has no price at all, and leaves its vest price without an entry", () => {
    const sourceLess = rsu({
      vestPricePerShare: tracked<number>(null, "manual-required"),
      currentPricePerShare: tracked<number>(null, "manual-required"),
    });
    const priceless = result({ accountPricePerShare: tracked<number>(null, "manual-required"), rsuLots: [sourceLess], esppLots: [] });
    const assembled = assemble(priceless, COMPLETE_MANUAL);
    expect(assembled.lots[0].lot).toMatchObject({ vestPricePerShare: 0, currentPricePerShare: 0 });
    expect(assembled.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "currentPricePerShare", blocking: true });
    expect(assembled.hypotheses.filter((entry) => entry.field === "vestPricePerShare")).toEqual([]);
    expect(canCommit(assembled)).toBe(false);
  });

  it("blocks performanceBudgetConsumed only on the unpriced part of a lot's pre-horizon quantity", () => {
    const sold = rsu({ soldBeforeHorizon: 30 });
    const blocked = assemble(result({ rsuLots: [sold], esppLots: [] }), COMPLETE_MANUAL);
    expect(blocked.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "performanceBudgetConsumed", blocking: true });
    const entered = assemble(result({ rsuLots: [sold], esppLots: [] }), {
      ...COMPLETE_MANUAL,
      budgetConsumedByLot: { "G-100:2024-03-01": 250 },
    });
    expect(entered.lots[0].lot).toMatchObject({ soldShares: 30, performanceBudgetConsumed: 250 });
    expect(canCommit(entered)).toBe(true);
  });

  it("derives performanceBudgetConsumed from the priced pre-horizon lines without a manual entry", () => {
    const sold = rsu({ soldBeforeHorizon: 30 });
    const mapped = result({ rsuLots: [sold], esppLots: [], preHorizonSales: [priced(30, `${RULES.cessionRegime.applicableFromYear}-02-01`, 1000)] });
    const assembled = assemble(mapped, COMPLETE_MANUAL);
    expect(assembled.pending.filter((gap) => gap.field === "performanceBudgetConsumed")).toEqual([]);
    expect(assembled.lots[0].lot.performanceBudgetConsumed).toBeGreaterThan(0);
    expect(canCommit(assembled)).toBe(true);
  });

  it("adds the manual entry to the derived part when a residual is unpriced (partial derivation)", () => {
    const sold = rsu({ soldBeforeHorizon: 40 });
    const mapped = result({ rsuLots: [sold], esppLots: [], preHorizonSales: [priced(30, "2024-04-01", 25)] });
    const blocked = assemble(mapped, COMPLETE_MANUAL);
    expect(blocked.pending).toContainEqual({ subject: "G-100:2024-03-01", field: "performanceBudgetConsumed", blocking: true });
    const entered = assemble(mapped, { ...COMPLETE_MANUAL, budgetConsumedByLot: { "G-100:2024-03-01": 7 } });
    const derivedOnly = assemble(result({ rsuLots: [rsu({ soldBeforeHorizon: 30 })], esppLots: [], preHorizonSales: [priced(30, "2024-04-01", 25)] }), COMPLETE_MANUAL);
    expect(entered.lots[0]?.lot.performanceBudgetConsumed).toBeCloseTo((derivedOnly.lots[0]?.lot.performanceBudgetConsumed ?? 0) + 7, 6);
    expect(canCommit(entered)).toBe(true);
  });

  it("takes the canonical account price for an ESPP-only client (no RSU lot carries it)", () => {
    const assembled = assemble(result({ rsuLots: [], esppLots: [espp()] }), {});
    expect(assembled.lots[0].lot).toMatchObject({ kind: "ESPP", currentPricePerShare: 20 });
  });
});

describe("assembleEtradeImport: the clean dossier (A1, A3, A4)", () => {
  it("opens the gate with zero manual input, and names its fiscal defaults", async () => {
    const mapped = await cleanDossierResult();
    const assembled = assemble(mapped, {});
    expect(canCommit(assembled)).toBe(true);
    expect(assembled.pending).toEqual([]);
    const counts = countHypotheses(assembled.hypotheses);
    // The fiscal entries of the fixture: one per grant, one per unvested tranche, one per payroll proposal.
    const grants = new Set(mapped.rsuLots.map((lot) => lot.grantNumber)).size;
    const unvested = mapped.rsuLots.filter((lot) => lot.status === "unvested").length;
    const payroll = mapped.esppLots.filter((lot) => lot.discountTaxedViaPayroll.value === null && lot.discountTaxedViaPayroll.proposal !== null).length;
    expect(counts.fiscal).toBe(grants + unvested + payroll);
    expect(counts.total).toBe(7);
  });

  it("gives every default its entry, and no entry to a value the user supplied", async () => {
    const mapped = await cleanDossierResult();
    const defaulted = assemble(mapped, {});
    expect(defaulted.hypotheses.map((entry) => `${entry.field}:${entry.subject}`).sort()).toEqual([
      "availableFromDate:ESPP:2024-09-15",
      "availableFromDate:G-2001:2024-05-15",
      "availableFromDate:G-2001:2026-05-15",
      "capitalGains:2024",
      "discountTaxedViaPayroll:ESPP:2024-09-15",
      "isQualified:G-2001",
      "vestPricePerShare:G-2001:2026-05-15",
    ]);
    const answered = assemble(mapped, {
      isQualified: { "G-2001": true },
      vestPriceByLot: { "G-2001:2026-05-15": 42 },
      sellableFromByLot: { "G-2001:2024-05-15": "2025-05-15", "G-2001:2026-05-15": "2026-06-01", "ESPP:2024-09-15": "2024-10-01" },
      discountTaxedByLot: { "ESPP:2024-09-15": false },
      capitalGainsByYear: { 2024: 10 },
    });
    expect(answered.hypotheses).toEqual([]);
  });

  it("defaults the sellable date of the clean fixture: RSU vest + 365 days, ESPP purchase date, both as hypotheses", async () => {
    const assembled = assemble(await cleanDossierResult(), {});
    const rsuDefault = assembled.lots.find((entry) => entry.lot.id === "G-2001:2026-05-15");
    const esppDefault = assembled.lots.find((entry) => entry.lot.id === "ESPP:2024-09-15");
    expect(rsuDefault?.lot.availableFromDate).toBe("2027-05-15");
    expect(esppDefault?.lot.availableFromDate).toBe("2024-09-15");
    expect(assembled.hypotheses).toContainEqual({
      subject: "G-2001:2026-05-15", field: "availableFromDate", kind: "hypothese", fiscal: false, notice: NOTICE.sellableRsu,
    });
    expect(assembled.hypotheses).toContainEqual({
      subject: "ESPP:2024-09-15", field: "availableFromDate", kind: "hypothese", fiscal: false, notice: NOTICE.sellableEspp,
    });
  });

  it("defaults the released tranche too (blank First Sellable Date, Release Date no longer a source), per lot kind with one", async () => {
    const mapped = await cleanDossierResult();
    const assembled = assemble(mapped, {});
    const released = assembled.lots.find((entry) => entry.lot.id === "G-2001:2024-05-15");
    expect(released?.lot.availableFromDate).toBe("2025-05-15");
    expect(assembled.hypotheses).toContainEqual({
      subject: "G-2001:2024-05-15", field: "availableFromDate", kind: "hypothese", fiscal: false, notice: NOTICE.sellableRsu,
    });
    expect(assembled.hypotheses.filter((entry) => entry.field === "availableFromDate").map((entry) => entry.subject).sort())
      .toEqual(["ESPP:2024-09-15", "G-2001:2024-05-15", "G-2001:2026-05-15"]);
  });

  it("attaches the grant entry to every lot of the grant, and counts it once", async () => {
    const mapped = await cleanDossierResult();
    const assembled = assemble(mapped, {});
    const granted = assembled.lots
      .filter((entry) => entry.lot.id.startsWith("G-2001:"))
      .map((entry) => entry.hypotheses.filter((hypothesis) => hypothesis.field === "isQualified").length);
    expect(granted).toEqual([1, 1]);
    expect(assembled.hypotheses.filter((entry) => entry.field === "isQualified")).toHaveLength(1);
  });

  it("commits every lot with no blocking gap, and keeps a lot with a budget addend out", async () => {
    const mapped = await cleanDossierResult();
    const assembled = assemble(mapped, {});
    expect(committedLots(assembled).map((lot) => lot.id)).toEqual(["G-2001:2024-05-15", "G-2001:2026-05-15", "ESPP:2024-09-15"]);
    const sold = rsu({ soldBeforeHorizon: 30 });
    const blocked = assemble(result({ rsuLots: [sold], esppLots: [] }), COMPLETE_MANUAL);
    expect(committedLots(blocked).map((lot) => lot.id)).toEqual([]);
  });
});

describe("performanceBudgetConsumedOf (engine split reuse)", () => {
  const rules = RULES;
  const lot: RsuLot = {
    id: "G-100:2024-03-01",
    label: "G-100",
    holder: "client",
    currency: "USD",
    shares: 100,
    soldShares: 0,
    availableFromDate: "2024-03-02",
    kind: "RSU",
    status: "vested",
    isQualified: false,
    grantDate: "2023-03-01",
    vestDate: "2024-03-01",
    ageDate: null,
    purchasePricePerShare: null,
    plannedSaleYear: null,
    vestPricePerShare: 10,
    currentPricePerShare: 20,
  };
  const saleYear = rules.cessionRegime.applicableFromYear;

  it("consumes nothing when the sale is not above the vest price", () => {
    const flat = [{ lotId: lot.id, saleDate: `${saleYear}-02-01`, shares: 10, salePricePerShare: 10 }];
    expect(performanceBudgetConsumedOf(lot, flat, rules)).toBe(0);
  });

  it("caps the consumption at the performance budget when the gain is larger", () => {
    const large = [{ lotId: lot.id, saleDate: `${saleYear}-02-01`, shares: 100, salePricePerShare: 1000 }];
    const cap = rules.cessionRegime.performanceMultiple * lot.vestPricePerShare * lot.shares;
    expect(performanceBudgetConsumedOf(lot, large, rules)).toBeCloseTo(cap, 6);
  });
});

describe("nonSimulableLots (B6)", () => {
  it("lists every lot that is not in EUR and keeps EUR lots out", () => {
    const eur = { label: "EUR-lot", currency: "EUR" } as never;
    const usd = { label: "G-100", currency: "USD" } as never;
    expect(nonSimulableLots([eur, usd])).toEqual(["G-100"]);
  });
});
