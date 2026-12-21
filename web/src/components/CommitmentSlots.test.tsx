import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CommitmentSlots } from "./CommitmentSlots";

describe("CommitmentSlots", () => {
  it("draws one slot per allowed commitment and fills the used ones", () => {
    const { container } = render(<CommitmentSlots used={2} total={3} />);

    const slots = Array.from(container.querySelectorAll("[data-slot]"), (slot) => slot.getAttribute("data-slot"));
    expect(slots).toEqual(["used", "used", "free"]);
  });

  it("is hidden from the accessibility tree", () => {
    const { container } = render(<CommitmentSlots used={0} total={3} />);

    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });
});
