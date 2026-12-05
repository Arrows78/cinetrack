import { beforeAll, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import i18n from "@/i18n";
import { ProgressBar } from "../progress-bar";

const HALO = "[animation:progress-complete_var(--duration-slow)_ease-out_both]";

describe("ProgressBar", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("exposes its value as a progressbar and clamps it", () => {
    const { rerender } = render(<ProgressBar value={42} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "42");

    rerender(<ProgressBar value={250} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });

  it("shows the percentage, rolling to a new value and landing on it", async () => {
    const { rerender } = render(<ProgressBar value={20} showPercent />);
    expect(screen.getByText("20%")).toBeInTheDocument();

    rerender(<ProgressBar value={60} showPercent />);

    await waitFor(() => expect(screen.getByText("60%")).toBeInTheDocument(), { timeout: 3000 });
  });

  it("plays a halo once when the bar becomes full", () => {
    const { rerender } = render(<ProgressBar value={80} />);
    expect(screen.getByRole("progressbar")).not.toHaveClass(HALO);

    rerender(<ProgressBar value={100} />);

    expect(screen.getByRole("progressbar")).toHaveClass(HALO);
  });

  it("stays quiet for a bar that is already full when it appears", () => {
    render(<ProgressBar value={100} />);

    expect(screen.getByRole("progressbar")).not.toHaveClass(HALO);
  });

  it("drops the halo when the bar empties again, so the next completion plays it anew", () => {
    const { rerender } = render(<ProgressBar value={90} />);
    rerender(<ProgressBar value={100} />);
    rerender(<ProgressBar value={90} />);

    expect(screen.getByRole("progressbar")).not.toHaveClass(HALO);
  });
});
