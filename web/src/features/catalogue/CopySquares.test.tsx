import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CopySquares } from "./CopySquares";

function squareStates(container: HTMLElement): (string | null)[] {
  return Array.from(container.querySelectorAll("[data-copy]"), (square) => square.getAttribute("data-copy"));
}

describe("CopySquares", () => {
  it("fills one square per free copy and leaves the others empty", () => {
    const { container } = render(<CopySquares copies={4} freeCopies={1} />);

    expect(squareStates(container)).toEqual(["free", "out", "out", "out"]);
  });

  it("is hidden from the accessibility tree", () => {
    const { container } = render(<CopySquares copies={2} freeCopies={2} />);

    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("caps the squares at 20 and counts the rest", () => {
    const { container } = render(<CopySquares copies={23} freeCopies={22} />);

    expect(squareStates(container)).toHaveLength(20);
    expect(screen.getByText("+3")).toBeInTheDocument();
  });

  it("shows no extra count up to 20 copies", () => {
    const { container } = render(<CopySquares copies={20} freeCopies={0} />);

    expect(squareStates(container)).toHaveLength(20);
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });
});
