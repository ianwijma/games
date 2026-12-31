// How Vitest runs a test for `town.mjs`: the same test again and again, each time with another mistake switched on. Only that uses this.
//
// `PLANT_TOWN` is a folder. With a `plan.json` in it a test plays its turns: a mistake each, and none first, last and after every 40.
// Without one every test runs once and says which mistakes made a difference on the spot. What it finds is one line of JSON for each test.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TestRunner } from "vitest";

const FOLDER = process.env.PLANT_TOWN;
/** After so many mistakes a test has to be green again without one. */
const CHECKS = 40;
const NONE = -1;

const at = join(FOLDER, "plan.json");
/** For every test the mistakes that it plays, by its number. */
const plan = existsSync(at) ? JSON.parse(readFileSync(at, "utf8")) : null;
/** One process for more files, that all load the same game. */
globalThis.planted ??= { on: NONE, met: new Set() };
globalThis.plantedSeen ??= new Set();
const { planted, plantedSeen: seen } = globalThis;

const tells = (line) => appendFileSync(join(FOLDER, "found.jsonl"), `${JSON.stringify(line)}\n`);
const nameOf = (test) => `${test.file.name} > ${test.name}`;

/** The turns of a test: none first, last and in between. */
export function turnsOf(mistakes, checks = CHECKS) {
  const turns = [NONE];
  for (const [n, k] of mistakes.entries()) {
    turns.push(k);
    if (n % checks === checks - 1) turns.push(NONE);
  }
  if (turns.at(-1) !== NONE) turns.push(NONE);
  return turns;
}
/**
 * What the turns say. A turn without a mistake that is red says that one before it left something behind. So all since the last green one
 * is worth nothing, and nothing after it either: `again` has to be asked in a process of its own.
 */
export function readTurns(turns, isRed) {
  const [kills, again] = [[], []];
  let since = [];
  for (const [n, k] of turns.entries()) {
    if (k !== NONE) since.push([k, isRed[n] === true]);
    else if (isRed[n] !== false) {
      again.push(...since.map(([one]) => one), ...turns.slice(n).filter((one) => one !== NONE));
      return { kills, again };
    } else {
      kills.push(...since.filter(([, red]) => red).map(([one]) => one));
      since = [];
    }
  }
  return { kills, again };
}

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
  onBeforeTryTask(test, options) {
    planted.on = this.turns[options.repeats] ?? NONE;
    // Whoever started this can see where it was when it does not end.
    if (planted.on !== NONE) writeFileSync(join(FOLDER, `now-${process.pid}`), String(planted.on));
    super.onBeforeTryTask(test, options);
  }
  async onAfterRetryTask(test, options) {
    await super.onAfterRetryTask(test, options);
    planted.on = NONE;
  }
  onAfterRunTask(test) {
    super.onAfterRunTask(test);
    planted.on = NONE;
    const isRed = [];
    for (const { state, repeatIndex } of test.result?.attempts ?? []) {
      isRed[repeatIndex] = state === "fail";
    }
    if (plan) {
      const { kills, again } = readTurns(this.turns, isRed);
      for (const k of kills) seen.add(k);
      tells({ name: nameOf(test), kills, again });
      // A mistake that is seen is what we want. So for Vitest all is well, and it prints and sends nothing.
      if (test.result) Object.assign(test.result, { state: "pass", errors: undefined, attempts: [] });
    } else {
      const { met } = planted;
      tells({ id: test.id, name: nameOf(test), isRed: isRed[0] !== false, met: [...met] });
    }
    planted.met = new Set();
  }
}
