import { useEffect, useSyncExternalStore } from "react";
import { fxKey } from "../fx/cache";
import type { FxPair } from "../fx/pairs";
import { type FxSnapshot, type FxStore, lookupFxRate } from "../fx/store";
import type { FxRateBasis } from "../fx/types";

// The pair list travels as a sorted string so that effects keyed on it do not re-run on each render or
// notification (W3): only a change of the requested pairs re-runs the effects.
function pairsKey(pairs: readonly FxPair[]): string {
  return [...new Set(pairs.map((pair) => fxKey(pair.currency, pair.requestedDate)))].sort().join(",");
}

function parsePairs(key: string): FxPair[] {
  if (key === "") return [];
  return key.split(",").map((entry) => {
    const [currency, requestedDate] = entry.split("|");
    return { currency, requestedDate };
  });
}

export function useFxSnapshot(fx: FxStore): FxSnapshot {
  return useSyncExternalStore(fx.subscribe, fx.getSnapshot);
}

// Resolves the pairs the first time they are needed and again for provisional ones. The resolver owns the
// freshness rule, so a re-run that is not due issues no request (F2).
export function useFxRates(fx: FxStore, pairs: readonly FxPair[], options: { basis: FxRateBasis }): FxSnapshot {
  const snapshot = useFxSnapshot(fx);
  const key = pairsKey(pairs);
  const basis = options.basis;
  const hasProvisional = parsePairs(key).some((pair) => snapshot.provisional.includes(fxKey(pair.currency, pair.requestedDate)));

  useEffect(() => {
    const due = parsePairs(key).filter((pair) => {
      const lookup = lookupFxRate(fx, pair.currency, pair.requestedDate);
      return lookup.state === "pending" || (lookup.state === "resolved" && lookup.fx.provisional);
    });
    if (due.length > 0) void fx.resolveMany(due, { basis });
  }, [fx, key, basis]);

  useEffect(() => {
    if (!hasProvisional) return undefined;
    const refreshProvisional = () => {
      const provisional = fx.getSnapshot().provisional;
      const stale = parsePairs(key).filter((pair) => provisional.includes(fxKey(pair.currency, pair.requestedDate)));
      if (stale.length > 0) void fx.resolveMany(stale, { basis });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      timer = setTimeout(() => {
        refreshProvisional();
        arm();
      }, fx.policy.provisionalStaleMs);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshProvisional();
    };
    arm();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fx, key, basis, hasProvisional]);

  return snapshot;
}
