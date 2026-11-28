import { describe, expect, it } from "vitest";
import type { EsppLot, Lot, RsuLot } from "../types/domain";
import {
  concentrationRatio,
  eurLots,
  heldShares,
  isConcentrationAlert,
  latentGain,
  lotLatentGain,
  marketValue,
  validationError,
} from "./portfolio";
import { CTX, RULES, RSU_BASE, ESPP_BASE } from "./fixtures";

const rsu = (over: Partial<RsuLot>): RsuLot => ({ ...RSU_BASE, ...over });
const espp = (over: Partial<EsppLot>): EsppLot => ({ ...ESPP_BASE, ...over });

// Hand-computed portfolio (EUR):
//   RSU vested:   100 sh, vest 50,  current 80  -> value 8 000, latent 100 x 30 = 3 000
//   RSU unvested:  50 sh, vest 80,  current 80  -> value 4 000, latent 0
//   ESPP:          20 sh, 5 sold,   mv-at-purchase 100, current 120 -> held 15, value 1 800, latent 15 x 20 = 300
const LOTS: Lot[] = [
  rsu({ id: "a", shares: 100, soldShares: 0, status: "vested", vestPricePerShare: 50, currentPricePerShare: 80 }),
  rsu({ id: "b", shares: 50, soldShares: 0, status: "unvested", vestPricePerShare: 80, currentPricePerShare: 80 }),
  espp({ id: "c", shares: 20, soldShares: 5, marketValueAtPurchasePerShare: 100, currentPricePerShare: 120 }),
];

describe("portfolio", () => {
  it("values held shares only (sold shares leave the portfolio)", () => {
    expect(heldShares(LOTS[2])).toBe(15);
    expect(marketValue(LOTS)).toBe(13800);
  });

  it("computes latent gain against the acquisition basis", () => {
    expect(lotLatentGain(LOTS[0])).toBe(3000);
    expect(latentGain(LOTS)).toBe(3300);
  });

  it("splits concentration into vested-only and vested+unvested ratios", () => {
    // other investable assets 10 200: vested 9 800 / 20 000 ; all 13 800 / 24 000.
    const ratios = concentrationRatio(LOTS, 10200);
    expect(ratios.vested).toBeCloseTo(0.49, 10);
    expect(ratios.all).toBeCloseTo(0.575, 10);
  });

  it("returns null ratios when there is no investable wealth at all", () => {
    expect(concentrationRatio([], 0)).toEqual({ vested: null, all: null });
  });

  it("keeps only EUR lots in the reported totals", () => {
    const usd = rsu({ id: "usd", currency: "USD" });
    expect(eurLots([...LOTS, usd]).map((lot) => lot.id)).toEqual(["a", "b", "c"]);
  });

  it("reads the concentration alert threshold from the rules, not from code", () => {
    expect(RULES.pedagogy.concentrationAlertRatio).toBe(0.5);
    expect(isConcentrationAlert(0.51, RULES)).toBe(true);
    expect(isConcentrationAlert(0.5, RULES)).toBe(false);
    expect(isConcentrationAlert(0.4, { ...RULES, pedagogy: { concentrationAlertRatio: 0.3 } })).toBe(true);
    expect(isConcentrationAlert(null, RULES)).toBe(false);
  });

  it("reports the engine message when the portfolio is invalid", () => {
    const zeroShares = rsu({ id: "z", shares: 0 });
    expect(validationError([zeroShares], CTX, RULES)).toMatch(/shares must be an integer > 0/);
    expect(validationError([], CTX, RULES)).toBeNull();
  });
});
