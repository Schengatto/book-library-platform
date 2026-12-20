import { assertCents, minCents, sumCents } from "#src/shared/domain/money";

describe("assertCents", () => {
  it("returns integer amounts, negative ones included", () => {
    expect(assertCents(300)).toBe(300);
    expect(assertCents(-20)).toBe(-20);
    expect(assertCents(0)).toBe(0);
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])("refuses %s", (value) => {
    expect(() => assertCents(value)).toThrow(Error);
  });
});

describe("sumCents", () => {
  it("adds integer amounts", () => {
    expect(sumCents([300, -20, 20])).toBe(300);
    expect(sumCents([])).toBe(0);
  });

  it("refuses a fractional amount", () => {
    expect(() => sumCents([100, 0.5])).toThrow(Error);
  });
});

describe("minCents", () => {
  it("returns the smaller amount", () => {
    expect(minCents(20, 10)).toBe(10);
    expect(minCents(20, 2000)).toBe(20);
  });

  it("refuses a fractional amount", () => {
    expect(() => minCents(20, 10.5)).toThrow(Error);
  });
});
