// What tests see of planted mistakes: all at once where that can be, see `town.mjs`, and the rest in a process of their own for each.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { makesFolder, playsTests } from "./group.mjs";
import { townSees } from "./town.mjs";

const GAME = join(import.meta.dirname, "../../../games/crime-or-die");
const fail = (why) => {
  throw new Error(why);
};
/** Seconds that the tests may always take with one mistake. More when they need more without any: then `SLOWER` times that. */
const [LEAST, SLOWER] = [90, 3];

/**
 * Asks tests about the mistakes `asked` of `all`. `say` writes one down, and `isFast` leaves out the last look at what no test saw.
 * Gives which are seen, and for one that is not `whyNot`. `stopped`: why it could not ask all of them.
 */
export async function byTests({ file, names, tests, asked, all, say, isFast, root = GAME, tells }) {
  const how = { file, names, tests, mistakes: asked, root, tells };
  const { seen, alone, met, many, broke } = await townSees(how);
  if (broke > 0) tells(`The process broke ${broke} times: those are asked again, one by one.`);
  for (const [k, by] of seen) tells(`a test  ${say(k)}  (${by})`);
  // A constant at the top is there before any test begins, so no test can say whether it matters.
  const atLoad = asked.filter((k) => all[k].atLoad && !all[k].isLater && !seen.has(k));
  const first = new Set([...alone, ...atLoad]);
  // What a file remembers from the test before hides a mistake, and in a process of its own nothing is remembered.
  const doubted = asked.filter((k) => met.has(k) && !seen.has(k) && !first.has(k));
  const rest = [...first, ...(isFast ? [] : doubted)];
  tells(
    `${many} tests see ${seen.size} at once. Each in a process of its own: ${rest.length}, of which ${rest.length - first.size} because no test saw them`,
  );
  const isAlone = new Set(rest);
  let stopped;
  if (rest.length > 0) {
    try {
      const isSeenBy = await testsWith(file, names, tests, { root });
      for (const k of rest) {
        const by = await isSeenBy(k);
        if (!by) continue;
        seen.set(k, by);
        tells(`a test  ${say(k)}  (${by})`);
      }
      // Once more without any, or the last ones could be red because of something else.
      await isSeenBy(-1);
    } catch (error) {
      // What was asked at once still counts, and the scenes can play.
      stopped = error.message;
      for (const k of rest) seen.delete(k);
      tells(`IT STOPPED, so all ${rest.length} of those count as missed: ${stopped}`);
    }
  }
  const whyNot = (k) => {
    if (stopped && isAlone.has(k)) return "nobody knows: it stopped";
    const many = met.get(k) ?? 0;
    if (many > 0) return `the same in ${many} of the tests, where it does matter`;
    return isAlone.has(k) ? "the same in a process of its own" : "in no test it matters";
  };
  return { seen: new Set(seen.keys()), whyNot, stopped };
}

/**
 * Asks these tests about one mistake after the other: the first test that fails with it, two times, or nothing. Tests that do not end or a process
 * that breaks see it as well. They run without any first, after each of those two, and for -1, and have to be green then. `root`: the
 * folder with `src/` in it.
 */
export async function testsWith(file, names, tests, { root = GAME, least = LEAST } = {}) {
  for (const one of tests) if (!existsSync(join(root, one))) fail(`There is no ${one}`);
  let limit = Infinity;
  const run = async (k) => {
    const env = {
      ...{ PLANT: String(k), PLANT_IN: file, PLANT_NAMES: names.join(","), PLANT_ROOT: root },
      // Nobody asks here which mistakes matter.
      PLANT_LOOKS: "0",
    };
    // Vitest writes what it found to a file, and not to what it prints.
    const { folder, drops } = makesFolder();
    const to = join(folder, "tests.json");
    const began = performance.now();
    const seconds = () => (performance.now() - began) / 1000;
    try {
      const more = ["--maxWorkers=2", "--bail=1", "--reporter=json", `--outputFile=${to}`];
      const ran = await playsTests(root, tests, env, () => seconds() > limit, more);
      if (ran.wasStuck) return { stops: `they do not end in ${Math.round(limit)} seconds` };
      const breaks = `the process breaks with ${ran.status}: ${ran.said.trim().slice(-300)}`;
      if (!existsSync(to)) return { stops: breaks };
      const says = JSON.parse(readFileSync(to, "utf8"));
      const red = says.testResults.filter(({ status }) => status === "failed");
      const [first] = red.flatMap((f) => f.assertionResults.filter((t) => t.status === "failed"));
      if (first) return { why: first.title };
      if (red[0]) return { why: `a file does not load: ${red[0].message}` };
      if (ran.status !== 0) return { stops: breaks };
      return { many: says.numPassedTests, took: seconds() };
    } finally {
      drops();
    }
  };
  const clean = async () => {
    const { why, stops, many, took } = await run(-1);
    if (why ?? stops) fail(`The tests are red without a mistake: ${why ?? stops}`);
    if (many === 0) fail("There is no test in there");
    return { many, took };
  };
  const usual = await clean();
  limit = Math.max(least, SLOWER * usual.took);
  return async (k) => {
    if (k === -1) return void (await clean());
    const first = await run(k);
    // Red once can be a busy machine. What does not end or breaks has a run without a mistake after it.
    const { why, stops, many } = first.why ? await run(k) : first;
    if (stops) {
      // The machine can be full or out of memory. Then it stops here, and not one mistake after the other is called seen.
      await clean();
      return stops;
    }
    if (why) return `test: ${why}`;
    if (many !== usual.many) fail(`${many} tests ran with this mistake, and ${usual.many} without`);
    return undefined;
  };
}
