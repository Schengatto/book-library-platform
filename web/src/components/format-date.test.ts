import { describe, expect, it } from "vitest";
import { formatBrusselsDate, formatBrusselsDateTime, formatPlainDate, formatPlainDayMonth } from "./format-date";

describe("formatBrusselsDate", () => {
  it("shows the Brussels calendar day of an instant", () => {
    expect(formatBrusselsDate("2026-01-05T22:30:00.000Z")).toBe("5 Jan 2026");
    expect(formatBrusselsDate("2026-01-05T23:30:00.000Z")).toBe("6 Jan 2026");
  });
});

describe("formatBrusselsDateTime", () => {
  it("shows day and Brussels time on a 24 hour clock", () => {
    expect(formatBrusselsDateTime("2026-12-19T13:05:00.000Z")).toBe("19 Dec 14:05");
  });

  it("follows summer time and rolls over midnight", () => {
    expect(formatBrusselsDateTime("2026-07-01T12:05:00.000Z")).toBe("1 Jul 14:05");
    expect(formatBrusselsDateTime("2026-01-05T23:05:00.000Z")).toBe("6 Jan 00:05");
  });
});

describe("formatPlainDate", () => {
  it("shows a calendar date unchanged", () => {
    expect(formatPlainDate("2026-02-17")).toBe("17 Feb 2026");
    expect(formatPlainDate("2026-03-01")).toBe("1 Mar 2026");
  });
});

describe("formatPlainDayMonth", () => {
  it("shows the day and month of a calendar date without the year", () => {
    expect(formatPlainDayMonth("2026-12-17")).toBe("17 Dec");
    expect(formatPlainDayMonth("2026-03-01")).toBe("1 Mar");
  });
});
