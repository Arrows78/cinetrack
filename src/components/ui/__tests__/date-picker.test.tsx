import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "@/i18n";
import { toDateInputValue } from "@/shared/utils/watch-date";
import { DatePicker } from "../date-picker";

function Harness({
  initial = "",
  clearable = false,
  min,
  max,
  onChange,
}: {
  initial?: string;
  clearable?: boolean;
  min?: string;
  max?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <DatePicker
      value={value}
      label="Start"
      clearable={clearable}
      min={min}
      max={max}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe("DatePicker", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("shows a placeholder, named by its label, while no date is set", () => {
    render(<Harness />);

    expect(screen.getByRole("button", { name: "Start" })).toHaveTextContent("Pick a date");
  });

  it("shows the date formatted like the rest of the app, and names it for assistive technology", () => {
    render(<Harness initial="2026-03-12" />);

    const trigger = screen.getByRole("button", { name: "Start: 12 Mar 2026" });
    expect(trigger).toHaveTextContent("12 Mar 2026");
  });

  it("opens a calendar on the chosen month, and picking a day sets it and closes the calendar", async () => {
    const onChange = vi.fn();
    render(<Harness initial="2026-03-12" onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /^Start/ }));
    expect(await screen.findByText("March 2026")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /March 20th, 2026/ }));

    expect(onChange).toHaveBeenCalledWith("2026-03-20");
    await waitFor(() => expect(screen.queryByRole("grid")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Start: 20 Mar 2026" })).toBeInTheDocument();
  });

  it("closes on Escape without changing the value", async () => {
    const onChange = vi.fn();
    render(<Harness initial="2026-03-12" onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /^Start/ }));
    await screen.findByRole("grid");
    fireEvent.keyDown(screen.getByRole("grid"), { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("grid")).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("picks today from the Today shortcut", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(await screen.findByRole("button", { name: "Today" }));

    expect(onChange).toHaveBeenCalledWith(toDateInputValue(new Date()));
  });

  it("disables Today when today is outside the allowed range", async () => {
    render(<Harness min="2000-01-01" max="2000-01-31" />);

    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    expect(await screen.findByRole("button", { name: "Today" })).toBeDisabled();
  });

  it("offers Clear only for a clearable picker with a value, and clears it", async () => {
    const onChange = vi.fn();
    const { unmount } = render(<Harness initial="2026-03-12" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /^Start/ }));
    await screen.findByRole("grid");
    expect(screen.queryByRole("button", { name: "Clear" })).not.toBeInTheDocument();
    unmount();

    const cleared = vi.fn();
    render(<Harness initial="2026-03-12" clearable onChange={cleared} />);
    fireEvent.click(screen.getByRole("button", { name: /^Start/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Clear" }));

    expect(cleared).toHaveBeenCalledWith("");
    expect(screen.getByRole("button", { name: "Start" })).toHaveTextContent("Pick a date");
  });

  it("does not offer Clear when there is nothing to clear", async () => {
    render(<Harness clearable />);

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByRole("grid");

    expect(screen.queryByRole("button", { name: "Clear" })).not.toBeInTheDocument();
  });

  it("opens with the keyboard on the selected day, not on the previous-month arrow (whose tooltip would pop open)", async () => {
    render(<Harness initial="2026-03-12" />);

    fireEvent.click(screen.getByRole("button", { name: /^Start/ }));

    const day = await screen.findByRole("button", { name: /March 12th, 2026/ });
    await waitFor(() => expect(day).toHaveFocus());
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
