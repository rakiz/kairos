import { CTX, ESPP_BASE, RSU_BASE, RULES } from "../../engine/fixtures";
import type { SaleEvent } from "../../types/api";
import type { ClientContext, EsppLot, RsuLot } from "../../types/domain";
import type { EngineLot, RunwayParams, SaleTranche } from "../types";

// Placeholder scale, 2026 rules, session day 2026-11-30 (runway design §9 preamble).
export const RW_RULES = RULES;
export const RW_SESSION = "2026-11-30";

export function rwCtx(overrides: Partial<ClientContext> = {}): ClientContext {
  return { ...CTX, ...overrides };
}

// Defaults of §9: target 300 000, FIFO, 10-year horizon, 3-year wait, no refresh, reference price 200.
export function rwParams(overrides: Partial<RunwayParams> = {}): RunwayParams {
  return {
    targetAnnualAcquisitionGain: 300000,
    ordering: "fifo",
    refresh: { annualGrantValueEur: 0, referencePricePerShare: 200 },
    horizonYears: 10,
    waitYears: 3,
    sessionDayIso: RW_SESSION,
    ...overrides,
  };
}

// A dossier RSU lot as an engine copy (origin dossier, stored soldShares).
export function dossierRsu(overrides: Partial<RsuLot> & { id: string }): EngineLot {
  return { lot: { ...RSU_BASE, ...overrides }, origin: "dossier" };
}

// A dossier ESPP lot as an engine copy.
export function dossierEspp(overrides: Partial<EsppLot> & { id: string }): EngineLot {
  return { lot: { ...ESPP_BASE, ...overrides }, origin: "dossier" };
}

// Engine sales of a calendar. The sale price is the lot's current price, valid for a zero growth path (CTX).
export function salesOf(tranches: readonly SaleTranche[], lots: readonly EngineLot[]): SaleEvent[] {
  return tranches.map((tranche) => {
    const hit = lots.find((entry) => entry.lot.id === tranche.lotId);
    if (hit === undefined) throw new Error(`no engine lot "${tranche.lotId}"`);
    return {
      lotId: tranche.lotId,
      saleDate: tranche.saleDate,
      shares: tranche.shares,
      salePricePerShare: hit.lot.currentPricePerShare,
    };
  });
}
