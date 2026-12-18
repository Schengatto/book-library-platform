import { EventEmitter } from "node:events";
import pino from "pino";
import { registerGracefulShutdown, type ShutdownStep } from "#src/shared/process/graceful-shutdown";

const logger = pino({ level: "silent" });

function setup(steps: ShutdownStep[]) {
  const processEvents = new EventEmitter();
  const exit = jest.fn();
  const shutdown = registerGracefulShutdown({ logger, steps, processEvents, exit });
  return { processEvents, exit, shutdown };
}

function recordingStep(name: string, closedSteps: string[]): ShutdownStep {
  return {
    name,
    close: () => {
      closedSteps.push(name);
      return Promise.resolve();
    },
  };
}

describe("registerGracefulShutdown", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each(["SIGTERM", "SIGINT"])("closes the steps in order on %s and exits 0", async (signal) => {
    const order: string[] = [];
    const { processEvents, exit } = setup([
      recordingStep("server", order),
      recordingStep("database", order),
    ]);

    processEvents.emit(signal);
    await new Promise((resolve) => setImmediate(resolve));

    expect(order).toEqual(["server", "database"]);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it.each(["uncaughtException", "unhandledRejection"])(
    "closes the steps and exits 1 on %s",
    async (fatalEvent) => {
      const closeServer = jest.fn().mockResolvedValue(undefined);
      const { processEvents, exit } = setup([{ name: "server", close: closeServer }]);

      processEvents.emit(fatalEvent, new Error("boom"));
      await new Promise((resolve) => setImmediate(resolve));

      expect(closeServer).toHaveBeenCalledTimes(1);
      expect(exit).toHaveBeenCalledWith(1);
    },
  );

  it("exits 1 when a fatal error arrives during a signal shutdown", async () => {
    let finishClose: () => void = () => undefined;
    const close = () => new Promise<void>((resolve) => (finishClose = resolve));
    const { processEvents, exit } = setup([{ name: "server", close }]);

    processEvents.emit("SIGTERM");
    processEvents.emit("uncaughtException", new Error("boom"));
    finishClose();
    await new Promise((resolve) => setImmediate(resolve));

    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("keeps closing after a failing step and exits 1", async () => {
    const closeDatabase = jest.fn().mockResolvedValue(undefined);
    const { shutdown, exit } = setup([
      { name: "server", close: () => Promise.reject(new Error("boom")) },
      { name: "database", close: closeDatabase },
    ]);

    await shutdown("SIGTERM");

    expect(closeDatabase).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("runs once when two signals arrive", async () => {
    const close = jest.fn().mockResolvedValue(undefined);
    const { shutdown, exit } = setup([{ name: "server", close }]);

    await Promise.all([shutdown("SIGTERM"), shutdown("SIGINT")]);

    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("forces exit 1 after 8 seconds when a step hangs", async () => {
    jest.useFakeTimers();
    const { shutdown, exit } = setup([{ name: "server", close: () => new Promise<void>(() => undefined) }]);

    void shutdown("SIGTERM");
    await jest.advanceTimersByTimeAsync(7999);
    expect(exit).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);

    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
