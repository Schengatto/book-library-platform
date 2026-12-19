import { addDays, brusselsDay, brusselsYear } from "#src/shared/brussels-time";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("brusselsYear", () => {
  itWithTemporal("stays in the old year until midnight in Brussels", () => {
    expect(brusselsYear(new Date("2026-12-31T22:59:59Z"))).toBe(2026);
  });

  itWithTemporal("moves to the new year at midnight in Brussels", () => {
    expect(brusselsYear(new Date("2026-12-31T23:00:00Z"))).toBe(2027);
  });
});

describe("brusselsDay", () => {
  itWithTemporal("gives the Brussels calendar day of an instant late in the evening UTC", () => {
    expect(brusselsDay(new Date("2027-03-10T23:30:00Z"))).toBe("2027-03-11");
  });

  itWithTemporal("keeps the same day just before Brussels midnight in summer time", () => {
    expect(brusselsDay(new Date("2027-07-10T21:59:59Z"))).toBe("2027-07-10");
  });
});

describe("addDays", () => {
  itWithTemporal("keeps the calendar day across the DST change of 2027-03-28", () => {
    expect(addDays("2027-03-27", 1)).toBe("2027-03-28");
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29");
    expect(addDays("2027-03-10", 21)).toBe("2027-03-31");
  });

  itWithTemporal("crosses a year end", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
