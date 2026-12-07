import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { PRIVACY_NOTICE } from "./io/importInput";
import { formatAmount } from "./util/format";

describe("App", () => {
  it.each(["Import", "Diagnostic", "Runway", "Optimisation", "Comparateur", "Scénarios"])(
    "renders the permanent non-advice disclaimer and selects the %s tab on click",
    (tab) => {
      render(<App />);
      fireEvent.click(screen.getByRole("button", { name: tab }));
      expect(screen.getByRole("button", { name: tab })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("note")).toHaveTextContent(/ne constitue ni un conseil en investissement/i);
    },
  );

  it("lists the modules in the order Import, Diagnostic, Runway, Optimisation, Comparateur, Scénarios", () => {
    render(<App />);
    const nav = screen.getByRole("navigation", { name: "Modules" });
    const labels = within(nav)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(labels).toEqual(["Import", "Diagnostic", "Runway", "Optimisation", "Comparateur", "Scénarios"]);
  });

  it("mounts the import view by default, since Import is the first tab", () => {
    render(<App />);
    expect(screen.getByText(PRIVACY_NOTICE)).toBeInTheDocument();
  });

  it("shows the empty dossier with the demo action on the Diagnostic tab", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    expect(screen.getByText(/Aucun lot saisi/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Charger le cas type" })).toBeInTheDocument();
  });

  it("switches the placeholder content when a module still to come is clicked", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Comparateur" }));
    expect(screen.getByText("Module Comparateur — Phase suivante")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Comparateur" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("note")).toBeInTheDocument();
  });

  it("mounts the Runway module on its tab, with the empty-dossier state", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    expect(screen.getByText("Calendrier de cession")).toBeInTheDocument();
    expect(screen.getByText(/Aucun lot/)).toBeInTheDocument();
    expect(screen.queryByText("Module Runway — Phase suivante")).not.toBeInTheDocument();
  });

  it("marks only the active tab with the underline that is drawn (after:right-0)", () => {
    render(<App />);
    const active = screen.getByRole("button", { name: "Import" });
    const inactive = screen.getByRole("button", { name: "Diagnostic" });
    expect(active).toHaveClass("after:right-0");
    expect(active).not.toHaveClass("after:right-full");
    expect(inactive).toHaveClass("after:right-full");
    expect(inactive).not.toHaveClass("after:right-0");
  });

  it("keeps an edited Runway input and the selected strategy across a tab switch (design-runway §7.1)", () => {
    // The demo dossier has USD lots: the FX fetch stays pending so the test does not depend on the network.
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    fireEvent.click(screen.getByRole("button", { name: "Charger le cas type" }));
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    const target = screen.getByLabelText(/Cible annuelle/);
    fireEvent.change(target, { target: { value: "250000" } });
    fireEvent.blur(target);
    fireEvent.click(screen.getByRole("radio", { name: /B2/ }));
    fireEvent.click(screen.getByRole("button", { name: "Diagnostic" }));
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    expect(screen.getByLabelText(/Cible annuelle/)).toHaveValue(formatAmount(250000));
    expect(screen.getByRole("radio", { name: /B2/ })).toBeChecked();
    vi.unstubAllGlobals();
  });
});
