// The tests of Crime or Die with one planted mistake: only `plant.mjs` uses this. No cache on disk, or a mistake stays for the next run.
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { planting } from "./plant.mjs";

const game = join(import.meta.dirname, "../../games/crime-or-die");
const { defineConfig } = await import(
  pathToFileURL(createRequire(join(game, "package.json")).resolve("vitest/config")).href
);

const { PLANT_IN, PLANT_NAMES, PLANT_ROOT, PLANT_TOWN } = process.env;
/** Only what went wrong outside of a test, such as in an `afterAll`: `town.mjs` shows the end of what is printed. */
const why = {
  onTestRunEnd(files, errors) {
    const inside = files.flatMap((f) => [f, ...f.children.allSuites()]).flatMap((s) => s.errors());
    for (const { message, stack } of [...errors, ...inside]) console.error(stack ?? message);
  },
};
/** For `plant/town.mjs`: every test plays many mistakes, and says itself what it found. */
const TOWN = { runner: join(import.meta.dirname, "plant/town-runner.mjs"), reporters: [why] };

export default defineConfig({
  root: PLANT_ROOT,
  plugins: [planting(PLANT_IN, PLANT_NAMES.split(","), PLANT_ROOT)],
  test: {
    fsModuleCache: false,
    isolate: false,
    // As in the config of the game. A test that is only slow, because the machine is busy, does not see a mistake.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    ...(PLANT_TOWN && TOWN),
    execArgv: ["--max-semi-space-size=64", "--min-semi-space-size=32"],
  },
});
