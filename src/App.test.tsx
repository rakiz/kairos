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

  it("mounts the import view on the Import tab", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByText("Les fichiers restent dans votre navigateur. La conversion FX des prix affichés envoie seulement la paire de devises et les dates (ni montant ni identité) à frankfurter.dev.")).toBeInTheDocument();
  });

  it("shows the empty dossier with the demo action by default", () => {
    render(<App />);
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
    const active = screen.getByRole("button", { name: "Diagnostic" });
    const inactive = screen.getByRole("button", { name: "Runway" });
    expect(active).toHaveClass("after:right-0");
    expect(active).not.toHaveClass("after:right-full");
    expect(inactive).toHaveClass("after:right-full");
    expect(inactive).not.toHaveClass("after:right-0");
  });
});
