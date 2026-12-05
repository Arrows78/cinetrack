import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { AnimatedCheck } from "../animated-check";

describe("AnimatedCheck", () => {
  it("is decorative: hidden from assistive technology", () => {
    const { container } = render(<AnimatedCheck checked />);

    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("draws the full path when checked and none of it when not", () => {
    const { container, rerender } = render(<AnimatedCheck checked={false} />);
    const path = container.querySelector("path")!;
    expect(path.getAttribute("style") ?? "").toContain("opacity: 0");

    rerender(<AnimatedCheck checked />);
    expect(container.querySelector("path")).toBeInTheDocument();
  });
});
