// Runs every test of the scripts: each `*.test.mjs` in this folder and in those below. `npm run check` calls it, so a new test
// needs no line anywhere.
//
//   node scripts/run-tests.mjs            all of them
//   node scripts/run-tests.mjs refactor   only those in that folder
//
// It looks for them itself, because `node --test "scripts/**/*.test.mjs"` is green when it finds nothing.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const folder = path.join(import.meta.dirname, process.argv[2] ?? "");
const tests = readdirSync(folder, { recursive: true })
  .filter((file) => file.endsWith(".test.mjs"))
  .sort()
  .map((file) => path.relative(process.cwd(), path.join(folder, file)));
if (tests.length === 0) {
  console.error(`There are no tests in ${folder}`);
  process.exit(1);
}
const { status } = spawnSync(process.execPath, ["--test", ...tests], { stdio: "inherit" });
// Without a status something stopped it halfway.
process.exit(status ?? 1);
