import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";
import { PRIVACY_NOTICE } from "./io/importInput";

describe("App", () => {
  it.each(["Import", "Diagnostic", "Runway", "Comparateur", "Scénarios"])(
    "renders the permanent non-advice disclaimer and selects the %s tab on click",
    (tab) => {
      render(<App />);
      fireEvent.click(screen.getByRole("button", { name: tab }));
      expect(screen.getByRole("button", { name: tab })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("note")).toHaveTextContent(/ne constitue ni un conseil en investissement/i);
    },
  );

  it("lists the modules in the order Import, Diagnostic, Runway, Comparateur, Scénarios", () => {
    render(<App />);
    const nav = screen.getByRole("navigation", { name: "Modules" });
    const labels = within(nav)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(labels).toEqual(["Import", "Diagnostic", "Runway", "Comparateur", "Scénarios"]);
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

  it("switches the placeholder content when another tab is clicked", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    expect(screen.getByText("Module Runway — Phase suivante")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Runway" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("note")).toBeInTheDocument();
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
});
