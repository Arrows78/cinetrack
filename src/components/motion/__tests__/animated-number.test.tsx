import { afterEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AnimatedNumber } from "../animated-number";

afterEach(() => document.documentElement.classList.remove("reduce-motion"));

describe("AnimatedNumber", () => {
  it("shows the real value at once on first render", () => {
    render(<AnimatedNumber value={42} />);

    expect(screen.getByText("42")).toBeInTheDocument();
  });

  it("formats the value it shows", () => {
    render(<AnimatedNumber value={7} format={(n) => `${n}%`} />);

    expect(screen.getByText("7%")).toBeInTheDocument();
  });

  it("rolls to a new value and lands on it exactly", async () => {
    const { rerender } = render(<AnimatedNumber value={10} />);

    rerender(<AnimatedNumber value={250} />);

    await waitFor(() => expect(screen.getByText("250")).toBeInTheDocument(), { timeout: 3000 });
  });

  it("can roll up from zero when first shown, ending on the value", async () => {
    render(<AnimatedNumber value={80} countUpOnMount />);

    await waitFor(() => expect(screen.getByText("80")).toBeInTheDocument(), { timeout: 3000 });
  });

  it("jumps straight to the value when motion is off", () => {
    document.documentElement.classList.add("reduce-motion");
    const { rerender } = render(<AnimatedNumber value={10} countUpOnMount />);
    expect(screen.getByText("10")).toBeInTheDocument();

    rerender(<AnimatedNumber value={99} countUpOnMount />);

    expect(screen.getByText("99")).toBeInTheDocument();
  });
});
