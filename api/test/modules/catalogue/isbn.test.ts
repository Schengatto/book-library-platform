import { normaliseIsbn } from "#src/modules/catalogue/isbn";

describe("normaliseIsbn", () => {
  it("trims and uppercases a final x", () => {
    expect(normaliseIsbn(" 002542730x ")).toBe("002542730X");
  });

  it("accepts 13 digits", () => {
    expect(normaliseIsbn("9780439139601")).toBe("9780439139601");
  });

  it("rejects a value that is neither 10 nor 13 characters of the expected shape", () => {
    expect(normaliseIsbn("B00009ANY9")).toBeNull();
    expect(normaliseIsbn("X025427301")).toBeNull();
  });
});
