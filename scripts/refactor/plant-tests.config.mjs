// The tests of Crime or Die with one planted mistake: only `plant.mjs` uses this. No cache on disk, or a mistake stays for the next run.
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { planting } from "./plant.mjs";

const game = join(import.meta.dirname, "../../games/crime-or-die");
const { defineConfig } = await import(
  pathToFileURL(createRequire(join(game, "package.json")).resolve("vitest/config")).href
);

const { PLANT_IN, PLANT_NAMES, PLANT_ROOT } = process.env;

export default defineConfig({
  root: PLANT_ROOT,
  plugins: [planting(PLANT_IN, PLANT_NAMES.split(","), PLANT_ROOT)],
  test: {
    fsModuleCache: false,
    isolate: false,
    execArgv: ["--max-semi-space-size=64", "--min-semi-space-size=32"],
  },
});
