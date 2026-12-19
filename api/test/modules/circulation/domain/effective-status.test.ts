import { effectiveStatus } from "#src/modules/circulation/domain/effective-status";

describe("effectiveStatus", () => {
  const holdExpiresAt = new Date("2027-03-12T10:00:00Z");

  it("shows a hold as EXPIRED at the exact expiry instant", () => {
    expect(effectiveStatus({ status: "HELD", holdExpiresAt }, new Date("2027-03-12T10:00:00Z"))).toBe("EXPIRED");
  });

  it("keeps a hold as HELD one millisecond before the expiry", () => {
    expect(effectiveStatus({ status: "HELD", holdExpiresAt }, new Date("2027-03-12T09:59:59.999Z"))).toBe("HELD");
  });

  it.each(["ON_LOAN", "RETURNED", "PURCHASED", "CANCELLED", "EXPIRED"] as const)(
    "never rewrites the stored status %s",
    (status) => {
      expect(effectiveStatus({ status, holdExpiresAt }, new Date("2028-01-01T00:00:00Z"))).toBe(status);
    },
  );
});
