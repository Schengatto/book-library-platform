import { liveHoldFilter, releaseFilter } from "#src/modules/circulation/domain/release-filter";

describe("releaseFilter", () => {
  const now = new Date("2027-03-12T10:00:00Z");

  it("matches a live hold by id, status and expiry still ahead", () => {
    expect(liveHoldFilter("b1", now)).toEqual({ _id: "b1", status: "HELD", holdExpiresAt: { $gt: now } });
  });

  it("cancels only a hold that has not expired", () => {
    expect(releaseFilter("b1", "CANCELLED", now)).toEqual({ _id: "b1", status: "HELD", holdExpiresAt: { $gt: now } });
  });

  it("expires only a hold that reached its expiry, disjoint from the cancel filter", () => {
    expect(releaseFilter("b1", "EXPIRED", now)).toEqual({ _id: "b1", status: "HELD", holdExpiresAt: { $lte: now } });
  });

  it.each(["RETURNED", "PURCHASED"] as const)("releases a loan for %s only while it is ON_LOAN", (newStatus) => {
    expect(releaseFilter("b1", newStatus, now)).toEqual({ _id: "b1", status: "ON_LOAN" });
  });
});
