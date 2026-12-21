import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { completedRun } from "./import-run-test-helpers";
import { ImportRunStats } from "./ImportRunStats";

describe("ImportRunStats", () => {
  it("pairs each label with its value, Inserted first", () => {
    render(<ImportRunStats run={completedRun({ recordsRead: 10000, inserted: 9998, existing: 0, skipped: 2 })} />);

    const terms = screen.getAllByRole("term").map((term) => term.textContent);
    const values = screen.getAllByRole("definition").map((value) => value.textContent);
    expect(terms).toEqual(["Inserted", "Read", "Existing", "Skipped"]);
    expect(values).toEqual(["9998", "10000", "0", "2"]);
  });
});
