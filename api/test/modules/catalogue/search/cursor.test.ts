import { decodeCursor, encodeCursor } from "#src/modules/catalogue/search/cursor";

describe("cursor", () => {
  it("round-trips a sort key cursor and a year cursor", () => {
    expect(decodeCursor(encodeCursor({ k: "harry\u0000123" }))).toEqual({ k: "harry\u0000123" });
    expect(decodeCursor(encodeCursor({ y: 1999, k: "x" }))).toEqual({ y: 1999, k: "x" });
  });

  it.each([
    ["an unknown shape", Buffer.from('{"z":1}').toString("base64url")],
    ["a year without sort key", Buffer.from('{"y":1999}').toString("base64url")],
    ["a non integer year", Buffer.from('{"y":1.5,"k":"x"}').toString("base64url")],
    ["text that is not JSON", Buffer.from("not json").toString("base64url")],
    ["an extra field", Buffer.from('{"k":"x","extra":1}').toString("base64url")],
  ])("rejects %s with VALIDATION_ERROR", (_label, raw) => {
    expect(() => decodeCursor(raw)).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR", status: 400 }));
  });
});
