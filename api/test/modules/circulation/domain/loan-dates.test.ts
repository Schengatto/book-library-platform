import { dueDate, holdExpiry, purchaseDay } from "#src/modules/circulation/domain/loan-dates";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("loan dates", () => {
  it("expires a hold 48 hours after the instant it was placed", () => {
    expect(holdExpiry(new Date("2027-03-10T09:30:00Z")).toISOString()).toBe("2027-03-12T09:30:00.000Z");
  });

  itWithTemporal("counts 21 days from the Brussels day of the pickup", () => {
    expect(dueDate(new Date("2027-03-10T23:30:00Z"))).toBe("2027-04-01");
  });

  itWithTemporal("puts the purchase day 100 days after the due date for a 20 euro reference", () => {
    expect(purchaseDay("2027-04-01", 2000)).toBe("2027-07-10");
  });

  itWithTemporal("rounds the late days up when the price is not a multiple of the daily fee", () => {
    expect(purchaseDay("2027-04-01", 2010)).toBe("2027-07-11");
  });
});
