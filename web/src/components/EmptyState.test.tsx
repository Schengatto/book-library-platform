import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("shows the title, the text and the action", () => {
    render(
      <EmptyState title="Nothing here" action={<button type="button">Add one</button>}>
        Add a book to start.
      </EmptyState>,
    );

    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByText("Add a book to start.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add one" })).toBeInTheDocument();
  });

  it("shows no action when none is given", () => {
    render(<EmptyState title="Nothing here">Add a book to start.</EmptyState>);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("hides the spine stack from the accessibility tree", () => {
    render(<EmptyState title="Nothing here">Add a book to start.</EmptyState>);

    expect(screen.getByTestId("empty-state-spines")).toHaveAttribute("aria-hidden", "true");
  });
});
