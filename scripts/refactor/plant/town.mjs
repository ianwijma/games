// Asks tests about many mistakes at once. Vitest starts three times. First every test says which mistakes make a difference in it. Then
// each plays with only those, one after the other, so the city is made once and a mistake costs as long as the test itself. Last, each
// mistake that was red plays once more, right after a green turn without one: red can also come from the mistake before it, or from a
// machine that was busy. Only what is red again is seen.
//
// Some cannot be asked like that: what runs while a file loads, what a mistake left behind for the ones after it, what is red only once,
// and one that breaks the process. Those are in `alone`, and `alone.mjs` asks them in a process of their own.
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makesFolder, playsTests } from "./group.mjs";
import { CHECKS, NONE } from "./turns.mjs";

const fail = (why) => {
  throw new Error(why);
};
/** Seconds that one test may take with one mistake. After that it does not end. */
const SECONDS = 90;
/** So often may the process break before somebody has to look why. */
const MOST_BREAKS = 8;

/**
 * Whether the turn that wrote this file is busy for more than so many seconds. Every turn writes it when it begins, and takes it away when
 * it ends. That can be right now, so it looks only once. `look`: for the test of this.
 */
export function takesTooLong(file, seconds, look = statSync) {
  const turn = look(file, { throwIfNoEntry: false });
  return turn !== undefined && Date.now() - turn.mtimeMs > seconds * 1000;
}

/**
 * `mistakes`: the numbers to ask about. Gives `seen`, by which test, and `alone`: what has to be asked in a process of its own.
 * What is in neither, none of these tests sees. `met`: in how many tests each makes a difference on the spot. `tells`: gets a line while
 * it is busy.
 */
export async function townSees(how) {
  const { file, names, tests, mistakes, root, seconds = SECONDS, tells = () => {} } = how;
  for (const one of tests) if (!existsSync(join(root, one))) fail(`There is no ${one}`);
  const { folder, drops } = makesFolder();
  const [found, now] = ["found.jsonl", "now"].map((name) => join(folder, name));
  const env = {
    ...{ PLANT: String(NONE), PLANT_IN: file, PLANT_NAMES: names.join(","), PLANT_ROOT: root },
    PLANT_TOWN: folder,
  };
  const isStuck = () => takesTooLong(now, seconds);
  const run = async (files) => {
    for (const one of [found, now]) rmSync(one, { force: true });
    const ran = await playsTests(root, files, env, isStuck, ["--maxWorkers=1"]);
    const lines = existsSync(found) ? readFileSync(found, "utf8").split("\n").filter(Boolean) : [];
    return { ...ran, lines: lines.map((line) => JSON.parse(line)) };
  };
  try {
    const { status, said, lines } = await run(tests);
    const all = lines.filter((line) => line.id !== undefined);
    if (all.length === 0) fail(`No test ran: ${said}`);
    const red = all.find((line) => line.isRed);
    if (red) fail(`The tests are red without a mistake: ${red.name}`);
    if (status !== 0) fail(`The tests stopped with ${status}: ${said}`);

    const isAsked = new Set(mistakes);
    const met = new Map();
    for (const k of all.flatMap((line) => line.met)) met.set(k, (met.get(k) ?? 0) + 1);
    const alone = new Set(
      lines.flatMap((line) => line.outside ?? []).filter((k) => isAsked.has(k)),
    );
    const turnsIn = (line) => line.met.filter((k) => isAsked.has(k)).length;
    const [most, long] = all.reduce(
      ([many, ms], line) => [many + turnsIn(line), ms + turnsIn(line) * line.took],
      [0, 0],
    );
    tells(
      `${all.length} tests. One turn for each mistake that matters there: ${most} at most, and ${Math.ceil(long / 60_000)} minutes.`,
    );
    const counts = all.filter((line) => line.counts).map(({ name }) => name);
    if (counts.length > 0) {
      tells(`These count what is asked, so all that they come by has a turn: ${counts.join(", ")}`);
    }
    const [seen, broke] = [new Map(), new Set()];
    /** Every test plays what `wants` gives for it, and after a break once more without what broke it. `sees`: gets each that is red. */
    const plays = async (wants, checks, sees) => {
      for (;;) {
        const left = all
          .map((line) => [line, wants(line).filter((k) => isAsked.has(k) && !broke.has(k))])
          .filter(([, mine]) => mine.length > 0);
        if (left.length === 0) return;
        const plan = Object.fromEntries(left.map(([{ id }, mine]) => [id, mine]));
        writeFileSync(join(folder, "plan.json"), JSON.stringify({ checks, plan }));
        const files = new Set(left.map(([line]) => line.file));
        const turns = await run([...files]);
        for (const { id, name, kills = [], again = [] } of turns.lines) {
          for (const k of kills) sees(k, id, name);
          for (const k of again) alone.add(k);
        }
        if (turns.status === 0) return;
        const { on, id, name } = existsSync(now)
          ? JSON.parse(readFileSync(now, "utf8"))
          : fail(`The tests stopped: ${turns.said}`);
        if (on === NONE) fail(`It stops without a mistake, in ${name}: ${turns.said}`);
        if (turns.wasStuck) sees(on, id, `${name}: it does not end`);
        // Out of memory, for one. That can be because of all that went before it, so it says nothing of this one.
        else if (broke.add(on).size > MOST_BREAKS) fail(`It breaks again and again: ${turns.said}`);
      }
    };

    /** Which test was red with a mistake, the first time. */
    const reds = new Map();
    await plays(
      (line) => line.met.filter((k) => !reds.has(k)),
      CHECKS,
      (k, id) => reds.has(k) || reds.set(k, id),
    );
    await plays(
      (line) => [...reds.keys()].filter((k) => reds.get(k) === line.id && !seen.has(k)),
      1,
      (k, _, name) => seen.set(k, name),
    );
    for (const k of [...reds.keys(), ...broke]) alone.add(k);
    for (const k of seen.keys()) alone.delete(k);
    return { seen, alone: [...alone], met, many: all.length, broke: broke.size };
  } finally {
    drops();
  }
}
