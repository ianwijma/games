// Run with `node --test scripts/refactor/suite.test.mjs`. In `npm run check` for as long as the tests of the cuts lean on it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const suite = new URL("./suite.mjs", import.meta.url).href;
/** How a test file ends that has this in it. */
function ends(body) {
  const text = `import { test } from "node:test";\nimport { describe } from "${suite}";\n${body}`;
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  const args = ["--input-type=module", "--test-reporter=tap", "-e", text];
  const { status, stdout } = spawnSync(process.execPath, args, { encoding: "utf8", env });
  return { status, tests: Number(/^# tests (\d+)/m.exec(stdout)?.[1]) };
}

test("a describe is green with its tests, and red when its body throws or waits", () => {
  const one = 'test("b", () => {});';
  assert.deepEqual(ends(`describe("a", () => { ${one} });`), { status: 0, tests: 1 });
  const throws = `describe("a", () => { ${one} throw new Error("no"); });`;
  assert.deepEqual(ends(throws), { status: 1, tests: 2 });
  assert.equal(ends(`describe("a", async () => { ${one} });`).status, 1);
});
