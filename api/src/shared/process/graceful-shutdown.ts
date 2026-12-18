import type { Logger } from "#src/shared/logging/logger";

export interface ShutdownStep {
  name: string;
  close: () => Promise<void>;
}

export interface SignalSource {
  on(signal: NodeJS.Signals, listener: () => void): unknown;
}

export interface GracefulShutdownOptions {
  logger: Logger;
  steps: ShutdownStep[];
  timeoutMs?: number;
  processEvents?: SignalSource;
  exit?: (code: number) => void;
}

const defaultTimeoutMs = 8000;
const signals = ["SIGTERM", "SIGINT"] as const;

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

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, "Shutting down");
    const forcedExit = setTimeout(() => {
      logger.error({ timeoutMs }, "Shutdown timed out, forcing exit");
      exit(1);
    }, timeoutMs);
    const exitCode = await runSteps(steps, logger);
    clearTimeout(forcedExit);
    exit(exitCode);
  };

  for (const signal of signals) {
    processEvents.on(signal, () => void shutdown(signal));
  }
  return shutdown;
}
