// How Vitest runs a test for `town.mjs`: the same test again and again, each time with another mistake switched on. Only that uses this.
//
// `PLANT_TOWN` is a folder. With a `plan.json` in it a test plays its turns: see `turns.mjs`. Without one every test runs once and says
// which mistakes made a difference on the spot. What it finds is one line of JSON for each test.
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TestRunner, vi } from "vitest";
import { NONE, readTurns, turnsOf } from "./turns.mjs";

const FOLDER = process.env.PLANT_TOWN;
const at = join(FOLDER, "plan.json");
/** `plan`: for every test the mistakes that it plays, by its number. `checks`: after how many it is asked without one. */
const { plan, checks } = existsSync(at) ? JSON.parse(readFileSync(at, "utf8")) : {};
/** One process for more files, that all load the same game. `looks`: see `ASKS` in `plant.mjs`. */
globalThis.planted ??= { on: NONE, met: new Set(), looks: !plan };
globalThis.plantedSeen ??= new Set();
const { planted, plantedSeen: seen } = globalThis;

const tells = (line) => appendFileSync(join(FOLDER, "found.jsonl"), `${JSON.stringify(line)}\n`);
const nameOf = (test) => `${test.file.name} > ${test.name}`;

/**
 * Every spy holds on to what it was put on, and with that to a whole town. So those of a turn go after it. A test that needs those of the
 * turn before is red then without a mistake, and goes to a process of its own. What a file puts there for all of its tests stays.
 */
const spies = { ofFile: new Set(), ofTurn: null, last: new Set() };
const { spyOn } = vi;
vi.spyOn = (...all) => {
  const spy = spyOn(...all);
  if (!spies.ofTurn) spies.ofFile.add(spy);
  else if (!spies.ofFile.has(spy)) spies.ofTurn.add(spy);
  return spy;
};
/** Of the last turn. */
function dropsSpies() {
  // Only this one forgets them as well. The other way they are kept until the end of the file.
  if (spies.ofFile.size === 0) vi.restoreAllMocks();
  else for (const spy of spies.last) spy.mockRestore();
  spies.last = new Set();
}

export default class extends TestRunner {
  turns = [NONE];
  began = 0;

  onCollectStart(file) {
    // Vitest took all of them away after the file before.
    spies.ofFile.clear();
    super.onCollectStart?.(file);
  }
  async onBeforeRunTask(test) {
    // What ran since the last test: loading a file, and what goes before all tests of a group. No single test can play that.
    if (planted.met.size > 0) tells({ outside: [...planted.met] });
    planted.met = new Set();
    if (test.concurrent) throw new Error(`${nameOf(test)} runs beside another one`);
    const mine = (plan?.[test.id] ?? []).filter((k) => !seen.has(k));
    this.turns = plan ? turnsOf(mine, checks) : [NONE];
    // Nothing to play: then not at all.
    if (plan && mine.length === 0) test.mode = "skip";
    test.repeats = this.turns.length - 1;
    // One that counts what is asked is red while the other answers are worked out too. So it plays once more, without that.
    test.retry = plan ? 0 : 1;
    this.began = performance.now();
    await super.onBeforeRunTask(test);
  }
  async onBeforeTryTask(test, options) {
    // Without a pause every town of the turns before stays in memory.
    await new Promise((done) => setImmediate(done));
    planted.on = this.turns[options.repeats] ?? NONE;
    if (!plan) {
      planted.looks = options.retry === 0;
      // What it met the first time still counts: a file can remember an answer, and then it does not come there again.
      if (!planted.looks) dropsSpies();
    }
    // Whoever started this can see where it was when it does not end.
    const is = { on: planted.on, id: test.id, name: nameOf(test) };
    if (plan) writeFileSync(join(FOLDER, "now"), JSON.stringify(is));
    spies.ofTurn = new Set();
    super.onBeforeTryTask(test, options);
  }
  async onAfterRetryTask(test, options) {
    await super.onAfterRetryTask(test, options);
    planted.on = NONE;
    [spies.last, spies.ofTurn] = [spies.ofTurn ?? new Set(), null];
    if (plan) dropsSpies();
  }
  onAfterRunTask(test) {
    super.onAfterRunTask(test);
    planted.on = NONE;
    // Of a test that played twice the last time counts.
    const isRed = [];
    for (const { state, repeatIndex } of test.result?.attempts ?? []) {
      isRed[repeatIndex] = state === "fail";
    }
    if (plan) {
      // Loading the next file can take longer than a turn may.
      rmSync(join(FOLDER, "now"), { force: true });
      const { kills, again } = readTurns(this.turns, isRed);
      for (const k of kills) seen.add(k);
      tells({ id: test.id, name: nameOf(test), kills, again });
      // A mistake that is seen is what we want. So for Vitest all is well, and it prints and sends nothing.
      if (test.result)
        Object.assign(test.result, { state: "pass", errors: undefined, attempts: [] });
    } else {
      const is = { id: test.id, file: test.file.name, name: nameOf(test) };
      const took = performance.now() - this.began;
      const counts = !planted.looks;
      tells({ ...is, isRed: isRed[0] !== false, met: [...planted.met], counts, took });
      planted.looks = true;
    }
    planted.met = new Set();
  }
}
