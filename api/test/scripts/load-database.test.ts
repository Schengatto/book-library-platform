import { resolveLoadDatabase } from "../../scripts/load/load-database";

describe("resolveLoadDatabase", () => {
  it("defaults to library_load", () => {
    expect(resolveLoadDatabase([], "library")).toBe("library_load");
  });

  it("takes the name after --db or after --db=", () => {
    expect(resolveLoadDatabase(["--db", "scratch"], "library")).toBe("scratch");
    expect(resolveLoadDatabase(["--db=scratch"], "library")).toBe("scratch");
  });

  it("refuses the database of the application", () => {
    expect(() => resolveLoadDatabase(["--db", "library"], "library")).toThrow("library");
    expect(() => resolveLoadDatabase(["--db=library"], "library")).toThrow("library");
  });

  it("refuses a --db flag without a name", () => {
    expect(() => resolveLoadDatabase(["--db"], "library")).toThrow("database name");
  });
});
