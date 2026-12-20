import { describeSendError } from "#src/modules/notifications/send-error";

describe("describeSendError", () => {
  it("joins name, code and response code and leaves the message out", () => {
    const error = Object.assign(new Error("550 no such mailbox anna@example.com"), {
      code: "EENVELOPE",
      responseCode: 550,
    });

    expect(describeSendError(error)).toBe("Error EENVELOPE 550");
  });

  it("skips the parts that are missing", () => {
    expect(describeSendError(new TypeError("boom"))).toBe("TypeError");
    expect(describeSendError(Object.assign(new Error("x"), { code: "ETIMEDOUT" }))).toBe("Error ETIMEDOUT");
  });

  it("describes a value that is not an error by its type", () => {
    expect(describeSendError("anna@example.com")).toBe("string");
  });

  it("cuts the description at 200 characters", () => {
    const error = Object.assign(new Error("x"), { code: "E".repeat(500) });

    expect(describeSendError(error)).toHaveLength(200);
  });
});
