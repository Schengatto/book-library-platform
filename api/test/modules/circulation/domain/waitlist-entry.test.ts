import { mongo } from "mongoose";
import { closingStatus, isSkippableServeError } from "#src/modules/circulation/domain/waitlist-entry";
import { AppError } from "#src/shared/errors/app-error";

describe("closingStatus", () => {
  it("closes an entry as LEFT when the hold was placed online", () => {
    expect(closingStatus("ONLINE")).toBe("LEFT");
  });

  it("closes an entry as PROMOTED when the hold came from the waitlist", () => {
    expect(closingStatus("WAITLIST")).toBe("PROMOTED");
  });
});

describe("isSkippableServeError", () => {
  it.each(["LIMIT_REACHED", "BALANCE_TOO_LOW"])("skips a candidate refused with %s", (code) => {
    expect(isSkippableServeError(new AppError(code, 409, "refused"))).toBe(true);
  });

  it.each(["NO_COPY_AVAILABLE", "ALREADY_HAS_REFERENCE"])("does not skip a candidate refused with %s", (code) => {
    expect(isSkippableServeError(new AppError(code, 409, "refused"))).toBe(false);
  });

  it("does not skip a database error or a plain error", () => {
    expect(isSkippableServeError(new mongo.MongoServerError({ message: "write conflict" }))).toBe(false);
    expect(isSkippableServeError(new Error("LIMIT_REACHED"))).toBe(false);
  });
});
