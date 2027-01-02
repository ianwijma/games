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
import { promisify } from "node:util";

/** Runs to take the middle of. */
const RUNS = 6;
/**
 * Without run ids, only runs from after this moment count. Set it to now when something made many tests slower or faster.
 * This is when the last but one of the big test files was cut (PR 700). A file that is cut later has to have its time by hand for a while:
 * the runs from before have that of the whole one.
 */
const SINCE = "2027-01-01T19:24:00Z";
const GAME = fileURLToPath(new URL("../games/crime-or-die/", import.meta.url));
const WORKFLOW = new URL("../.github/workflows/crime-or-die.yml", import.meta.url);

/**
 * Seconds per file from the log of a job, or null when it has none. `Clock` in vitest.config.ts prints them. A pull request that
 * ran only some of the tests has another line there, so it never counts: with all its machines green it is still not a whole run.
 */
export function timesIn(log) {
  const found = log.match(/Seconds per file: (\{.*\})/);
  return found && JSON.parse(found[1]);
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
export async function loadSplit() {
  const { default: ts } = await import("typescript");
  const compilerOptions = { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext };
  const source = readFileSync(`${GAME}cli/split.ts`, "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions });
  return import(`data:text/javascript,${encodeURIComponent(outputText)}`);
}

/** Every test file of the game today, everywhere in it, as Vitest looks for them. `TEST_FILE`: of `loadSplit`. */
export function testFiles(TEST_FILE) {
  return readdirSync(GAME, { withFileTypes: true })
    .filter((entry) => entry.name !== "node_modules")
    .flatMap((entry) =>
      entry.isDirectory()
        ? readdirSync(GAME + entry.name, { recursive: true }).map(
            (file) => `${entry.name}/${file.replaceAll("\\", "/")}`,
          )
        : [entry.name],
    )
    .filter((file) => TEST_FILE.test(file));
}

async function gh(...args) {
  const { stdout } = await promisify(execFile)("gh", args, { maxBuffer: 1e9 });
  return stdout;
}

async function newestRuns() {
  const green = ["--status", "success", "--created", `>=${SINCE}`, "--limit", "20"];
  const list = (...args) => gh("run", "list", ...args, ...green, "--json", "databaseId");
  const found = await Promise.all([
    list("--workflow", "ci.yml", "--branch", "develop"),
    list("--workflow", "crime-or-die.yml"),
  ]);
  const ids = found.flatMap((text) => JSON.parse(text).map((run) => run.databaseId));
  return ids.sort((a, b) => b - a);
}

const partOf = (job) => job.name.match(/crime-or-die \((\d+)\)$/)?.[1];

/**
 * The jobs with tests of the newest attempt of a run that has all machines green, or none. So every file gets one time from
 * each run. When only one machine ran again, GitHub lists the others in that attempt too, as copies of the attempt before:
 * the same start and the same log. Those count as well.
 *
 * How many machines a run had, it says itself: the highest number. An older run can have had fewer than CI uses today, and
 * its times are as good.
 */
export function greenJobs(jobs) {
  // Such as `crime-or-die / crime-or-die (1)`.
  const tests = jobs.filter(partOf);
  const count = Math.max(...tests.map((j) => Number(partOf(j))));
  const green = tests.filter((j) => j.conclusion === "success");
  const of = (attempt) => green.filter((j) => j.run_attempt === attempt);
  const whole = green.map((j) => j.run_attempt).filter((n) => of(n).length === count);
  return of(Math.max(...whole));
}

/** One for every machine that was green in this run. None when the run is not complete, or has no seconds in its log. */
async function machinesOf(run) {
  const path = `repos/{owner}/{repo}/actions/runs/${run}/jobs?filter=all&per_page=100`;
  const jobs = greenJobs(JSON.parse(await gh("api", path)).jobs);
  const machines = await Promise.all(
    jobs.map(async (job) => ({
      name: `${job.run_attempt}, ${partOf(job)}`,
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
  if (!machines.every((m) => m.times)) return [];
  return machines.sort((a, b) => (a.name < b.name ? -1 : 1));
}

async function main(asked) {
  const { TEST_FILE, machinesIn, secondsOf, splitByTime, warningsOf } = await loadSplit();
  const today = machinesIn(readFileSync(WORKFLOW, "utf8"));
  const ids = asked.length ? asked : await newestRuns();
  const logs = [];
  let runs = 0;
  // A few at a time, until there are enough. Older runs and runs without tests have no times.
  for (let i = 0; i < ids.length && (asked.length || runs < RUNS); i += RUNS) {
    const some = await Promise.all(ids.slice(i, i + RUNS).map(machinesOf));
    for (const [k, machines] of some.entries()) {
      if (!machines.length && asked.length)
        throw new Error(
          `Run ${ids[i + k]} is not complete, ran only some of the tests, or has no seconds per file in its log`,
        );
      if (!machines.length || (!asked.length && runs === RUNS)) continue;
      runs++;
      logs.push(...machines.map((m) => m.times));
      const each = machines.map((m) => `(${m.name}) ${m.seconds} s`).join("  ");
      console.log(`Run ${ids[i + k]}, seconds of each (attempt, machine): ${each}`);
    }
  }
  if (!runs)
    throw new Error(
      `No green run since ${SINCE} has the seconds per file in its log. Move SINCE in this script, or give run ids.`,
    );
  if (runs < 3) console.log(`Only ${runs} run(s): the middle of so few says little.`);

  const names = testFiles(TEST_FILE);
  const list = listOf(logs, names);
  writeFileSync(`${GAME}test-times.json`, `${JSON.stringify(list, null, 2)}\n`);
  const parts = splitByTime(names, list, today).map((part) => `${secondsOf(part, list)} s`);
  const count = Object.keys(list).length;
  console.log(`Wrote ${count} files. By the list the parts take ${parts.join(", ")}`);
  for (const text of warningsOf(names, list, today)) console.log(`Warning: ${text}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main(process.argv.slice(2));
