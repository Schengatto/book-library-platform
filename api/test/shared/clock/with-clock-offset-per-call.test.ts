import type { ClockOffsetRepository } from "#src/shared/clock/clock-offset-repository";
import { currentClockOffsetMs } from "#src/shared/clock/clock-offset-scope";
import { withClockOffsetPerCall } from "#src/shared/clock/with-clock-offset-per-call";

describe("withClockOffsetPerCall", () => {
  const readOffsetMs = jest.fn(() => Promise.resolve(42));
  const repository: ClockOffsetRepository = { readOffsetMs, advanceOffsetMs: jest.fn() };

  beforeEach(() => {
    readOffsetMs.mockClear();
  });

  it("runs the operation with the stored offset and forwards its arguments and result", async () => {
    const operation = async (left: number, right: number) => {
      await Promise.resolve();
      return left + right + currentClockOffsetMs();
    };

    const result = await withClockOffsetPerCall(operation, repository)(1, 2);

    expect(result).toBe(45);
  });

  it("reads the offset once per call", async () => {
    const wrapped = withClockOffsetPerCall(() => Promise.resolve(currentClockOffsetMs()), repository);

    await wrapped();
    await wrapped();

    expect(readOffsetMs).toHaveBeenCalledTimes(2);
  });

  it("does not run the operation when the offset read fails", async () => {
    const operation = jest.fn(() => Promise.resolve());
    readOffsetMs.mockRejectedValueOnce(new Error("database down"));

    await expect(withClockOffsetPerCall(operation, repository)()).rejects.toThrow("database down");
    expect(operation).not.toHaveBeenCalled();
  });
});
