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

/** A rule of the job `what`, as it is written there. */
function rule(name) {
  const [, text] = workflow.match(new RegExp(`^ +${name}: '(.+)'$`, "m")) ?? [];
  assert.ok(text, `the rule ${name} was not found`);
  return new RegExp(text);
}
const [OWN, OTHERS] = [rule("OWN"), rule("OTHERS")];
/** Whether a change of this file starts the tests, as that job decides it. */
const starts = (file) => OWN.test(file) || !OTHERS.test(file);

test("no path filter decides: GitHub only looks at the first 300 files for that", () => {
  assert.doesNotMatch(workflow, /^ +paths(-ignore)?:/m);
});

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

test("so does what is there for every package, and what the workflow runs", () => {
  for (const file of [
    ...["package.json", "package-lock.json", "tsconfig.base.json", "packages/new/src/a.ts"],
    ...[".github/workflows/crime-or-die.yml", "scripts/scenes-compare.mjs"],
    // What chooses the tests, and the workflow that one of them plays.
    ...["scripts/tests-to-run.mjs", "scripts/check-structure.mjs", "scripts/test-times.mjs"],
    ".github/workflows/crime-or-die-pictures.yml",
  ]) {
    assert.ok(starts(file), file);
  }
});

test("the codemods have tests of their own, for who changes them", () => {
  assert.ok(workflow.includes("grep -q '^scripts/refactor/'"));
  assert.ok(existsSync(path.join(root, "scripts/refactor/codemods.test.mjs")));
  assert.ok(workflow.includes("node --test scripts/refactor/codemods.test.mjs"));
  assert.ok(!starts("scripts/refactor/shared/move.mjs"));
});

test("another game, a page of the site and the docs do not", () => {
  for (const file of [
    ...["games/roulette/src/game.ts", "games/crime-or-die-2/src/a.ts", "apps/web/app/page.tsx"],
    ...["docs/design.md", "packages/game/README.md", ".github/workflows/ci.yml"],
  ]) {
    assert.ok(!starts(file), file);
  }
});
