import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";

describe("App", () => {
  it.each(["Diagnostic", "Runway", "Comparateur", "Scénarios"])(
    "renders the permanent non-advice disclaimer on the %s tab",
    (tab) => {
      render(<App />);
      fireEvent.click(screen.getByRole("button", { name: tab }));
      expect(screen.getByRole("note")).toHaveTextContent(/ne constitue ni un conseil en investissement/i);
    },
  );

  it("shows the placeholder section by default", () => {
    render(<App />);
    expect(screen.getByText("Simulation à venir (Phases 2–3)")).toBeInTheDocument();
  });

  it("switches the placeholder content when another tab is clicked", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Runway" }));
    expect(screen.getByText("Module Runway — Phase suivante")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Runway" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("note")).toBeInTheDocument();
  });
});
