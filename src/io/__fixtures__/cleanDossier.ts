// The clean dossier of the acceptance tests (design-import-completion-ux §7.1): minimal G&L, BenefitHistory and
// holding files, written in memory. Every value is fabricated; no row of a real export is reproduced.

import { mapEtradeWorkbooks, type EtradeImportResult, type EtradeInput } from "../etrade";
import { readXlsx, type XlsxWorkbook } from "../xlsx";
import {
  benefitEsppSheet,
  benefitRestrictedSheet,
  buildXlsx,
  glExpandedSheet,
  holdingBlockedSheet,
  holdingUnvestedSheet,
  TIME_STYLES,
  type LayoutRow,
  type XlsxSheetSpec,
} from "./xlsxWriter";

// The horizon of the fixture: the past sale of 2024 is before it, the unvested tranche of 2026 after it.
export const CLEAN_HORIZON = "2025-01-01";

// The identity of the holding view: one grant with 50 unvested shares (§5.4).
export const CLEAN_SNAPSHOT = "G-2001|50";

// One past sale of a vested tranche, priced in the G&L.
const GL_ROWS: LayoutRow[] = [
  {
    "Record Type": "Sell",
    "Plan Type": "RS",
    "Grant Number": "G-2001",
    "Vest Date": "05/15/2024",
    Quantity: 40,
    "Date Sold": "11/02/2024",
    "Proceeds Per Share": "$35.00",
    "Total Proceeds": 1400,
    "Vest Date FMV": 30,
    "Purchase Date": "--",
    "Purchase Price": 0,
    "Adjusted Cost Basis Per Share": "--",
    "Purchase Date Fair Mkt. Value": "--",
    "Grant Date": "--",
    "Grant Date FMV": "--",
    "Qualified Plan?": "--",
    "Ordinary Income Recognized": 200,
  },
  { "Record Type": "Summary", Quantity: 40, "Ordinary Income Recognized": 200 },
];

// One ESPP purchase whose contribution is not an employee one: the discount's payroll taxation is a proposal (g).
const ESPP_ROWS: LayoutRow[] = [
  {
    "Record Type": "Purchase",
    "Purchase Date": "15-SEP-2024",
    "Purchase Price": 150,
    "Purchased Qty.": 50,
    "Purchase Date FMV": "$187.25",
    "Tax Collection Shares": 0,
    "Grant Date FMV": "$160.00",
    "Contribution Source": "Company Contribution",
  },
];

// One grant, two tranches (one vested and sold, one unvested) and the sale event the G&L carries.
const RS_ROWS: LayoutRow[] = [
  { "Record Type": "Grant", "Grant Number": "G-2001", "Grant Date": "15-MAR-2023", "Granted Qty.": 150 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2024", "Granted Qty.": 100 },
  { "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2026", "Granted Qty.": 50 },
  { "Record Type": "Event", "Grant Number": "G-2001", "Event Type": "Shares sold", Date: "02-NOV-2024", "Qty. or Amount": 40 },
];

// The blocked view: neither tranche has a First Sellable Date, so both fall back to vest + 365 days (e applies); the vested tranche keeps its Release Date, which is not a sellable source.
const BLOCKED_ROWS: LayoutRow[] = [
  {
    "Record Type": "unexercisedgrant", "Grant Number": "G-2001", "Vest Date": "15-MAY-2024", "Release Date": "15-MAY-2024",
    "Blocked Qty.": 0, "Est. Market Value": 0,
  },
  {
    "Record Type": "unexercisedgrant", "Grant Number": "G-2001", "Vest Date": "15-MAY-2026",
    "Blocked Qty.": 50, "Est. Market Value": 2000,
  },
  { "Record Type": "Overall Total", "Est. Market Value": 2000 },
];

// The unvested view: the account price (2000 / 50 = 40) and the release value of the vested tranche.
const UNVESTED_ROWS: LayoutRow[] = [
  {
    "Record Type": "Grant", "Grant Number": "G-2001", "Grant Date": "15-MAR-2023",
    "Est. Market Value": 2000, "Unvested Qty.": 50,
  },
  {
    "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2024",
    "Granted Qty.": 100, "Unvested Qty.": 0, "Market Value at Release": 30,
  },
  {
    "Record Type": "Vest Schedule", "Grant Number": "G-2001", "Vest Date": "05/15/2026",
    "Granted Qty.": 50, "Unvested Qty.": 50, "Market Value at Release": "--",
  },
  { "Record Type": "Overall Total", "Est. Market Value": 2000 },
];

async function book(sheets: XlsxSheetSpec[]): Promise<XlsxWorkbook> {
  return readXlsx(await buildXlsx({ sheets, ...TIME_STYLES }));
}

// The files of the clean dossier, ready for the mapper.
export async function cleanDossierInput(): Promise<EtradeInput> {
  return {
    gl: await book([glExpandedSheet(GL_ROWS)]),
    benefit: await book([benefitEsppSheet(ESPP_ROWS), benefitRestrictedSheet(RS_ROWS)]),
    holdingStatus: await book([holdingBlockedSheet(BLOCKED_ROWS), holdingUnvestedSheet(UNVESTED_ROWS)]),
    byStatus: undefined,
    holdingBenefitType: undefined,
    dropped: [],
    snapshot: CLEAN_SNAPSHOT,
    horizonDate: CLEAN_HORIZON,
    columnOverrides: {},
  };
}

// The mapped clean dossier: the input the acceptance tests assemble.
export async function cleanDossierResult(): Promise<EtradeImportResult> {
  return mapEtradeWorkbooks(await cleanDossierInput());
}
