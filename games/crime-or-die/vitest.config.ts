/** Why it is like this, with the numbers: docs/testing.md. */
import { relative } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";
import { splitByTime, timeOf } from "./cli/split";
import times from "./test-times.json";

/** Files that put something else in the place of a module (`vi.mock`): those need a process of their own. */
const ALONE = ["src/room/noarms.test.ts"];

const nameOf = (file: TestSpecification) =>
  relative(import.meta.dirname, file.moduleId).replaceAll("\\", "/");

/** `--shard` gives every machine as much work, and not as many files. The slowest files go first. */
class ByTime extends BaseSequencer {
  override async shard(files: TestSpecification[]) {
    const { index, count } = this.ctx.config.shard ?? { index: 1, count: 1 };
    const mine = new Set(splitByTime(files.map(nameOf), times, count)[index - 1]);
    return files.filter((f) => mine.has(nameOf(f)));
  }
  override async sort(files: TestSpecification[]) {
    const alone = (f: TestSpecification) => Number(f.project.config.isolate);
    return [...files].sort(
      (a, b) => alone(b) - alone(a) || timeOf(nameOf(b), times) - timeOf(nameOf(a), times),
    );
  }
}

export default defineConfig({
  test: {
    sequence: { sequencer: ByTime },
    // Every town makes a lot that is thrown away at once. With more room for that, Node cleans up less often.
    execArgv: ["--max-semi-space-size=64", "--min-semi-space-size=32"],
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
