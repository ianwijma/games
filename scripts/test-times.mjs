// How long each test file of Crime or Die takes on CI: writes games/crime-or-die/test-times.json. CI splits the files over
// its machines by these times (docs/testing.md).
//
//   node scripts/test-times.mjs                 from the newest green runs, of develop and of pull requests
//   node scripts/test-times.mjs <run id> ...    from these runs
//
// The same file can take almost twice as long in another run, so it takes the middle of several. Files that are not here
// any more are left out. Needs the GitHub CLI (`gh`), logged in.
import { execFile } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify, stripVTControlCharacters } from "node:util";

/** Runs to take the middle of. */
const RUNS = 6;
/** Machines that CI uses: `part` in .github/workflows/crime-or-die.yml. */
const PARTS = 3;
const GAME = fileURLToPath(new URL("../games/crime-or-die/", import.meta.url));

/**
 * Seconds per file from the log of a job, or null when it has none. `Clock` in vitest.config.ts prints them. A log from
 * before that only has the times of Vitest, without loading the file: a bit too low, but far better than none.
 */
export function timesIn(log) {
  const found = log.match(/Seconds per file: (\{.*\})/);
  if (found) return JSON.parse(found[1]);
  const times = {};
  const line = /✓\s+(?:\S+\s+)?(\S+\.test\.tsx?) \(\d+ tests?[^)]*\)\s*(\d+)\s?ms/g;
  for (const [, name, ms] of stripVTControlCharacters(log).matchAll(line)) times[name] = ms / 1000;
  return Object.keys(times).length ? times : null;
}

export function middle(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

/** The list: of every file in `names` the middle of its times, in whole seconds, the slowest first. */
export function listOf(logs, names) {
  const list = [];
  for (const name of names) {
    const seconds = logs.map((times) => times[name]).filter((s) => s !== undefined);
    if (seconds.length) list.push([name, Math.round(middle(seconds))]);
  }
  list.sort(([a, s], [b, t]) => t - s || (a < b ? -1 : 1));
  return Object.fromEntries(list);
}

/** `split.ts` of the game. By way of TypeScript, because the Node of Ubuntu does not read that by itself. */
async function loadSplit() {
  const { default: ts } = await import("typescript");
  const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext };
  const source = readFileSync(`${GAME}cli/split.ts`, "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions });
  return import(`data:text/javascript,${encodeURIComponent(outputText)}`);
}

async function gh(...args) {
  const { stdout } = await promisify(execFile)("gh", args, { maxBuffer: 1e9 });
  return stdout;
}

async function newestRuns() {
  const list = (...args) =>
    gh("run", "list", ...args, "--status", "success", "--limit", "20", "--json", "databaseId");
  const found = await Promise.all([
    list("--workflow", "ci.yml", "--branch", "develop"),
    list("--workflow", "crime-or-die.yml"),
  ]);
  const ids = found.flatMap((text) => JSON.parse(text).map((run) => run.databaseId));
  return ids.sort((a, b) => b - a);
}

/** One for every machine that was green in this run, of every time that it ran. */
async function machinesOf(run) {
  const path = `repos/{owner}/{repo}/actions/runs/${run}/jobs?filter=all&per_page=100`;
  // Such as `crime-or-die / crime-or-die (1)`.
  const jobs = JSON.parse(await gh("api", path)).jobs.filter(
    // A second attempt lists the machines that did not run again too, with the times of the first.
    (j, i, all) =>
      /crime-or-die \(\d+\)$/.test(j.name) &&
      j.conclusion === "success" &&
      all.findIndex((k) => k.name === j.name && k.started_at === j.started_at) === i,
  );
  const machines = await Promise.all(
    jobs.map(async (job) => ({
      name: `${job.run_attempt}, ${job.name.match(/\d+/)[0]}`,
      seconds: (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000,
      times: timesIn(
        await gh(
          "api",
          "--allow-escape-sequences",
          `repos/{owner}/{repo}/actions/jobs/${job.id}/logs`,
        ),
      ),
    })),
  );
  return machines.filter((m) => m.times).sort((a, b) => (a.name < b.name ? -1 : 1));
}

async function main(asked) {
  const { secondsOf, splitByTime, warningsOf } = await loadSplit();
  const ids = asked.length ? asked : await newestRuns();
  const logs = [];
  let runs = 0;
  // A few at a time, until there are enough. Older runs and runs without tests have no times.
  for (let i = 0; i < ids.length && (asked.length || runs < RUNS); i += RUNS) {
    const some = await Promise.all(ids.slice(i, i + RUNS).map(machinesOf));
    for (const [k, machines] of some.entries()) {
      if (!machines.length || (!asked.length && runs === RUNS)) continue;
      runs++;
      logs.push(...machines.map((m) => m.times));
      const each = machines.map((m) => `(${m.name}) ${m.seconds} s`).join("  ");
      console.log(`Run ${ids[i + k]}, seconds of each (attempt, machine): ${each}`);
    }
  }
  if (!runs) throw new Error("No green run has the seconds per file in its log");
  if (runs < 3) console.log(`Only ${runs} run(s): the middle of so few says little.`);

  const names = ["src", "cli"].flatMap((folder) =>
    readdirSync(GAME + folder, { recursive: true })
      .map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
      .filter((file) => /\.test\.tsx?$/.test(file)),
  );
  const list = listOf(logs, names);
  writeFileSync(`${GAME}test-times.json`, `${JSON.stringify(list, null, 2)}\n`);
  const parts = splitByTime(names, list, PARTS).map((part) => `${secondsOf(part, list)} s`);
  const count = Object.keys(list).length;
  console.log(`Wrote ${count} files. By the list the parts take ${parts.join(", ")}`);
  for (const text of warningsOf(names, list, PARTS)) console.log(`Warning: ${text}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main(process.argv.slice(2));
