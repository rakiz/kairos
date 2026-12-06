# Runway.test.tsx

Runway screen tests (design-runway §9.6, RW-26). Fixtures: the RW-5 lot (2 000 shares, vest 200, sellable 2026-01-01, price 200) from `runway/__fixtures__/rwFixtures.ts`; real rules (`RULESETS`), session day 2026-11-30.

- No strategy selected (`strategy={null}`, the Runway tab default): the three-radio fieldset has no radio checked, the strip table (« Bilan des trois stratégies ») and the non-converted-lot flag are rendered, the prompt « Choisissez une stratégie pour afficher le calendrier détaillé. » is shown, and no calendar line, chart or per-year detail is rendered. FATAL with no selection (annualGrossIncome -1) still shows the error line « Projection non calculée » and no projection.
- Empty dossier, FATAL target above the legal threshold, RW-26 (annualGrossIncome -1 FATAL, 0 flagged and running), non-converted lot counted with its reason.
- Strip counts: B2 shows 4 blocked years, B1 shows 1 overshoot year (RW-5 / RW-4); with a selected strategy the no-selection prompt « Choisissez une stratégie » is absent.
- Per-strategy error (§9.1 B5): a hoisted gate mocks `engine/simulate` to fail only sales above 1 600 shares, so on the RW-5 lot B1 errors while A and B2 project. The strip's B1 row shows the `Erreur` prefix and the mapped French fallback « Saisie incohérente » in its single `td`, with no figure cells left; B2 keeps « 4 ans » and A keeps its six figure cells. The gate defaults to off and is disarmed in a `finally`, so the other tests are untouched.
- Frozen rule label from 2027, hypothesis ids H33 H36a H36b H41 H42 H44, refresh and unmodelled-grant lines.
- Both folds closed by default; chart wrapper `role="img"` and explicit 760 x 300 svg size.
- RW-12 (no forbidden verb).
- RW-11, two checks: a static scan of `Runway.tsx`, `runway/*.tsx` and every `.ts`/`.tsx` under `src/runway/**` (fixtures and tests included) for the six mutator names; and a runtime check: the six `vi.fn()` mutator spies of the portfolio stub are not called after mount, an input commit and a strategy selection.
