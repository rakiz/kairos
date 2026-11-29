# portfolio.test.ts

Covers `portfolio.ts` with a hand-computed portfolio: one vested RSU, one unvested RSU, one ESPP with
sold shares. Checks held-share valuation, latent gain, both concentration ratios, the null denominator,
the threshold read from the rules and the engine message. No currency test: `eurLots` was removed, the
converted EUR views replace it (`fx/convert.ts`); the test keeps no USD lot.
