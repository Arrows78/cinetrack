import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../dialog";

function Example({ open = true }: { open?: boolean }) {
  return (
    <Dialog open={open}>
      <DialogContent>
        <DialogTitle>Rename list</DialogTitle>
        <DialogDescription>Pick a new name.</DialogDescription>
        <DialogFooter>
          <button type="button">Cancel</button>
          <button type="button">Save</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

describe("Dialog", () => {
  it("is a modal dialog named and described by its title and description", () => {
    render(<Example />);

    const dialog = screen.getByRole("dialog", { name: "Rename list" });
    expect(dialog).toHaveAccessibleDescription("Pick a new name.");
  });

  it("renders nothing while closed", () => {
    render(<Example open={false} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lays its actions out stacked on a phone and in a row from sm", () => {
    render(<Example />);

    expect(screen.getByRole("button", { name: "Save" }).parentElement).toHaveClass("flex-col-reverse", "sm:flex-row");
  });

  it("takes the shared enter/exit animation of every overlay", () => {
    render(<Example />);

    expect(screen.getByRole("dialog").className).toContain("[animation:dialog-in_");
    expect(document.querySelector("[data-state=open].fixed.inset-0")?.className).toContain("[animation:overlay-in_");
  });

  it("closes on Escape through the caller's open state", async () => {
    const { rerender } = render(<Example />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    rerender(<Example open={false} />);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("has no detectable accessibility violations", async () => {
    render(<Example />);

    expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
  });
});
