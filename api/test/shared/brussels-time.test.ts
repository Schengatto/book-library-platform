import {
  addDays,
  brusselsDay,
  brusselsYear,
  formatBrusselsDateTime,
  formatBrusselsDay,
  lateDays,
} from "#src/shared/brussels-time";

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

describe("lateDays", () => {
  itWithTemporal("is 0 until the end of the due day in Brussels", () => {
    expect(lateDays("2026-03-10", new Date("2026-03-10T22:59:00Z"))).toBe(0);
  });

  itWithTemporal("is 1 just after midnight in Brussels", () => {
    expect(lateDays("2026-03-10", new Date("2026-03-10T23:05:00Z"))).toBe(1);
  });

  itWithTemporal("counts whole calendar days across the DST change of 2027-03-28", () => {
    expect(lateDays("2027-03-27", new Date("2027-03-29T22:30:00Z"))).toBe(3);
  });

  itWithTemporal("counts whole calendar days across the DST change of 2027-10-31", () => {
    expect(lateDays("2027-10-30", new Date("2027-10-30T23:00:00Z"))).toBe(1);
  });

  itWithTemporal("is 0 before the due date", () => {
    expect(lateDays("2026-03-10", new Date("2026-03-01T12:00:00Z"))).toBe(0);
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

describe("formatBrusselsDay", () => {
  itWithTemporal("writes the day with the English month name and no leading zero", () => {
    expect(formatBrusselsDay("2026-12-24")).toBe("24 December 2026");
    expect(formatBrusselsDay("2027-03-05")).toBe("5 March 2027");
  });
});

describe("formatBrusselsDateTime", () => {
  itWithTemporal("uses UTC+1 in winter", () => {
    expect(formatBrusselsDateTime(new Date("2026-12-21T13:05:00Z"))).toBe("Monday 21 December 2026, 14:05");
  });

  itWithTemporal("uses UTC+2 in summer", () => {
    expect(formatBrusselsDateTime(new Date("2027-07-10T13:05:00Z"))).toBe("Saturday 10 July 2027, 15:05");
  });

  itWithTemporal("rolls over to the next Brussels day late in the evening UTC", () => {
    expect(formatBrusselsDateTime(new Date("2027-03-10T23:09:00Z"))).toBe("Thursday 11 March 2027, 00:09");
  });
});
