/** Only for the measuring runs of part L0, and gone before the merge: runs `cost.mjs` on a machine of CI once it is quiet. */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { test } from "vitest";

/** How busy all cores together are for a while, from 0 to 1, and how much of that another machine took. */
async function busy(ms: number) {
  const read = () => {
    const [first = ""] = readFileSync("/proc/stat", "utf8").split("\n");
    return first.trim().split(/\s+/).slice(1, 9).map(Number);
  };
  const a = read();
  await sleep(ms);
  const spent = read().map((n, k) => n - (a[k] as number));
  const all = spent.reduce((sum, n) => sum + n, 0);
  const [idle = 0, waits = 0, stolen = 0] = [spent[3], spent[4], spent[7]];
  return { busy: 1 - (idle + waits) / all, stolen: stolen / all };
}
const one = (rounds: number) =>
  new Promise<string>((done, fail) => {
    const script = join(import.meta.dirname, "cost.mjs");
    const args = ["--max-semi-space-size=64", script, "--json", "--seconds", "6"];
    const child = spawn(process.execPath, [...args, "--rounds", String(rounds)], {
      stdio: ["ignore", "pipe", "inherit"],
      env: { PATH: process.env.PATH, HOME: process.env.HOME },
    });
    let out = "";
    child.stdout.on("data", (d) => {
      out += d;
    });
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done(out.trim()) : fail(new Error(`Exit ${code}`))));
  });

async function measure() {
  if (!process.env.CI) return;
  const say = (what: object) => process.stdout.write(`\nCOST ${JSON.stringify(what)}\n`);
  const begun = Date.now();
  let quiet = 0;
  while (quiet < 3 && Date.now() - begun < 8 * 60_000) {
    quiet = (await busy(1000)).busy < 0.1 ? quiet + 1 : 0;
  }
  const [cpu] = cpus();
  const machine = { cpu: cpu?.model, cores: cpus().length, gb: Math.round(totalmem() / 2 ** 30) };
  say({ ...machine, quiet, waited: Math.round((Date.now() - begun) / 1000) });
  for (const [beside, rounds] of [
    [1, 2],
    [2, 1],
    [3, 1],
  ] as const) {
    const from = Date.now();
    const all = await Promise.all(Array.from({ length: beside }, () => one(rounds)));
    const took = (Date.now() - from) / 1000;
    for (const text of all) say({ beside, took, ...JSON.parse(text) });
  }
  say({ after: await busy(1000) });
}
test("what a game-second costs", measure, 14 * 60_000);
