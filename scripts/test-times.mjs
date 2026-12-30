// How long each test file of Crime or Die takes on CI, for games/crime-or-die/test-times.json: CI splits the files over its
// machines by these times (docs/testing.md). It only prints; put what it prints in that file.
//
//   node scripts/test-times.mjs [run id]     without one: the newest green run of develop
//
// Needs the GitHub CLI (`gh`), logged in.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

/** Files that take less are left out: a new file counts as a quick one too. */
const LEAST = 5;

/** Seconds per file from the log of a job. */
export function timesIn(log) {
  const times = {};
  for (const line of log.split("\n")) {
    // Without the time that GitHub puts before it, and the colours of Vitest.
    const text = stripVTControlCharacters(line).replace(/^\S+Z /, "");
    const m = text.match(/✓\s+(?:\S+\s+)?(\S+\.test\.tsx?) \(\d+ tests?[^)]*\)\s*(\d+)\s?ms/);
    if (m) times[m[1]] = Number(m[2]) / 1000;
  }
  return times;
}

/** Whole seconds, the slowest first, without the quick ones. */
export function tidy(times) {
  const slow = Object.entries(times).filter(([, s]) => s >= LEAST);
  slow.sort(([a, s], [b, t]) => t - s || (a < b ? -1 : 1));
  return Object.fromEntries(slow.map(([name, s]) => [name, Math.round(s)]));
}

function main([id]) {
  const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1e9 });
  const green = ["--workflow", "ci.yml", "--branch", "develop", "--status", "success"];
  const newest = () => gh("run", "list", ...green, "--limit", "1", "--json", "databaseId");
  const run = id ?? JSON.parse(newest())[0]?.databaseId;
  if (!run) throw new Error("No green run found");
  const { jobs } = JSON.parse(gh("run", "view", String(run), "--json", "jobs"));
  // Only those with tests, such as `crime-or-die / crime-or-die (1)`. A job of that workflow that was skipped has no log.
  const own = jobs.filter((j) => /crime-or-die \(\d+\)$/.test(j.name));
  if (own.length === 0) throw new Error(`Run ${run} has no tests of Crime or Die`);
  const path = (job) => `repos/{owner}/{repo}/actions/jobs/${job.databaseId}/logs`;
  const logs = own.map((job) => timesIn(gh("api", "--allow-escape-sequences", path(job))));
  console.log(JSON.stringify(tidy(Object.assign({}, ...logs)), null, 2));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
