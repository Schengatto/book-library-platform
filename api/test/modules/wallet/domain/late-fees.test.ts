import { accruedLateFee, chargeableLateDays, lateFeeEntries, maxLateDays } from "#src/modules/wallet/domain/late-fees";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("chargeableLateDays", () => {
  itWithTemporal("counts the Brussels late days up to the day the retail price is reached", () => {
    const now = new Date("2026-03-20T12:00:00Z");
    expect(chargeableLateDays("2026-03-17", 2000, now)).toBe(3);
    expect(chargeableLateDays("2026-03-10", 110, now)).toBe(6);
  });
});

describe("maxLateDays", () => {
  it("rounds up to the day that reaches the retail price", () => {
    expect(maxLateDays(2000)).toBe(100);
    expect(maxLateDays(110)).toBe(6);
  });

  it("refuses a fractional price", () => {
    expect(() => maxLateDays(10.5)).toThrow(Error);
  });
});

describe("accruedLateFee", () => {
  it("charges 20 cents per late day", () => {
    expect(accruedLateFee(15, 2000)).toBe(300);
    expect(accruedLateFee(0, 2000)).toBe(0);
  });

  it("stops at the retail price", () => {
    expect(accruedLateFee(200, 2000)).toBe(2000);
    expect(accruedLateFee(6, 110)).toBe(110);
  });
});

describe("lateFeeEntries", () => {
  itWithTemporal("charges 20 cents a day and the remainder on the last day before the cap", () => {
    const entries = lateFeeEntries({
      dueDate: "2027-03-10",
      fromDay: 1,
      toDay: 6,
      retailPriceCents: 110,
      lateFeesCents: 0,
    });
    expect(entries).toEqual([
      { day: "2027-03-11", amountCents: 20 },
      { day: "2027-03-12", amountCents: 20 },
      { day: "2027-03-13", amountCents: 20 },
      { day: "2027-03-14", amountCents: 20 },
      { day: "2027-03-15", amountCents: 20 },
      { day: "2027-03-16", amountCents: 10 },
    ]);
  });

  itWithTemporal("continues from the fees already posted and dates days across the DST change", () => {
    const entries = lateFeeEntries({
      dueDate: "2027-03-26",
      fromDay: 2,
      toDay: 4,
      retailPriceCents: 2000,
      lateFeesCents: 20,
    });
    expect(entries.map((entry) => entry.day)).toEqual(["2027-03-28", "2027-03-29", "2027-03-30"]);
  });

  itWithTemporal("emits nothing once the cap is reached", () => {
    const entries = lateFeeEntries({
      dueDate: "2027-03-10",
      fromDay: 7,
      toDay: 9,
      retailPriceCents: 110,
      lateFeesCents: 110,
    });
    expect(entries).toEqual([]);
  });

  itWithTemporal("emits nothing for an empty range", () => {
    const entries = lateFeeEntries({
      dueDate: "2027-03-10",
      fromDay: 4,
      toDay: 3,
      retailPriceCents: 2000,
      lateFeesCents: 60,
    });
    expect(entries).toEqual([]);
  });
});
