# simulate.test.ts

Tests of the `simulatePlan` entry point.

- Two qualified sales in one year share the legal cap (D1): 2 × 1 000 shares at vest 200 give 400 000 of acquisition gain; 300 000 is consumed under the cap, the rest is taxed as salary; household base 294 000, IR 99 519.85.
- An invalid input (soldShares above shares) is rejected by `validateSimulationInput` before any computation.
