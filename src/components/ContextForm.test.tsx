import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { defaultClientContext } from "../data/defaults";
import ContextForm from "./ContextForm";

// Every value below is fabricated. Lots are empty: the form validates the context alone here.
describe("ContextForm (Diagnostic path, no import props)", () => {
  it("renders no regime field and keeps the ESPP flag as a control", () => {
    render(<ContextForm lots={[]} context={defaultClientContext()} onSave={vi.fn()} />);
    expect(screen.queryByRole("combobox", { name: /Régime des plus-values/ })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Revenu brut hors rabais ESPP" })).toBeInTheDocument();
  });
});

describe("ContextForm (import path: regimeYears)", () => {
  it("renders one regime field per year and saves the regime map, PFU by default", () => {
    const onSave = vi.fn();
    render(<ContextForm lots={[]} context={defaultClientContext()} onSave={onSave} regimeYears={[2023]} hideEsppFlag />);
    const regimes = screen.getAllByRole("combobox", { name: /Régime des plus-values/ });
    expect(regimes).toHaveLength(1);
    expect(regimes[0]).toHaveValue("PFU");
    expect(screen.queryByRole("checkbox", { name: "Revenu brut hors rabais ESPP" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].capitalGainsOptionByYear).toEqual({ 2023: "PFU" });
  });

  it("saves the chosen regime and the overriding ESPP flag", () => {
    const onSave = vi.fn();
    render(<ContextForm lots={[]} context={defaultClientContext()} onSave={onSave} regimeYears={[2023]} hideEsppFlag esppExcludedFromGrossIncome />);
    fireEvent.change(screen.getByRole("combobox", { name: /Régime des plus-values 2023/ }), { target: { value: "BAREME" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer le contexte" }));
    expect(onSave.mock.calls[0][0]).toMatchObject({ capitalGainsOptionByYear: { 2023: "BAREME" }, esppExcludedFromGrossIncome: true });
  });
});
