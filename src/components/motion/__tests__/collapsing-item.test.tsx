import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AnimatePresence } from "framer-motion";
import { CollapsingItem } from "../collapsing-item";

function List({ ids }: { ids: string[] }) {
  return (
    <AnimatePresence initial={false}>
      {ids.map((id) => (
        <CollapsingItem key={id}>
          <p>{id}</p>
        </CollapsingItem>
      ))}
    </AnimatePresence>
  );
}

describe("CollapsingItem", () => {
  it("renders every row, and removes a row that leaves once it has folded away", async () => {
    const { rerender } = render(<List ids={["a", "b"]} />);
    expect(screen.getByText("a")).toBeInTheDocument();
    expect(screen.getByText("b")).toBeInTheDocument();

    rerender(<List ids={["a"]} />);

    expect(screen.getByText("a")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("b")).not.toBeInTheDocument());
  });
});
