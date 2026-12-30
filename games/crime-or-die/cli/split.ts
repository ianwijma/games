/** Which machine of CI runs which test files: see `vitest.config.ts` and docs/testing.md. */

/** Seconds of a file that is not in `test-times.json`: it is new, or quick. */
const QUICK = 3;

export type Times = Readonly<Record<string, number>>;
export const timeOf = (name: string, times: Times): number => times[name] ?? QUICK;

/**
 * Splits files so that every part takes about as long. The slowest file goes first, each to the part with the least to do.
 * Every machine works this out by itself, so it only follows from the names and the times, never from the order they came in.
 */
export function splitByTime(names: readonly string[], times: Times, count: number): string[][] {
  const parts = Array.from({ length: count }, () => ({ seconds: 0, names: [] as string[] }));
  const slowest = [...names].sort(
    (a, b) => timeOf(b, times) - timeOf(a, times) || (a < b ? -1 : a > b ? 1 : 0),
  );
  for (const name of slowest) {
    const part = parts.reduce((least, p) => (p.seconds < least.seconds ? p : least));
    part.seconds += timeOf(name, times);
    part.names.push(name);
  }
  return parts.map((p) => p.names);
}
