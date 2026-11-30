# Diagnostic.test.tsx

Integration test on `App`, with a `fetch` stub (Frankfurter: vest day 2025-02-01 rate 0.96219, today
2026-11-29 rate 0.91266). Loads the demo and asserts the converted totals (281 511 / 23,8 % / 61 305 /
29,1 %) once the USD rates resolve, and the USD row in EUR (26 011 €, 5 805 €) keeping its raw origin
(« 28 500 USD au taux BCE du 29/11/2026 (0,91266) », acquisition basis per share « 70 USD au taux BCE du
01/02/2025 (0,96219) »). Also: the legend names the last published rate for a provisional today, the
pending state while the rate is in flight (« conversion en attente », EUR-only 255 500, never
« taux indisponible »), the offline case (exclu : taux indisponible, 22,1 %, « non comptés », O2 notice),
and the local-cache-unavailable notice (n4). Keeps the inline delete confirmation, adding a valid lot,
the French engine error for zero shares and the ESPP payroll rule error. The app's default tab is Import, so `loadDemo()` and the ESPP payroll test click the Diagnostic tab before acting on its content.
