// Takes the same pictures of a pull request and of its base, both from a finished build of the site, and says which are not the same.
// `.github/workflows/crime-or-die-pictures.yml` runs it. What it can and cannot see, and how to add a picture: README.md. By hand,
// from the root of the repo, with a build made as `BUILD` in that workflow says:
//
//   node games/crime-or-die/src/scenes/pictures/pictures.mjs --base /tmp/base --out /tmp/pictures
//
//   --base    A checkout of the base with a build of its own. Not given: this build against itself, to see that all stands still.
//   --out     Where the pictures go: in `base`, `head` and, of all that differ, both and the difference next to each other in `differs`.
//   --only    Only trips whose name begins with this.
//   --strict  For a branch that only moves code: any difference is an error. Without it this only reports.
//   --at-once How many pages each side has open at the same moment. Usually 2.
import { appendFileSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { compareAll } from "./compare.mjs";
import { shootAll } from "./shoot.mjs";
import { TRIPS } from "./trips.mjs";

const ROOT = join(import.meta.dirname, "../../../../..");

/** Both sides at the same time. The pull request goes the other way round, so what one trip leaves behind for another one shows. */
async function shootBoth({ head, base, out, trips, atOnce, log }) {
  const side = (name, root, reverse) =>
    shootAll({
      ...{ root, trips, atOnce, reverse, out: join(out, name) },
      log: (line) => log(`${name} | ${line}`),
    });
  const [was, is] = await Promise.all([side("base", base, false), side("head", head, true)]);
  return { was, is };
}
const compare = (out) =>
  compareAll({ base: join(out, "base"), head: join(out, "head"), out: join(out, "differs") });

/** A picture is called after its screen, its trip and what is on it. */
const tripOf = (name) => name.split("/")[1];
const isRight = (v) => v.says === "same";

/**
 * What there is to say. `first`: all pictures. `again`: those of the trips in which something differed, taken once more. Something that
 * really changed differs both times. What differs only once does not stand still: that says nothing about the pull request, and it has
 * to be frozen.
 */
export function judge(first, again = []) {
  const second = new Map(again.map((v) => [v.name, v]));
  const wrong = [];
  const loose = [];
  for (const v of first) {
    if (isRight(v)) continue;
    const other = second.get(v.name);
    (other && isRight(other) ? loose : wrong).push(other && !isRight(other) ? other : v);
  }
  const known = new Set(first.filter((v) => !isRight(v)).map((v) => v.name));
  loose.push(...again.filter((v) => !isRight(v) && !known.has(v.name)));
  return { same: first.length - wrong.length - loose.length, wrong, loose };
}

export function tell(v) {
  if (v.says === "missing") {
    const side = v.on === "base" ? "the base" : "the pull request";
    return `${v.name}: there is no picture of ${side}`;
  }
  const [left, top, right, bottom] = v.box;
  const part = ((v.count / v.of) * 100).toFixed(v.count / v.of < 0.01 ? 3 : 1);
  return `${v.name}: ${v.count.toLocaleString("en")} pixels differ, ${part}%, from ${left},${top} to ${right},${bottom}`;
}

export async function check({ head = ROOT, base, out, trips = TRIPS, atOnce = 2, log = () => {} }) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const sides = { head, base, atOnce, log };
  const { was, is } = await shootBoth({ ...sides, out, trips });
  const first = await compare(out);
  const open = new Set(first.filter((v) => !isRight(v)).map((v) => tripOf(v.name)));
  let again = [];
  if (open.size > 0) {
    log(`Not everything is the same. Once more: ${[...open].join(", ")}`);
    const other = join(out, "again");
    await shootBoth({ ...sides, out: other, trips: trips.filter((t) => open.has(t.name)) });
    again = await compare(other);
  }
  // A trip that stops halfway on both sides, at the same spot, has the same pictures. So this counts by itself.
  const stopped = [
    ...was.trips.filter((t) => t.wrong.length > 0).map((t) => ["the base", t]),
    ...is.trips.filter((t) => t.wrong.length > 0).map((t) => ["the pull request", t]),
  ].map(([side, t]) => `${t.name} went wrong on ${side}: ${t.wrong.join(" | ")}`);
  return { ...judge(first, again), stopped, count: first.length };
}

// --- Tell ---

const { GITHUB_ACTIONS, GITHUB_STEP_SUMMARY } = process.env;
const note = (kind, title, text) => {
  const clean = (t) => t.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  if (GITHUB_ACTIONS) console.log(`::${kind} title=${title}::${clean(text)}`);
};

export function report({ same, wrong, loose, stopped, count }, strict) {
  const bad = wrong.length + stopped.length;
  const title =
    count === 0
      ? "No picture was taken"
      : bad > 0
        ? `Not the same as the base: ${wrong.length} of ${count} pictures`
        : `The same as the base, to the pixel: ${same} pictures`;
  const lines = [title, ...wrong.map(tell), ...stopped];
  if (wrong.length > 0) {
    lines.push(
      "Both pictures and the difference are in the files of this run, in the folder `differs`.",
    );
  }
  if (loose.length > 0) {
    lines.push(
      "These differed one time and not the other, so something in them does not stand still:",
    );
    lines.push(...loose.map((v) => `  ${tell(v)}`));
  }
  if (bad > 0 && !strict) {
    lines.push("This branch has no `refactor` in its name, so this only reports.");
  }
  return { lines, bad: bad > 0 || count === 0 };
}

async function main() {
  const { values } = parseArgs({
    options: {
      ...{ base: { type: "string" }, out: { type: "string" }, only: { type: "string" } },
      ...{ strict: { type: "boolean", default: false }, "at-once": { type: "string" } },
    },
  });
  if (!values.out) throw new Error("Where do the pictures go? --out <folder>");
  const begun = performance.now();
  const result = await check({
    base: values.base ? resolve(values.base) : ROOT,
    out: resolve(values.out),
    trips: TRIPS.filter((t) => t.name.startsWith(values.only ?? "")),
    atOnce: Number(values["at-once"] ?? 2),
    log: console.log,
  });
  const { lines, bad } = report(result, values.strict);
  const seconds = Math.round((performance.now() - begun) / 1000);
  console.log(`\n${lines.join("\n")}\n\nIn ${seconds} seconds.`);
  for (const text of [...result.wrong.map(tell), ...result.stopped]) {
    note(values.strict ? "error" : "warning", "Not the same as the base", text);
  }
  for (const v of result.loose) note("warning", "Does not stand still", tell(v));
  if (GITHUB_STEP_SUMMARY) {
    const [title, ...rest] = lines;
    appendFileSync(
      GITHUB_STEP_SUMMARY,
      `### ${title}\n\n${rest.map((l) => `- ${l}\n`).join("")}\n`,
    );
  }
  if (bad && values.strict) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
