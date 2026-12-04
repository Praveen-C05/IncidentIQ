export interface DependencyHealthCheck {
  status: 'up' | 'down';
  latencyMs?: number;
  error?: string;
}

/**
 * Races a health probe against a bounded timeout and cleans up the timer.
 */
export async function withHealthTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string,
): Promise<T> {
  // Prevent late unhandled rejections if the timeout wins the race.
  operation.catch(() => undefined);

  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
