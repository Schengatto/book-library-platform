import { buildJobFailureLogFields } from "../../../src/shared/queue/job-failure-log";

describe("buildJobFailureLogFields", () => {
  const job = { id: "job-1", name: "send", attemptsMade: 3 };

  it("keeps the handler error message out of the log fields", () => {
    const error = new Error("550 rejected recipient jane.doe@example.com");

    const fields = buildJobFailureLogFields("emails", job, error);

    expect(JSON.stringify(fields)).not.toContain("jane.doe@example.com");
    expect(JSON.stringify(fields)).not.toContain("rejected");
    expect(fields).not.toHaveProperty("error");
    expect(fields).not.toHaveProperty("stack");
  });

  it("reports queue, job identity, attempts and error name", () => {
    const fields = buildJobFailureLogFields("emails", job, new TypeError("boom"));

    expect(fields).toEqual({
      queue: "emails",
      jobId: "job-1",
      jobName: "send",
      attemptsMade: 3,
      errorName: "TypeError",
    });
  });

  it("includes the error code only when it is a string", () => {
    const withStringCode = Object.assign(new Error("x"), { code: "ECONNREFUSED" });
    const withNumericCode = Object.assign(new Error("x"), { code: 42 });

    expect(buildJobFailureLogFields("emails", job, withStringCode).errorCode).toBe("ECONNREFUSED");
    expect(buildJobFailureLogFields("emails", job, withNumericCode)).not.toHaveProperty("errorCode");
  });

  it("tolerates a missing job", () => {
    const fields = buildJobFailureLogFields("scheduled", undefined, new Error("x"));

    expect(fields).toEqual({
      queue: "scheduled",
      jobId: undefined,
      jobName: undefined,
      attemptsMade: undefined,
      errorName: "Error",
    });
  });
});
