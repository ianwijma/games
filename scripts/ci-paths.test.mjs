// Run with `npm run check` (or `node --test scripts/ci-paths.test.mjs`).
// A pull request that only changes what .github/workflows/crime-or-die.yml leaves out does not run the tests of Crime or
// Die. So nothing that the game is built from may be left out there.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const workflow = readFileSync(path.join(root, ".github/workflows/crime-or-die.yml"), "utf8");

/** Folder and dependencies of every package, by its name. */
const packages = new Map();
for (const group of ["apps", "packages", "games"]) {
  for (const name of readdirSync(path.join(root, group))) {
    const file = path.join(root, group, name, "package.json");
    if (!existsSync(file)) continue;
    const { name: id, dependencies, devDependencies } = JSON.parse(readFileSync(file, "utf8"));
    const needs = Object.keys({ ...dependencies, ...devDependencies });
    packages.set(id, { dir: `${group}/${name}`, needs });
  }
}

/** A package and all it is built from. */
function madeOf(id, seen = new Set()) {
  const own = packages.get(id);
  if (!own || seen.has(own.dir)) return seen;
  seen.add(own.dir);
  for (const other of own.needs) madeOf(other, seen);
  return seen;
}

/** Whether a change of this file starts the tests: the last line that fits decides, as on GitHub. */
function starts(file) {
  const lines = workflow.match(/ {4}paths:\n((?: {6}.*\n)+)/)?.[1] ?? "";
  let on = false;
  for (const [, not, glob] of lines.matchAll(/- "(!?)([^"]+)"/g)) {
    if (path.matchesGlob(file, glob)) on = not === "";
  }
  return on;
}

test("a change in anything Crime or Die is built from runs its tests", () => {
  const dirs = [...madeOf("@games/crime-or-die")];
  assert.ok(dirs.length > 8, "the packages were not found");
  for (const dir of dirs) {
    for (const file of ["src/index.ts", "src/engine.wasm", "package.json"]) {
      assert.ok(
        starts(`${dir}/${file}`),
        `Crime or Die uses ${dir}: take it off the list in .github/workflows/crime-or-die.yml`,
      );
    }
  }
});

test("so does what is there for every package, and the workflow itself", () => {
  for (const file of ["package.json", "tsconfig.base.json", "packages/new/src/a.ts"]) {
    assert.ok(starts(file), file);
  }
  assert.ok(starts(".github/workflows/crime-or-die.yml"));
});

test("another game, a page of the site and the docs do not", () => {
  for (const file of ["games/roulette/src/game.ts", "apps/web/app/page.tsx", "docs/design.md"]) {
    assert.ok(!starts(file), file);
  }
  assert.ok(!starts("package-lock.json"));
});
