// For `card-tape.mjs`: Vitest with only `plays.mjs`, in one process, and without a cache on disk.
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const game = join(import.meta.dirname, "../../../games/crime-or-die");
const { defineConfig } = await import(
  pathToFileURL(createRequire(join(game, "package.json")).resolve("vitest/config")).href
);

export default defineConfig({
  root: import.meta.dirname,
  test: {
    include: ["plays.mjs"],
    fsModuleCache: false,
    maxWorkers: 1,
    disableConsoleIntercept: true,
    execArgv: ["--max-semi-space-size=64", "--min-semi-space-size=32"],
  },
});
