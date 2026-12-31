// Asks tests about many mistakes at once. Vitest starts twice: first every test says which mistakes make a difference in it, and then each
// plays with only those, one after the other. So the city is made once, and a mistake costs as long as the test itself.
//
// Some cannot be asked like that: what runs while a file loads, and what a mistake left behind for the ones after it. Those are in `alone`,
// and `testsWith` in `plant.mjs` asks them in a process of their own.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const fail = (why) => {
  throw new Error(why);
};
/** Stops a process, when it is still there. */
function stop(pid) {
  try {
    process.kill(pid, "SIGKILL");
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}
/** Minutes that all turns together may take, before the mistake that is on counts as one that does not end. */
const MINUTES = 15;

/**
 * `mistakes`: the numbers to ask about. Gives `seen`, by which test, and `alone`: what has to be asked in a process of its own.
 * What is in neither, none of these tests sees.
 */
export function townSees({ file, names, tests, mistakes, root, minutes = MINUTES }) {
  for (const one of tests) if (!existsSync(join(root, one))) fail(`There is no ${one}`);
  const folder = mkdtempSync(join(tmpdir(), "plant-"));
  const found = join(folder, "found.jsonl");
  const run = () => {
    const own = {
      ...{ PLANT: "-1", PLANT_IN: file, PLANT_NAMES: names.join(","), PLANT_ROOT: root },
      PLANT_TOWN: folder,
    };
    const config = join(import.meta.dirname, "../plant-tests.config.mjs");
    rmSync(found, { force: true });
    const ran = spawnSync(
      "npx",
      ["vitest", "run", "--config", config, "--root", root, "--maxWorkers=1", ...tests],
      {
        ...{ cwd: root, env: { ...process.env, ...own }, encoding: "utf8", maxBuffer: 1 << 28 },
        ...{ timeout: minutes * 60_000, killSignal: "SIGKILL" },
      },
    );
    const text = existsSync(found) ? readFileSync(found, "utf8") : "";
    const lines = text.split("\n").filter(Boolean);
    return { ran, lines: lines.map((line) => JSON.parse(line)) };
  };
  try {
    const { ran, lines } = run();
    const all = lines.filter((line) => line.id !== undefined);
    if (all.length === 0) fail(`No test ran: ${ran.stdout}${ran.stderr}`.slice(0, 2000));
    const red = all.find((line) => line.isRed);
    if (red) fail(`The tests are red without a mistake: ${red.name}`);
    if (ran.status !== 0) fail(`The tests stopped: ${ran.stdout}${ran.stderr}`.slice(0, 2000));

    const isAsked = new Set(mistakes);
    const alone = new Set(
      lines.flatMap((line) => line.outside ?? []).filter((k) => isAsked.has(k)),
    );
    const seen = new Map();
    const plan = Object.fromEntries(all.map(({ id, met }) => [id, met.filter((k) => isAsked.has(k))]));
    for (;;) {
      const left = Object.fromEntries(
        Object.entries(plan).map(([id, met]) => [id, met.filter((k) => !seen.has(k))]),
      );
      writeFileSync(join(folder, "plan.json"), JSON.stringify(left));
      const { ran: turns, lines: says } = run();
      for (const { name, kills = [], again = [] } of says) {
        for (const k of kills) if (!seen.has(k)) seen.set(k, name);
        for (const k of again) alone.add(k);
      }
      if (turns.status === 0) break;
      // It did not end, or it broke the process: that is a mistake that somebody sees.
      const [now] = readdirSync(folder).filter((name) => name.startsWith("now-"));
      if (now === undefined) fail(`The tests stopped: ${turns.stdout}${turns.stderr}`.slice(0, 2000));
      // Vitest is gone, but the process with the test in it goes on for ever.
      stop(Number(now.slice("now-".length)));
      const [, k, name] = /^(\d+) ([^]*)$/.exec(readFileSync(join(folder, now), "utf8"));
      if (seen.has(Number(k))) fail(`It stops at ${k} again: ${turns.stdout}${turns.stderr}`);
      seen.set(Number(k), `${name}: it does not end, or breaks the process`);
      rmSync(join(folder, now));
    }
    for (const k of seen.keys()) alone.delete(k);
    return { seen, alone: [...alone], many: all.length };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
