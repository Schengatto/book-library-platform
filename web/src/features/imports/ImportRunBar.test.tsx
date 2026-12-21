import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { completedRun } from "./import-run-test-helpers";
import { ImportRunBar } from "./ImportRunBar";

describe("ImportRunBar", () => {
  it("sizes the segments on inserted, existing and skipped and keeps a tiny segment visible", () => {
    render(<ImportRunBar run={completedRun({ recordsRead: 10000, inserted: 9998, existing: 0, skipped: 2 })} />);

    expect(screen.getByTestId("import-run-bar-inserted")).toHaveStyle({ width: "99.98%" });
    expect(screen.getByTestId("import-run-bar-skipped")).toHaveStyle({ width: "0.02%" });
    expect(screen.getByTestId("import-run-bar-skipped")).toHaveClass("min-w-[3px]");
    expect(screen.queryByTestId("import-run-bar-existing")).not.toBeInTheDocument();
  });

  it("draws an empty bar when nothing was written or rejected", () => {
    render(<ImportRunBar run={completedRun({ recordsRead: 0, inserted: 0, existing: 0, skipped: 0 })} />);

    expect(screen.getByTestId("import-run-bar")).toBeEmptyDOMElement();
  });

  it("names the three segments in a legend without counts", () => {
    render(<ImportRunBar run={completedRun({})} />);

    const legend = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(legend).toEqual(["Inserted", "Existing", "Skipped"]);
  });
});
