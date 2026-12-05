import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PopSwap } from "../pop-swap";

describe("PopSwap", () => {
  it("renders its glyph, and swaps to the new one when the state changes", () => {
    const { rerender } = render(
      <PopSwap stateKey={false}>
        <span data-testid="glyph">off</span>
      </PopSwap>
    );
    expect(screen.getByTestId("glyph")).toHaveTextContent("off");

    rerender(
      <PopSwap stateKey>
        <span data-testid="glyph">on</span>
      </PopSwap>
    );

    expect(screen.getByTestId("glyph")).toHaveTextContent("on");
  });
});
