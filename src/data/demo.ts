import type { ClientContext, Lot } from "../types/domain";
import { defaultClientContext } from "./defaults";

// « Cas type Tech »: one dossier that exercises every lot kind the engine handles.
// Amounts are EUR except the USD lot: its stored amounts stay in USD and enter the totals as EUR only through
// the FX conversion (src/fx/convert.ts).
export const DEMO_LOTS: readonly Lot[] = [
  {
    id: "demo-rsu-vested", label: "RSU 2022, acquis", holder: "client", currency: "EUR", kind: "RSU",
    shares: 1200, soldShares: 0, status: "vested", isQualified: true,
    grantDate: "2022-06-15", vestDate: "2025-06-15", availableFromDate: "2025-06-15", ageDate: null,
    purchasePricePerShare: null, plannedSaleYear: null, vestPricePerShare: 80, currentPricePerShare: 110,
  },
  {
    id: "demo-rsu-unvested", label: "RSU 2025, non acquis", holder: "client", currency: "EUR", kind: "RSU",
    shares: 800, soldShares: 0, status: "unvested", isQualified: true,
    grantDate: "2025-09-01", vestDate: "2027-09-01", availableFromDate: "2027-09-01", ageDate: null,
    purchasePricePerShare: null, plannedSaleYear: null,
    // Unknown until vesting: the current price stands in, so the latent gain is nil (hypothesis).
    vestPricePerShare: 110, currentPricePerShare: 110,
  },
  {
    id: "demo-rsu-nonqualified", label: "RSU 2023, non qualifié", holder: "client", currency: "EUR", kind: "RSU",
    shares: 600, soldShares: 0, status: "vested", isQualified: false,
    grantDate: "2023-03-01", vestDate: "2025-03-01", availableFromDate: "2025-03-01", ageDate: null,
    purchasePricePerShare: null, plannedSaleYear: null, vestPricePerShare: 90, currentPricePerShare: 110,
  },
  {
    id: "demo-espp", label: "ESPP 2026, rabais 15 %", holder: "client", currency: "EUR", kind: "ESPP",
    shares: 500, soldShares: 0, availableFromDate: "2026-03-01", purchaseDate: "2026-03-01",
    purchasePricePerShare: 85, marketValueAtPurchasePerShare: 100, offeringStartFmv: null,
    discountTaxedViaPayroll: true, currentPricePerShare: 115,
  },
  {
    id: "demo-rsu-usd", label: "RSU US 2024, acquis", holder: "client", currency: "USD", kind: "RSU",
    shares: 300, soldShares: 0, status: "vested", isQualified: true,
    grantDate: "2024-02-01", vestDate: "2025-02-01", availableFromDate: "2025-02-01", ageDate: null,
    purchasePricePerShare: null, plannedSaleYear: null, vestPricePerShare: 70, currentPricePerShare: 95,
  },
];

// Patrimoine 900 k€ is the wealth held outside employer stock (otherInvestableAssets).
export const DEMO_CONTEXT: ClientContext = {
  ...defaultClientContext(),
  filingStatus: "single",
  householdParts: 1,
  annualGrossIncome: 180000,
  esppExcludedFromGrossIncome: true,
  otherInvestableAssets: 900000,
  expectedStockGrowthPct: 0.04,
};
