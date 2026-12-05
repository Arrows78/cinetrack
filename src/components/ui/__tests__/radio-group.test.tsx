import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { RadioGroup } from "../radio-group";

const OPTIONS = [
  { value: "a", label: "Alpha", description: "First" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
] as const;

function Harness({ initial = "a", disabled = false }: { initial?: "a" | "b" | "c"; disabled?: boolean }) {
  const [value, setValue] = useState<"a" | "b" | "c">(initial);
  return <RadioGroup label="Letters" value={value} onValueChange={setValue} options={OPTIONS} disabled={disabled} />;
}

describe("RadioGroup", () => {
  it("is a named radio group with one checked radio, and shows each option's description", () => {
    render(<Harness initial="b" />);

    expect(screen.getByRole("radiogroup", { name: "Letters" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Beta/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: /Alpha/ })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("First")).toBeInTheDocument();
  });

  it("selects an option on click", () => {
    const onValueChange = vi.fn();
    render(<RadioGroup label="Letters" value="a" onValueChange={onValueChange} options={OPTIONS} />);

    fireEvent.click(screen.getByRole("radio", { name: /Gamma/ }));

    expect(onValueChange).toHaveBeenCalledWith("c");
  });

  it("keeps a single tab stop: the checked option, or the first when none matches", () => {
    const { unmount } = render(<Harness initial="b" />);
    expect(screen.getAllByRole("radio").map((radio) => radio.tabIndex)).toEqual([-1, 0, -1]);
    unmount();

    render(<RadioGroup label="Letters" value={"" as "a"} onValueChange={() => undefined} options={OPTIONS} />);
    expect(screen.getAllByRole("radio").map((radio) => radio.tabIndex)).toEqual([0, -1, -1]);
  });

  it("moves the choice and focus with the arrow keys, wrapping at both ends", () => {
    render(<Harness initial="a" />);
    const radio = (name: RegExp) => screen.getByRole("radio", { name });

    fireEvent.keyDown(radio(/Alpha/), { key: "ArrowDown" });
    expect(radio(/Beta/)).toHaveAttribute("aria-checked", "true");
    expect(radio(/Beta/)).toHaveFocus();

    fireEvent.keyDown(radio(/Beta/), { key: "ArrowRight" });
    expect(radio(/Gamma/)).toHaveAttribute("aria-checked", "true");

    fireEvent.keyDown(radio(/Gamma/), { key: "ArrowDown" });
    expect(radio(/Alpha/)).toHaveAttribute("aria-checked", "true");

    fireEvent.keyDown(radio(/Alpha/), { key: "ArrowUp" });
    expect(radio(/Gamma/)).toHaveAttribute("aria-checked", "true");

    fireEvent.keyDown(radio(/Gamma/), { key: "ArrowLeft" });
    expect(radio(/Beta/)).toHaveAttribute("aria-checked", "true");
  });

  it("jumps to the first and last option with Home and End, and ignores other keys", () => {
    render(<Harness initial="b" />);

    fireEvent.keyDown(screen.getByRole("radio", { name: /Beta/ }), { key: "End" });
    expect(screen.getByRole("radio", { name: /Gamma/ })).toHaveAttribute("aria-checked", "true");

    fireEvent.keyDown(screen.getByRole("radio", { name: /Gamma/ }), { key: "Home" });
    expect(screen.getByRole("radio", { name: /Alpha/ })).toHaveAttribute("aria-checked", "true");

    fireEvent.keyDown(screen.getByRole("radio", { name: /Alpha/ }), { key: "x" });
    expect(screen.getByRole("radio", { name: /Alpha/ })).toHaveAttribute("aria-checked", "true");
  });

  it("disables every option", () => {
    render(<Harness disabled />);

    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
  });

  it("draws one selection frame, inside the checked option, and moves it with the choice", () => {
    render(<Harness initial="a" />);
    const frames = () => document.querySelectorAll('[aria-hidden="true"].border-primary');
    expect(frames()).toHaveLength(1);
    expect(screen.getByRole("radio", { name: /Alpha/ }).contains(frames()[0] ?? null)).toBe(true);

    fireEvent.click(screen.getByRole("radio", { name: /Beta/ }));

    expect(frames()).toHaveLength(1);
    expect(screen.getByRole("radio", { name: /Beta/ }).contains(frames()[0] ?? null)).toBe(true);
  });
});
