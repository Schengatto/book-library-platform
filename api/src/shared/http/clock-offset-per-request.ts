import type { RequestHandler } from "express";
import type { ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { runWithClockOffset } from "#src/shared/clock/clock-offset-scope";

export function readClockOffsetPerRequest(repository: ClockOffsetRepository): RequestHandler {
  return async (_request, _response, next) => {
    const offsetMs = await repository.readOffsetMs();
    runWithClockOffset(offsetMs, next);
  };
}
