import { advanceClockSchema } from "#src/modules/dev/schemas";

describe("advanceClockSchema", () => {
  it.each([{ advanceDays: 2 }, { advanceDays: 365 }, { advanceHours: 49 }, { advanceHours: 8760 }])(
    "accepts %j",
    (body) => {
      expect(advanceClockSchema.safeParse(body).success).toBe(true);
    },
  );

  it.each([
    {},
    { advanceDays: 0 },
    { advanceDays: -1 },
    { advanceDays: 1.5 },
    { advanceDays: "2" },
    { advanceDays: 366 },
    { advanceHours: 0 },
    { advanceHours: 8761 },
    { advanceDays: 1, advanceHours: 1 },
    { advanceDays: 1, reset: true },
  ])("rejects %j", (body) => {
    expect(advanceClockSchema.safeParse(body).success).toBe(false);
  });
});
