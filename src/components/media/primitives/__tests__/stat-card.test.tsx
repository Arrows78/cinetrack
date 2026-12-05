import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { StatCard } from "../stat-card";

describe("StatCard", () => {
  it("renders the label and value", () => {
    render(<StatCard label="Watchlist" value="12" />);

    expect(screen.getByText("Watchlist")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("renders the helper text when provided", () => {
    render(<StatCard label="Watchlist" value="12" helper="titles saved" />);
    expect(screen.getByText("titles saved")).toBeInTheDocument();
  });

  it("omits the helper text when not provided", () => {
    render(<StatCard label="Watchlist" value="12" />);
    expect(screen.queryByText("titles saved")).not.toBeInTheDocument();
  });

  it("shows a rolling figure, formatted, in both layouts", async () => {
    const { rerender } = render(
      <StatCard label="Time" value="2h" rolling={{ value: 120, format: (n) => `${n} min` }} />
    );
    expect(screen.getByText("120 min")).toBeInTheDocument();

    rerender(<StatCard boxed label="Time" value="2h" rolling={{ value: 120, format: (n) => `${n} min` }} />);
    expect(screen.getByText("120 min")).toBeInTheDocument();
  });

  it("rolls to a changed value and lands on it", async () => {
    const { rerender } = render(<StatCard label="Planned" value="3" rolling={{ value: 3 }} />);

    rerender(<StatCard label="Planned" value="9" rolling={{ value: 9 }} />);

    await waitFor(() => expect(screen.getByText("9")).toBeInTheDocument(), { timeout: 3000 });
  });
});
