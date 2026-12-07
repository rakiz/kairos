import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NumberEntry } from "./CompletionFields";

const ERROR = "Erreur : valeur attendue en nombre.";

// Every value below is fabricated.
describe("NumberEntry: validation on blur (UX_PRINCIPLES.md:60)", () => {
  it("shows no error while typing an invalid value, then shows it on blur", () => {
    render(<NumberEntry label="Montant" value={undefined} onChange={vi.fn()} />);
    const input = screen.getByLabelText("Montant");
    fireEvent.change(input, { target: { value: "abc" } });
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument();
    fireEvent.blur(input);
    expect(screen.getByText(ERROR)).toBeInTheDocument();
  });

  it("clears the error when the value is corrected and the field blurs again", () => {
    render(<NumberEntry label="Montant" value={undefined} onChange={vi.fn()} />);
    const input = screen.getByLabelText("Montant");
    fireEvent.change(input, { target: { value: "abc" } });
    fireEvent.blur(input);
    expect(screen.getByText(ERROR)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "12,5" } });
    fireEvent.blur(input);
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument();
  });

  it("hides the error while retyping after a blurred error, before the next blur", () => {
    render(<NumberEntry label="Montant" value={undefined} onChange={vi.fn()} />);
    const input = screen.getByLabelText("Montant");
    fireEvent.change(input, { target: { value: "abc" } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: "ab" } });
    expect(screen.queryByText(ERROR)).not.toBeInTheDocument();
  });

  it("puts its optional id on the input so a zone link can target it", () => {
    render(<NumberEntry id="field-prix-L-1" label="Montant" value={1} onChange={vi.fn()} />);
    expect(screen.getByLabelText("Montant")).toHaveAttribute("id", "field-prix-L-1");
  });

  it("reports the parsed value on change and never coerces an invalid one", () => {
    const onChange = vi.fn();
    render(<NumberEntry label="Montant" value={undefined} onChange={onChange} />);
    const input = screen.getByLabelText("Montant");
    fireEvent.change(input, { target: { value: "12,5" } });
    expect(onChange).toHaveBeenLastCalledWith(12.5);
    fireEvent.change(input, { target: { value: "abc" } });
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});
