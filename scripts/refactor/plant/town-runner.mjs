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
/** For every test the mistakes that it plays, by its number. */
const plan = existsSync(at) ? JSON.parse(readFileSync(at, "utf8")) : null;
/** One process for more files, that all load the same game. */
globalThis.planted ??= { on: NONE, met: new Set() };
globalThis.plantedSeen ??= new Set();
const { planted, plantedSeen: seen } = globalThis;

const tells = (line) => appendFileSync(join(FOLDER, "found.jsonl"), `${JSON.stringify(line)}\n`);
const nameOf = (test) => `${test.file.name} > ${test.name}`;

export default class extends TestRunner {
  turns = [NONE];

  async onBeforeRunTask(test) {
    // What ran since the last test: loading a file, and what goes before all tests of a group. No single test can play that.
    if (planted.met.size > 0) tells({ outside: [...planted.met] });
    planted.met = new Set();
    if (test.concurrent) throw new Error(`${nameOf(test)} runs beside another one`);
    const mine = (plan?.[test.id] ?? []).filter((k) => !seen.has(k));
    this.turns = plan ? turnsOf(mine) : [NONE];
    // Nothing to play: then not at all.
    if (plan && mine.length === 0) test.mode = "skip";
    test.repeats = this.turns.length - 1;
    await super.onBeforeRunTask(test);
  }
  async onBeforeTryTask(test, options) {
    // Without a pause every town of the turns before stays in memory.
    await new Promise((done) => setImmediate(done));
    planted.on = this.turns[options.repeats] ?? NONE;
    // Whoever started this can see where it was when it does not end.
    if (plan) writeFileSync(join(FOLDER, "now"), `${planted.on} ${nameOf(test)}`);
    super.onBeforeTryTask(test, options);
  }
  async onAfterRetryTask(test, options) {
    await super.onAfterRetryTask(test, options);
    planted.on = NONE;
    // Every spy holds on to what it was put on, and with that to a whole town. A test that needs those of the turn before is red then
    // without a mistake, and goes to a process of its own.
    if (plan) vi.restoreAllMocks();
  }
  onAfterRunTask(test) {
    super.onAfterRunTask(test);
    planted.on = NONE;
    const isRed = [];
    for (const { state, repeatIndex } of test.result?.attempts ?? []) {
      isRed[repeatIndex] = state === "fail";
    }
    if (plan) {
      // Loading the next file can take longer than a turn may.
      rmSync(join(FOLDER, "now"), { force: true });
      const { kills, again } = readTurns(this.turns, isRed);
      for (const k of kills) seen.add(k);
      tells({ name: nameOf(test), kills, again });
      // A mistake that is seen is what we want. So for Vitest all is well, and it prints and sends nothing.
      if (test.result)
        Object.assign(test.result, { state: "pass", errors: undefined, attempts: [] });
    } else {
      const { met } = planted;
      tells({ id: test.id, name: nameOf(test), isRed: isRed[0] !== false, met: [...met] });
    }
    planted.met = new Set();
  }
}
