// Run with `node --test scripts/refactor/plant/alone.test.mjs`. In `npm run check` for as long as the cuts lean on it.
//
// Real runs of Vitest, on the tiny files in `planted/`.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { planted } from "../plant.mjs";
import { byTests, testsWith } from "./alone.mjs";

const root = join(import.meta.dirname, "../planted");
const mistakesIn = (file, names) => {
  const { all } = planted(readFileSync(join(root, "src", file), "utf8"), names);
  const at = (was, what) => {
    const k = all.findIndex((m) => m.was === was && m.what === what);
    assert.notEqual(k, -1, `${was} -> ${what}`);
    return k;
  };
  return { all, at };
};

test("a real run of Vitest sees the mistake that a test is about, and no other", async () => {
  const names = ["MOST", "most", "least"];
  const { at } = mistakesIn("tiny.ts", names);
  const isSeenBy = await testsWith("tiny.ts", names, ["src/tiny.test.ts"], { root });
  assert.equal(await isSeenBy(at("n > MOST", "false")), "test: it stops at three");
  assert.equal(await isSeenBy(at("3", "(3 * 1.3)")), "test: it stops at three");
  assert.equal(await isSeenBy(at("n < 0 ? 0 : n", "(n)")), undefined);
  const others = (file) => testsWith("tiny.ts", names, [file], { root });
  await assert.rejects(others("src/red.test.ts"), /red without/);
  await assert.rejects(others("src/none.test.ts"), /There is no/);
});
test("one that never ends or breaks the process is seen, and then it goes on", async () => {
  const names = ["counts", "breaks", "ends"];
  const { at } = mistakesIn("keeps.ts", names);
  const tests = ["src/keeps.test.ts"];
  const isSeenBy = await testsWith("keeps.ts", names, tests, { root, least: 4 });
  assert.match(await isSeenBy(at("k += 1;", "(gone)")), /they do not end in \d+ seconds/);
  assert.match(await isSeenBy(at("n > LAST", "true")), /the process breaks/);
  assert.equal(await isSeenBy(at("n === LAST", "(n !== LAST)")), "test: it knows the last one");
  await isSeenBy(-1);
});

/** `byTests` with a tiny file. `isOf`: about which mistakes. */
async function asks(file, names, tests, isFast, isOf = () => true) {
  const { all, at } = mistakesIn(file, names);
  const asked = [...all.keys()].filter((k) => isOf(all[k]));
  const how = { file, names, tests, asked, all, root, isFast };
  return { at, ...(await byTests({ ...how, say: String, tells: () => {} })) };
}
test("a constant at the top is asked on its own, and what nobody sees says why", async () => {
  const names = ["MOST", "most", "least"];
  const { at, seen, whyNot } = await asks("tiny.ts", names, ["src/tiny.test.ts"], true);
  assert.ok(seen.has(at("3", "(3 * 1.3)")) && seen.has(at("n > MOST", "false")));
  const [matters, never] = [at("n < 0 ? 0 : n", "(n)"), at("n < 0 ? 0 : n", "(0)")];
  assert.ok(!seen.has(matters) && !seen.has(never));
  assert.match(whyNot(matters), /the same in 1 of the tests/);
  assert.equal(whyNot(never), "in no test it matters");
});
test("what a file remembers hides a mistake, until it is asked on its own", async () => {
  const isOf = ({ was }) => was === "n * 3";
  for (const isFast of [true, false]) {
    const { at, seen } = await asks("sticks.ts", ["far"], ["src/sticks.test.ts"], isFast, isOf);
    assert.equal(seen.has(at("n * 3", "(n / 3)")), !isFast);
  }
});
test("when it stops halfway, what was asked at once still counts", async () => {
  const tests = ["src/tiny.test.ts", "src/once.test.ts"];
  const { at, seen, whyNot, stopped } = await asks("tiny.ts", ["MOST", "most"], tests, true);
  assert.match(stopped, /red without a mistake: it is not alone/);
  assert.ok(seen.has(at("n > MOST", "false")) && !seen.has(at("3", "(3 * 1.3)")));
  assert.match(whyNot(at("3", "(3 * 1.3)")), /it stopped/);
});
test("whoever is stuck or stops the planter stops all that it started", async () => {
  const folder = mkdtempSync(join(tmpdir(), "plant-test-"));
  const isThere = (pid) => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  const goes = async (pid) => {
    for (let n = 0; n < 50 && isThere(pid); n++) await wait(100);
    return !isThere(pid);
  };
  try {
    for (const [how, code] of [
      ["stuck", 7],
      ["SIGINT", 130],
      ["SIGTERM", 143],
    ]) {
      const to = join(folder, how);
      const own = spawn(process.execPath, [join(root, "hangs.mjs"), to, how], { stdio: "ignore" });
      const ends = once(own, "exit");
      for (let n = 0; n < 100 && !existsSync(to); n++) await wait(100);
      await wait(100);
      const pid = Number(readFileSync(to, "utf8"));
      assert.ok(pid > 0);
      if (how !== "stuck") {
        assert.ok(isThere(pid), "it goes on for ever");
        own.kill(how);
      }
      assert.equal((await ends)[0], code, how);
      assert.ok(await goes(pid), `${how}: nothing is left`);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
