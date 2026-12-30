// Takes the same pictures of a pull request and of its base, both from a finished build of the site, and says which are not the same.
// `.github/workflows/crime-or-die-pictures.yml` runs it. What it can and cannot see, and how to add a picture: README.md. By hand,
// from the root of the repo, with a build of both made as the step `Build both sides` in that workflow does it:
//
//   node games/crime-or-die/src/scenes/pictures/pictures.mjs --base /tmp/base --out /tmp/pictures
//
//   --base    A checkout of the base with a build of its own. Not given: this build against itself, to see that all stands still.
//   --out     Where the pictures go: in `base`, `head` and, of all that differ, both and the difference next to each other in `differs`.
//   --only    Only trips whose name begins with this.
//   --strict  For a branch that only moves code: any difference is an error. Without it this only reports.
//   --at-once How many pages each side has open at the same moment. Usually 2.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { compareAll, compareRules } from "./compare.mjs";
import { RULES, SCREENS, shootAll } from "./shoot.mjs";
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
  const pictures = await compareAll({
    ...{ base: join(out, "base"), head: join(out, "head"), out: join(out, "differs") },
  });
  // A trip that stops halfway on both sides, at the same spot, has the same pictures. So this counts by itself.
  const stopped = [was, is].flatMap((all, k) =>
    all
      .filter((t) => t.wrong.length > 0)
      .map(({ name, wrong }) => {
        return { name, side: k === 0 ? "the base" : "the pull request", why: wrong.join(" | ") };
      }),
  );
  return { pictures, stopped };
}
/** For every trip in which the browser did not have the same CSS rules: the first that differs. */
function rulesIn(out) {
  const read = (side, name) => {
    const file = join(out, side, name, RULES);
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
  };
  return TRIPS.flatMap((trip) => Object.keys(SCREENS).map((screen) => `${screen}/${trip.name}`))
    .map((name) => ({ name, found: compareRules(read("base", name), read("head", name)) }))
    .filter(({ found }) => found);
}

/** A picture is called after its screen, its trip and what is on it, and a trip after the first two. */
const tripOf = (name) => name.split("/")[1];
const isRight = (v) => v.says === "same";

/**
 * What there is to say. `first`: all pictures, and the trips that stopped halfway. `again`: the same of those trips in which something
 * was wrong, taken once more. Something that really changed is wrong both times. What is wrong only once does not stand still: that
 * says nothing about the pull request, and it has to be frozen.
 */
export function judge(first, again) {
  const wrong = [];
  const loose = [];
  const sort = (all, others, isSame, keyOf) => {
    const second = new Map(others?.map((v) => [keyOf(v), v]));
    for (const v of all) {
      const other = second.get(keyOf(v));
      // Once more it is not there at all: for a picture that is no answer, and a trip that did not stop again is fine.
      const passed = again && (other ? isSame(other) : v.why !== undefined);
      (passed ? loose : wrong).push(v);
    }
    const known = new Set(all.map(keyOf));
    loose.push(...(others ?? []).filter((v) => !isSame(v) && !known.has(keyOf(v))));
  };
  const open = first.pictures.filter((v) => !isRight(v));
  sort(open, again?.pictures, isRight, (v) => v.name);
  sort(...[first.stopped, again?.stopped, () => false], (v) => `${v.side} ${v.name}`);
  const right = first.pictures.filter(isRight);
  const strays = right.filter((v) => v.strays > 0);
  return { same: right.length, count: first.pictures.length, wrong, loose, strays };
}

export function tell(v) {
  if (v.why !== undefined) return `${v.name} went wrong on ${v.side}: ${v.why}`;
  if (v.says === "missing") {
    const side = v.on === "base" ? "the base" : "the pull request";
    return `${v.name}: there is no picture of ${side}`;
  }
  const [left, top, right, bottom] = v.box;
  const part = ((v.count / v.of) * 100).toFixed(v.count / v.of < 0.01 ? 3 : 1);
  const much = `${v.count.toLocaleString("en")} pixels differ, ${part}%, by up to ${v.steps} of 255 steps`;
  return `${v.name}: ${much}, from ${left},${top} to ${right},${bottom}`;
}

export async function check({ head = ROOT, base, out, trips = TRIPS, atOnce = 2, log = () => {} }) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const sides = { head, base, atOnce, log };
  const first = await shootBoth({ ...sides, out, trips });
  const open = [...first.pictures.filter((v) => !isRight(v)), ...first.stopped];
  const names = new Set(open.map((v) => tripOf(v.name)));
  let again;
  if (names.size > 0) {
    log(`Not everything is the same. Once more: ${[...names].join(", ")}`);
    const own = trips.filter((t) => names.has(t.name));
    again = await shootBoth({ ...sides, out: join(out, "again"), trips: own });
  }
  return { ...judge(first, again), rules: rulesIn(out) };
}

// --- Tell ---

const { GITHUB_ACTIONS, GITHUB_STEP_SUMMARY } = process.env;
const note = (kind, title, text) => {
  const clean = (t) => t.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  if (GITHUB_ACTIONS) console.log(`::${kind} title=${title}::${clean(text)}`);
};

/** Which pictures are the same but for a few pixels, and how many. */
const tellStrays = (strays) =>
  `Forgiven, pixels that are one step of a colour off: ${strays.map((v) => `${v.name} (${v.strays})`).join(", ")}`;

/** `lines`: what the reader sees, in this order. `aside`: what did not stop anything, but somebody has to look at it. */
export function report({ same, count, wrong, loose, strays, rules }, strict) {
  const bad = wrong.length > 0;
  const title =
    count === 0
      ? "No picture was taken"
      : bad
        ? `Not the same as the base. ${same} of ${count} pictures are`
        : `The same as the base: ${same} of ${count} pictures`;
  const lines = [title, ...wrong.map(tell)];
  if (strays.length > 0) lines.push(tellStrays(strays));
  const aside = [];
  if (rules.length > 0) {
    const [{ name, found }] = rules;
    const what = `The CSS rules of ${rules.map((r) => r.name).join(", ")} are not the same`;
    const seen = bad ? "" : ", and no picture shows it. Does the order still say who wins?";
    aside.push(
      `${what}${seen || "."} The first in ${name} is rule ${found.at + 1}: it was ${found.was}, and it is ${found.is}`,
    );
  }
  if (bad) {
    lines.push(
      "Both pictures and the difference are in the files of this run, in the folder `differs`.",
    );
  }
  for (const v of loose) {
    aside.push(`One time this was wrong and not the other, so it does not stand still. ${tell(v)}`);
  }
  if (bad && !strict) {
    lines.push("This branch has no `refactor` in its name, so this only reports.");
  }
  return { lines, aside, bad: bad || count === 0 };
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
  const { lines, aside, bad } = report(result, values.strict);
  const seconds = Math.round((performance.now() - begun) / 1000);
  console.log(`\n${[...lines, ...aside].join("\n")}\n\nIn ${seconds} seconds.`);
  for (const v of result.wrong) {
    note(values.strict ? "error" : "warning", "Not the same as the base", tell(v));
  }
  for (const text of aside) note("warning", "Look at this", text);
  // On the pull request itself, and not only in the log: somebody has to notice when there are more and more of them.
  if (result.strays.length > 0) note("notice", "Forgiven pixels", tellStrays(result.strays));
  if (GITHUB_STEP_SUMMARY) {
    const [title, ...rest] = [...lines, ...aside];
    appendFileSync(
      GITHUB_STEP_SUMMARY,
      `### ${title}\n\n${rest.map((l) => `- ${l}\n`).join("")}\n`,
    );
  }
  if (bad && values.strict) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
