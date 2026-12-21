import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { CLOTH_COLOURS } from "#src/components/book-spine-colour";
import { NotFoundPage } from "./NotFoundPage";

function renderNotFound() {
  render(
    <MemoryRouter>
      <NotFoundPage />
    </MemoryRouter>,
  );
}

describe("NotFoundPage", () => {
  it("shows the heading and a link back to the catalogue", () => {
    renderNotFound();

    expect(screen.getByRole("heading", { name: "Not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the catalogue" })).toHaveAttribute("href", "/");
  });

  it("draws a shelf of four spines in the first four cloth colours", () => {
    renderNotFound();

    const spines = screen.getAllByTestId("book-spine");
    expect(spines).toHaveLength(4);
    spines.forEach((spine, index) => {
      expect(spine).toHaveStyle({ backgroundColor: CLOTH_COLOURS[index] });
    });
  });
});
