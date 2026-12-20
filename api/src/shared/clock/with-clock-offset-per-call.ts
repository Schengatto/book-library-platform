import type { ClockOffsetRepository } from "./clock-offset-repository";
import { runWithClockOffset } from "./clock-offset-scope";

export function withClockOffsetPerCall<Args extends unknown[], Result>(
  operation: (...args: Args) => Promise<Result>,
  repository: ClockOffsetRepository,
): (...args: Args) => Promise<Result> {
  return async (...args) => {
    const offsetMs = await repository.readOffsetMs();
    return runWithClockOffset(offsetMs, () => operation(...args));
  };
}
