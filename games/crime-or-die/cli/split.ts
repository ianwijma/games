/** Which machine of CI runs which test files: see `vitest.config.ts` and docs/testing.md. Imports nothing: scripts/test-times.mjs reads it too. */

/** Seconds of a file that is not in `test-times.json`: nobody timed it yet. */
const NEW = 3;
/** Test files at the same time on one machine. */
const WORKERS = 3;
/** Seconds: a file that takes longer is worth cutting, and parts further apart than this are worth new times. */
export const LONG = 60;

/** How many machines CI uses. `workflow`: the text of .github/workflows/crime-or-die.yml, the only place that says it. */
export function machinesIn(workflow: string): number {
  const list = workflow.match(/^ +part: \$\{\{ .* \|\| '\[([\d, ]+)\]'\) \}\}$/m)?.[1] ?? "";
  const parts = list.split(",").map(Number);
  if (parts.some((part, i) => part !== i + 1))
    throw new Error("No list `part: … || '[1, 2, …]'` in .github/workflows/crime-or-die.yml");
  return parts.length;
}

/**
 * Of all test files those that a pull request runs. `asked`: what scripts/tests-to-run.mjs chose, as JSON. Empty is all of them.
 * One that is not there means that the two do not see the same files, and then nobody knows what is skipped.
 */
export function chosenOf(names: readonly string[], asked: string | undefined): readonly string[] {
  if (!asked) return names;
  const chosen: string[] = JSON.parse(asked);
  const today = new Set(names);
  const gone = chosen.filter((name) => !today.has(name));
  if (!chosen.length || gone.length)
    throw new Error(`Asked to run ${gone.join(", ") || "nothing"}, and there is no such test file`);
  return chosen;
}

/** The test files that Vitest runs, by name. */
export const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;

export type Times = Readonly<Record<string, number>>;
export const timeOf = (name: string, times: Times): number => times[name] ?? NEW;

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

/** Seconds that a machine needs for its part, by the list. Never less than its slowest file. */
export function secondsOf(part: readonly string[], times: Times): number {
  const all = part.map((name) => timeOf(name, times));
  return Math.round(Math.max(all.reduce((sum, s) => sum + s, 0) / WORKERS, ...all, 0));
}

/** What is wrong with the list, for a person to read. `names`: all test files of today. */
export function warningsOf(names: readonly string[], times: Times, count: number): string[] {
  const today = new Set(names);
  const fresh = names.filter((name) => !(name in times)).sort();
  const gone = Object.keys(times).filter((name) => !today.has(name));
  const long = names.filter((name) => timeOf(name, times) > LONG).sort();
  const parts = splitByTime(names, times, count).map((part) => secondsOf(part, times));
  const found: string[] = [];
  if (fresh.length)
    found.push(`Not in test-times.json, so each counts as ${NEW} s: ${fresh.join(", ")}`);
  if (gone.length) found.push(`In test-times.json, but there is no such file: ${gone.join(", ")}`);
  if (long.length)
    found.push(
      `Over ${LONG} s, so cut them: ${long.map((name) => `${name} (${timeOf(name, times)} s)`).join(", ")}`,
    );
  if (Math.max(...parts) - Math.min(...parts) > LONG)
    found.push(`The parts are over ${LONG} s apart by the list: ${parts.join(", ")} s`);
  return found;
}
