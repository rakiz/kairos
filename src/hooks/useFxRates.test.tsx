import { StrictMode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FX_CACHE_KEY } from "../fx/cache";
import type { FxPair } from "../fx/pairs";
import { createFxStore, lookupFxRate, type FxStore } from "../fx/store";
import { useFxRates } from "./useFxRates";

// Test doubles are typed loosely; this is the single place they meet the real signature.
function asFetch(stub: unknown): typeof fetch {
  return stub as typeof fetch;
}

const TODAY = "2026-11-29";
const MIN = 60_000;
const PAIR: FxPair = { currency: "USD", requestedDate: "2026-11-20" };

const json = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });

function Harness({ fx, pairs, onRender }: { fx: FxStore; pairs: FxPair[]; onRender?: () => void }) {
  onRender?.();
  useFxRates(fx, pairs, { basis: "spotAtDate" });
  const first = pairs[0];
  return <output data-testid="state">{lookupFxRate(fx, first.currency, first.requestedDate).state}</output>;
}

function storeWith(fetch: unknown, now: () => number = () => 0, todayIso = TODAY): FxStore {
  return createFxStore({
    todayIso,
    now,
    storage: localStorage,
    fetch: asFetch(fetch),
    policy: { timeoutMs: 1000, provisionalStaleMs: 30 * MIN, finalityLagDays: 3 },
  });
}

function forceVisible() {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("useFxRates (FX design §8.7)", () => {
  it("StrictMode double effect issues one request per pair (W1)", async () => {
    const fetch = vi.fn(async () => json({ date: "2026-11-20", base: "USD", quote: "EUR", rate: 0.91266 }));
    const fx = storeWith(fetch);
    render(
      <StrictMode>
        <Harness fx={fx} pairs={[PAIR]} />
      </StrictMode>,
    );
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("resolved"));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("M2: unmount before the response settles and remount with the same pair share one GET", async () => {
    let release: (r: Response) => void = () => undefined;
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    const fx = storeWith(fetch);
    const first = render(<Harness fx={fx} pairs={[PAIR]} />);
    first.unmount();
    render(<Harness fx={fx} pairs={[PAIR]} />);
    await act(async () => {
      release(json({ date: "2026-11-20", base: "USD", quote: "EUR", rate: 0.91266 }));
    });
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("resolved"));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("N3: a stale projection loaded from the blob is revalidated on mount, and a failed refresh is not retried inside the window (F2)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    localStorage.setItem(
      FX_CACHE_KEY,
      JSON.stringify({
        schema: 1,
        aliases: {},
        rates: { "USD|2026-11-26": { rate: 0.9, source: "ecb" } },
        projections: { [`USD|${TODAY}`]: { effectiveDate: "2026-11-26", observedAt: 0 } },
        manual: {},
      }),
    );
    const fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    forceVisible();
    let clock = 60 * MIN;
    const fx = storeWith(fetch, () => clock, TODAY);
    expect(fx.getSnapshot().provisional).toEqual([`USD|${TODAY}`]);
    render(<Harness fx={fx} pairs={[{ currency: "USD", requestedDate: TODAY }]} />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fx.getSnapshot().refreshFailed).toEqual([`USD|${TODAY}`]);
    expect(fx.refreshFailed(`USD|${TODAY}`)).toMatchObject({ kind: "offline" });
    // Past the window, visibilitychange revalidates: exactly one more GET.
    clock += fx.policy.provisionalStaleMs + 1;
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("a notification with no change to the pairs does not re-run the request effect (W3)", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const fx = storeWith(fetch);
    const view = render(<Harness fx={fx} pairs={[PAIR]} />);
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("unavailable"));
    view.rerender(<Harness fx={fx} pairs={[{ ...PAIR }]} />);
    await act(async () => {
      fx.clearQuarantine("EUR", "1999-01-01");
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

function projectionBlob(observedAt: number): string {
  return JSON.stringify({
    schema: 1,
    aliases: {},
    rates: { "USD|2026-11-26": { rate: 0.9, source: "ecb" } },
    projections: { [`USD|${TODAY}`]: { effectiveDate: "2026-11-26", observedAt } },
    manual: {},
  });
}

describe("useFxRates timer and re-render (FX design §8.7, m-B)", () => {
  const PROVISIONAL: FxPair = { currency: "USD", requestedDate: TODAY };

  it("m-B timer: after the window the timer revalidates a provisional pair once, and re-arms while it stays provisional", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let t = 0;
    localStorage.setItem(FX_CACHE_KEY, projectionBlob(0));
    const fetch = vi.fn(async () => json({ date: "2026-11-26", base: "USD", quote: "EUR", rate: 0.9 }));
    const fx = storeWith(fetch, () => t);
    render(<Harness fx={fx} pairs={[PROVISIONAL]} />);
    expect(fetch).not.toHaveBeenCalled();

    t = 31 * MIN;
    await act(async () => {
      vi.advanceTimersByTime(30 * MIN);
    });
    expect(fetch).toHaveBeenCalledTimes(1);

    t = 61 * MIN;
    await act(async () => {
      vi.advanceTimersByTime(30 * MIN);
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("m-B final: a pair that becomes final stops the timer", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const baseline = vi.getTimerCount();
    let t = 0;
    localStorage.setItem(FX_CACHE_KEY, projectionBlob(0));
    const fetch = vi.fn(async () => json({ date: TODAY, base: "USD", quote: "EUR", rate: 0.95 }));
    const fx = storeWith(fetch, () => t);
    render(<Harness fx={fx} pairs={[PROVISIONAL]} />);
    expect(vi.getTimerCount()).toBe(baseline + 1);

    t = 31 * MIN;
    await act(async () => {
      vi.advanceTimersByTime(30 * MIN);
      await Promise.resolve();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fx.getSnapshot().provisional).toEqual([]);
    expect(vi.getTimerCount()).toBe(baseline);
  });

  it("D2: a deferred resolution notifies the subscribed component, which re-renders once with the resolved state", async () => {
    let release: (r: Response) => void = () => undefined;
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    const fx = storeWith(fetch);
    const onRender = vi.fn();
    render(<Harness fx={fx} pairs={[PAIR]} onRender={onRender} />);
    expect(screen.getByTestId("state").textContent).toBe("pending");
    const before = onRender.mock.calls.length;
    await act(async () => {
      release(json({ date: "2026-11-20", base: "USD", quote: "EUR", rate: 0.91266 }));
    });
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("resolved"));
    expect(onRender.mock.calls.length - before).toBe(1);
  });
});
