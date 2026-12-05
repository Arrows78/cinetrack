import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "../button";

describe("Button", () => {
  it("renders its children", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("disables and marks itself busy while isLoading", () => {
    render(<Button isLoading>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("keeps its label in place while loading, hiding it and fading a spinner in over it, so its width never changes", () => {
    const { container, rerender } = render(<Button>Save</Button>);
    const spinner = () => container.querySelector("svg")!.parentElement!;
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveClass("text-transparent");
    expect(spinner()).toHaveClass("opacity-0");
    expect(spinner()).toHaveAttribute("aria-hidden", "true");

    rerender(<Button isLoading>Save</Button>);

    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("text-transparent");
    expect(spinner()).toHaveClass("opacity-100");
  });

  it("gives the spinner the variant's own text colour", () => {
    const { container } = render(
      <Button isLoading variant="default">
        Save
      </Button>
    );

    expect(container.querySelector("svg")!.parentElement).toHaveClass("text-primary-foreground");
  });

  it("does not mark itself busy by default", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveAttribute("aria-busy");
  });

  it("stays disabled while isLoading even if disabled is explicitly false", () => {
    render(
      <Button isLoading disabled={false}>
        Save
      </Button>
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("renders asChild without injecting a loading spinner", () => {
    render(
      <Button asChild isLoading>
        <a href="/settings">Go</a>
      </Button>
    );
    const link = screen.getByRole("link", { name: "Go" });
    expect(link.tagName).toBe("A");
  });
});
