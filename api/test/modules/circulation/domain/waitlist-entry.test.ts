import { closingStatus } from "#src/modules/circulation/domain/waitlist-entry";

describe("closingStatus", () => {
  it("closes an entry as LEFT when the hold was placed online", () => {
    expect(closingStatus("ONLINE")).toBe("LEFT");
  });

  it("closes an entry as PROMOTED when the hold came from the waitlist", () => {
    expect(closingStatus("WAITLIST")).toBe("PROMOTED");
  });
});
