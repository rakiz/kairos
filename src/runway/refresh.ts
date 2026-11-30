import { yearOf } from "../engine/year";
import type { ClientContext, RsuLot } from "../types/domain";
import type { RefreshCadence } from "../types/rules";
import { addDays, addMonths } from "./dates";
import { checkRunwayParams, priceFactor, sessionYear } from "./params";
import type { EngineLot, RefreshPlan, RunwayParams } from "./types";

// Tolerance absorbing binary error in value / price before the floor (an exact ratio must not drop one share).
const SHARE_EPS = 1e-9;

// Everything a tranche needs from the caller, bundled once per call (R9: no deep parameter threading).
interface RefreshFrame {
  grantYear: number;
  cadence: RefreshCadence;
  params: RunwayParams;
  ctx: ClientContext;
}

interface TrancheSpec {
  monthsAfterGrant: number;
  fraction: number;
}

// The cliff first, then the quarterly tranches; the fractions sum to 1 (runway design §3.3).
function trancheSpecs(cadence: RefreshCadence): TrancheSpec[] {
  const quarterly = (1 - cadence.cliffFraction) / cadence.quarterlyTranches;
  const specs: TrancheSpec[] = [{ monthsAfterGrant: cadence.cliffMonths, fraction: cadence.cliffFraction }];
  for (let k = 1; k <= cadence.quarterlyTranches; k++) {
    specs.push({ monthsAfterGrant: cadence.cliffMonths + k * cadence.quarterlyMonths, fraction: quarterly });
  }
  return specs;
}

// One synthetic qualified RSU tranche. Its sale base is the reference price (currentPricePerShare), so the
// price path of the schedule applies to it like to a dossier lot.
function refreshLot(frame: RefreshFrame, index: number, spec: TrancheSpec): EngineLot {
  const grantDate = `${frame.grantYear}-${frame.cadence.grantMonthDay}`;
  const vestDate = addMonths(grantDate, spec.monthsAfterGrant);
  const reference = frame.params.refresh.referencePricePerShare;
  const vestPrice = reference * priceFactor(frame.params, frame.ctx, yearOf(vestDate));
  const value = spec.fraction * frame.params.refresh.annualGrantValueEur;
  const lot: RsuLot = {
    id: `refresh:${frame.grantYear}:${index}`,
    label: `renouvellement ${frame.grantYear}, tranche ${index}`,
    holder: "client",
    currency: "EUR",
    kind: "RSU",
    status: "unvested",
    isQualified: true,
    shares: Math.floor(value / vestPrice + SHARE_EPS),
    soldShares: 0,
    availableFromDate: addDays(vestDate, frame.cadence.sellableDays),
    grantDate,
    vestDate,
    ageDate: null,
    purchasePricePerShare: null,
    plannedSaleYear: null,
    vestPricePerShare: vestPrice,
    currentPricePerShare: reference,
  };
  return { lot, origin: "refresh" };
}

// The tranches of one annual grant, zero-share tranches included (the caller drops them from the engine copy).
// The annual value and the reference price are read from params.refresh (the single copy of the input).
export function refreshTranches(
  grantYear: number,
  cadence: RefreshCadence,
  params: RunwayParams,
  ctx: ClientContext,
): EngineLot[] {
  checkRunwayParams(params);
  const frame: RefreshFrame = { grantYear, cadence, params, ctx };
  return trancheSpecs(cadence).map((spec, index) => refreshLot(frame, index, spec));
}

// Refresh lots of the window (runway design §3.3, R9): grant years start+1 .. start+horizon-6, so that the last
// tranche of the last modelled grant is sellable inside the horizon. A zero annual value means no refresh at all.
export function refreshLots(cadence: RefreshCadence, params: RunwayParams, ctx: ClientContext): RefreshPlan {
  checkRunwayParams(params);
  const start = sessionYear(params);
  const plan: RefreshPlan = {
    lots: [],
    modelledGrants: [],
    unmodelledGrantsFrom: Math.max(start + 1, start + params.horizonYears - 5),
    grantsRoundedToZero: [],
  };
  if (params.refresh.annualGrantValueEur === 0) return { ...plan, unmodelledGrantsFrom: null };
  const lastModelled = start + params.horizonYears - 6;
  for (let grantYear = start + 1; grantYear <= lastModelled; grantYear++) {
    const sold = refreshTranches(grantYear, cadence, params, ctx).filter(({ lot }) => lot.shares > 0);
    plan.modelledGrants.push(grantYear);
    if (sold.length === 0) plan.grantsRoundedToZero.push(grantYear);
    plan.lots.push(...sold);
  }
  return plan;
}
