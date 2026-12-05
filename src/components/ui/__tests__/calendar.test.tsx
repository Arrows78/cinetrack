import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import i18n from "@/i18n";
import { Calendar } from "../calendar";

const day = (name: RegExp) => screen.getByRole("button", { name });

describe("Calendar", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("opens on the month of the selected day and marks it selected", () => {
    render(<Calendar value="2026-03-12" onSelect={vi.fn()} />);

    expect(screen.getByText("March 2026")).toBeInTheDocument();
    expect(day(/March 12th, 2026/).closest("[role=gridcell]")).toHaveAttribute("aria-selected", "true");
    expect(day(/March 13th, 2026/).closest("[role=gridcell]")).toHaveAttribute("aria-selected", "false");
  });

  it("shows whole weeks, starting on the interface language's first weekday", async () => {
    const { unmount } = render(<Calendar value="2026-03-12" onSelect={vi.fn()} />);
    expect(screen.getAllByRole("columnheader")[0]).toHaveAccessibleName("Sunday");
    // 1 March 2026 is a Sunday: the grid starts on it, no leading days.
    expect(screen.getAllByRole("button", { name: /\d{4}$/ })[0]).toHaveAccessibleName(/March 1st, 2026/);
    unmount();

    await i18n.changeLanguage("fr");
    render(<Calendar value="2026-03-12" onSelect={vi.fn()} />);
    expect(screen.getAllByRole("columnheader")[0]).toHaveAccessibleName("lundi");
    expect(screen.getByText("mars 2026")).toBeInTheDocument();
    await i18n.changeLanguage("en");
  });

  it("picks a day on click, as a YYYY-MM-DD string", () => {
    const onSelect = vi.fn();
    render(<Calendar value="2026-03-12" onSelect={onSelect} />);

    fireEvent.click(day(/March 20th, 2026/));

    expect(onSelect).toHaveBeenCalledWith("2026-03-20");
  });

  it("goes to the previous and next month", () => {
    render(<Calendar value="2026-03-12" onSelect={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("April 2026")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByText("February 2026")).toBeInTheDocument();
  });

  it("disables days outside min and max, and the month buttons that would leave the range", () => {
    render(<Calendar value="2026-03-12" min="2026-03-10" max="2026-03-20" onSelect={vi.fn()} />);

    expect(day(/March 9th, 2026/)).toBeDisabled();
    expect(day(/March 10th, 2026/)).toBeEnabled();
    expect(day(/March 20th, 2026/)).toBeEnabled();
    expect(day(/March 21st, 2026/)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
  });

  it("opens on the nearest allowed day when the value is outside the range", () => {
    render(<Calendar value="2030-01-01" max="2026-03-20" onSelect={vi.fn()} />);

    expect(screen.getByText("March 2026")).toBeInTheDocument();
  });

  it("has a single tab stop, on the focused day", () => {
    render(<Calendar value="2026-03-12" onSelect={vi.fn()} />);

    const stops = screen.getAllByRole("button").filter((button) => button.tabIndex === 0);
    const dayStops = stops.filter((button) => /2026$/.test(button.getAttribute("aria-label") ?? ""));
    expect(dayStops).toHaveLength(1);
    expect(dayStops[0]).toHaveAccessibleName(/March 12th, 2026/);
  });

  it.each([
    ["ArrowRight", /March 13th, 2026/],
    ["ArrowLeft", /March 11th, 2026/],
    ["ArrowDown", /March 19th, 2026/],
    ["ArrowUp", /March 5th, 2026/],
    ["Home", /March 8th, 2026/],
    ["End", /March 14th, 2026/],
    ["PageDown", /April 12th, 2026/],
    ["PageUp", /February 12th, 2026/],
  ])("moves focus with %s", (key, expected) => {
    render(<Calendar value="2026-03-12" onSelect={vi.fn()} />);

    fireEvent.keyDown(day(/March 12th, 2026/), { key });

    expect(day(expected)).toHaveFocus();
  });

  it("ignores other keys, and never moves focus outside the allowed range", () => {
    render(<Calendar value="2026-03-12" min="2026-03-12" onSelect={vi.fn()} />);

    fireEvent.keyDown(day(/March 12th, 2026/), { key: "x" });
    expect(day(/March 12th, 2026/)).not.toHaveFocus();

    fireEvent.keyDown(day(/March 12th, 2026/), { key: "ArrowLeft" });
    expect(day(/March 12th, 2026/)).toHaveFocus();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<Calendar value="2026-03-12" onSelect={vi.fn()} />);

    expect(await axe(container)).toHaveNoViolations();
  });
});
