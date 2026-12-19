import { brusselsYear } from "#src/shared/brussels-time";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("brusselsYear", () => {
  itWithTemporal("stays in the old year until midnight in Brussels", () => {
    expect(brusselsYear(new Date("2026-12-31T22:59:59Z"))).toBe(2026);
  });

  itWithTemporal("moves to the new year at midnight in Brussels", () => {
    expect(brusselsYear(new Date("2026-12-31T23:00:00Z"))).toBe(2027);
  });
});
