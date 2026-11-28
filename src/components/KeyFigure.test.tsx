import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import KeyFigure from "./KeyFigure";

describe("KeyFigure", () => {
  it("renders label, value, unit and caption", () => {
    render(<KeyFigure label="Concentration" value="68" unit="%" caption="Base de calcul" />);
    expect(screen.getByText("Concentration")).toBeInTheDocument();
    expect(screen.getByText("68")).toBeInTheDocument();
    expect(screen.getByText("%")).toBeInTheDocument();
    expect(screen.getByText("Base de calcul")).toBeInTheDocument();
  });
});
