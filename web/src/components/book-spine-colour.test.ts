import { describe, expect, it } from "vitest";
import { CLOTH_COLOURS, spineColour } from "./book-spine-colour";

describe("spineColour", () => {
  it("gives the same colour to the same ISBN", () => {
    expect(spineColour("9780140449136")).toBe(spineColour("9780140449136"));
  });

  it("always returns a colour of the palette", () => {
    for (const isbn of ["", "1", "9780140449136", "978-0-553-38016-3", "not an isbn"]) {
      expect(CLOTH_COLOURS).toContain(spineColour(isbn));
    }
  });

  it("maps a known ISBN to the first palette colour", () => {
    expect(spineColour("9780553380163")).toBe("#2c6a4c");
  });

  it("maps another known ISBN to the third palette colour", () => {
    expect(spineColour("9780140449136")).toBe("#7a3b3b");
  });
});
