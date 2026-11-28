import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Callout from "./Callout";

describe("Callout", () => {
  it("renders the label and the level 1 content, with the detail collapsed", () => {
    render(
      <Callout label="Repère" detail={<p>Détail technique</p>}>
        <p>Question de niveau 1</p>
      </Callout>,
    );
    expect(screen.getByText("Repère")).toBeInTheDocument();
    expect(screen.getByText("Question de niveau 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Détail" })).toHaveAttribute("aria-expanded", "false");
  });

  it("toggles the detail when the « Détail » button is clicked", () => {
    render(
      <Callout label="Repère" detail={<p>Détail technique</p>}>
        <p>Question</p>
      </Callout>,
    );
    const toggle = screen.getByRole("button", { name: "Détail" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Détail technique").closest("[inert]")).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Détail technique").closest("[inert]")).not.toBeNull();
  });
});
