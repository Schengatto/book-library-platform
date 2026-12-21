import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyCell } from "./EmptyCell";

describe("EmptyCell", () => {
  it("shows a muted dash that screen readers skip", () => {
    render(<EmptyCell />);

    expect(screen.getByText("-")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("-")).toHaveClass("text-muted");
  });

  it("says none to screen readers", () => {
    render(<EmptyCell />);

    expect(screen.getByText("none")).toHaveClass("sr-only");
  });
});
