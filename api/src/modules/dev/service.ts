import { z } from "zod";
import type { RealClock } from "#src/shared/clock/business-clock";
import type { ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { currentClockOffsetMs } from "#src/shared/clock/clock-offset-scope";
import type { AdvanceClockBody } from "./schemas";

const MILLISECONDS_PER_HOUR = 3_600_000;
const MILLISECONDS_PER_DAY = 24 * MILLISECONDS_PER_HOUR;

export const devClockViewSchema = z
  .strictObject({ offsetMs: z.int(), businessTime: z.iso.datetime() })
  .meta({ id: "DevClock" });

export type DevClockView = z.infer<typeof devClockViewSchema>;

export interface DevClockService {
  readClock(): Promise<DevClockView>;
  advanceClock(body: AdvanceClockBody): Promise<DevClockView>;
}

export interface DevClockServiceDependencies {
  clockOffsetRepository: ClockOffsetRepository;
  realClock: RealClock;
}

function advanceDeltaMs(body: AdvanceClockBody): number {
  return "advanceDays" in body ? body.advanceDays * MILLISECONDS_PER_DAY : body.advanceHours * MILLISECONDS_PER_HOUR;
}

export function createDevClockService({ clockOffsetRepository, realClock }: DevClockServiceDependencies): DevClockService {
  const viewAt = (offsetMs: number): DevClockView => ({
    offsetMs,
    businessTime: new Date(realClock.now().getTime() + offsetMs).toISOString(),
  });
  return {
    readClock: () => Promise.resolve(viewAt(currentClockOffsetMs())),
    advanceClock: async (body) => viewAt(await clockOffsetRepository.advanceOffsetMs(advanceDeltaMs(body))),
  };
}
