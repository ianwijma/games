// Plays the scenes of Crime or Die on a pull request and on its base, and says what is not the same. The job `scenes` in
// .github/workflows/crime-or-die.yml runs it. What a scene is: games/crime-or-die/src/scenes/README.md. By hand:
//
//   git worktree add --detach /tmp/base origin/develop && (cd /tmp/base && npm ci)
//   node scripts/scenes-compare.mjs --base /tmp/base --films /tmp/films --strict
//
//   --base    A checkout of the base, with an install of its own: with that of the pull request it would play the packages of
//             the pull request. Its folder with scenes is replaced.
//   --films   Where the films go. When there is a folder `base` in it, the base is not played again.
//   --strict  For a branch that only moves code: any difference is an error. Without it this only reports.
//   --key     Only prints under which name the films of the base can be kept.
//
// The base plays from the first scene to the last, and the pull request from the last to the first. So a scene that changes
// because of one before it is a difference too, and that costs nothing extra. Only when something differs, or could not be
// compared, the pull request plays once more in the order of the base. That tells the two apart.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { existsSync, readdirSync, readFileSync, rmSync } = fs;
const ROOT = resolve(import.meta.dirname, "..");
const GAME = "games/crime-or-die";
const SCENES = `${GAME}/src/scenes`;
const DOOR = `${SCENES}/door.ts`;

/** `compare.ts` of the scenes. By way of TypeScript, because not every Node reads that by itself: the one of Ubuntu does not. */
export async function loadKit() {
  const { default: ts } = await import("typescript");
  const { ESNext } = ts.ModuleKind;
  const compilerOptions = { module: ESNext, target: ts.ScriptTarget.ESNext };
  const source = readFileSync(join(ROOT, SCENES, "compare.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions });
  return import(`data:text/javascript,${encodeURIComponent(outputText)}`);
}

const git = (at, ...args) =>
  execFileSync("git", ["-C", at, ...args], { encoding: "utf8", maxBuffer: 1e8 });

/** The door as it is in the commit of the base. Undefined: that commit is from before there were scenes. */
function doorOf(base) {
  const has = git(base, "ls-tree", "--name-only", "HEAD", "--", DOOR).trim() !== "";
  return has ? git(base, "show", `HEAD:${DOOR}`) : undefined;
}

/**
 * The films of a base are the same as long as these are: its commit, the scenes of the pull request, and Node. The door of the
 * pull request only counts for a base without one.
 */
function keyOf(base) {
  const own = doorOf(base) !== undefined;
  const files = git(ROOT, "ls-tree", "-r", "HEAD", "--", SCENES).trim().split("\n");
  const count = files.filter((f) => !/\.(md|test\.ts)$/.test(f) && !(own && f.endsWith(DOOR)));
  const scenes = createHash("sha256").update(count.join("\n")).digest("hex").slice(0, 16);
  return `scenes-1-${git(base, "rev-parse", "HEAD").trim()}-${scenes}-${process.version}-${process.arch}`;
}

/** Puts the scenes of the pull request in the base, behind the door of the base. */
function prepare(base) {
  const door = doorOf(base);
  rmSync(join(base, SCENES), { recursive: true, force: true });
  fs.cpSync(join(ROOT, SCENES), join(base, SCENES), { recursive: true });
  if (door !== undefined) fs.writeFileSync(join(base, DOOR), door);
}

/**
 * How many processes share the scenes of one side. A machine of GitHub has two real cores, so a third one hardly helps. Each needs
 * about 2 GB, of the 16 there are for both sides.
 */
const PARTS = 2;
/** Plays all scenes in fresh processes. Whether those went well: a scene that stops is no error, its film says so. */
async function play(name, side, out, { reverse = false } = {}) {
  rmSync(out, { recursive: true, force: true });
  const parts = Array.from({ length: PARTS }, (_, k) => `${k + 1}/${PARTS}`);
  const ends = await Promise.all(parts.map((part) => playPart(name, side, out, part, reverse)));
  return ends.every((code) => code === 0);
}
function playPart(name, side, out, part, reverse) {
  const args = ["--max-semi-space-size=64", "src/scenes/play.mjs", "--out", resolve(out)];
  args.push("--part", part, ...(reverse ? ["--reverse"] : []));
  const child = spawn(process.execPath, args, {
    cwd: join(side, GAME),
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const input of [child.stdout, child.stderr]) {
    createInterface({ input }).on("line", (line) => console.log(`${name.padEnd(5)}| ${line}`));
  }
  return new Promise((done, fail) => {
    child.on("error", fail);
    child.on("close", (code) => done(code));
  });
}

/** The rules of `MOVED` in the door that found nothing in any part. */
export function unusedIn(folder) {
  const files = readdirSync(folder).filter((f) => /^unused-\d+\.json$/.test(f));
  const [first = [], ...others] = files.map((f) =>
    JSON.parse(readFileSync(join(folder, f), "utf8")),
  );
  return first.filter((rule) => others.every((list) => list.includes(rule)));
}

const filmsIn = (folder) =>
  existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith(".jsonl")) : [];

/** Two folders with films against each other. Films are big, so there are never more than two in memory. */
export function compareFolders({ compareAll, fromLines }, base, head) {
  const files = [...new Set([...filmsIn(base), ...filmsIn(head)])].sort();
  return files.flatMap((file) => {
    const [was, is] = [base, head].map((folder) => {
      const path = join(folder, file);
      return existsSync(path) ? [fromLines(readFileSync(path, "utf8"))] : [];
    });
    return compareAll(was, is).map((verdict) => ({ ...verdict, file }));
  });
}

/** Whether a scene has to be played in the other order too, before there is something to say about it. */
const isOpen = ({ says }) => says === "differs" || says === "new";

/**
 * What there is to say about every scene, and whether it is fine. `again`: a folder with the films of the pull request in the order of
 * the base. It is only there when a scene is open.
 */
export function judge(kit, { base, head, again }) {
  const { isFine, tell } = kit;
  const by = (was, is) => new Map(compareFolders(kit, was, is).map((v) => [v.file, v]));
  const all = compareFolders(kit, base, head);
  const [orders, sameOrder] = all.some(isOpen) ? [by(again, head), by(base, again)] : [];
  return all.map((v) => {
    const other = isOpen(v) ? orders.get(v.file) : undefined;
    // Missing: the extra play went wrong, and says nothing.
    if (!other || other.says === "same" || other.says === "missing") {
      return { ...v, fine: isFine(v), text: tell(v) };
    }
    const so =
      sameOrder.get(v.file)?.says === "same"
        ? "In the order of the base it is the same as there, so the game did not change here."
        : "So this says nothing about the game yet.";
    const text = `${v.scene}: DEPENDS ON THE SCENES BEFORE IT. ${so}\n  The pull request in both orders: ${tell(other)}`;
    return { ...v, fine: false, text };
  });
}

// Only there on CI.
const { GITHUB_ACTIONS, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
/** For GitHub: a line at the top of the run. */
const note = (kind, title, text) => {
  const clean = (t) => t.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  const own = clean(title).replaceAll(":", "%3A").replaceAll(",", "%2C");
  if (GITHUB_ACTIONS) console.log(`::${kind} title=${own}::${clean(text)}`);
};
const append = (file, text) => {
  if (file) fs.appendFileSync(file, `${text}\n`);
};

async function main() {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      films: { type: "string" },
      strict: { type: "boolean", default: false },
      key: { type: "boolean", default: false },
    },
  });
  if (!values.base) throw new Error("Where is the base? --base <a checkout of it>");
  const base = resolve(values.base);
  if (base === ROOT) throw new Error("The base has to be another checkout");
  if (values.key) return console.log(keyOf(base));
  if (!values.films) throw new Error("Where do the films go? --films <folder>");

  const [was, is, again] = ["base", "head", "again"].map((side) => join(values.films, side));
  const kept = existsSync(was);
  const hasDoor = doorOf(base) !== undefined;
  const begun = performance.now();
  if (kept) console.log("The films of the base were kept.");
  else prepare(base);
  const [kit, ended, baseEnded] = await Promise.all([
    loadKit(),
    play("head", ROOT, is, { reverse: true }),
    kept || play("base", base, was),
  ]);
  const verdicts = compareFolders(kit, was, is);
  if (!kept && baseEnded) append(GITHUB_OUTPUT, "keep=true");
  if (verdicts.some(isOpen)) {
    console.log("\nNot everything is the same. Once more, in the order of the base:");
    await play("again", ROOT, again);
  }

  const all = judge(kit, { base: was, head: is, again });
  const wrong = all.filter((v) => !v.fine).map((v) => [v.scene, v.text]);
  const open = all.filter((v) => v.fine && v.says === "new").map((v) => [v.scene, v.text]);
  if (!ended) {
    wrong.push(["The scenes", "play.mjs went wrong on the pull request. Its last lines say why."]);
  } else if (all.length === 0) wrong.push(["The scenes", "Nothing was played."]);
  const unused = ended ? unusedIn(is) : [];
  if (unused.length > 0) {
    const text = `MOVED in door.ts has rules that found nothing:\n  ${unused.join("\n  ")}`;
    wrong.push(["The door", text]);
  }
  if (!hasDoor) {
    const text = `The base has no ${DOOR}: it is from before the scenes. It was played through the door of the pull request.`;
    open.push(["The door", text]);
  }

  const count = (says) => all.filter((v) => v.fine && v.says === says).length;
  const [same, fresh] = [count("same"), count("new")];
  const seconds = Math.round((performance.now() - begun) / 1000);
  const title =
    wrong.length > 0
      ? `Not the same as the base: ${wrong.map(([name]) => name).join(", ")}`
      : `The same as the base: ${same} scenes${fresh > 0 ? `. New, so NOT compared: ${fresh}` : ""}`;
  const notes = [
    ...(wrong.length > 0 && !values.strict
      ? ["This branch has no `refactor` in its name, so this only reports."]
      : []),
  ];
  const lines = [...wrong, ...open].map(([, text]) => text);
  console.log(`\n${[title, ...notes, ...lines].join("\n")}\n\nIn ${seconds} seconds.`);
  for (const [name, text] of wrong) note(values.strict ? "error" : "warning", name, text);
  for (const [name, text] of open) note("warning", name, text);
  const details = lines.length > 0 ? ["````", ...lines, "````"] : [];
  append(GITHUB_STEP_SUMMARY, [`### ${title}`, "", ...notes, "", ...details].join("\n"));
  if (wrong.length > 0 && values.strict) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
