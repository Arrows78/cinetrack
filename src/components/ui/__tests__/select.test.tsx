import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { Select } from "../select";

function Genres({ onChange, initial = "" }: { onChange?: (value: string) => void; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <Select
      aria-label="Genre"
      value={value}
      onChange={(event) => {
        setValue(event.target.value);
        onChange?.(event.target.value);
      }}
    >
      <option value="">All genres</option>
      <option value="drama">Drama</option>
      <option value="horror" disabled>
        Horror
      </option>
      <option value="comedy">Comedy</option>
    </Select>
  );
}

const trigger = () => screen.getByRole("combobox", { name: "Genre" });

describe("Select", () => {
  it("shows the chosen option's label, and is a named combobox that is closed at first", () => {
    render(<Genres initial="drama" />);

    expect(trigger()).toHaveTextContent("Drama");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveAttribute("aria-haspopup", "listbox");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("opens a listbox of its options, marking the chosen one", async () => {
    render(<Genres initial="drama" />);

    fireEvent.click(trigger());

    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("option")).toHaveLength(4);
    expect(screen.getByRole("option", { name: "Drama" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: "Comedy" })).toHaveAttribute("aria-selected", "false");
  });

  it("picks an option on click: reports event.target.value, closes, and shows the new label", async () => {
    const onChange = vi.fn();
    render(<Genres onChange={onChange} />);

    fireEvent.click(trigger());
    fireEvent.click(await screen.findByRole("option", { name: "Comedy" }));

    expect(onChange).toHaveBeenCalledWith("comedy");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(trigger()).toHaveTextContent("Comedy");
  });

  it("does not pick a disabled option", async () => {
    const onChange = vi.fn();
    render(<Genres onChange={onChange} />);

    fireEvent.click(trigger());
    fireEvent.click(await screen.findByRole("option", { name: "Horror" }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("option", { name: "Horror" })).toHaveAttribute("aria-disabled", "true");
  });

  it("opens with the arrow keys, moves over enabled options only, and picks with Enter", async () => {
    const onChange = vi.fn();
    render(<Genres onChange={onChange} />);

    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    const all = await screen.findByRole("option", { name: "All genres" });
    await waitFor(() => expect(all).toHaveFocus());

    fireEvent.keyDown(all, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: "Drama" })).toHaveFocus();
    // Horror is disabled: the arrow skips it.
    fireEvent.keyDown(screen.getByRole("option", { name: "Drama" }), { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: "Comedy" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("option", { name: "Comedy" }), { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith("comedy");
  });

  it("jumps with Home and End, and picks with Space", async () => {
    const onChange = vi.fn();
    render(<Genres onChange={onChange} initial="drama" />);

    fireEvent.click(trigger());
    const drama = await screen.findByRole("option", { name: "Drama" });
    await waitFor(() => expect(drama).toHaveFocus());

    fireEvent.keyDown(drama, { key: "End" });
    expect(screen.getByRole("option", { name: "Comedy" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("option", { name: "Comedy" }), { key: "Home" });
    expect(screen.getByRole("option", { name: "All genres" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("option", { name: "All genres" }), { key: " " });

    expect(onChange).toHaveBeenCalledWith("");
  });

  it("jumps to the option starting with what is typed", async () => {
    render(<Genres />);

    fireEvent.click(trigger());
    const first = await screen.findByRole("option", { name: "All genres" });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "c" });

    expect(screen.getByRole("option", { name: "Comedy" })).toHaveFocus();
  });

  it("closes on Escape and gives focus back to the trigger, without changing the value", async () => {
    const onChange = vi.fn();
    render(<Genres onChange={onChange} initial="drama" />);

    fireEvent.click(trigger());
    const listbox = await screen.findByRole("listbox");
    fireEvent.keyDown(listbox, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(trigger()).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("works uncontrolled from a defaultValue, and with numeric values compared as text", async () => {
    render(
      <Select aria-label="Hours" defaultValue={6}>
        <option value={1}>Every hour</option>
        <option value={6}>Every 6 hours</option>
      </Select>
    );
    expect(screen.getByRole("combobox", { name: "Hours" })).toHaveTextContent("Every 6 hours");

    fireEvent.click(screen.getByRole("combobox", { name: "Hours" }));
    fireEvent.click(await screen.findByRole("option", { name: "Every hour" }));

    expect(screen.getByRole("combobox", { name: "Hours" })).toHaveTextContent("Every hour");
  });

  it("cannot be opened while disabled", () => {
    render(
      <Select aria-label="Locked" disabled value="a">
        <option value="a">Alpha</option>
      </Select>
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Locked" }));

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("is named by a wrapping label, like a native select", () => {
    render(
      <label htmlFor="region-select">
        Region
        <Select id="region-select" value="fr">
          <option value="fr">France</option>
        </Select>
      </label>
    );

    expect(screen.getByLabelText("Region")).toHaveTextContent("France");
  });

  it("has no detectable accessibility violations, closed or open", async () => {
    const { container } = render(<Genres initial="drama" />);
    expect(await axe(container)).toHaveNoViolations();

    fireEvent.click(trigger());
    await screen.findByRole("listbox");
    // The open menu is portalled to <body>, so the page-level "region" rule (every node inside a landmark) does not apply to a bare component.
    expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
  });
});
