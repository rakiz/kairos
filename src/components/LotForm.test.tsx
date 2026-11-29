import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_CONTEXT } from "../data/demo";
import { validationError } from "../engine/portfolio";
import { type FxStore, createFxStore } from "../fx/store";
import type { Lot } from "../types/domain";
import LotForm from "./LotForm";

// The engine's validation is observed, not replaced: the spy proves which lots reach it (§4.5, mitigation R1).
vi.mock("../engine/portfolio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../engine/portfolio")>();
  return { ...actual, validationError: vi.fn(actual.validationError) };
});

const TODAY = "2026-11-29";

// Frankfurter bodies: the vest day and today both have a rate (0,96219 and 0,91266).
function ratesFetch() {
  return vi.fn(async (input: string | URL) => {
    const date = new URL(String(input)).searchParams.get("date");
    const body = date === "2025-02-01"
      ? { date: "2025-02-01", base: "USD", quote: "EUR", rate: 0.96219 }
      : { date: TODAY, base: "USD", quote: "EUR", rate: 0.91266 };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
}

function renderForm(fetchImpl: typeof fetch) {
  const fx: FxStore = createFxStore({ todayIso: TODAY, fetch: fetchImpl });
  const onSave = vi.fn<(lot: Lot) => void>();
  render(<LotForm otherLots={[]} context={DEMO_CONTEXT} fx={fx} onSave={onSave} onCancel={vi.fn()} />);
  return onSave;
}

// A USD RSU lot as the user types it: 300 shares, vested 2025-02-01 at 70 USD, 95 USD today.
function fillUsdRsu() {
  const values: Record<string, string> = {
    Libellé: "RSU US test", "Devise (ISO)": "USD", Parts: "300", "Cours de référence (par action)": "95",
    "Date d’attribution": "2024-02-01", "Date d’acquisition": "2025-02-01", "Cours à l’acquisition (par action)": "70",
  };
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}

describe("LotForm saves a non-EUR candidate through the converted view (§4.5)", () => {
  beforeEach(() => {
    vi.mocked(validationError).mockClear();
  });

  it("validates only EUR lots and saves the raw candidate once its rates resolve", async () => {
    const onSave = renderForm(ratesFetch() as unknown as typeof fetch);
    fillUsdRsu();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].currency).toBe("USD");
    const calls = vi.mocked(validationError).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    for (const [lots] of calls) {
      for (const lot of lots) expect(lot.currency).toBe("EUR");
    }
  });

  it("disables the save button while the candidate's rate is pending, and saves nothing", () => {
    const onSave = renderForm(vi.fn(() => new Promise<Response>(() => undefined)) as unknown as typeof fetch);
    fillUsdRsu();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    const pending = screen.getByRole("button", { name: "Conversion en attente du taux BCE…" });
    expect(pending).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
    expect(validationError).not.toHaveBeenCalled();
  });

  it("refuses the save with the reason when the candidate's rate is excluded, and never reaches the engine", async () => {
    const onSave = renderForm(vi.fn(async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch);
    fillUsdRsu();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le lot" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("taux indisponible"));
    expect(onSave).not.toHaveBeenCalled();
    expect(validationError).not.toHaveBeenCalled();
  });
});
