# Percent.tsx

Displays a ratio as a percent through `Amount` (tabular, French separators, narrow no-break space before `%`). The fraction count comes from `percentFractionDigits` (`src/util/format.ts`): a whole percent shows no decimal, an exact one-decimal value such as 0.045 shows « 4,5 % », and anything finer shows two decimals. A basis line never asserts a false integer (wave 11.2 review minor).
