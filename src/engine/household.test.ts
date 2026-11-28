import { describe, expect, it } from "vitest";
import { RULESETS } from "../config/rulesets";
import { marginalRate } from "./household";

const SCALE = RULESETS[0].incomeTax.scalePerPart;

describe("marginalRate (TMI, D5)", () => {
  it("per-part income 21 600 sits in the 11 % bracket", () => {
    expect(marginalRate(21600, SCALE)).toBe(0.11);
  });
  it("per-part income 200 000 sits in the open-ended 45 % bracket", () => {
    expect(marginalRate(200000, SCALE)).toBe(0.45);
  });
});
