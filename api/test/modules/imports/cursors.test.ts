import { Types } from "mongoose";
import {
  decodeAnomalyCursor,
  decodeRunCursor,
  encodeAnomalyCursor,
  encodeRunCursor,
} from "#src/modules/imports/cursors";

describe("import cursors", () => {
  it("round-trips a run position", () => {
    const position = { startedAt: new Date("2026-12-20T20:20:11.120Z"), id: new Types.ObjectId() };

    const decoded = decodeRunCursor(encodeRunCursor(position));

    expect(decoded.startedAt.toISOString()).toBe("2026-12-20T20:20:11.120Z");
    expect(decoded.id.equals(position.id)).toBe(true);
  });

  it("round-trips an anomaly position", () => {
    const id = new Types.ObjectId();

    expect(decodeAnomalyCursor(encodeAnomalyCursor(id)).equals(id)).toBe(true);
  });

  it.each([
    ["text that is not base64url json", "%%%"],
    ["json of the wrong shape", Buffer.from(JSON.stringify({ id: "zz" })).toString("base64url")],
    ["json with an extra key", Buffer.from(JSON.stringify({ id: new Types.ObjectId().toHexString(), x: 1 })).toString("base64url")],
  ])("rejects %s with VALIDATION_ERROR", (_label, raw) => {
    expect(() => decodeAnomalyCursor(raw)).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR", status: 400 }));
  });

  it("rejects a run cursor without startedAt", () => {
    const raw = encodeAnomalyCursor(new Types.ObjectId());

    expect(() => decodeRunCursor(raw)).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR", status: 400 }));
  });
});
