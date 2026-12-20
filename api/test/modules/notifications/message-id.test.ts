import { jobIdFromEventKey, messageIdFor } from "#src/modules/notifications/message-id";

describe("message id helpers", () => {
  it("replaces every colon of the event key to get the job id", () => {
    expect(jobIdFromEventKey("hold-ready:65f0")).toBe("hold-ready.65f0");
    expect(jobIdFromEventKey("due-soon:65f0:2026-12-20")).toBe("due-soon.65f0.2026-12-20");
  });

  it("builds the Message-ID from the job id", () => {
    expect(messageIdFor("hold-ready:65f0")).toBe("<hold-ready.65f0@library.local>");
  });
});
