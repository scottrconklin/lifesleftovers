/**
 * For the scheduled sweeps, which run without Inngest steps: every run and every step is a billed
 * execution, so a sweep must cost one however much it finds (SPEC Decisions log). One failure
 * mustn't stop the rest, so every task is attempted and the run fails at the end. A retry repeats
 * the whole sweep, so every task must be safe to repeat.
 */
export function attempts() {
  const failures: unknown[] = [];

  async function run<T>(task: () => Promise<T>): Promise<T | undefined> {
    try {
      return await task();
    } catch (error) {
      failures.push(error);
      return undefined;
    }
  }

  return {
    run,
    /** Find the ids, then work through them one at a time. Returns how many were found. */
    async each(
      find: () => Promise<string[]>,
      work: (id: string) => Promise<unknown>,
    ): Promise<number> {
      const ids = (await run(find)) ?? [];
      for (const id of ids) await run(() => work(id));
      return ids.length;
    },
    /** Fail the run if anything failed, so it's retried and reported. */
    finish(): void {
      if (failures.length === 0) return;
      const [first] = failures;
      const reason = first instanceof Error ? first.message : String(first);
      throw new Error(`${failures.length} sweep task(s) failed; first: ${reason}`, {
        cause: first,
      });
    },
  };
}
