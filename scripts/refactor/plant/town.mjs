// Asks tests about many mistakes at once. Vitest starts twice: first every test says which mistakes make a difference in it, and then each
// plays with only those, one after the other. So the city is made once, and a mistake costs as long as the test itself.
//
// Some cannot be asked like that: what runs while a file loads, what a mistake left behind for the ones after it, and one that breaks the
// process. Those are in `alone`, and `testsWith` in `plant.mjs` asks them in a process of their own.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NONE } from "./turns.mjs";

const fail = (why) => {
  throw new Error(why);
};
/** Seconds that one test may take with one mistake. After that it does not end. */
const SECONDS = 90;
/** So often may the process break before somebody has to look why. */
const MOST_BREAKS = 8;

/** Vitest with these tests. `isStuck`: asked every second, and then it stops all that it started. */
function plays(root, tests, env, isStuck) {
  const config = join(import.meta.dirname, "../plant-tests.config.mjs");
  return new Promise((done, fails) => {
    const ran = spawn(
      "npx",
      ["vitest", "run", "--config", config, "--root", root, "--maxWorkers=1", ...tests],
      // A group of its own: the process with the test in it goes on for ever, also when Vitest is gone.
      { cwd: root, env: { ...process.env, ...env }, detached: true },
    );
    let said = "";
    for (const pipe of [ran.stdout, ran.stderr]) pipe.on("data", (more) => (said += more));
    let wasStuck = false;
    const watch = setInterval(() => {
      if (wasStuck || !isStuck()) return;
      wasStuck = true;
      process.kill(-ran.pid, "SIGKILL");
    }, 1000);
    ran.on("error", fails);
    ran.on("close", (status) => {
      clearInterval(watch);
      done({ status, wasStuck, said: said.slice(-3000) });
    });
  });
}

/**
 * `mistakes`: the numbers to ask about. Gives `seen`, by which test, and `alone`: what has to be asked in a process of its own.
 * What is in neither, none of these tests sees.
 */
export async function townSees({ file, names, tests, mistakes, root, seconds = SECONDS }) {
  for (const one of tests) if (!existsSync(join(root, one))) fail(`There is no ${one}`);
  const folder = mkdtempSync(join(tmpdir(), "plant-"));
  const [found, now] = ["found.jsonl", "now"].map((name) => join(folder, name));
  const env = {
    ...{ PLANT: String(NONE), PLANT_IN: file, PLANT_NAMES: names.join(","), PLANT_ROOT: root },
    PLANT_TOWN: folder,
  };
  // Every turn writes that file when it begins.
  const isStuck = () => existsSync(now) && Date.now() - statSync(now).mtimeMs > seconds * 1000;
  const run = async () => {
    for (const one of [found, now]) rmSync(one, { force: true });
    const ran = await plays(root, tests, env, isStuck);
    const lines = existsSync(found) ? readFileSync(found, "utf8").split("\n").filter(Boolean) : [];
    return { ...ran, lines: lines.map((line) => JSON.parse(line)) };
  };
  try {
    const { status, said, lines } = await run();
    const all = lines.filter((line) => line.id !== undefined);
    if (all.length === 0) fail(`No test ran: ${said}`);
    const red = all.find((line) => line.isRed);
    if (red) fail(`The tests are red without a mistake: ${red.name}`);
    if (status !== 0) fail(`The tests stopped: ${said}`);

    const isAsked = new Set(mistakes);
    const alone = new Set(
      lines.flatMap((line) => line.outside ?? []).filter((k) => isAsked.has(k)),
    );
    const [seen, broke] = [new Map(), new Set()];
    for (;;) {
      const left = all.map(({ id, met }) => [
        id,
        met.filter((k) => isAsked.has(k) && !seen.has(k) && !broke.has(k)),
      ]);
      writeFileSync(join(folder, "plan.json"), JSON.stringify(Object.fromEntries(left)));
      const turns = await run();
      for (const { name, kills = [], again = [] } of turns.lines) {
        for (const k of kills) if (!seen.has(k)) seen.set(k, name);
        for (const k of again) alone.add(k);
      }
      if (turns.status === 0) break;
      const [, at, name] = existsSync(now)
        ? /^(-?\d+) ([\s\S]*)$/.exec(readFileSync(now, "utf8"))
        : fail(`The tests stopped: ${turns.said}`);
      const k = Number(at);
      if (k === NONE) fail(`It stops without a mistake, in ${name}: ${turns.said}`);
      if (turns.wasStuck) seen.set(k, `${name}: it does not end`);
      // Out of memory, for one. That can be because of all that went before it, so it says nothing of this one.
      else if (broke.add(k).size > MOST_BREAKS) fail(`It breaks again and again: ${turns.said}`);
    }
    for (const k of broke) alone.add(k);
    for (const k of seen.keys()) alone.delete(k);
    return { seen, alone: [...alone], many: all.length, broke: broke.size };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
