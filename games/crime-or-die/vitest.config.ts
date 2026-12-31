/** Why it is like this, with the numbers: docs/testing.md. */
import { relative } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";
import { BaseSequencer, type Reporter, type TestModule, type TestSpecification } from "vitest/node";
import { chosenOf, LONG, splitByTime, timeOf, warningsOf } from "./cli/split";
import list from "./test-times.json";

/** Files that put something else in the place of a module (`vi.mock`): those need a process of their own. */
const ALONE = ["src/room/noarms.test.ts"];

const times: Readonly<Record<string, number>> = list;
const nameOf = (file: { moduleId: string }) =>
  relative(import.meta.dirname, file.moduleId).replaceAll("\\", "/");

/** A pull request runs only the tests that can see what it changes: scripts/tests-to-run.mjs. Empty: all of them. */
const asked = process.env.TESTS_TO_RUN;
const onCI = process.env.GITHUB_ACTIONS === "true";
/** GitHub shows such a line under Annotations in the summary of the run, and in the Checks tab of the pull request. */
const warn = (text: string) => console.log(`::warning title=Test times of Crime or Die::${text}`);

/** `--shard` gives every machine as much work, and not as many files. The slowest files go first. */
class ByTime extends BaseSequencer {
  override async shard(files: TestSpecification[]) {
    const { index, count } = this.ctx.config.shard ?? { index: 1, count: 1 };
    const names = files.map(nameOf);
    // Every machine knows the whole list, so the first says it for all and it is there once.
    if (onCI && index === 1) for (const text of warningsOf(names, times, count)) warn(text);
    const chosen = chosenOf(names, asked);
    console.log(`Runs ${chosen.length} of ${names.length} test files, on ${count} machine(s)`);
    const mine = new Set(splitByTime(chosen, times, count)[index - 1]);
    return files.filter((f) => mine.has(nameOf(f)));
  }
  override async sort(files: TestSpecification[]) {
    const alone = (f: TestSpecification) => Number(f.project.config.isolate);
    return [...files].sort(
      (a, b) => alone(b) - alone(a) || timeOf(nameOf(b), times) - timeOf(nameOf(a), times),
    );
  }
}

/**
 * Prints how long every file kept its process busy, for scripts/test-times.mjs. The times that Vitest prints itself are
 * without loading the file, and many files make their city then: that was 13 to 22% of the time.
 */
class Clock implements Reporter {
  onTestRunEnd(files: readonly TestModule[]) {
    const seconds: Record<string, number> = {};
    for (const file of files) {
      const d = file.diagnostic();
      const all =
        d.environmentSetupDuration +
        d.prepareDuration +
        d.setupDuration +
        d.collectDuration +
        d.duration;
      const name = nameOf(file);
      seconds[name] = Math.round(all / 100) / 10;
      if (!(name in times) && seconds[name] > LONG)
        warn(`${name} is new and took ${seconds[name]} s. Cut it when it takes over ${LONG} s.`);
    }
    // Another line for a choice, so that scripts/test-times.mjs never takes such a run for one with every file.
    console.log(`Seconds per ${asked ? "chosen " : ""}file: ${JSON.stringify(seconds)}`);
  }
}

export default defineConfig({
  test: {
    sequence: { sequencer: ByTime },
    reporters: onCI ? [...configDefaults.reporters, new Clock()] : configDefaults.reporters,
    // Every town makes a lot that is thrown away at once. With more room for that, Node cleans up less often.
    execArgv: ["--max-semi-space-size=64", "--min-semi-space-size=32"],
    // A test that is the first to make a street takes 3 to 5 seconds, and on a busy machine over 10. The 5 seconds of Vitest itself made
    // such a test red without a mistake. A file that needs more says so itself, with `vi.setConfig`.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    projects: [
      {
        extends: true,
        // One process for many files, so the game is loaded and warm after the first.
        test: { name: "together", isolate: false, exclude: [...configDefaults.exclude, ...ALONE] },
      },
      { extends: true, test: { name: "alone", isolate: true, include: ALONE } },
    ],
  },
});
