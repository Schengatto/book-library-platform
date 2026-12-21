import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BookSpine } from "./BookSpine";

describe("BookSpine", () => {
  it("is hidden from the accessibility tree", () => {
    render(<BookSpine isbn="9780140449136" />);

    expect(screen.getByTestId("book-spine")).toHaveAttribute("aria-hidden", "true");
  });

  it("takes its background colour from the ISBN", () => {
    render(<BookSpine isbn="9780553380163" />);

    expect(screen.getByTestId("book-spine")).toHaveStyle({ backgroundColor: "#2c6a4c" });
  });

  it("lets the caller change the size", () => {
    render(<BookSpine isbn="9780140449136" className="h-7 w-2" />);

    expect(screen.getByTestId("book-spine")).toHaveClass("h-7", "w-2");
  });
});
