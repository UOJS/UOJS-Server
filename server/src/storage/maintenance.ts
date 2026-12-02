import type { Logger } from '../log.ts';

const MAX_TIMER_MS = 2_147_483_647;

export function reportStorageError(log: Logger, message: string): void {
  try {
    log.error(message);
  } catch {
    // The log directory may be on the same unavailable filesystem.
    console.error(message);
  }
}

/** Runs one maintenance job at a time, including intervals longer than a Node timer. */
export function scheduleMaintenance(
  ms: number,
  task: () => unknown,
  what: string,
  log: Logger,
): () => void {
  let timer: NodeJS.Timeout;
  let stopped = false;
  let started = performance.now();
  const arm = (): void => {
    const remaining = ms - (performance.now() - started);
    timer = setTimeout(run, Math.max(1, Math.min(MAX_TIMER_MS, Math.ceil(remaining)))).unref();
  };
  const run = async (): Promise<void> => {
    if (stopped) return;
    if (performance.now() - started < ms) return arm();
    started = performance.now();
    try {
      await task();
    } catch (error) {
      reportStorageError(log, `${what} failed: ${String(error)}`);
    } finally {
      if (!stopped) arm();
    }
  };
  arm();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
