import type { Logger } from "#src/shared/logging/logger";

export interface ShutdownStep {
  name: string;
  close: () => Promise<void>;
}

export interface ProcessEventSource {
  on(event: NodeJS.Signals, listener: () => void): unknown;
  on(event: "uncaughtException" | "unhandledRejection", listener: (error: unknown) => void): unknown;
}

export interface GracefulShutdownOptions {
  logger: Logger;
  steps: ShutdownStep[];
  timeoutMs?: number;
  processEvents?: ProcessEventSource;
  exit?: (code: number) => void;
}

const defaultTimeoutMs = 8000;
const signals = ["SIGTERM", "SIGINT"] as const;
const fatalEvents = ["uncaughtException", "unhandledRejection"] as const;

async function runSteps(steps: ShutdownStep[], logger: Logger): Promise<number> {
  let exitCode = 0;
  for (const step of steps) {
    try {
      await step.close();
    } catch (error) {
      exitCode = 1;
      logger.error({ err: error, step: step.name }, "Shutdown step failed");
    }
  }
  return exitCode;
}

export function registerGracefulShutdown(options: GracefulShutdownOptions): (signal: string) => Promise<void> {
  const {
    logger,
    steps,
    timeoutMs = defaultTimeoutMs,
    processEvents = process,
    exit = (code: number) => process.exit(code),
  } = options;
  let shuttingDown = false;
  let fatalErrorSeen = false;

  const shutdown = async (reason: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ reason }, "Shutting down");
    const forcedExit = setTimeout(() => {
      logger.error({ timeoutMs }, "Shutdown timed out, forcing exit");
      exit(1);
    }, timeoutMs);
    const exitCode = await runSteps(steps, logger);
    clearTimeout(forcedExit);
    exit(fatalErrorSeen ? 1 : exitCode);
  };

  for (const signal of signals) {
    processEvents.on(signal, () => void shutdown(signal));
  }
  for (const fatalEvent of fatalEvents) {
    processEvents.on(fatalEvent, (error: unknown) => {
      logger.fatal({ err: error, event: fatalEvent }, "Fatal error");
      fatalErrorSeen = true;
      void shutdown(fatalEvent);
    });
  }
  return shutdown;
}
