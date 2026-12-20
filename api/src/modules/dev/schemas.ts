import { z } from "zod";

const MAX_ADVANCE_DAYS = 365;
const MAX_ADVANCE_HOURS = 8760;

export const advanceClockSchema = z.union([
  z.object({ advanceDays: z.int().min(1).max(MAX_ADVANCE_DAYS) }).strict(),
  z.object({ advanceHours: z.int().min(1).max(MAX_ADVANCE_HOURS) }).strict(),
]);

export type AdvanceClockBody = z.infer<typeof advanceClockSchema>;
