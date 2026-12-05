import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { FilterBar } from "../filter-bar";

const options = [
  { value: "all", label: "All" },
  { value: "movies", label: "Movies" },
  { value: "series", label: "Series" },
] as const;

describe("FilterBar", () => {
  it("marks the current value and emits a selected option", () => {
    const onChange = vi.fn();
    render(<FilterBar value="all" options={[...options]} onChange={onChange} groupLabel="Filter by type" />);

    expect(screen.getByRole("button", { name: "All" })).toHaveClass("text-foreground");
    expect(screen.getByRole("button", { name: "Movies" })).toHaveClass("text-muted-foreground");

    fireEvent.click(screen.getByRole("button", { name: "Series" }));
    expect(onChange).toHaveBeenCalledWith("series");
  });

  it("draws one selection frame, inside the selected option, and moves it with the choice", () => {
    const options = [
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta" },
    ];
    const { rerender } = render(
      <FilterBar value="a" options={options} onChange={() => undefined} groupLabel="Letters" />
    );
    const frames = () => document.querySelectorAll('button > span[aria-hidden="true"]');
    expect(frames()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Alpha" }).contains(frames()[0] ?? null)).toBe(true);

    rerender(<FilterBar value="b" options={options} onChange={() => undefined} groupLabel="Letters" />);

    expect(frames()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Beta" }).contains(frames()[0] ?? null)).toBe(true);
  });
});
