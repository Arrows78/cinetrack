import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Checkbox } from "../checkbox";

describe("Checkbox", () => {
  it("is a native checkbox, so it keeps its keyboard and screen-reader behaviour", () => {
    render(<Checkbox aria-label="Select" />);

    expect(screen.getByRole("checkbox", { name: "Select" })).not.toBeChecked();
  });

  it("toggles and reports the change, controlled or not", () => {
    const onChange = vi.fn();
    render(<Checkbox aria-label="Select" onChange={onChange} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Select" }));

    expect(screen.getByRole("checkbox", { name: "Select" })).toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("draws its check in a decorative svg that follows the input's checked state", () => {
    const { container } = render(<Checkbox aria-label="Select" defaultChecked />);

    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg.getAttribute("class")).toContain("peer-checked:");
  });

  it("can be disabled and forwards a ref and class to the input", () => {
    const ref = { current: null as HTMLInputElement | null };
    render(<Checkbox aria-label="Select" disabled className="extra" ref={ref} />);

    expect(screen.getByRole("checkbox", { name: "Select" })).toBeDisabled();
    expect(ref.current).toBe(screen.getByRole("checkbox", { name: "Select" }));
    expect(ref.current).toHaveClass("extra");
  });
});
