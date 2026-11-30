# FX rates layer — design (D11), rev 6

Status: design contract, rev 6; deliverable 1 implemented (`src/fx/`, `src/hooks/useFxRates.ts`), deliverable 2 pending, deliverable 3 implemented · **rev 6 = surgical fix after the final NO-GO (strong review r2: F1–F3 major, m1–m5 minor); round-3 review is forbidden — closure is verified at the commit review; no redesign, O1–O5 unchanged (§12); see §15 Review trail** · rev 4 applied the strong-review r1 NO-GO (N1–N3 blocking, M1–M3 major, W-a–W-f worth-fixing): import-preview conversion deferred and its guard kept (N1/M3), default test fetch stub (N2), snapshot provisional from the loaded cache (N3), session-day projection semantics (M1), single-flight abort ownership (M2), retry cadence and cache-map migration (W-a/W-b), `peekFxRate` removed (W-c), task coverage and frozen concentration oracles (W-d/W-f), rollback caveat (W-e). The round-2 core semantics (published vs projection, finality horizon, io↔fx boundary, deliverable order) are unchanged. O1–O5 are unchanged (§12). · Date: 2026-11-29 · Scope: `src/fx/` (new), `src/hooks/useFxRates.ts` (new React binding), App-level FX owner (`src/App.tsx`), Diagnostic and forms wiring (`src/components/Diagnostic.tsx`, `LotForm.tsx`, `ContextForm.tsx`), import-preview label only (`src/components/import/LotsTable.tsx`, no FX props), `src/test/setup.ts` (default fetch stub + localStorage reset, task 0), `src/engine/portfolio.ts` cleanup, tests
Contract: SPEC.md D11, D7, D9, D15, D16; Constraints "Data model v1" (SPEC.md:67-73); types `src/types/domain.ts`, `src/types/rules.ts`; config `src/config/tax-rules-2026.json`; PRODUCT.md guardrail "Local-first, absolute" (`PRODUCT.md:28`) and success criterion (`:64`); ANTI_PATTERNS #23 (`ANTI_PATTERNS.md:34`) and escalation (`:56`).
Data rule: this document cites no client row, lot value or client identifier. Numbers are API facts (probed) or fixture values. Demo lot values are the project's own fabricated demo (`src/data/demo.ts`).

## 0. Decisions at a glance

| # | Question | Decision (one line) |
|---|---|---|
| Q1 | Contract shape | Pure async `resolveFxRate` (injected `fetch`, clock and policy constants) + sync `lookupFxRate` returning `resolved \| pending \| unavailable`; one `FxRate` shape with `provisional`. |
| Q2 | Cache schema | One localStorage key `kairos.fx.v1`, JSON `schema: 1`, four maps: `aliases` + `rates` (published ECB values, write-once), `projections` (session-day mapping only, non-write-once, pruned), `manual` (fallback, non-write-once); recent past-date provisional observations are in-memory only (`sessionProjections`), as is the per-pair attempt clock `lastAttemptAt` (F2). Missing maps are read as empty (W-b). Read-merge-write on every write. Unavailable storage → in-memory, flagged. |
| Q3 | Resolution | validate → pre-series → published → session-day projection / per-session recent projection → manual → quarantine → one GET (single-flight) → typed error. A provisional mapping is never persisted as a final alias; a finality horizon of `FINALITY_LAG_DAYS` protects against the edge cache, and a projection is never reused for a later past date (M1). |
| Q4 | Integration | Three deliverables (the third deferred, §6). Conversion at the VIEW boundary (`toReportedLot`). Stored lots keep their currency. Every engine call receives converted lots only (§4.5). Dossier resolution effect lives in `App`; the import preview does NOT resolve FX in this wave and keeps the non-simulable guard (N1); forms resolve their candidate imperatively. |
| Q5 | `fxRateBasis` | `spotAtDate` only (the only value in the enum). `monthlyAvg` deferred until H11 is validated. |
| Q6 | Out of scope | Cache `.json` export (TODO.md:44 task), cache admin UI, non-USD currencies in the demo, manual-rate form UI (data path only, O4), guaranteed same-day edge-cache bypass, import-preview FX conversion (deferred to deliverable 3, §6). |
| Q7 | Tests | Zero network: `src/test/setup.ts` installs a default throwing `fetch` and resets localStorage, landed FIRST (task 0, before any `fetchOnce`/resolve code, m1/m2); every FX test injects its own double. Rendered-figure oracles are frozen on the RENDERED strings (0 decimals, F1, §8). Hook, resolver, pending and wiring tests added (§8). |
| Q8 | Owner | `App` owns `fx` (which carries the session `todayIso`, the single source of the day, m3); `App` runs the dossier `useFxRates`; `Diagnostic` subscribes with `useFxSnapshot`; the import preview has no FX binding (N1); forms call `fx.resolveMany` at submit (§4.3). |
| Q9 | Published vs projection | A PUBLISHED mapping is immutable and write-once. A PROJECTION maps a requested date with no observed publication to the last published rate; a durable projection exists only for the session day, a recent past date is a per-session in-memory observation, never loaded from the blob; both are provisional, revalidated (cadence counted from the last ATTEMPT, `lastAttemptAt`, F2), and never written as a final alias (§4.2, §5, M1). |

Open items: none blocking the design. O1–O5 are recorded as decisions (§12). Verification remains for A1a/A2/A3 (deliverable 1, task 1) and the edge-cache behaviour at a real publication boundary is a documented residual risk (R14), not a blocking assumption.

## 1. Goal

Once a dossier holds non-EUR lots, the Diagnostic totals include them, converted to EUR at the ECB reference rate of the relevant date, with a visible legend giving the effective date, the requested date, the rate, the source and whether the mapping is provisional — and no lot is ever converted with a missing or zero rate, nor sent to the engine unconverted.

Verifiable form: for the demo USD lot (300 sh × 95 USD current price, `src/data/demo.ts:34-37`), the Diagnostic lot row renders its value as `26 011 €` (0 decimals, F1; computed intermediate 26 010.81, not rendered; §8, case C-6a / §8.9), and with the network blocked and an empty cache the lot is listed as excluded with a reason, never counted as 0. Before a rate resolves, the lot shows "conversion en attente", never "taux indisponible" (D4).

## 2. Current state (grounded)

Consumers of the non-EUR distinction today:
- `src/engine/portfolio.ts:12-14` `eurLots` filters `currency === "EUR"`; its only production caller is `src/components/Diagnostic.tsx:5,31`.
- `src/components/Diagnostic.tsx:32-33` builds `foreign`; the exclusion sentence is `Diagnostic.tsx:111-116` ("conversion FX à venir (D11)").
- `src/components/LotTable.tsx:53,61,64` shows raw amounts in the lot's own currency (`unit={lot.currency …}`, e.g. "28 500 USD").
- `src/io/assemble.ts:288-290` `nonSimulableLots` returns the labels of non-EUR lots; used by `src/components/import/LotsTable.tsx:50`, which shows "Devise USD : non simulable tant que non converti" at `LotsTable.tsx:67-69`. A UI-level gate exists for the import preview; rev 4 KEEPS it, because the preview does not resolve FX in this wave (N1, C3).
- Engine validation receives RAW lots today: `src/components/LotForm.tsx:164` (`validationError([...otherLots, built.lot], …)`; `otherLots` from raw `lots`, `Diagnostic.tsx:169`) and `src/components/ContextForm.tsx:128` (`validationError(lots, …)`; `lots={lots}` at `Diagnostic.tsx:187`). The engine itself never reads `currency` (`src/engine/*`: no reader outside `portfolio.ts:13`), so a USD amount reaching `validationError` is checked as EUR, silently.
- Imported lots are USD: `src/io/assemble.ts:103` (`currency: USD_CURRENCY`). Their prices are raw broker values: RSU vest price `assemble.ts:86`, ESPP prices `assemble.ts:157-158`, `offeringStartFmv` `assemble.ts:159` (raw, no date). `performanceBudgetConsumed` is derived from raw sale prices at `assemble.ts:235`. The E*TRADE design states the same (`docs/design-etrade-import.md:85`, `:209`).
- Current price of an imported lot: `assemble.ts:110` `currentPricePerShare: currentPrice ?? 0`. The account snapshot is undated, and a missing price becomes `0` silently (observed; out of wave, §11).
- Domain types say the amounts are EUR: `src/types/domain.ts:17-18` ("engine amounts are already EUR (D11)") — false for imported lots (C2, §9).
- `fxRateBasis`: typed `src/types/rules.ts:112`; enum `FX_BASIS = ["spotAtDate"]` at `src/config/parseTaxRules.ts:33`, parsed at `:213`; value `src/config/tax-rules-2026.json:63`; hypothesis H11 `status: "pending"` at `tax-rules-2026.json:75`.
- State: `src/hooks/usePortfolio.ts:38` ("In-memory state only. Persistence … is wave 4"). `App` owns `usePortfolio` (`src/App.tsx:28`) and renders `<Diagnostic>` only on its tab (`App.tsx:79-80`), so Diagnostic is unmounted on every tab switch. `EtradeImportView` is rendered without FX props (`App.tsx:83`); it renders `LotsTable` at `EtradeImportView.tsx:101`. No `localStorage` and no `fetch(` call exists in `src/` (grep, non-test). **This feature introduces the first localStorage use and the first network call of the app.**
- SUPERSEDED by deliverable 3 (§6 Deliverable 3; the surface is recorded once, in §14) — kept for the record: The import view promises "Les fichiers restent dans votre navigateur. Aucune donnée n'est envoyée." (`src/io/importInput.ts:8`, rendered by `FileIngest.tsx:42`). Rev 4 keeps the preview FX-free, so this sentence remains true and is NOT amended (C7 resolved by N1).
- The import preview cannot assemble a complete lot with the current state: `ImportCompletion.tsx:22` owns `manual` below the table, while `LotsTable.tsx:49-50` calls `assembleEtradeImport(result, {}, RULES)`; `isQualified` is always blocking with `manual={}` (and `grantDate` is blocking when absent, `assemble.ts:141-142`), so `committedLots` (`assemble.ts:266`) is empty for the RSU lots. A preview conversion over `committedLots` would fetch 0 pairs and show no converted lot (N1). Rev 4 therefore defers the preview conversion (§6) and keeps `nonSimulableLots`; deliverable 3 converts the parsed lines instead (F3, §6).
- Store pattern: `usePortfolio` is a `useState` + `useRef` hook (`usePortfolio.ts:39-47`). React is `^19.3.1` (`package.json:15`); `useSyncExternalStore` is built in.
- StrictMode: `src/main.tsx:12` wraps `<App />`, so effects run twice in development.
- Test setup: `src/test/setup.ts` only imports `jest-dom`, registers `cleanup`, and has no `fetch` stub. Once `App` owns the store (§4.3), an unstubbed `<App />` with the demo USD lot would issue a real request (N2). The default throwing stub (and a localStorage reset) is landed FIRST, as task 0 at the head of deliverable 1 (§8 step 0, §13), before any `fetchOnce`/resolve code exists (m1/m2).
- Existing tests that would break if the preview received FX props or the notice changed: `src/App.test.tsx:18` asserts the current import notice; `src/components/import/import.test.tsx:110,122` render `<EtradeImportView />` without props. Rev 4 keeps both unchanged (M3).
- TODO: FX task `TODO.md:46`; localStorage persistence `TODO.md:47`; CSV and `.json` export `TODO.md:44`.

## 3. Verified API facts (probed 2026-11-29)

Probes are the orchestrator's live probes, re-run here where marked (R). New probes for rev 3 are marked (R3); rev 4 changes no API fact.

| Fact | Evidence | Consequence |
|---|---|---|
| Base `https://api.frankfurter.dev/v2`; provider route `GET /v2/providers/ecb/rate/{base}/{quote}?date=YYYY-MM-DD` | Re-run (R): `…/providers/ecb/rate/usd/eur?date=2026-11-28` → `{"date":"2026-11-27","base":"USD","quote":"EUR","rate":0.91266}` | `base=USD, quote=EUR` returns EUR per 1 USD. Multiply USD amounts by `rate`. |
| The response `date` is the EFFECTIVE ECB date | Re-run (R): Saturday 2026-11-28 → `"date":"2026-11-27"`; Saturday 2025-02-01 (demo vest date) → `{"date":"2025-01-31","rate":0.96219}` | Cache key = effective date. The API resolves non-trading days; the client does not. |
| Blended route is NOT the reference | Orchestrator probe: `/v2/rate/usd/eur?date=2026-11-28` → `{"date":"2026-11-28","rate":0.91163}` (112 sources) | Route MUST be provider-scoped (`providers/ecb`). |
| Two-field body is valid | Re-run (R): `?date=1999-01-04` → `{"date":"1999-01-04","rate":0.84825}` (no `base`/`quote`) | `base`/`quote` are optional in parsing, validated when present. |
| Series start | Re-run (R): 1999-01-04 accepted; orchestrator probe `?date=1999-01-02` → HTTP 404 `{"status":404,"message":"not found"}` | Requests before 1999-01-04 short-circuit client-side. |
| CORS / CDN | Orchestrator probe: `access-control-allow-origin: *`, GET/OPTIONS; `cache-control: public, max-age=86400, stale-while-revalidate=86400, stale-if-error=86400` | GET from GitHub Pages allowed. The CDN cache does not replace the permanent cache. |
| The date URL is edge-cached (R3) | Repeat `?date=2026-11-27` → `cf-cache-status: HIT`, `age: 9`; a client request header `Cache-Control: no-cache` still returns `cf-cache-status: HIT` | A same-URL refetch is not guaranteed to observe a new publication. The design never finalizes a recent mapping from a single observation (finality horizon, §4.2). |
| The "latest" route has the same intraday limit (R3) | `GET /v2/providers/ecb/rate/usd/eur` (no `date`) → `{"date":"2026-11-27",…}`, `cache-control: max-age=19893` at 18:28 UTC (expires 23:59 UTC) | The latest route is not a cache-busting mechanism; it is not used for a requested date. |
| Unknown query parameters are rejected (R3) | `?date=…&_=1732950000000` → HTTP 422 `{"status":422,"message":"unknown parameter: _"}`; `&providers=ecb` on the provider route → 422 "providers is implied by the route; drop the parameter" | No arbitrary cache-buster. A timestamp or nonce in the URL is not an option. |
| Equivalent valid parameters are accepted (R3) | `&expand=providers` → 200, same rate + `providers` array; `&base=USD`, `&quotes=EUR` → 200, same body | `expand=providers` is a valid alternate URL (distinct edge key) for a best-effort revalidation; the parser ignores extra fields. It is not a guarantee (shared edge cache). |
| CORS preflight for `cache-control` (R3) | `OPTIONS` with `Access-Control-Request-Headers: cache-control` → `access-control-allow-headers: cache-control`, `access-control-max-age: 7200` | `fetch(..., { cache: "no-store" })` is allowed by CORS; it bypasses the browser cache, not the edge cache. |
| Attribution | Not required; appreciated | Legend: "Taux BCE du <effective date> via frankfurter.dev". |

Assumptions (not probed; checked in task 1 before the cache is shipped as permanent):
- A1a: for a requested date more than `FINALITY_LAG_DAYS` (3) calendar days in the past (`requestedDate < todayIso - 3 days`), the requested→effective mapping is final (no publication is backdated after that horizon; no published rate is revised).
- A1b (design invariant, not an API assumption): for a requested date inside the horizon, a response whose `effectiveDate < requestedDate` is a PROJECTION, never a final alias, until a response with `effectiveDate === requestedDate` is observed.
- A2: a published ECB reference rate is never revised. A violation is surfaced as `cache-conflict`, never overwritten.
- A3: the success body carries `date` (ISO) and `rate` (finite JSON number) — required; `base`, `quote`, `providers` optional. Other fields ignored.

`FINALITY_LAG_DAYS = 3` is a cache-staleness policy, not a tax value (D15 does not apply). Derivation: max-age 24 h + stale-while-revalidate 24 h + stale-if-error 24 h (probed headers) is a worst-case 72 h edge window; a mapping older than 3 days cannot have been served from a pre-publication response. It is injected as a policy parameter, not read from the tax rules.

## 4. Contract

### 4.1 Module `src/fx/` (new)

```ts
// src/fx/types.ts
export type FxRateBasis = "spotAtDate";                      // same literal as rules.ts:112; monthlyAvg not added (Q5)
export type FxSource = "ecb" | "manual";
export type FxProvenance = "cache" | "fetched" | "manual";   // how THIS lookup obtained the value
export interface FxRate {
  currency: string;          // ISO 4217, uppercase, 3 letters
  rate: number;              // EUR per 1 unit of currency; finite, > 0
  requestedDate: string;     // ISO yyyy-mm-dd, the date the caller asked for
  effectiveDate: string;     // source "ecb": publication date of the rate (<= requestedDate).
                             // source "manual": the valuation date the user attached the rate to (= requestedDate); NOT a publication date (§5, W12)
  basis: FxRateBasis;        // passed in by the caller from the rules file (D15)
  source: FxSource;
  provenance: FxProvenance;  // invariant: provenance === "manual" iff source === "manual"
  provisional: boolean;      // true ONLY for an ECB PROJECTION: effectiveDate < requestedDate and the
                             // requested date has no observed publication. Durable only for the session day;
                             // a recent past date is a per-session in-memory observation (M1).
                             // A persisted alias is never provisional; a manual rate is never provisional.
}
export type FxErrorKind =
  | "invalid-input"          // currency not 3 letters, date not ISO
  | "future-date"            // requestedDate > todayIso (today is an argument, never the clock)
  | "before-series"          // requestedDate < 1999-01-04, no request made
  | "offline"                // fetch rejected without our timeout (network, CORS)
  | "timeout"                // our AbortController fired
  | "http-error"             // non-2xx other than the series case; status in detail
  | "malformed-response"     // body not JSON or not the expected shape, or effectiveDate > requestedDate
  | "cache-conflict";        // a fetched publication collides with a different immutable entry (§4.2 step 8)
export interface FxError { kind: FxErrorKind; currency: string; requestedDate: string; detail?: string; }
export type FxResult = { ok: true; fx: FxRate } | { ok: false; error: FxError };

export interface FxPair { currency: string; requestedDate: string; }
export interface FxPolicy { provisionalStaleMs: number; finalityLagDays: number; }
export type FxLookup =
  | { state: "resolved"; fx: FxRate }
  | { state: "pending" }                                   // a valid pair that needs a request; not a failure
  | { state: "unavailable"; reason: FxErrorKind };         // deterministic failure or quarantine; no request pending

export interface FxSnapshot {
  revision: number;
  persisted: boolean;
  readOnly: boolean;
  quarantined: readonly string[];   // pair keys "USD|2026-11-28" with a terminal fetch error and no usable value
  refreshFailed: readonly string[]; // pair keys whose last refresh failed but a projection/manual is usable
  provisional: readonly string[];   // pair keys whose resolved FxRate.provisional is true, including a durable
                                    // session-day projection loaded from the blob before any resolve (N3)
  lastAttemptAt: Readonly<Record<string, number>>; // pair key -> epoch ms (injected clock) of the last GET ISSUED for the pair,
                                    // success or failure (F2). Distinct from `observedAt`, which only advances on a write.
                                    // In-memory only, never persisted: a reload has no attempt clock and re-arms the cadence.
}
export interface FxStore {
  readonly todayIso: string;   // the session day, fixed at creation (N3)
  readonly policy: FxPolicy;   // policy.timeoutMs is the request timeout (store.ts:13); no separate parameter
  subscribe(listener: () => void): () => void;
  getSnapshot(): FxSnapshot;
  // m3: the store is the single source of the day and of the policy. Neither `todayIso` nor `policy` is a
  // parameter of `lookupFxRate`/`resolveMany`; they read `store.todayIso` and `store.policy`.
  resolveMany(pairs: readonly FxPair[], opts: { basis: FxRateBasis }): Promise<FxResult[]>;
  clearQuarantine(currency: string, requestedDate: string): void;
}
// The unit lookup is a FREE function, not a store method: `lookupFxRate(store, currency, requestedDate)`
// returns the three states resolved/pending/unavailable. The store exposes no `lookup` method.
export function lookupFxRate(store: FxStore, currency: string, requestedDate: string): FxLookup;
```

Module responsibilities:
- `source.ts`: `FX_API_BASE`, `FX_PROVIDER = "ecb"`, `FX_SERIES_START = "1999-01-04"` (a source fact, not a tax value: D15 does not apply), `fxRateUrl(currency, date)`, `fxRateUrl(currency, date, { expandProviders?: boolean })` (the alternate form is a source detail; the parser ignores `providers`).
- `parse.ts`: `parseFxResponse(body: unknown, currency, requestedDate)` → `{ effectiveDate, rate }` or `malformed-response`. Rules: `date` ISO, `rate` finite > 0, `effectiveDate <= requestedDate`; `base`/`quote`, if present, must equal the requested pair (`USD`/`EUR`, case-insensitive); extra fields (`providers`) ignored.
- `cache.ts`: the four maps, the localStorage adapter, the merge/prune rules (§5).
- `store.ts`: `createFxStore({ now, todayIso, policy, fetch?, storage? })`, `lookupFxRate` (the free function, `lookupFxRate(store, currency, requestedDate)`; it reads `store.todayIso`/`store.policy`, m3; the store exposes no `lookup` method), `fetchOnce` (records `lastAttemptAt` when it starts a new flight, F2), `resolveMany` (fills each `ResolveInput.todayIso` from `store.todayIso`), quarantine, snapshot (§4.3). `todayIso` is the session day used to select the durable projection loaded from the blob (N3) and the only day any lookup or resolve uses (m3); the store wires the `ResolveDeps` defaults (`provisionalStaleMs`/`finalityLagDays` from `policy`); `policy` is exposed to the hook for the revalidation timer. `peekFxRate` is removed: it had no caller and its `FxRate | null` return is exactly the state D4 forbids at the conversion boundary (W-c).
- `resolve.ts`: `resolveFxRate` (§4.2).
- `pairs.ts`: `requiredPairs(lots, todayIso)` and `requiredRateDates(lot, todayIso)` — the single source of truth for which dates a conversion needs (§4.4).
- `convert.ts`: `toReportedLot` (§4.4).
- `src/hooks/useFxRates.ts`: the React binding (`useFxSnapshot`, `useFxRates`); it imports React and the pure `src/fx/` module, never `src/io/`.

Each file gets its `.md` companion, as in `src/engine/` (for example `src/engine/portfolio.md`).

### 4.2 Resolution

```ts
export interface ResolveInput {
  currency: string;
  requestedDate: string;
  todayIso: string;          // the session day; never read from the clock here
  basis: FxRateBasis;
}
export interface ResolveDeps {
  store: FxStore;
  fetch: typeof fetch;
  timeoutMs: number;
  provisionalStaleMs: number; // freshness window for a projection (default 30 min)
  finalityLagDays: number;    // FINALITY_LAG_DAYS (default 3)
  now: () => number;          // epoch ms; injected (Date.now in App, a fake in tests)
}
export function resolveFxRate(input: ResolveInput, deps: ResolveDeps): Promise<FxResult>;
```

Cascade, each step short-circuiting:
1. Validate: `currency` matches `/^[A-Z]{3}$/`, both dates ISO, `requestedDate <= todayIso`. Failure → `invalid-input` / `future-date`, no request.
2. `requestedDate < FX_SERIES_START` → `before-series`, no request.
3. Resolve from the cache, in this order (the PUBLISHED facts first, the PROJECTIONS second, the manual fallback last):
   1. `rates[currency|requestedDate]` exists → a publication for that exact date; `effectiveDate = requestedDate`, `provisional: false`, `provenance: "cache"`. If an alias for the same requested date exists and points to a DIFFERENT effective date, the cache is inconsistent → `cache-conflict`.
   2. `aliases[currency|requestedDate]` exists and `rates[currency|effectiveDate]` exists → `provisional: false`, `provenance: "cache"` (`rates` values are always `source: "ecb"` in rev 4).
   3. SESSION-DAY projection: `requestedDate === todayIso` AND `projections[currency|requestedDate]` exists AND `rates[currency|projection.effectiveDate]` exists → usable. The projection is DUE for refresh only when `now - max(projection.observedAt, lastAttemptAt[key] ?? 0) >= provisionalStaleMs` (F2: the cadence counts from the last ATTEMPT, not only from the last successful write; `observedAt` advances only on a write, so counting from it alone would let every `visibilitychange` re-issue a GET after a failed refresh). If NOT due, return `provisional: true`, `provenance: "cache"`, no request. If due, continue to steps 4-8 to refresh it (single-flight; `fetchOnce` stamps `lastAttemptAt[key] = now()` when it issues the GET, whatever the outcome); on success it upgrades or replaces the projection, on failure it returns the existing projection with `provisional: true` and records `refreshFailed` (the lot stays converted, the legend can say "actualisation impossible"; no new GET before the next window counted from the failed attempt).
   4. RECENT PAST-DATE session projection: `requestedDate < todayIso` AND `requestedDate >= todayIso - finalityLagDays` AND `sessionProjections[currency|requestedDate]` (in-memory, written by a resolve in THIS session) AND `rates[currency|effectiveDate]` exists → usable under the same due rule (`max(observedAt, lastAttemptAt)`, F2). A durable `projections` entry loaded from the blob for a date other than `todayIso` is IGNORED and pruned on the next write: a mapping observed before the requested date's publication is never reused days later (M1).
   5. `manual[currency|requestedDate]` exists → `source/provenance: "manual"`, `effectiveDate = requestedDate`, `provisional: false`.
   No request for a fresh projection or a manual entry.
4. Quarantine: if the pair `currency|requestedDate` failed earlier in this session AND no projection or manual entry is usable, return that error. No request (W3). Only an explicit user retry clears it (`store.clearQuarantine`). A pair with a usable projection is never terminal-quarantined; its refresh is rate-limited to at most one attempt per `provisionalStaleMs`, counted from `lastAttemptAt` (F2: an attempt counts whether it succeeded or not; the timer/visibility path checks the due rule first). A `cache-conflict` on such a pair is recorded in `refreshFailed`, not in `quarantined`, and does not force a re-fetch before the next window (W-a).
5. Single-flight (W1): steps 6-8 run inside `store.fetchOnce(key, fn)`. A second caller for the same key receives the same promise; React StrictMode's double effect therefore issues one request. The single-flight entry is owned by the store and survives the caller: a component unmount or effect cleanup MUST NOT abort the shared request. The `AbortController` is created inside `fetchOnce` and fired only by the timeout (M2).
6. One GET (`fxRateUrl`) with an `AbortController` timeout (`timeoutMs`, a parameter). No retry loop. Fetch options are fixed and carry no data beyond the URL (D7):
   ```ts
   fetch(url, {
     method: "GET",
     credentials: "omit",
     referrerPolicy: "no-referrer",
     cache: "no-store",       // browser cache bypass; the edge may still serve a cached body (R14)
     signal,
   })                         // no headers, no body
   ```
   `cache: "no-store"` is allowed by the API's CORS preflight (probed: `access-control-allow-headers: cache-control`). On a revalidation of a pair that already has a projection, the implementation may use the equivalent `expand=providers` URL (probed: same rate, extra field ignored) to get a distinct edge key; this is best-effort, not a guarantee.
   - Network exception: if our timeout fired → `timeout`; otherwise → `offline`.
   - Non-2xx → `http-error` (status in `detail`). A 404 here is unexpected: the series case was excluded in step 2.
   - `res.json()` throws (for example a captive-portal HTML 200) → `malformed-response`, not `offline` (W6).
7. `parseFxResponse` → `malformed-response` on failure.
8. Write, merged (§5), with the PUBLISHED / PROJECTION distinction (D1, M1):
   - If `effectiveDate === requestedDate` → PUBLISHED: write `alias[currency|requestedDate] = requestedDate` and `rates[currency|effectiveDate] = { rate, source: "ecb" }`; delete any durable projection for the pair, any session projection and the pair's `lastAttemptAt` entry (the pair is final). Write-once rules apply.
   - Else if `requestedDate < todayIso - finalityLagDays` → PUBLISHED past mapping: write the alias and the rate (write-once). The response is old enough that a stale edge body cannot be responsible (§3).
   - Else if `requestedDate < todayIso` → RECENT PAST-DATE PROJECTION (session-only): write `rates[currency|effectiveDate] = { rate, source: "ecb" }` (the rate itself is PUBLISHED and immutable; write-once rules apply), and write/replace `sessionProjections[currency|requestedDate] = { effectiveDate, observedAt: now() }` in memory. NEVER write `aliases[currency|requestedDate]` and NEVER write the durable `projections` map for a past date: the observation is valid for this session only and is re-fetched in a later session (M1).
   - Else (`requestedDate === todayIso`) → SESSION-DAY PROJECTION (durable): write `rates[currency|effectiveDate]` and write/replace `projections[currency|requestedDate] = { effectiveDate, observedAt: now() }`. NEVER write `aliases[currency|requestedDate]`. This is the D1 fix: a pre-publication observation is not a historical mapping.
   - On load, a durable projection whose requested date is not `todayIso` is ignored and pruned on the next write (a session-day projection from a previous session is not reused days later, M1).
   - Conflict rules for a PUBLISHED write: if `rates[currency|effectiveDate]` exists with the SAME rate → write/repair the alias (when final) and leave the rate untouched. If it exists with a DIFFERENT rate → `cache-conflict` (detail: both values). If `aliases[currency|requestedDate]` exists and points to a DIFFERENT effective date → `cache-conflict` too (A1a/A2 violated; the stored alias is untouched). On a conflict nothing is written; the pair is terminal-quarantined unless a projection/manual is usable (then the existing value is kept and the failure is recorded in `refreshFailed`). Rationale: one of the two numbers is wrong and the app cannot tell which; returning the stored value silently would hide it, returning the fetched one would overwrite history. Without a usable value the lot is excluded with reason "taux en conflit avec le cache" (§4.4). A missing rate under an existing alias (a dropped write) is repaired by writing the rate; the alias is unchanged.
   - A projection write (durable or session) also checks `rates[currency|effectiveDate]`: same rate → update the projection; different rate → `cache-conflict`. It never overwrites a final alias.

`FxRate.provisional` is the only way render code tells a published mapping from a projection. The legend must render it (D4, ANTI_PATTERNS #22): "dernier taux publié du <effectiveDate> ; le taux du <requestedDate> n'est pas confirmé (non encore observé, ou jour non coté)". For a current-price conversion the caption is narrower: "taux du jour non encore publié".

Failures (`offline`, `timeout`, `http-error`, `malformed-response`, `cache-conflict`) are quarantined per pair *unless a projection or a manual entry is usable*; `invalid-input`, `future-date`, `before-series` are not requests and are not quarantined. A usable projection moves the pair out of the terminal quarantine. A failed revalidation of a pair that already has a projection returns that projection (still `provisional: true`) and records the last error in the snapshot's `refreshFailed` list: the app does not discard a valid published rate because a refresh failed, and the legend can say "actualisation impossible". The refresh is cadenced from the last ATTEMPT (F2): a projection is re-fetched only when `now - max(observedAt, lastAttemptAt) >= provisionalStaleMs`, so a fresh projection AND a projection whose refresh just failed are both left alone on a notification or visibility event; the timer/visibility path calls the resolver, which checks the due rule first. A pair with no usable value is `pending` until it fails, then `unavailable` and listed in `quarantined`. The "quarantine prevents a retry loop" statement applies to no-usable-value pairs; a projection pair retries at most once per `provisionalStaleMs` counted from `lastAttemptAt`, failed or not (W-a, F2).

No path returns a rate not published for that currency and date, no path returns `0`, and no path interpolates or reuses a stale rate without the `provisional` flag.

`lookupFxRate(store, currency, requestedDate): FxLookup` (`todayIso` and `policy` come from the store, m3) performs steps 1–4 only, never fetches, and returns:
- `resolved` when a published alias/rate, a session-day durable projection, a recent past-date session projection, or a manual entry exists;
- `unavailable` for a deterministic invalid/future/before-series input, or a quarantine with no projection/manual fallback;
- `pending` otherwise (a valid pair that the effect will request).

It never returns `null`: the conversion boundary needs the three states (D4). There is no `peekFxRate` wrapper in rev 4 (W-c): every render path uses `lookupFxRate`, so no caller can receive the ambiguous `null`.

Revalidation of a projection (D1, M1):
- `provisionalStaleMs` is a freshness policy, injected. A projection whose last attempt-or-write (`max(observedAt, lastAttemptAt)`) is younger than the window is returned without a request; otherwise it is refetched, at most once per window counted from the last attempt (F2).
- The React hook (not the pure resolver) owns the trigger: on mount, on `visibilitychange` → visible, and at most once per `provisionalStaleMs` while the pair is provisional (a single timer, cleared on unmount). A visibility event or a notification does not bypass the due rule (a failed refresh included, F2). The resolver remains pure; tests drive it with a fake `now` (§8.5).
- A durable projection is loaded by the store at creation and appears in the initial snapshot (§4.3, N3), so a session that reloads the blob still arms the timer. `lastAttemptAt` is not persisted: after a reload a stale projection is due once (the first attempt of the session), then cadenced from that attempt. A recent past-date projection is in-memory only and is created by a resolve in the current session.
- The edge cache may return the pre-publication body (R14). The app then keeps the projection and tries again later; it never promotes that body to a final alias. A page reload or a new day is the guaranteed refresh path.

### 4.3 Store, owner and React binding (no library)

Owner: `App`. `App.tsx` creates the store and the clock value once per mount and passes them down:

```ts
// App.tsx (the only place that reads the clock)
import { todayIso as currentDayIso } from "../io/importInput";
// ...
const [todayIso] = useState(() => todayIsoProp ?? currentDayIso()); // stable for the session; a midnight rollover is not handled (§10)
const [fx] = useState(() => createFxStore({ now: Date.now, todayIso })); // todayIso selects the loaded session-day projection
useFxRates(fx, requiredPairs(portfolio.lots, fx.todayIso), { basis: RULES.fxRateBasis }); // the store's day is the only day (m3)
```

`App` passes ONLY `fx` down (never a separate `todayIso`): every consumer reads `fx.todayIso`, so the day has one truth (m3). `App` accepts an optional `todayIso` prop for tests (`App({ todayIso: todayIsoProp })`, `<App todayIso="2026-11-29" />`; the default is `todayIso()` from `src/io/importInput.ts:61`), so the module code never reads the clock. The alias avoids the `const [todayIso] = useState(todayIso)` temporal-dead-zone trap. The store survives tab switches because `App` owns it (`App.tsx:79-80` unmounts Diagnostic; App does not unmount).

Store contents: the four durable cache maps (mirror of storage, authority during the session), the in-memory `sessionProjections` map (recent past-date observations, never persisted), the in-memory `lastAttemptAt` map (pair key → epoch ms of the last GET issued, set by `fetchOnce` when it starts a flight, F2; reset on reload), the in-flight map (`fetchOnce`), the quarantine map (in memory only, cleared on reload), flags `persisted` and `readOnly`, and listeners.

`getSnapshot` (W2, N3): returns an IMMUTABLE object `{ revision, persisted, readOnly, quarantined, refreshFailed, provisional, lastAttemptAt }` (§4.1; `lastAttemptAt` is a frozen copy, F2). `createFxStore` loads the blob synchronously BEFORE the first snapshot, with the session `todayIso` passed at creation; the initial `provisional` list includes the durable projection whose requested date is that `todayIso` (a cache hit does not need a write to be visible). The snapshot is recomputed on every mutation (durable write, session projection, attempt start, quarantine, flags) and is immutable between mutations; the same reference is returned until then, so `useSyncExternalStore` never loops. A durable projection loaded for a date other than `todayIso` is ignored and is not listed. Rate lookups (`lookupFxRate`) read the mutable maps directly; the snapshot signals "something changed, re-render" and carries the keys needed for the pending/provisional legend. This is what arms the hook's timer for a projection loaded from the blob (the "closed tab, reopened later" case).

Hooks and call sites (D2 — the complete map):

| Layer | Owns | Calls |
|---|---|---|
| `App` | `fx` (carrying `todayIso`), dossier resolution | `useFxRates(fx, requiredPairs(portfolio.lots, fx.todayIso), {basis})`; passes `fx` to `Diagnostic` (`App.tsx:80`) only. No FX prop reaches `EtradeImportView` (`App.tsx:83` unchanged, N1/M3). |
| `Diagnostic` | subscription and conversion | `useFxSnapshot(fx)` (re-render on resolution); `Diagnostic.tsx:31` switches from `eurLots(lots)` to `lots.map(lot => toReportedLot(lot, (c, d) => lookupFxRate(fx, c, d), fx.todayIso))` (`todayIso` read from the store, m3); totals on the converted views; passes the converted EUR views to `LotForm` (`:169`) and `ContextForm` (`:187`), the unverified counts (pending/excluded) to both forms, and `fx` to `LotForm`. |
| `LotForm` | candidate resolution | Builds the candidate, computes `requiredPairs([built.lot], fx.todayIso)`, calls `fx.resolveMany(pairs, { basis })` at submit; local pending state; converts with `toReportedLot`; validates the EUR view; saves the RAW lot. |
| `ContextForm` | none | Receives the converted, non-excluded lots from Diagnostic; `validationError` code unchanged (`ContextForm.tsx:128`). |
| `EtradeImportView` | none (N1) | No `fx`/`todayIso` prop; renders `LotsTable` as today (`EtradeImportView.tsx:101`). |
| `LotsTable` | preview label only (N1) | No FX binding; keeps `nonSimulableLots` (`LotsTable.tsx:50`) and its guard, and updates the label only (§6). |
| `src/io/assemble.ts` | raw assembly only | No FX import; no conversion (§4.4 boundary). |

Hooks:
- `useFxSnapshot(fx)` = `useSyncExternalStore(fx.subscribe, fx.getSnapshot)`.
- `useFxRates(fx, pairs, { basis })` returns the current `FxSnapshot` (the day is `fx.todayIso`, m3). (a) An effect keyed on a stable string of the sorted pairs (`currency|date` joined) calls `fx.resolveMany(pairs, { basis })` for every pair that is not resolved and not unavailable, AND for every resolved pair listed in `snapshot.provisional` (the resolver's freshness check makes this a no-op for a fresh projection and a fetch for a stale one, including a stale durable projection loaded from the blob); because the key is a string, a notification does not re-run the effect (W3). Its cleanup clears only the timer/listener; it NEVER aborts a shared request (M2). (b) It subscribes to the snapshot and, while any pair among its own `pairs` is `provisional`, sets one timeout for `provisionalStaleMs` that calls `fx.resolveMany(pairs, { basis })` again (the resolver checks the due rule counted from `lastAttemptAt`, F2), and one `visibilitychange` listener that does the same when the document becomes visible (after a failed refresh it is a no-op until the next window, F2); both are cleared on unmount. Under StrictMode the single-flight map makes the double effect issue one request, and an unmount/remount before settle still sees the same in-flight promise (M2).
- `fx.resolveMany(pairs, { basis })` = `Promise.all(pairs.map(p => resolveFxRate({...p, todayIso: this.todayIso, basis}, deps)))`, returning the results (`FxResult[]`; `todayIso` from the store, m3). The forms use it imperatively; the hook uses it in an effect.

Why this shape: Diagnostic is synchronous (`Diagnostic.tsx:31-40`); a promise-only contract would turn every render into async plumbing. The external-store pattern is built into React 19; no dependency is added. The dossier effect living in `App` (not in Diagnostic) means a tab switch never re-resolves and Diagnostic's remount is a pure cache read. The import preview has no effect at all in this wave: its lots are not committed, its assembled state is incomplete (`committedLots` empty, N1), and keeping it FX-free preserves the existing import privacy notice and tests (M3). The preview conversion is a later deliverable with the exact path in §6.

### 4.4 Conversion boundary (`src/fx/convert.ts`)

```ts
export interface ReportedLot {
  status: "converted" | "pending" | "excluded";
  lot: Lot | null;                                   // the EUR view, null unless status === "converted"
  original: { currency: string; fx: FxRate[] } | null; // feeds the legend; null for EUR lots and for non-converted lots
  reason: string | null;                             // exclusion/pending reason, null when converted
}
export function toReportedLot(
  lot: Lot,
  lookup: (currency: string, date: string) => FxLookup,
  todayIso: string,
): ReportedLot;
```

Money fields of `Lot`, enumerated from `src/types/domain.ts` (source of truth; the test in §8.6 reads this list and the type, not the converter):

| Field | Type line | Date used for conversion | Rule for a non-EUR lot |
|---|---|---|---|
| `financialPerformance` (LotCommon) | `domain.ts:27` | none (no date field on the amount) | Null for imported lots. Non-null → lot excluded (reason "montant D19 sans date"): an amount without a date cannot be converted by the rule above. |
| `performanceBudgetConsumed` (LotCommon) | `domain.ts:29` | none | Derived from raw sale prices (`assemble.ts:235`). Non-zero → lot excluded (reason "budget D19 dérivé de prix USD : conversion à venir"). Zero or absent → included. Never converted as a whole. |
| RSU `purchasePricePerShare` | `domain.ts:45` | `vestDate` | Inert, null for imported lots (`assemble.ts:134`). Non-null → converted at `vestDate` (same rule as the vest price). |
| RSU `vestPricePerShare` | `domain.ts:48` | `vestDate` | Converted. A future `vestDate` (unvested projection) → `future-date`, lot excluded with a visible reason (R18). |
| RSU `currentPricePerShare` | `domain.ts:49` | `todayIso` | Converted at the rate of `todayIso` (O3(b)): the rate is dated today, the account price is NOT (undated snapshot, `assemble.ts:110`). The rate may be a projection (§4.2). |
| ESPP `purchasePricePerShare` | `domain.ts:56` | `purchaseDate` | Converted. |
| ESPP `marketValueAtPurchasePerShare` | `domain.ts:57` | `purchaseDate` | Converted. |
| ESPP `offeringStartFmv` | `domain.ts:59` | none (EsppLot has no grant date; `domain.ts:52-63`) | Inert in phase 1 (`domain.ts:58`). Non-null → set to `null` in the EUR view and noted in the legend ("FMV d'offre non convertie, inerte en phase 1"); the raw value is kept in the store. |
| ESPP `currentPricePerShare` | `domain.ts:62` | `todayIso` | As RSU `currentPricePerShare`. |

Rules:
- `currency === "EUR"` → `{ status: "converted", lot, original: null, reason: null }`, same reference (W9: zero requests).
- Otherwise: first apply the hard exclusions that need no rate (`financialPerformance` non-null, non-zero `performanceBudgetConsumed`); if one applies → `status: "excluded"`, `lot: null`, reason set.
- Ask `lookup` for every date in `requiredRateDates(lot, todayIso)` (the same helper `requiredPairs` uses; no duplicated date list). Collect the results:
  - any `unavailable` → `status: "excluded"`, reason "taux indisponible", "taux en conflit avec le cache", or the deterministic reason; the lot is listed, never counted as 0.
  - else any `pending` → `status: "pending"`, reason "conversion en attente du taux BCE"; the lot is listed, never counted as 0 and never mislabelled as a failure (D4).
  - else → `status: "converted"`; the EUR view sets `currency: "EUR"` and each converted field to `value × rate(date)`; `original` carries the rates (including `provisional`); the raw store is unchanged.
- The EUR view sets `offeringStartFmv: null` when it was non-null (legend note), and converts each field with its own date (vest/purchase vs today). A rate used for two fields is deduplicated in `original.fx`.
- `requiredRateDates(lot, todayIso)` (the caller passes `fx.todayIso`) returns `[]` for an EUR lot or a hard-excluded lot, and otherwise the set `{vestDate, todayIso}` for RSU and `{purchaseDate, todayIso}` for ESPP (with `purchasePricePerShare` using `vestDate` when non-null). `requiredPairs(lots, todayIso)` maps and deduplicates this over the dossier. The test in §8.6 asserts that the set of dates `toReportedLot` passes to `lookup` equals `requiredRateDates`.
- Pending is not an error: the figure caption counts pending lots explicitly ("N lot(s) en attente, non comptés") and the lot row shows the raw amount plus "conversion en attente". When the rate resolves, the store notifies, the view re-renders, and the lot moves to converted; it never passes through "exclu : taux indisponible" (D4 test §8.6/§8.8).

### 4.5 Validation gate (B1) — engine inputs are converted, always

Engine validation (`validationError`, `src/engine/portfolio.ts:71-84`) is called with:
- `LotForm.tsx:164`: `[...otherLots, built.lot]`. The wiring change: `otherLots` = the converted EUR views of the other non-excluded lots (`Diagnostic.tsx:169` passes the `ReportedLot` list, not the raw store). The candidate `built.lot` is converted through the same `toReportedLot` before validation. If the candidate is pending, the form awaits `fx.resolveMany(candidatePairs, { basis })` (button disabled, "Conversion en attente du taux BCE…"); if it is excluded, the save is refused with the reason; if converted, the engine is called with the EUR view. The RAW candidate (the user's currency) is saved on success, not the EUR view.
- `ContextForm.tsx:128`: `validationError(lots, …)`. The wiring change: `lots` (`Diagnostic.tsx:187`) = the converted EUR views, pending and excluded lots removed. The form shows the count of non-verified lots (see below). The import completion's own `ContextForm` passes `lots={[]}` (`src/components/import/ContextSection.tsx:24`), so it validates no dossier lots and needs no FX change.

Behaviour:
- Excluded and pending lots of the dossier are absent from the engine input, and the form shows "N lot(s) non converti(s) (M en attente, K exclus), non vérifiés par le moteur" (fail-closed, visible; the two counts are distinct, D4).
- The candidate lot being saved in `LotForm` whose conversion is pending is NOT saved until the resolution settles; on failure/quarantine it is refused with the reason.
- Test (§8.8): a spy on `validationError` asserts that no argument lot has `currency !== "EUR"`, with the demo USD lot present and fetch stubbed to fail.

## 5. Cache schema (localStorage)

Key: `kairos.fx.v1`. Body (JSON):

```json
{
  "schema": 1,
  "aliases":  { "USD|2025-02-01": "2025-01-31" },
  "rates":    { "USD|2025-01-31": { "rate": 0.96219, "source": "ecb" } },
  "projections": { "USD|2026-11-29": { "effectiveDate": "2026-11-27", "observedAt": 1796016000000 } },
  "manual":   { "USD|2025-03-01": { "rate": 0.95, "enteredAt": 1796102400000 } }
}
```

- `aliases`: a FINAL requested date → effective date mapping, written once per `(currency, requested date)`. Only a published mapping (effective == requested, or requested older than the finality horizon) enters this map.
- `rates`: `(currency, effective date)` → `{ rate, source: "ecb" }`, written once per `(currency, effective date)`. These are the PUBLISHED, immutable rates. A projection reuses this map for its effective date; the projection itself is only the mapping.
- `projections`: `(currency, requested date)` → `{ effectiveDate, observedAt }`, SESSION-DAY ONLY (`requestedDate === todayIso`) with no observed publication. NON-write-once: a later observation replaces it. `observedAt` is epoch ms from the injected clock. At most one entry per currency; pruned on every write to entries whose `requestedDate !== todayIso`. Never written when a final alias exists for the pair; a final write deletes the projection. This is the explicit D1 distinction: **a projection is not a historical rate and is never persisted as one**.
- `sessionProjections` (in-memory only, never in localStorage): `(currency, requested date)` → `{ effectiveDate, observedAt }` for a RECENT PAST date (`todayIso - finalityLagDays <= requestedDate < todayIso`) with no observed publication. Written by a resolve in the current session; lost on reload, so a later session re-fetches instead of reusing a mapping observed before the requested date was published (M1). It never enters `aliases` or the durable `projections`.
- `manual`: `(currency, requested date)` → `{ rate, enteredAt }`, NON-write-once. It is the offline fallback (D11/O4) and is NEVER merged into `aliases` or `rates`: a manual rate has no ECB publication, so it has no alias. This closes D5: the manual path cannot collide with the ECB alias key.
- Priority (lookup order, §4.2 step 3): published exact rate > published alias > session-day durable projection > recent past-date session projection > manual > quarantine. A manual entry is used only when no ECB value (published or projection) exists for the pair. If an ECB value appears later, it wins; the manual entry is kept (user data) but shadowed, and a later manual write for that pair is refused with `ecb-exists`.
- Manual write: validate rate finite > 0; if `rates[currency|requestedDate]`, `aliases[currency|requestedDate]`, `projections[currency|requestedDate]` or `sessionProjections[currency|requestedDate]` exists → refuse `{ ok: false, reason: "ecb-exists" }`, no write. Else merge `manual[currency|requestedDate] = { rate, enteredAt: now() }`, keeping the later `enteredAt` on a concurrent write (last write wins). A later successful ECB resolution does not delete the manual entry; lookup priority makes it unused.
- Write-once for `aliases`/`rates`: the same value → no-op; a different value → `cache-conflict`, stored value untouched.
- Projection merge (two tabs): re-read the fresh blob; if an alias exists for the pair, delete the projection and ignore the incoming projection; else keep the entry with the greater `(observedAt, effectiveDate)`; a stale tab's earlier observation never overwrites a newer one. Manual merge: keep the greater `enteredAt`. A durable projection loaded for a date other than `todayIso` is ignored and removed on the next write.
- Missing maps (W-b): a `schema: 1` blob without `projections` or `manual` (a rev-2-shaped or partial blob) is read with those maps as EMPTY. Readers never index an absent map; a missing map is `{}`, not an error.

Write procedure (W8), applied to every write:
1. Read the blob from storage (`try`). Parse it. Each map is read as `blob.aliases ?? {}`, `blob.rates ?? {}`, `blob.projections ?? {}`, `blob.manual ?? {}` (W-b).
2. Blob absent, not parsable, not an object, or `schema` missing / not an integer / `< 1` → treated as EMPTY and overwritten on the next successful write (the cache holds only public ECB values and is regenerable; no user data is lost except a manual fallback, which is user-entered — the notice says the cache is regenerable, but a manual rate is not; the admin UI is out of scope, so a corrupt blob loses it visibly in the legend as "taux indisponible". Accepted, noted).
3. `schema > 1` → the blob is written by a newer version: READ-ONLY for the session (`readOnly: true`, no write, raw string untouched). Lookups still use the in-memory mirror; a value fetched or entered manually in the session is kept in the in-memory mirror only and is lost on reload.
4. Merge: the new entry is checked against the FRESH blob (write-once rules §4.2 step 8; projection/manual merge rules above); absent entries are added; the blob is written back. A projection whose requested date is not `todayIso` is not written.
5. `setItem` throws (quota, private mode) → `persisted: false`; the entry stays in the in-memory mirror; lookups unchanged.

Concurrent tabs (W8): each write re-reads, so disjoint entries from two tabs are both kept. A race between two tabs' read and write can drop an entry; a dropped PUBLISHED entry is only refetched, never replaced by a different value, because `aliases`/`rates` are write-once. A dropped projection is refetched. A manual entry can be lost in a race; accepted, UI deferred. Lost entries are harmless; wrong published values are impossible for a given key.

Key namespace `kairos.fx.` is reserved; the future lot persistence (TODO.md:47) uses another prefix.

Size (W7, corrected): the cache holds (a) one alias and one rate per distinct requested date of the dossier, (b) for the interim current-price conversion (O3(b)), one alias and one rate per currency per calendar day on which the app is opened with a foreign lot, and (c) at most ONE durable projection per currency (today only). (b) adds about 100 bytes per day per currency, about 36 KB per year per currency. It is not bounded by the dossier alone; the growth is accepted and quantified, and the quota fallback (step 5) bounds the failure mode. A pruning policy for (b) is out of this wave (§11); (c) is pruned automatically. `sessionProjections` is memory only and bounded by the dossier's recent dates.

Serialisation: `rate` stored as a JSON number; the round trip must return the identical double (§8.3). `observedAt`/`enteredAt` are integer epoch ms.

`schema` stays `1`: no `src/fx/` implementation has shipped, so rev 4 replaces the first on-disk format rather than migrating one. The reader tolerates the rev-2 shape by treating missing maps as empty (W-b). (If an implementation of a later schema existed, a `schema > 1` blob would be read-only.)

## 6. Integration and delivery (three deliverables, the third deferred, Q4)

Deliverable 1 — FX core (no UI change): task 0 FIRST (`src/test/setup.ts` default throwing `fetch` + localStorage reset: the network guard exists before any `fetchOnce`/resolve code, m1/m2), then `src/fx/*` and `src/hooks/useFxRates.ts` with tests: §8 steps 0-7. Adds the store and hooks; the App owner arrives with deliverable 2 (task 9).
Deliverable 2 — wiring and labels: `convert.ts`, the gate (§4.5), Diagnostic, forms, import-preview label only (no FX), legends, `eurLots` removal (§8 steps 8-12). Deliverables 1 and 2 are the only ROLLBACK unit together (§10).
Deliverable 3 — implemented (import-preview FX conversion; depends on deliverable 1 only, not on deliverable 2). F3 choice: convert the PARSED LINES, not `committedLots(assembled)`. `committedLots` is provably empty for the preview (`assemble.ts:141-142,266`: with `manual={}` the RSU `isQualified`/`grantDate` gaps are blocking), so a conversion over it fetches 0 pairs; and the lots the preview lists are only blocking ones. `LotsTable` renders per-line `ParsedRsuLot`/`ParsedEsppLot` rows (`LotsTable.tsx:21-42`) that already carry the dates and the displayed prices (`src/io/etrade.ts:36-58`), independent of `manual` and of any blocking gap. Exact path:
1. Props: `App.tsx:83` passes `fx` to `EtradeImportView`, which passes it to `LotsTable` (`EtradeImportView.tsx:101`); the day is `fx.todayIso` (m3). No lifting of `manual`/`assembled` out of `ImportCompletion` (`ImportCompletion.tsx:22`) is needed for the conversion.
2. Pairs from the parsed lines, only for the cells `LotsTable` actually displays, and only when the `Tracked` value is non-null (a null value yields no pair and no figure): RSU `vestPricePerShare.value` at `vestDate`, RSU `currentPricePerShare.value` at `fx.todayIso` (O3(b)); ESPP `marketValueAtPurchasePerShare.value` at `purchaseDate`. A future `vestDate`/`purchaseDate` stays `future-date` (R18). `offeringStartFmv` and the D19 budget are not displayed and not converted.
3. A view-layer helper in `src/components/import/` (which may import `src/io` types and `src/fx`; the D3 rule only bars `src/io/` ↔ `src/fx/`) builds the pair list and calls `useFxRates(fx, pairs, { basis })`; each displayed USD cell gets its EUR figure through a primitive-typed pure function added to `src/fx/convert.ts`, `convertAmount(value, currency, date, lookup): { status: "converted" | "pending" | "excluded"; eur: number | null; fx: FxRate | null; reason: string | null }` (no `io` type crosses into `src/fx/`). Status words as §4.4 (pending is never "indisponible").
4. Still to reconcile in that deliverable's own design/review: `PRIVACY_NOTICE` (`src/io/importInput.ts:8`) and the existing tests (`App.test.tsx:18`, `import.test.tsx:110,122`, which render `<EtradeImportView />` without props), the §14 deviation scope (preview dates would enter it), and the fate of the `nonSimulableLots` guard (the conversion path above does not depend on it).
Rev 5 does none of it; the guard stays (N1/M3). The TODO line that traces this deliverable is written in §13 ("TODO.md text") and applied by the orchestrator.

Deliverable 2 changes, precisely:
- `Diagnostic.tsx:31` `reported = eurLots(lots)` → `reported = lots.map(lot => toReportedLot(lot, (c, d) => lookupFxRate(fx, c, d), fx.todayIso))`; totals on the `status === "converted"` lots. `useFxSnapshot(fx)` provides the re-render; the snapshot's `persisted`/`readOnly` flags feed the cache notice.
- `Diagnostic.tsx:111-116` (exclusion sentence) → counts of converted (with the effective date and rate, and "dernier taux publié" when provisional), pending ("conversion en attente"), and excluded lots (with reasons). The requested date is shown when it differs from the effective date ("samedi, jour non coté" for a published mapping; "taux du <date> non encore publié" for a projection). Copy French (repo convention).
- Captions that still claim "lots en EUR" are updated: `Diagnostic.tsx:84` and `:106` become "lots convertis en EUR au taux BCE du <date>" when at least one lot was converted; `:92-98` (the concentration caption) states that its base is the converted lots only and names the pending/excluded count (ANTI_PATTERNS #14, W-d); for a provisional current-price rate the caption says "au dernier taux publié du <date> (taux du jour non encore publié)". For imported lots the caption states that the account price is undated and converted at the rate of `todayIso` (the rate's date, not a price date).
- `LotTable.tsx:53,61,64`: `Diagnostic` passes `lots` (raw, for ids/labels) and the `reported` list (status per lot) to `LotTable`. The EUR value is the figure for a converted lot; the original currency amount stays as a secondary note with its rate (UX_PRINCIPLES.md §4, "every figure carries its hypothesis"; ANTI_PATTERNS.md #14 and #22). A pending or excluded lot shows its raw amount plus the status word, never a converted figure. Two numbers for one lot are allowed only with the base shown.
- Import preview (D3, N1/M3): SUPERSEDED by §6 Deliverable 3 (`fx` now reaches the import tree; the preview converts its displayed cells): the text below is the rev-6 pre-D3 state and is kept for the record. `App.tsx:83` and `EtradeImportView.tsx:101` were UNCHANGED at D2; no `fx`/`todayIso` prop reached the import tree. `LotsTable.tsx:50` keeps `nonSimulableLots(assembleEtradeImport(result, {}, RULES).lots)` and its guard at `:67-69`; its label is re-worded only: "Devise USD : non simulable tant que non convertie au dossier ; la conversion FX se fait à l'ajout. Simulation non branchée. Lots concernés : …". No preview lot is converted, no pair is requested, and `PRIVACY_NOTICE` stays true (C7 resolved). The old preview label "converti au taux BCE du <date>" is removed: it was not achievable because `committedLots` is empty with `manual={}` (`assemble.ts:141-142,266`). The exact path to build it later (on the parsed lines, F3) is Deliverable 3 above.
- SUPERSEDED by deliverable 3 (§6 Deliverable 3; the surface is recorded once, in §14) — kept for the record: Import privacy notice: `src/io/importInput.ts:8` is UNCHANGED ("Aucune donnée n'est envoyée") because the preview makes no request. The O2 notice lives only in Diagnostic and names the dossier's GET.
- `App.tsx:28` gets the FX store (which carries `todayIso`, m3); `App.tsx:80` passes `fx` to Diagnostic. `App.tsx:83` (EtradeImportView) is untouched.
- `eurLots` (`portfolio.ts:12-14`) has no caller after the change; removed with its test (`portfolio.test.ts:51-52`). `nonSimulableLots` is KEPT, with its test (`assemble.test.ts:314-319`): it remains the preview guard until Deliverable 3 replaces it functionally.

Boundary rule (D3): `src/io/` MUST NOT import `src/fx/`; `src/fx/` MUST NOT import `src/io/`. `src/io/assemble.ts` returns raw `Lot`s; conversion is a view concern (`Diagnostic`) using the pure `toReportedLot`. The import preview converts nothing in this wave, so `io` stays FX-free by construction. `todayIso` is given once, at store creation by `App` (`fx.todayIso`, m3); the `fx` module never reads the clock or the dossier. A grep test in task 17 enforces the direction.

Gating: converted USD lots enter Diagnostic totals. The simulation is not wired in this wave; the engine receives converted lots from the forms (§4.5), so the engine gate is enforced at the call sites, not by the engine.

## 7. Tax basis (`fxRateBasis`)

- Wave 4 converts for display and for engine validation only. No tax figure is computed from converted amounts in this wave, so the unvalidated convention has no tax effect yet.
- `spotAtDate` is the only value. The `basis` field is passed in from `rules.fxRateBasis` (`rules.ts:112`), read by `App`, echoed in `FxRate.basis`. No literal is hardcoded in `src/fx/` except the union type.
- `monthlyAvg` is deferred (O5): H11 is `pending` (`tax-rules-2026.json:75`) and no source is cited. Adding it later is a type change in `FxRateBasis` plus a resolver branch; the per-day cache already holds the inputs an average needs.
- A provisional rate is still a `spotAtDate` rate (the last published spot), not an average. The `provisional` flag does not change the basis; it changes the date's status.
- Before any tax engine consumes converted amounts, H11 must be validated [BOFiP to validate]. The expected reading (spot at vest date for the acquisition basis, spot at sale date for the cession) is unverified here.

## 8. Test strategy

Zero network: `src/test/setup.ts` installs a DEFAULT `fetch` stub that throws, in `beforeEach`, and restores it in `afterEach`; every test that exercises fetch replaces it explicitly (`vi.fn`/`vi.stubGlobal`). An unstubbed `<App />` therefore fails loudly instead of reaching `api.frankfurter.dev` (N2). Each test starts with an empty localStorage: the global `beforeEach` in `src/test/setup.ts` calls `localStorage.clear()` (task 0, m2; tests that need a blob seed it after that hook). Values are hand-computed from the probes in §3. Engine tests are unchanged. `now` is injected; the 09:00/17:00 scenarios use a mutable fake clock, not the real clock.

Rendering precision (F1, decided): the UI keeps rendering figures at 0 decimals (`formatAmount`/`formatEur` default `fractionDigits = 0`, `src/util/format.ts:17`; key figures `Diagnostic.tsx:82,104`; lot rows via `Amount`'s default 0 decimals, `LotTable.tsx` market value and latent gain). This is coherent with `formatEur` and is NOT changed. Every assertion on RENDERED text therefore freezes the RENDERED strings (narrow no-break space `\u202F` as thousands separator, `NNBSP` in the tests). Values with 2 decimals (26 010.81, 281 510.81, 5 804.82, 61 304.82, 369 510.81, 1 181 510.81, 1 269 510.81) are COMPUTED INTERMEDIATES, labelled "intermediate, not rendered": they may be asserted only at the numeric level (`convert.ts` unit tests, `toBeCloseTo(x, 2)`), never as text in a DOM test.

Modules and order (each step green before the next):

0. `src/test/setup.ts` — task 0, FIRST of deliverable 1 and BEFORE any `fetchOnce`/`resolveFxRate` code (steps 1-7 introduce them, so the network guard must precede them, m1): add the default throwing `fetch` stub (`beforeEach`, restored in `afterEach`) AND `localStorage.clear()` in `beforeEach` (m2). The existing `cleanup` stays. Check: a test that calls the global `fetch` without stubbing it fails loudly; a blob written by one test is absent in the next.
1. `src/fx/source.ts` — URL exact: `https://api.frankfurter.dev/v2/providers/ecb/rate/usd/eur?date=2026-11-28`; lower-case pair; provider route present; the `expand=providers` variant differs only by that parameter.
2. `src/fx/parse.ts` — the probe body `{"date":"2026-11-27","base":"USD","quote":"EUR","rate":0.91266}` → `effectiveDate "2026-11-27"`, `rate 0.91266`. The two-field body `{"date":"1999-01-04","rate":0.84825}` → accepted. The `expand=providers` body (extra `providers` array) → accepted and ignored. Malformed: `rate` as string or `0`; missing `date`; `date > requestedDate`; `base` present and different from USD → `malformed-response`.
3. `src/fx/cache.ts` — write-once: `0.91266` then `0.9` on the same `rates` key → `cache-conflict`, stored value still `0.91266`; same value twice → no-op. Round trip returns the identical double. Blob unparsable, `schema: 0` or missing → treated as empty, next write overwrites it. `schema: 2` → read-only, raw string unchanged after a write attempt. Missing `projections`/`manual` in a `schema: 1` blob → read as `{}`, no throw (W-b). Two-tab merge: write A (key k1) then write B from a stale read of k2 → both keys present. `setItem` throws → `persisted: false`, lookups still work. Projection merge: an older `observedAt` does not overwrite a newer one; a final alias deletes the projection; a projection for a date other than `todayIso` is not written. Manual merge: the later `enteredAt` wins.
4. `src/fx/store.ts` — `lookupFxRate` returns `pending` before resolve, `resolved` after; `getSnapshot` returns the same reference until a mutation; `provisional` lists the keys; N3: a store created from a blob with `projections["USD|<todayIso>"]` reports the key in the initial `getSnapshot().provisional` BEFORE any resolve (a cache hit needs no write); a durable projection for a past date is not listed. `sessionProjections` is written by a resolve for a recent past date and lost on reload. `fetchOnce` called twice for one key → one underlying call, same promise; a caller unmount does NOT abort the shared request (M2); a failed pair is quarantined and not refetched by a second resolve; `clearQuarantine` re-enables it; a manual entry is used over a quarantine. F2: `fetchOnce` stamps `getSnapshot().lastAttemptAt[key]` with the injected clock when it starts a new flight (not when it joins one), on success AND on failure, and the stamp is absent from the persisted blob; a published write removes the pair's entry; a new store created from the same blob has an empty `lastAttemptAt`. m3: `lookupFxRate(store, currency, requestedDate)` and `resolveMany(pairs, { basis })` use `store.todayIso`/`store.policy` (two stores with different `todayIso` give two different answers for the same pair and date).
5. `src/fx/resolve.ts` — cases (m3: each case builds its store with the SAME `todayIso` it passes in `ResolveInput`; `resolveMany` always derives it from the store, so the two cannot diverge in production):
   - C-dir-old (final past mapping): `resolveFxRate({currency:"USD", requestedDate:"2026-11-20", todayIso:"2026-11-29", basis:"spotAtDate"})` with a body whose `effectiveDate` is `"2026-11-20"` → `provenance "fetched"`, `provisional: false`; the alias is written. With `FINALITY_LAG_DAYS = 3`, `2026-11-20 < 2026-11-26`, so the mapping is outside the horizon.
   - C-dir-provisional: `requestedDate "2026-11-28"`, `todayIso "2026-11-29"`, body `effectiveDate "2026-11-27"` → `provisional: true`, no alias written, a SESSION projection written (in-memory only; the durable `projections` map is untouched because the date is not `todayIso`). `2026-11-28` is inside the horizon (`>= 2026-11-26`).
   - C-M1 (a projection is never reused for a later past date): first session `todayIso "2026-11-27"` at 09:00, response `effectiveDate "2026-11-26"` → durable `projections["USD|2026-11-27"]`; then a NEW store with `todayIso "2026-11-30"` and the same blob requests `2026-11-27` (a past date inside the horizon) → the loaded durable projection is IGNORED (it is not today), `lookupFxRate` returns `pending`, one fetch is made, and a response `effectiveDate "2026-11-27"` is a FINAL alias (the publication for the requested date is now observed; not the old Friday projection). The conversion uses 2026-11-27's rate. If the response is a non-trading-day body (`effectiveDate "2026-11-26"`), the write is a SESSION projection, not a durable one; the lot converts provisionally for this session only. If the fetch fails, the lot is pending/excluded, never converted with the stale projection.
   - C-cache: second call, same date → `provenance "cache"`, fetch called once in total.
   - C-alias: a second requested date 2026-11-21 (Saturday, outside the horizon) whose effective date 2026-11-20 is already cached → one request for its own alias; the rate `USD|2026-11-20` is not written a second time.
   - C-series: `1999-01-02` → `before-series`, 0 fetches. `1999-01-04` with body `{"date":"1999-01-04","rate":0.84825}` → accepted; 1000 USD → `848.25` EUR; `provisional: false` (effective == requested).
   - C-future: `requestedDate 2026-12-01`, today `2026-11-29` → `future-date`, 0 fetches.
   - C-404: a post-series 404 → `http-error`, status 404 in detail, no rate.
   - C-offline: fetch rejects → `offline`; no `FxRate` object exists.
   - C-timeout: fetch never resolves, small `timeoutMs` → `timeout` (not `offline`).
   - C-html: 200 with a non-JSON body → `malformed-response` (not `offline`).
   - C-conflict: a stored `rates["USD|2026-11-27"]` = 0.91266 and a fetched body with the same effective date and rate `0.9` → `cache-conflict`, both values in detail, no write, pair quarantined, lot exclusion reason "taux en conflit".
   - C-manual: a manual entry stored for (USD, 2026-11-28) → `provenance "manual"`, `source "manual"`, no fetch. A manual write onto an existing ECB key → `{ ok: false, reason: "ecb-exists" }`, ECB unchanged.
   - C-D1a (09:00, a trading day before publication): `todayIso "2026-11-27"` (Friday), fake `now` at 09:00, response `effectiveDate "2026-11-26"` → `provisional: true`; the blob has `projections["USD|2026-11-27"]` and NO `aliases["USD|2026-11-27"]`.
   - C-D1b (17:00, after publication): advance the fake clock past `provisionalStaleMs`, same `todayIso`, response `effectiveDate "2026-11-27"` → `provisional: false`; the blob has `aliases["USD|2026-11-27"] = "2026-11-27"`, the rate, and no projection for the pair. Fetch called twice in total.
   - C-D1b-stale (17:00, edge serves the pre-publication body again): the second response is still `effectiveDate "2026-11-26"` → still `provisional: true`, NO alias, the projection's `observedAt` is refreshed; the lot stays converted with the last published rate, never finalized from the stale body (R14).
   - C-D1c (fresh projection): a second call before `provisionalStaleMs` → one fetch, `provenance "cache"`, `provisional: true`.
   - C-D1d (past-date isolation): a durable projection loaded for a date other than `todayIso` is ignored; the same date is re-fetched in the new session (C-M1). A date outside the horizon is written as a final alias only when effective == requested or the date is old enough; a recent past date stays a session projection.
   - C-D1f (failed refresh does not re-stretch a GET, F2): `todayIso "2026-11-27"`, fake `now` at 09:00, response `effectiveDate "2026-11-26"` → durable projection (`observedAt` = 09:00). Advance to 09:31 (`provisionalStaleMs` = 30 min), fetch REJECTS → `provisional: true` from the projection, key in `refreshFailed`, `lastAttemptAt[key]` = 09:31, `observedAt` still 09:00, fetch called twice in total. Then at 09:32, 09:45 and 10:00 (each preceded by a `visibilitychange`/`resolveMany`) → ZERO further fetch (still two in total); at 10:01 (`>= 09:31 + 30 min`) → exactly one more fetch. Control: with the cadence counted from `observedAt` alone (the rev-4 rule) the 09:32 call would fetch — the test fails on that implementation.
   - C-D1e (reload): a new store from the blob at 17:00 with no alias for today and a fresh durable projection for today uses the projection offline (`provisional: true`); the initial snapshot lists it (N3); with no projection and no network → `offline`/pending, never 0. F2: in that new store `lastAttemptAt` is empty, so a STALE loaded projection is due once on the first resolve of the session, then cadenced from that attempt.
6. `src/fx/convert.ts`:
   - C-6a demo RSU USD lot (`src/data/demo.ts:34-37`), rates `2025-02-01 → 2025-01-31 = 0.96219` and today `= 0.91266`. NUMERIC assertions on the converter output only (`toBeCloseTo`, 2 digits; intermediate, not rendered, F1): vest 70 × 0.96219 = `67.3533` EUR; current 95 × 0.91266 = `86.7027` EUR; value of 300 held shares = 300 × 86.7027 = `26 010.81` EUR (= 28 500 USD × 0.91266); latent gain = 26 010.81 − 300 × 67.3533 = 26 010.81 − 20 205.99 = `5 804.82` EUR. The RENDERED counterparts (lot row at 0 decimals) are `26 011 €` and `5 805 €`, asserted in §8.9; the 2-decimal strings are never asserted as text.
   - C-6b EUR lot → same reference, `original` null, zero calls to `lookup` (W9).
   - C-6c missing rate for the vest date → `status: "excluded"`, reason "taux indisponible"; a conflicting rate → reason "taux en conflit avec le cache".
   - C-6d ESPP with non-zero `performanceBudgetConsumed` → excluded, reason "budget D19 dérivé de prix USD". RSU with `financialPerformance` non-null → excluded, reason "montant D19 sans date".
   - C-6e ESPP with `offeringStartFmv` non-null → EUR view has `offeringStartFmv: null`, legend note present, raw store unchanged.
   - C-6f money-field coverage: the test reads the money fields from `src/types/domain.ts` (a fixed list of the table of §4.4, checked against a test object typed as `RsuLot` and `EsppLot` with `satisfies`), and asserts each one is either converted, nulled, or excluded. The test does not read the converter's own list (B3: no circular check).
   - C-6g pending (D4): with `lookup` returning `pending` for the vest date, `status: "pending"`, `lot: null`, reason "conversion en attente"; no field is read, no 0. With one pair `unavailable` and one `pending`, `status: "excluded"` (the terminal failure is visible).
   - C-6h dates: the set of dates passed to `lookup` equals `requiredRateDates(lot, todayIso)` for an RSU and an ESPP lot.
7. Hook level (`src/hooks/` or `src/fx/store.test`, with React Testing Library):
   - `useFxRates` under `<StrictMode>` → one request per pair (W1).
   - A notification does not re-run the effect or refetch a quarantined pair (W3).
   - Two concurrent renders with the same pair → one request.
   - M2: mount a component using `useFxRates`, unmount BEFORE the fetch settles, remount with the same pair → ONE underlying fetch (the single-flight entry survives the caller; cleanup does not abort).
   - N3: a store created from a blob with a durable today projection → the hook reads `getSnapshot().provisional` on mount and arms the timer; a stale loaded projection is revalidated on mount (the mount effect calls `resolveMany` for provisional pairs), a fresh one is not; a `visibilitychange`/timer after `provisionalStaleMs` triggers one revalidation.
   - D2: `App` (or a harness with the same hook) resolves the dossier pairs; a deferred fetch leaves the lot `pending`, then the resolution notifies and a subscribed component re-renders once.
   - D1 revalidation: with a provisional pair, a `visibilitychange` to visible triggers at most one revalidation per `provisionalStaleMs`; the timer fires after the window; a final pair cancels the timer.
   - F2 (failed refresh): with a stale provisional pair, one refresh that REJECTS, then several `visibilitychange` → visible events and a notification inside the window → no further GET; after the window counted from the failed attempt → one GET.
8. Gate and wiring (`LotForm`, `ContextForm`, Diagnostic):
   - Spy on `validationError`: no argument lot has `currency !== "EUR"`, with the demo USD lot and fetch failing (§4.5).
   - Save of a USD candidate with a failing rate → refused with reason; with a resolved rate → saved RAW and validated in EUR; with a pending rate → the button is disabled and no save occurs until the promise settles.
   - Excluded and pending lots listed; "non vérifiés par le moteur" note present with the two distinct counts.
   - D2: render `<App />`, deferred fetch; the Diagnostic figure is computed without the USD lot, the "en attente" note is present; resolve; the figure includes the lot and the note disappears; no intermediate "taux indisponible".
9. `Diagnostic.test.tsx` (USD test at `:42-47`; figures at `:36-39`), stubbed fetch, `<App todayIso="2026-11-29" />`:
   - RENDERED-string oracles (F1: figures render at 0 decimals; `figure(label).textContent` `toContain`, `NNBSP` = `\u202F`):
     - `:36` vested value `255 500` → `281${NNBSP}511` (intermediate, not rendered: 255 500 + 26 010.81 = 281 510.81);
     - `:37` vested concentration `22,1 %` → `23,8` (intermediate: `281 510.81 / 1 181 510.81` = 0.2383, other assets 900 000 EUR, FROZEN);
     - `:39` latent gain `55 500` → `61${NNBSP}305` (intermediate: 55 500 + 5 804.82 = 61 304.82);
     - `:38` "all" concentration `27,6` → `29,1` (intermediate: `369 510.81 / 1 269 510.81` = 0.2911; numerator adds the 88 000 EUR unvested lot, denominator adds the same, FROZEN);
     - lot row of the USD lot (the `:47` row): market value `26${NNBSP}011${NNBSP}€`, latent gain `5${NNBSP}805${NNBSP}€` (intermediates 26 010.81 / 5 804.82 not rendered), plus the original note `28${NNBSP}500${NNBSP}USD` with its rate.
   - legend shows effective and requested date; when the stubbed today response is the 2026-11-27 body, the legend says "dernier taux publié" and the figure still uses 0.91266; network blocked + empty cache → excluded count with reason; the cache-unavailable note appears when `persisted` is false.
   - D4: the USD test at `:42-47` first sees "conversion en attente", never "conversion FX à venir"/"taux indisponible", then the converted row after the fetch settles.
10. Import preview (D3, N1/M3) — NEW test file `src/components/import/LotsTable.test.tsx` (+ its `LotsTable.test.md` companion, repo convention; task 14), because `import.test.tsx` and `App.test.tsx` are not touched (task 15): `LotsTable` receives only `result` (no `fx`/`todayIso`); (SUPERSEDED by Deliverable 3: the preview now fetches only the displayed cell pairs; the test asserts the exact list of GETs, `LotsTable.test.tsx`) with a stubbed global fetch, the preview's requests are limited to those pairs; the guard sentence "non simulable tant que non convertie au dossier" is present; `PRIVACY_NOTICE` is unchanged. A boundary test/grep asserts `src/io/` contains no `src/fx` import and `assemble.ts` has no FX parameter. `App.test.tsx:18` and `import.test.tsx:110,122` remain green unchanged.
11. `portfolio.ts` `eurLots` (`:12-14`) and `portfolio.test.ts:51-52` removed after step 9 passes; `nonSimulableLots` (`assemble.ts:288-290`) and its test (`assemble.test.ts:314-319`) are KEPT (preview guard, N1); `portfolio.md`, `Diagnostic.md`, `LotTable`/`LotsTable` companions updated.
12. D7: `fxRateUrl` test asserts the URL contains only the provider path, pair and date; the fetch double captures the init and asserts `credentials: "omit"`, `referrerPolicy: "no-referrer"`, `cache: "no-store"`, no `headers`, no `body`. The test surface is the dossier only (the preview makes no request).

## 9. Contradictions found (not resolved here)

- C1: `SPEC.md:68-69` and `:119` name `frankfurter.app`; the verified source is `api.frankfurter.dev/v2` with a provider route. Decision O1: amend SPEC in a separate, explicit SPEC edit. This document does not edit SPEC.md.
- C2: `domain.ts:17-18` and the EUR-typed amounts (`domain.ts:48-62`) are false for imported lots, which store raw USD (`assemble.ts:86,103,157-159`). The fix (§4.4) keeps stored lots in their currency and produces EUR views; the domain comments get a correction task (§13 task 11).
- C3 (corrected): rev 1 said no simulation gate exists. FALSE: `assemble.ts:288-290` (`nonSimulableLots`) gated the import preview (`LotsTable.tsx:50,67-69`). What is missing is an engine-level gate: the forms pass raw lots to `validationError` (`LotForm.tsx:164`, `ContextForm.tsx:128`). §4.5 closes it at the call sites. Rev 4 KEEPS `nonSimulableLots` for the preview: the preview does not resolve FX (N1), so the function remains the only functional guard until Deliverable 3 replaces it.
- C4: `Diagnostic.tsx:115` and `Diagnostic.md` describe the exclusion as final ("à venir"); superseded, updated in deliverable 2.
- C5: `design-etrade-import.md:209` says "simulation blocked for non-EUR lots until the FX step". The only such block is the import preview label (C3). Its wording is reconciled in §6 (`LotsTable`).
- C6: `PRODUCT.md:28` ("No client data leaves the browser", "Client data is never in a request") and `PRODUCT.md:64` ("No network request carries user-entered data") contradict the FX GET, whose URL carries the currency and valuation dates (lot dates, or the session date for the undated current price). ANTI_PATTERNS #23 states the same prohibition. Decision O2 accepts the request; the rule change must be recorded in SPEC.md (with PRODUCT.md) by the O1 edit. §14 records the deviation; this document does not edit SPEC/PRODUCT.
- SUPERSEDED by deliverable 3 (§6 Deliverable 3; the surface is recorded once, in §14) — kept for the record: C7 (RESOLVED by N1): `src/io/importInput.ts:8` `PRIVACY_NOTICE` says "Aucune donnée n'est envoyée"; rev 3 would have made it false by resolving preview FX. Rev 4 keeps the preview FX-free, so the notice remains true and is unchanged. Only the committed dossier's GET is in the §14 deviation scope.
- C8 (observed, not resolved): a future `vestDate`/`purchaseDate` (an unvested imported lot) is rejected by the resolver (`future-date`) and the lot is excluded from the "all" concentration; the hypothetical vest basis is not converted at `todayIso`. Fail-closed and visible; a later task must decide the projection rule (R18).

## 10. Risks, blast radius, rollback

- R1 (engine treats USD as EUR): corrected. Raw lots reach `validationError` today via `LotForm.tsx:164` and `ContextForm.tsx:128`. Mitigation: §4.5 (converted lots only at both call sites) and the spy test §8.8.
- R2 (figures move): demo totals change; blast radius: `Diagnostic.tsx`, `Diagnostic.test.tsx:36-39` and `:42-47`, `portfolio.ts` and its test, `demo.ts:5` comment, `Diagnostic.md`, `portfolio.md`, `LotTable.tsx`, `LotsTable.tsx` (label only; no FX), `LotForm.tsx`, `ContextForm.tsx`, `App.tsx`.
- R3 (network dependency, first in the app): offline → pending then excluded lots, visible; no 0; a no-usable-value pair is quarantined and not retried in a loop; a projection pair retries at most once per `provisionalStaleMs` counted from `lastAttemptAt`, failed or not (W-a, F2).
- R4 (A1a/A2 wrong): permanent cache would keep a wrong number. Mitigation: `cache-conflict` surfaces disagreements instead of hiding them; the finality horizon prevents a pre-publication response from becoming a final past alias; a recent past-date observation is session-only (M1); the user purges manually (admin UI out of scope).
- R5 (privacy): decision O2, notice in §6/§13 task 9, deviation record §14. The committed dossier and, since Deliverable 3, the import preview send currency pairs and dates (never amounts or identity): the surface is recorded in §14 and `PRIVACY_NOTICE` (`src/io/importInput.ts`) states it.
- R6 (first localStorage use): key prefix reserved; no migration; `schema: 1` replaces the unshipped rev 2 format.
- R7 (spot convention unvalidated): display and validation only in this wave (§7); H11 gates any tax use.
- R8 (budget exclusion): imported ESPP/RSU lots with pre-horizon sales are excluded from totals until the EUR budget is derived from EUR sale prices (§11). Visible with reason; not a silent change in figures.
- R9 (undated amounts): `offeringStartFmv` and `financialPerformance` are handled per §4.4; a future simulation wiring must re-read that table.
- R10 (manual addend currency): `manual.budgetConsumedByLot` is added to the budget (`assemble.ts:233`) without a currency check; its input currency is not verified. Task 13 verifies the completion label.
- R11 (cache growth, observed): about 36 KB per year per currency from the interim conversion (§5); the quota fallback bounds the failure mode. Durable projections are one per currency (today only); `sessionProjections` is memory only.
- R12 (`todayIso` midnight rollover): the value is fixed per session; a session spanning midnight keeps the previous day's rate date and finality horizon. Noted, not handled.
- R13 (`assemble.ts:110` `?? 0`): a missing account price becomes 0 silently; out of wave, observed.
- R14 (edge cache delays a publication, NEW): the date URL is edge-cached (`max-age=86400`, `stale-while-revalidate=86400`, probed). A revalidation may return the pre-publication body even after the ECB publishes, and a shared edge may serve a body fetched by another user. Mitigation: `cache: "no-store"` (browser), the best-effort `expand=providers` alternate URL, and the finality horizon; the app NEVER promotes a `provisional` observation to a final alias. M1: a projection is trusted only for the session day; a recent past date is re-fetched in a new session and is never loaded from the blob. Residual: the "taux du jour" may stay at the last published rate for the rest of the day; the legend always shows the effective date and the provisional status. A new session/day or a page reload is the guaranteed refresh path. Accepted for a tax tool whose rate is a daily reference; self-hosting would remove it (out of scope).
- R15 (manual shadowing, NEW): a manual fallback stored before an ECB value appears is kept but unused; the data path refuses a manual write when an ECB value exists (published, durable projection, or session projection). The deferred UI must explain the shadowing (O4).
- R16 (projection vs manual priority, NEW): a projection (durable or session) is a real ECB rate and wins over a manual entry; a manual entry cannot coexist with a projection (write refused). No silent preference: the legend names the source.
- R17 (pending figure movement, NEW): a pending lot is excluded from the figure with a visible count; when it resolves, the figure changes once. This is not a "flicker" between failure and success (D4): the pending label is stable until the resolution, and a terminal failure is the only path to "excluded".
- R18 (future dates, NEW): see C8. An unvested foreign lot with a future vest/purchase date is excluded from the converted totals; fail-closed and visible. A later task decides whether the hypothetical basis should use `todayIso`.
- R19 (`requiredPairs` drift, NEW): the hook and the converter must use the same date list. Mitigation: `requiredRateDates` is the single source; the test in §8.6/§8.8 asserts equality.

Rollback (W-e, m4): exactly TWO atomic states exist; there is no half-state.
- State SHIPPED: deliverables 1 AND 2 together (FX core + wiring/gate/labels). Deliverable 1 alone is a commit boundary on the way there, never a rollback target and never a released state: it has no consumer, and the gate (§4.5) and the visible exclusion live in deliverable 2.
- State PRE-FEATURE (the rollback): revert deliverable 1 and deliverable 2 TOGETHER, then purge `kairos.fx.v1` from localStorage (the only data the feature wrote; no lot data is written or migrated). This restores `eurLots` EUR-only totals, the "conversion FX à venir" sentence, raw lots at the forms, and deletes `src/fx/`, `src/hooks/useFxRates.ts`, the App owner; the `setup.ts` additions (throwing `fetch` stub, localStorage reset) are KEPT (harmless, and a guard for any future network code). The pre-feature state carries R1 exactly as today (raw foreign amounts reach `validationError` unchecked; the exclusion is visible in the totals): that is the existing behaviour, not a regression of the revert. NEVER keep the FX store while passing raw lots to the engine.
- Deliverable 3 is a third unit, implemented on top of deliverable 1 and independent of deliverable 2 (it uses `src/fx/` and `useFxRates`, not the Diagnostic wiring). Three real states:
  - PRE-D3 (the D1+D2 state, `SHIPPED` above): the preview shows raw USD and makes no request; the `nonSimulableLots` guard is the only guard.
  - D3 (rollback target for D3 alone): revert the import-preview wiring (`fx` prop, `LotsTable` conversion, `UsdFigure`, `importFx.ts`, `convertAmount`) and restore the `PRIVACY_NOTICE` text; the FX core and the Diagnostic stay. No localStorage purge is needed for D3 alone, since the preview writes nothing.
  - PRE-FEATURE: revert D1, D2 and D3 together, then purge `kairos.fx.v1` as above.
  The import preview's guard stays in every state.

## 11. Hors-périmètre

- Cache `.json` export/import: TODO.md:44 task.
- Cache administration UI (view, purge, edit) and a pruning policy for the per-day aliases/rates (§5 growth). Projections are pruned automatically.
- A guaranteed same-day edge-cache bypass (self-hosting, a proxy, or a nonce the API accepts); R14 is accepted and visible.
- Non-USD currencies in the demo or in tests beyond one negative case (the resolver is generic).
- Manual rate entry form (data path in §5; UI deferred, O4).
- `monthlyAvg` and any averaging convention (O5).
- EUR derivation of `performanceBudgetConsumed` from EUR sale prices at each sale date (needed to lift R8; a later task in `assemble.ts`).
- Fixing `assemble.ts:110` `?? 0` (R13): observed, a later task.
- A projection rule for future-dated unvested lots (C8/R18): fail-closed exclusion for now.
- Import-preview FX conversion (Deliverable 3, §6): conversion of the PARSED lines (F3), `fx` props through `EtradeImportView`/`LotsTable`, `convertAmount`, privacy-notice and existing-test reconciliation, and the fate of the `nonSimulableLots` guard. Traced by the TODO line in §13.
- Simulation (Modules 2–4) consumption of converted lots.

## 12. Decisions recorded (batch 2026-11-29)

The batch of 2026-11-29 keeps O1–O5 as integrated in rev 1; rev 4 does not reopen them. They are recorded as decisions, not open questions:
- O1 — SPEC host amendment (`frankfurter.app` → `api.frankfurter.dev/v2`, provider route `providers/ecb`): decided yes; executed as a separate SPEC edit (C1). The same edit records the ANTI_PATTERNS #23 deviation and the PRODUCT.md wording (§14).
- SUPERSEDED by deliverable 3 (§6 Deliverable 3; the surface is recorded once, in §14) — kept for the record: O2 — Privacy of the GET request (currency pair and valuation dates, no identity, no amount, no header): decided accept. Notice: a single line under the FX legend in Diagnostic, stating that rates are fetched from frankfurter.dev with a GET request carrying only the currency and the valuation date (a lot date, or the session date for the undated current price). The import view's notice is NOT amended because the preview makes no request (N1); its text remains true. No new banner: `DisclaimerBanner` is the non-advice notice and does not carry data notices. Rev 4 makes the notice accurate for the only request surface; it does not change the decision.
- O3 — Valuation date of current prices (not stored: `domain.ts:49,62`, `assemble.ts:110`): decided (b): convert current prices at the rate of `todayIso`, labelled as the rate's date; the account price is undated. A `priceDate` field is deferred to the simulation task (a). A pre-publication `todayIso` rate is the last published rate, shown as provisional (D1).
- O4 — Manual-rate input UI: decided defer; the data path (§5) is ready; the excluded-with-reason line is the visible fallback.
- O5 — `monthlyAvg`: decided deferred until H11 is validated.

Open items that remain (not questions): A1a–A3 verification (task 1).

## 13. Ordered task list

Deliverable 1 — FX core
0. Test infrastructure FIRST (m1/m2; was task 8b in rev 4): `src/test/setup.ts` installs the default throwing `fetch` stub in `beforeEach` (restored in `afterEach`) AND `localStorage.clear()` in `beforeEach`. Tests that exercise fetch override the stub explicitly. It lands before ANY `fetchOnce`/`resolveFxRate` code (tasks 2-7) and long before `App` owns the store (task 9). Tests §8 step 0.
1. Verify A1a/A2/A3 against the ECB publication history (documented source review in `src/fx/source.md`); record the R3 edge-cache facts. Keep the cache permanent only if they hold; otherwise stop and ask the user.
2. `src/fx/types.ts`, `source.ts`, `pairs.ts`, `source.md`; tests §8.1 and the `requiredRateDates` cases of §8.6.
3. `parse.ts` + `parse.md` + tests §8.2 (including the `providers` extra field).
4. `cache.ts` + `cache.md` + tests §8.3 (four maps, write procedure §5, today-only durable projection, missing maps as empty (W-b), projection/manual merge, finality prune, read-only, quota).
5. `store.ts` + `store.md` (`lookupFxRate(store, currency, requestedDate)`/pending with the store's own `todayIso`/`policy` (m3), snapshot with `provisional` including the loaded session-day projection (N3) and `lastAttemptAt` (F2), `sessionProjections`, `resolveMany(pairs, { basis })`, `now`, `fetchOnce` surviving callers (M2) and stamping `lastAttemptAt` (F2), quarantine) + tests §8.4.
6. `resolve.ts` + `resolve.md` + tests §8.5 (published/session-day/recent-past projection/manual cascade, finality horizon, C-M1, 09:00/17:00, C-D1f failed refresh cadence (F2), fetch options, D7 inline comment). **Blocked on task 6b**: do not merge the first `fetch(` call before the rule change is recorded.
6b. Separate, explicit edit (owned by the implementation brief): SPEC O1 host amendment + the ANTI_PATTERNS #23 / PRODUCT.md guardrail record (§14); update `PRODUCT.md:28`, `:64`. This is a rule change, not code.
7. Hook tests §8.7 (StrictMode, notification, quarantine, D2 re-render, D1 revalidation timer/visibility, F2 failed-refresh no-GET, N3 snapshot-on-load, M2 unmount/remount); `useFxSnapshot` / `useFxRates` hooks.
8. Full Vitest run green; grep the test files for `api.frankfurter.dev` outside string constants (must be zero hits in test code paths that call fetch).

Deliverable 2 — wiring and labels
9. `App.tsx`: owner of `fx` (created with `todayIso`; `useState` initialisers, `todayIso` the only clock read), `todayIso` prop for tests; the dossier `useFxRates(fx, requiredPairs(lots, fx.todayIso), { basis })` effect; pass `fx` ONLY (no separate `todayIso`, m3) to Diagnostic (`App.tsx:80`). `App.tsx:83` (EtradeImportView) is untouched (N1/M3). Add the one-line O2 notice under the FX legend.
10. `convert.ts` + `convert.md` + tests §8.6 (table of §4.4, statuses, `satisfies`-typed field check, `requiredRateDates` equality).
11. Comment-only fix: `domain.ts:17-18` (engine amounts EUR) and the EUR-typed comments at `:48-62` (C2); `demo.ts:5` comment (R2).
12. Diagnostic conversion and gate §4.5: `Diagnostic.tsx:31` switches `reported` from `eurLots(lots)` to `toReportedLot` and totals on the converted views (this line was missing from a task in rev 3, W-d); `:169` (otherLots converted), `:187` (ContextForm lots converted), `LotForm.tsx:164` (candidate resolved/converted, save refused on failure, pending state), `ContextForm.tsx:128` unchanged in code, input changed. Tests §8.8.
13. Labels and captions: `Diagnostic.tsx:84,106` (captions), `:92-98` (concentration caption: its base is now the converted lots only — ANTI_PATTERNS #14, W-d), `:111-116` (converted/pending/excluded sentence), `LotTable.tsx:53,61,64` (EUR figure + original note; raw amount + status for pending/excluded), and the completion label check for the manual addend (R10).
14. Import preview (D3, N1/M3) — SUPERSEDED by §6 Deliverable 3 (the props and `useFxRates` below were replaced; `nonSimulableLots` is still kept): `EtradeImportView.tsx` and `LotsTable.tsx:50` KEEP the `nonSimulableLots` guard (rev-6 text, pre-D3); re-word the label `:67-69` to "non simulable tant que non convertie au dossier ; la conversion FX se fait à l'ajout ; simulation non branchée". No `fx`/`todayIso` prop, no `useFxRates`, no `toReportedLot`, no `PRIVACY_NOTICE` change. `assemble.ts` untouched. Tests §8.10 in the NEW file `src/components/import/LotsTable.test.tsx` (+ `LotsTable.test.md` companion): (superseded: the fetch is limited to the displayed pairs) the guard sentence, the `src/io/` no-`src/fx` check (m5); `App.test.tsx:18` and `import.test.tsx:110,122` stay green untouched.
15. Update `Diagnostic.test.tsx` per §8.9 with the RENDERED-string oracles (F1, 0 decimals: `281${NNBSP}511`, `23,8`, `61${NNBSP}305`, `29,1`, USD lot row `26${NNBSP}011${NNBSP}€` / `5${NNBSP}805${NNBSP}€`; figures at `:36-39`, USD test at `:42-47`; pending/provisional) and its fixture comment at the top (`22,1`/`27,6` → `23,8`/`29,1`; the 2-decimal intermediates are written there as "intermediate, not rendered"). No change to `App.test.tsx` or `import.test.tsx` (the new preview tests live in `LotsTable.test.tsx`, task 14).
16. Remove `eurLots` (`portfolio.ts:12-14`) and `portfolio.test.ts:51-52`; KEEP `nonSimulableLots` (`assemble.ts:288-290`) and its test (`assemble.test.ts:314-319`) as the preview guard (N1); update `portfolio.md`, `Diagnostic.md`, `LotTable.md`, `LotsTable.md`.
17. Boundary and build: grep `src/io/` for `src/fx` imports (zero) and `src/fx/` for `src/io` imports (zero); grep confirms `eurLots` has no caller before removal, then the full test run and build confirm zero references; cppgraph confirms `eurLots` is absent and `nonSimulableLots` is still called by `LotsTable`. The TODO.md edit is an ORCHESTRATOR action and is atomic (F3): `TODO.md:46` is ticked ONLY together with the new deliverable-3 line below, never alone; `CHANGELOG.md` per the dev-workflow skill.

TODO.md text (F3; written here, applied by the orchestrator at task 17, not by this document). Replace line 46 and add the next line:
```
- [x] FX rates via frankfurter.dev (ECB provider route, no API key, GET-only) with permanent cache, manual-entry data path, `fxRateBasis` config (D11): core + Diagnostic/forms wiring (docs/design-fx-rates.md deliverables 1-2); manual-rate UI deferred (O4); cache export deferred (see line 44)
- [ ] FX conversion of the E*TRADE import preview (D11, docs/design-fx-rates.md deliverable 3): convert the PARSED lines (vest/purchase price at their date, current price at today's rate), not `committedLots`; pass `fx` through `EtradeImportView`/`LotsTable`; reconcile `PRIVACY_NOTICE`, `App.test.tsx:18`, `import.test.tsx:110,122` and the `nonSimulableLots` guard; extend the §14 deviation record
```

Each deliverable is one commit boundary; no push without explicit authorisation (AGENTS.md git rule). Deliverables 1 and 2 are the rollback unit together (§10).

## 14. Recorded deviation — ANTI_PATTERNS #23 / PRODUCT local-first (D7)

This section exists so the deviation is not silent. It is a design record; the rule change itself is the SPEC edit of task 6b.

- Rule violated: ANTI_PATTERNS #23 (`ANTI_PATTERNS.md:34`): "Network request carrying user data: any fetch whose URL or body includes lot, context or client values." The PRODUCT guardrail `PRODUCT.md:28` and success criterion `:64` state the same promise ("Client data is never in a request", "No network request carries user-entered data"). The FX GET carries a currency pair and a valuation date: a lot's `vestDate`/`purchaseDate`, or the session date `todayIso` for the undated current price. The lot dates are lot-derived client values; the session date is not lot-specific but is still in the URL.
- Exact request surface: one GET per missing pair to `https://api.frankfurter.dev/v2/providers/ecb/rate/{currency}/eur?date=YYYY-MM-DD` (optionally `&expand=providers` on a revalidation). The URL contains only the provider path, the ISO currency code, the ISO date, and the optional public `expand` flag. No amount, share count, label, lot id, holder, client context, income, filing status, or portfolio value. No request body, no custom header, no cookie (`credentials: "omit"`), no referrer (`referrerPolicy: "no-referrer"`). `cache: "no-store"`, `signal` only.
- Exact scope: (a) the committed dossier (App-level `useFxRates` on `portfolio.lots`); (b) the import preview (Deliverable 3): `useFxRates` on the pairs of the displayed cells of the parsed lines (`src/components/import/importFx.ts`): RSU vest price at the vest date, RSU current price at `todayIso`, ESPP market value at the purchase date, only when non-null. The preview sends the currency pair and these dates, never an amount, a lot id, a label or a holder. `PRIVACY_NOTICE` (`src/io/importInput.ts`) states this surface.
- Exclusions: no other outbound request exists; rules updates remain bundled JSON (D11 v1); no analytics; no third-party script/font (ANTI_PATTERNS #24).
- Justification: the ECB reference rate for a date cannot be looked up without the date; the feature is D11. The user accepted O2 on 2026-11-29. The provider documents that it does not collect or log personal data, IP addresses or request URLs (probed docs, 2026-11-29), and Cloudflare provides aggregate traffic stats only; this is rationale, not proof, and the request still leaves the browser. The product claim must therefore be amended rather than left false.
- Escalation path (ANTI_PATTERNS.md:56): a B-rule violation is blocking until the rule is changed by a recorded decision in SPEC.md. Task 6b edits SPEC.md (O1) to record this exact surface and updates `PRODUCT.md:28,64` to "only the FX GET, carrying the currency pair and lot-derived dates, no other client value". The implementation (task 6) must not merge before that edit lands. The design itself does not edit SPEC/PRODUCT.
- Implementation marks: `// RULE-DEVIATION: ANTI_PATTERNS #23 - GET carries the currency pair and a lot-derived date only (O2, accepted 2026-11-29); no amount, label, id, holder or context.` at the fetch site; the same line in the commit message; the D7 test (§8.12) asserts the URL and init surface.
- Residual risk: the dates are still client data and are visible to the network provider/edge; the network layer also sees the client's IP (inherent to any request), while no account, identity or other client value is sent. Accepted by O2; the UI notice states the data surface. A future privacy review can replace the lookup with a bundled rate table or self-hosting.

## 15. Review trail

Chain: r1 B1–B3/W1–W12 → r2 D1–D7 → strong r1 N1–N3/M/W → strong r2 F1–F3 + m1–m5 → rev 5. Round-3 review is forbidden; closure of the eight findings below is verified at the commit review. No redesign: §4.2 cascade semantics, §5 write-once cache, the io↔fx boundary and O1–O5 are untouched.

- rev 6 (2026-11-29) — §4.1 amended to the implemented API (free-function `lookupFxRate`, two-arg `clearQuarantine`, store-level `timeoutMs`); user-arbitrated after the terminal review; behavior unchanged (429 tests).

- F1 (major) — rendered oracles were not assertable at 2 decimals: decided to KEEP 0-decimal display (`format.ts:17`); oracles frozen on rendered strings (`281 511`, `23,8`, `61 305`, `29,1`, lot row `26 011 €`/`5 805 €`); 2-decimal values kept as labelled intermediates. §1, §8 (precision paragraph, C-6a, §8.9), task 15.
- F2 (major) — retry cadence leaned on `observedAt`: per-pair `lastAttemptAt` (in-memory, set by `fetchOnce`) added to `FxStore`/`FxSnapshot`; cadence counts from `max(observedAt, lastAttemptAt)`; tests C-D1f, §8.4, §8.7. §4.1, §4.2 steps 3.3/3.4/4/8, §4.2 failures + revalidation, §4.3, §5 header line, R3.
- F3 (major) — deliverable 3 converted an empty `committedLots`: chosen path = convert the PARSED lines (`LotsTable.tsx:21-42`, `etrade.ts:36-58`), no `manual`/`assembled` lifting; exact path in §6; TODO.md line text written in §13 and ticked atomically with `TODO.md:46`. §6, §11, §2:43.
- m1 — network guard before the first `fetchOnce`: former task 8b is now task 0 at the head of deliverable 1 (§6, §8 step 0, §13).
- m2 — localStorage reset carried by task 0 (`setup.ts`), not an unowned remark (§8 preamble, task 0).
- m3 — one truth for the day: `lookupFxRate(store, currency, requestedDate)` / `resolveMany(pairs, { basis })` use `store.todayIso`/`store.policy`; `App` passes `fx` only; `useFxRates` opts = `{ basis }` (§4.1–4.3, §6, task 9).
- m4 — rollback: two atomic states (SHIPPED = D1+D2; PRE-FEATURE = revert D1+D2 together + purge `kairos.fx.v1`); §6 header says three deliverables, the third deferred (§6, §10).
- m5 — §8.10 assertions live in the NEW `src/components/import/LotsTable.test.tsx` (task 14); tasks 14/15 consistent (§8.10, §13).

---

Governed by SPEC.md D11, D7, D9, D15, D16 · TODO.md Phase 2 (FX task, line 46) · PRODUCT.md local-first guardrail · ANTI_PATTERNS #22, #23 · rev 6 (deliverable 1 implemented; deliverable 2 pending; deliverable 3 implemented) · 2026-11-29
