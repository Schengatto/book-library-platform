import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BookCover } from "./BookCover";

describe("BookCover", () => {
  it("prints the title and the author on a cover hidden from the accessibility tree", () => {
    render(<BookCover isbn="9780553380163" title="Dune" author="Frank Herbert" />);

    expect(screen.getByTestId("book-cover")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
  });

  it("takes the cloth colour from the ISBN", () => {
    render(<BookCover isbn="9780553380163" title="Dune" author="Frank Herbert" />);

    expect(screen.getByTestId("book-cover")).toHaveStyle({ backgroundColor: "#2c6a4c" });
  });
});
