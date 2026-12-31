// SCRATCH, part K5. The tests of Crime or Die with one mistake of `plant-page.mjs`, without a cache on disk.
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { plantingPage } from "./plant-page.mjs";

const game = join(import.meta.dirname, "../../games/crime-or-die");
const { defineConfig } = await import(
  pathToFileURL(createRequire(join(game, "package.json")).resolve("vitest/config")).href
);

export default defineConfig({
  root: game,
  plugins: [plantingPage()],
  test: {
    fsModuleCache: false,
    isolate: false,
    execArgv: ["--max-semi-space-size=64", "--min-semi-space-size=32"],
  },
});
