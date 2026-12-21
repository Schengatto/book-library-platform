import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnomaliesTable } from "./AnomaliesTable";

describe("AnomaliesTable", () => {
  it("names the table with the readable label of the kind", () => {
    render(<AnomaliesTable kind="EMPTY_TITLE" anomalies={[]} />);

    expect(screen.getByRole("region", { name: "Anomalies of kind Missing title" })).toBeInTheDocument();
  });

  it("marks as none the row id, the ISBN and the detail that are missing", () => {
    render(
      <AnomaliesTable
        kind="MALFORMED_ROW"
        anomalies={[{ id: "a1", kind: "MALFORMED_ROW", line: 12, rowId: null, isbn: null, detail: null }]}
      />,
    );

    expect(screen.getByRole("cell", { name: "12" })).toBeInTheDocument();
    expect(screen.getAllByRole("cell", { name: "none" })).toHaveLength(3);
  });

  it("marks as none an ISBN and a detail that are empty strings", () => {
    render(
      <AnomaliesTable
        kind="MALFORMED_ROW"
        anomalies={[{ id: "a2", kind: "MALFORMED_ROW", line: 5, rowId: "3", isbn: "", detail: "" }]}
      />,
    );

    expect(screen.getAllByRole("cell", { name: "none" })).toHaveLength(2);
  });
});
