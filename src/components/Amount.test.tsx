import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Amount from "./Amount";

describe("Amount", () => {
  it("renders a tabular number with a narrow no-break space before the unit", () => {
    const { container } = render(<Amount value={255500} unit="€" />);
    const span = container.firstElementChild as HTMLElement;
    expect(span).toHaveClass("tabular");
    expect(span.textContent).toBe("255\u202F500\u202F€");
  });

  it("scales a percentage passed as displayed value with one decimal", () => {
    const { container } = render(<Amount value={22.1} unit="%" fractionDigits={1} />);
    expect(container.textContent).toBe("22,1\u202F%");
  });

  it("renders a date as dd/mm/yyyy in tabular figures", () => {
    const { container } = render(<Amount iso="2027-09-01" />);
    expect(container.firstElementChild).toHaveClass("tabular");
    expect(container.textContent).toBe("01/09/2027");
  });
});
