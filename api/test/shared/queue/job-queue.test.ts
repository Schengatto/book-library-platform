import { isFinalAttempt } from "#src/shared/queue/job-queue";

describe("isFinalAttempt", () => {
  it("is true only on the last attempt", () => {
    expect(isFinalAttempt({ attemptsMade: 7, attempts: 8 })).toBe(true);
    expect(isFinalAttempt({ attemptsMade: 6, attempts: 8 })).toBe(false);
  });
});
