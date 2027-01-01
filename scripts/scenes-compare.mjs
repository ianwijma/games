// Plays the scenes of Crime or Die on a pull request and on its base, and says what is not the same. The job `scenes` in
// .github/workflows/crime-or-die.yml runs it. What a scene is: games/crime-or-die/src/scenes/README.md. By hand:
//
//   git worktree add --detach /tmp/base origin/develop && (cd /tmp/base && npm ci)
//   node scripts/scenes-compare.mjs --base /tmp/base --films /tmp/films --strict
//
//   --base    A checkout of the base, with an install of its own: with that of the pull request it would play the packages of
//             the pull request. Its folder with scenes is replaced.
//   --films   Where the films go. Those of the base are used again when they are still right.
//   --strict  For a branch that only moves code: any difference is an error. Without it this only reports.
//   --key     Only prints under which name the films of the base can be kept.
//   --kept    Only says whether the films of the base in --films are right. If not it ends with 1: then the base has to be
//             installed.
//
// The base plays from the first scene to the last, and the pull request from the last to the first. So a scene that changes
// because of one before it is a difference too, and that costs nothing extra. Only when something differs, or could not be
// compared, the pull request plays once more in the order of the base. That tells the two apart.
import { execFile, execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { join, relative, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs, promisify } from "node:util";
import { DOOR, keepsDoor } from "../games/crime-or-die/src/scenes/doorfiles.mjs";

const { existsSync, readdirSync, readFileSync, rmSync } = fs;
const ROOT = resolve(import.meta.dirname, "..");
const GAME = "games/crime-or-die";
const SCENES = `${GAME}/src/scenes`;
/** Where the scenes of the base itself go while it plays those of the pull request: next to them, so its door still works. */
const OLD = "scenes-of-base";
const NODE = ["--max-semi-space-size=64", "src/scenes/play.mjs"];
/**
 * How many processes share the scenes of one side. A machine of GitHub has two real cores, so a third one hardly helps. Each needs
 * about 2 GB, of the 16 there are for both sides.
 */
const PARTS = 2;

/** A file of the scenes that imports nothing, as JavaScript. By way of TypeScript, because not every Node reads that by itself: the one of Ubuntu does not. */
export async function toScript(name) {
  const { default: ts } = await import("typescript");
  const { ESNext } = ts.ModuleKind;
  const compilerOptions = { module: ESNext, target: ts.ScriptTarget.ESNext };
  const source = readFileSync(join(ROOT, SCENES, name), "utf8");
  return ts.transpileModule(source, { compilerOptions }).outputText;
}
/** `compare.ts` of the scenes. */
export const loadKit = async () =>
  import(`data:text/javascript,${encodeURIComponent(await toScript("compare.ts"))}`);

const git = (at, ...args) =>
  execFileSync("git", ["-C", at, ...args], { encoding: "utf8", maxBuffer: 1e8 });
/** What play.mjs or this script wrote down. Undefined: it is not there, or it was cut off. */
function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}
const isTexts = (list) => Array.isArray(list) && list.every((t) => typeof t === "string");
const filmsIn = (folder) =>
  existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith(".jsonl")) : [];
/** Whether the commit of the base has this. It had no scenes and no door before #260. */
const has = (base, path) => git(base, "ls-tree", "--name-only", "HEAD", "--", path).trim() !== "";

// --- The films of the base ---

/** What the films of a base follow from. The door of the pull request only counts for a base without one. */
export function madeOf(root, base) {
  const own = has(base, `${SCENES}/door.ts`);
  const all = readdirSync(join(root, SCENES), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !/\.(md|test\.ts)$/.test(f.name))
    .map((f) => relative(join(root, SCENES), join(f.parentPath, f.name)))
    .filter((f) => !(own && DOOR.includes(f)))
    .sort();
  const hash = createHash("sha256");
  for (const f of all) hash.update(`${f}\0`).update(readFileSync(join(root, SCENES, f)));
  return {
    base: git(base, "rev-parse", "HEAD").trim(),
    scenes: hash.digest("hex").slice(0, 16),
    ...{ node: process.version, arch: process.arch, parts: PARTS },
  };
}
export const keyOf = (made) => `scenes-${Object.values(made).join("-")}`;

/**
 * What the processes of one side wrote down as their very last thing: which scenes there are, and which rules of `MOVED` found nothing
 * in any part. Undefined: one of them did not come to its end, what it wrote cannot be read, or a film is not there.
 */
export function recordOf(folder) {
  const all = Array.from({ length: PARTS }, (_, k) => readJson(join(folder, `part-${k + 1}.json`)));
  const isRecord = (r) =>
    r?.parts === PARTS && isTexts(r.unused) && !!r.scenes && isTexts(Object.values(r.scenes));
  if (!all.every(isRecord)) return undefined;
  const scenes = Object.assign({}, ...all.map((r) => r.scenes));
  if (!Object.values(scenes).every((f) => existsSync(join(folder, f)))) return undefined;
  const [first, ...others] = all.map((r) => r.unused);
  const unused = first.filter((rule) => others.every((list) => list.includes(rule)));
  return { scenes: Object.keys(scenes), unused };
}

/** How big every film is. */
const sizesIn = (folder) =>
  Object.fromEntries(filmsIn(folder).map((f) => [f, fs.statSync(join(folder, f)).size]));
/**
 * The record of films that were kept, with the scenes that the base has itself. Undefined: they are of something else, or something
 * of them is gone or cut off. Then the base is played again. This does not trust how they got here: GitHub also gives films back
 * whose name only begins the same.
 */
export function keptIn(folder, made) {
  const known = readJson(join(folder, "made.json"));
  if (!isDeepStrictEqual(known?.made, made) || !isTexts(known.own)) return undefined;
  if (!isDeepStrictEqual(known.sizes, sizesIn(folder))) return undefined;
  const record = recordOf(folder);
  return record && { ...record, own: known.own };
}

// --- Play ---

/** Puts the scenes of the pull request in the base, behind the door of the base. Its own go next to them. */
function prepare(root, base) {
  const [to, old] = [join(base, SCENES), join(base, GAME, "src", OLD)];
  for (const folder of [to, old]) rmSync(folder, { recursive: true, force: true });
  if (has(base, SCENES)) {
    git(base, "checkout", "-q", "HEAD", "--", SCENES);
    fs.renameSync(to, old);
  }
  fs.cpSync(join(root, SCENES), to, { recursive: true });
  keepsDoor(to, (file) =>
    existsSync(join(old, file)) ? readFileSync(join(old, file), "utf8") : undefined,
  );
}

/**
 * Plays all scenes of a side in fresh processes. Undefined: one of them went wrong. A scene that stops is no error, its film says so. `dies`
 * hears of each process that did not end well by itself, and how: without memory it is killed, or gives exit code 134.
 */
export async function play(name, side, out, options = {}) {
  const { reverse = false, log = console.log, dies = () => {} } = options;
  rmSync(out, { recursive: true, force: true });
  const parts = Array.from({ length: PARTS }, (_, k) => `${k + 1}/${PARTS}`);
  const ends = await Promise.all(
    parts.map((part) => {
      const args = [...NODE, "--out", resolve(out), "--part", part];
      if (reverse) args.push("--reverse");
      const child = spawn(process.execPath, args, {
        cwd: join(side, GAME),
        stdio: ["ignore", "pipe", "pipe"],
      });
      for (const input of [child.stdout, child.stderr]) {
        createInterface({ input }).on("line", (line) => log(`${name.padEnd(5)}| ${line}`));
      }
      return new Promise((done, fail) => {
        child.on("error", fail);
        child.on("close", (code, signal) => {
          const how = signal ? `was killed by ${signal}` : `ended with exit code ${code}`;
          if (code !== 0) dies(`process ${part} ${how}`);
          done(code);
        });
      });
    }),
  );
  return ends.every((code) => code === 0) ? recordOf(out) : undefined;
}

/** The names of the scenes that the base has itself. */
async function namesOf(base, log) {
  if (!has(base, `${SCENES}/all.ts`)) return [];
  try {
    const args = [...NODE, "--names", OLD];
    const { stdout } = await promisify(execFile)(process.execPath, args, { cwd: join(base, GAME) });
    const names = JSON.parse(stdout.trim().split("\n").at(-1));
    if (!isTexts(names)) throw new Error("Those are no names");
    return names;
  } catch (e) {
    log(`base | Its own list of scenes cannot be read. ${e.message}`);
    return undefined;
  }
}

async function playBase(root, base, out, made, { log, dies }) {
  prepare(root, base);
  const [record, own] = await Promise.all([
    play("base", base, out, { log, dies }),
    namesOf(base, log),
  ]);
  if (!record || !own) return undefined;
  fs.writeFileSync(join(out, "made.json"), JSON.stringify({ made, own, sizes: sizesIn(out) }));
  return { ...record, own };
}

// --- Compare ---

/**
 * The film in a file. `mayBeCut`: it is of a side that died, maybe while it wrote this. Then a half one is none. Of any other side this stops at
 * a half one: two of those can be the same to the letter, and `compare` does not read what is equal.
 */
function filmIn(fromLines, path, mayBeCut) {
  if (!existsSync(path)) return [];
  try {
    const film = fromLines(readFileSync(path, "utf8"));
    // Only the end of it can be missing, so only the last line can be a half one. A scene that stops at once has no fingerprint, and says so.
    if (film.prints.length > 0 || film.failed === undefined) JSON.parse(film.prints.at(-1) ?? "");
    return [film];
  } catch (e) {
    if (mayBeCut) return [];
    throw new Error(`This film cannot be read: ${path}. ${e.message}`);
  }
}
/**
 * Two folders with films against each other. Films are big, so there are never more than two in memory. `died`: which of these folders are
 * of a side that died.
 */
export function compareFolders({ compareAll, fromLines }, base, head, died = []) {
  const files = [...new Set([...filmsIn(base), ...filmsIn(head)])].sort();
  return files.flatMap((file) => {
    const [was, is] = [base, head].map((folder) =>
      filmIn(fromLines, join(folder, file), died.includes(folder)),
    );
    return compareAll(was, is).map((verdict) => ({ ...verdict, file }));
  });
}

const isOpen = ({ says }) => says === "differs" || says === "new";
const stops = (v) => v?.says === "broken" && v.side === "head";

/**
 * What there is to say about every scene, and whether it is fine. `again`: the films of the pull request in the order of the base, when
 * it played once more. Then that counts for every scene, also for one that was the same the first time. `died`: which of these folders
 * are of a side that died. `first`: what came out of the base against the pull request.
 */
export function judge(kit, sides, first) {
  const { isFine, tell } = kit;
  const { base, head, again, died = [] } = sides;
  first ??= compareFolders(kit, base, head, died);
  const by = (was, is) =>
    new Map(again ? compareFolders(kit, was, is, died).map((v) => [v.file, v]) : []);
  const [orders, sameOrder] = [by(again, head), by(base, again)];
  return first.map((v) => {
    const [other, there] = [orders.get(v.file), sameOrder.get(v.file)];
    if (isOpen(v) && again && (!other || other.says === "missing")) {
      const why = "The extra play has no film of it, so nobody knows whether it depends on others.";
      return { ...v, fine: false, text: `${tell(v)}\n  ${why}` };
    }
    const depends = other?.says === "differs" || (there && stops(v) !== stops(there));
    if (!depends || other?.says === "missing") return { ...v, fine: isFine(v), text: tell(v) };
    const lines = [`${v.scene}: DEPENDS ON THE SCENES BEFORE IT.`];
    if (there?.says === "same") {
      lines[0] +=
        " In the order of the base it is the same as there, so the game did not change here.";
    } else if (there?.says === "new") {
      lines[0] += " It is new, so there is no base to compare it with.";
    } else {
      lines[0] +=
        " In the order of the base it is not the same as there, so the game may have changed too.";
      lines.push(`  Against the base, in its order: ${tell(there)}`);
    }
    lines.push(`  The pull request in both orders: ${tell(other)}`);
    return { ...v, fine: false, text: lines.join("\n") };
  });
}

/**
 * Whether an import of this file, `./chase` without an ending, can be one of another file too: `chase.mjs`, or `chase/index.ts`. Only one of
 * them plays then, and nobody sees which. `all`: what is in the folder of the scenes.
 */
function hasTwin(file, all) {
  const stem = file.replace(/\.ts$/, "");
  return all.some((other) => {
    if (other === file || !other.startsWith(stem) || /\.(md|test\.ts)$/.test(other)) return false;
    return /^(\.[^/]+|\/index\.[^/]+)$/.test(other.slice(stem.length));
  });
}
/**
 * Whether this file is a part of the lock itself: it can change what "the same" means. Only the scenes themselves are not, and what there is
 * to read about them. `all`: every file in the folder of the scenes, of both sides.
 */
export function isLock(file, all = []) {
  if (file === ".github/workflows/crime-or-die.yml") return true;
  if (file.startsWith("scripts/scenes-compare")) return true;
  if (!file.startsWith(`${SCENES}/`)) return false;
  const isOfAList = /^(road|water|law|indoors)\//.test(file.slice(SCENES.length + 1));
  if (!isOfAList || file.endsWith("/index.ts")) return true;
  // `chase.mjs` beside `chase.ts` goes before it, and no scene says that it changed.
  return !/\.(ts|md)$/.test(file) || hasTwin(file, all);
}

/**
 * Whether only paths changed in a door, in its `import … from` and `export … from`. Nearly every move does that. Those have to give
 * exactly the same names, and everything else has to be the same to the letter. In doubt this says no.
 */
export async function onlyPathsChanged(was, is) {
  const { default: ts } = await import("typescript");
  /** The names that a statement takes from another file. Undefined: it is something else, or not clear. */
  const namesIn = (s) => {
    const isImport = ts.isImportDeclaration(s);
    const clause = isImport ? s.importClause : ts.isExportDeclaration(s) && s.exportClause;
    if (!clause || !s.moduleSpecifier || s.attributes) return undefined;
    const kind = `${isImport ? "import" : "export"}${(isImport ? clause : s).isTypeOnly ? " type" : ""}`;
    const all = isImport ? clause.namedBindings : clause;
    const own = isImport && clause.name ? [`${kind} default as ${clause.name.text}`] : [];
    if (!all) return own;
    if (!all.elements) return [...own, `${kind} * as ${all.name.text}`];
    const each = all.elements.map(
      (e) =>
        `${kind}${e.isTypeOnly ? " type" : ""} ${(e.propertyName ?? e.name).text} as ${e.name.text}`,
    );
    return [...own, ...each];
  };
  const [a, b] = [was, is].map((text) => {
    const file = ts.createSourceFile(DOOR[0], text, ts.ScriptTarget.ESNext);
    const names = [];
    let [rest, end] = ["", 0];
    for (const s of file.statements) {
      const own = namesIn(s);
      // `import {} from "./x"` gives no name, but it does run that file. So it stays in the rest, as `import "./x"` does.
      if (!own?.length) continue;
      names.push(...own);
      rest += text.slice(end, s.getStart(file));
      end = s.end;
    }
    const lines = (rest + text.slice(end)).split("\n").filter((line) => line.trim() !== "");
    return { names: names.sort(), lines, errors: file.parseDiagnostics.length };
  });
  return a.errors === 0 && isDeepStrictEqual(a, b);
}
/**
 * What the pull request changes of the lock and of the scenes. `lock`: files that decide what "the same" means. `quiet`: files of the door
 * are those too, but of these only paths changed, so they are not in that list. `edited`: scenes that were there already, by the name of
 * their file.
 */
async function changesIn(root, base, commit) {
  const diff = git(root, "diff", "--name-status", "--no-renames", "-z", commit).split("\0");
  // What git does not know yet plays too, when somebody runs this by hand.
  const others = ["ls-files", "--others", "--exclude-standard", "-z", "--", SCENES, "scripts"];
  const fresh = git(root, ...others).split("\0");
  // By turns how a file changed, and which one.
  const all = diff.flatMap((how, k) => (k % 2 === 0 && how ? [{ how, file: diff[k + 1] }] : []));
  all.push(...fresh.filter(Boolean).map((file) => ({ how: "A", file })));
  const here = readdirSync(join(root, SCENES), { recursive: true }).map((f) => `${SCENES}/${f}`);
  const there = [...new Set([...here, ...all.map(({ file }) => file)])];
  const files = all.map(({ file }) => file).filter((file) => isLock(file, there));
  const edited = all
    .filter(({ how, file }) => how !== "A" && file.startsWith(`${SCENES}/`) && !isLock(file, there))
    .map(({ file }) => file.slice(SCENES.length + 1).replace(/\.ts$/, ""));
  const quiet = [];
  for (const name of DOOR) {
    const [file, now] = [`${SCENES}/${name}`, join(root, SCENES, name)];
    if (!files.includes(file) || !has(base, file) || !existsSync(now)) continue;
    const was = git(base, "show", `HEAD:${file}`);
    if (await onlyPathsChanged(was, readFileSync(now, "utf8"))) quiet.push(name);
  }
  return { lock: files.filter((f) => !quiet.some((n) => f === `${SCENES}/${n}`)), quiet, edited };
}

/** Plays and compares both sides, and gives everything that there is to say. */
export async function check({ root = ROOT, base, films, log = console.log }) {
  const [was, is, extra] = ["base", "head", "again"].map((side) => join(films, side));
  const made = madeOf(root, base);
  const kept = keptIn(was, made);
  if (kept) log("The films of the base were kept.");
  /** How the processes of each side died, if they did. */
  const died = { base: [], head: [], again: [] };
  const dies = (side) => (how) => died[side].push(how);
  const [kit, head, old] = await Promise.all([
    loadKit(),
    play("head", root, is, { reverse: true, log, dies: dies("head") }),
    kept ?? playBase(root, base, was, made, { log, dies: dies("base") }),
  ]);
  const wrong = [];
  const ending = (side) => {
    const how = died[side].length > 0 ? ` (${died[side].join(", ")})` : "";
    return `did not come to a good end${how}. Its last lines in the log say why.`;
  };
  if (!old) wrong.push(["The base", `BROKEN: a process of the base ${ending("base")}`]);
  if (!head)
    wrong.push(["The pull request", `BROKEN: a process of the pull request ${ending("head")}`]);

  const deadOnes = () =>
    Object.entries({ base: was, head: is, again: extra }).flatMap(([side, folder]) =>
      died[side].length > 0 ? [folder] : [],
    );
  const first = compareFolders(kit, was, is, deadOnes());
  const again = first.some(isOpen);
  if (again) {
    log("\nNot everything is the same. Once more, in the order of the base:");
    const third = await play("again", root, extra, { log, dies: dies("again") });
    const why = "So nobody knows whether a scene depends on others.";
    const other = (head?.scenes ?? []).filter((name) => !third?.scenes.includes(name));
    if (!third) {
      wrong.push([
        "The extra play",
        `BROKEN: a process of the extra play ${ending("again")} ${why}`,
      ]);
    } else if (other.length > 0 || third.scenes.length !== head?.scenes.length) {
      const text = `BROKEN: the extra play did not play the same scenes as the first one. ${why}`;
      wrong.push(["The extra play", [text, ...other.map((n) => `  not played: ${n}`)].join("\n")]);
    }
  }
  const sides = { base: was, head: is, again: again ? extra : undefined, died: deadOnes() };
  const all = judge(kit, sides, first).map((v) => {
    // The base has this scene itself, so it is not new. Otherwise every scene could be taken out of the comparison like this.
    if (!v.fine || v.says !== "new" || !old?.own.includes(v.scene)) return v;
    const why = `The base has this scene, but it now needs ${v.lacks} and the door of the base lacks that.`;
    const how = "Put that in the door first, in a pull request of its own.";
    return { ...v, fine: false, text: `${v.scene}: NOT COMPARED. ${why} ${how}` };
  });
  // A side that died played less. That is one thing to say, and not one for each scene that it did not come to: it is red already.
  const isUnplayed = (v) => v.says === "missing" && died[v.side].length > 0;
  wrong.push(...all.filter((v) => !v.fine && !isUnplayed(v)).map((v) => [v.scene, v.text]));
  for (const [side, who] of [
    ["base", "The base"],
    ["head", "The pull request"],
  ]) {
    const less = all.filter((v) => isUnplayed(v) && v.side === side).map((v) => v.scene);
    if (less.length > 0)
      wrong.push([who, `Not played, because of that: ${less.length}. ${less.join(", ")}`]);
  }
  const played = { base: filmsIn(was).length, head: filmsIn(is).length };
  if (played.base === 0) wrong.push(["The base", "No scene was played on the base."]);
  if (played.head === 0) wrong.push(["The pull request", "No scene was played on it."]);
  if (old && head) {
    for (const name of old.own.filter((n) => !head.scenes.includes(n))) {
      wrong.push([
        name,
        `${name}: REMOVED. The base has this scene, and the pull request does not.`,
      ]);
    }
  }
  if (head?.unused.length > 0) {
    const text = `MOVED in shape.ts has rules that found nothing:\n  ${head.unused.join("\n  ")}`;
    wrong.push(["The door", text]);
  }

  const open = all.filter((v) => v.fine && v.says === "new").map((v) => [v.scene, v.text]);
  const fresh = open.length;
  if (!has(base, `${SCENES}/door.ts`)) {
    const text =
      "It is from before the scenes. It was played through the door of the pull request.";
    open.push(["The door", `The base has no door.ts. ${text}`]);
  }
  const same = all.filter((v) => v.fine && v.says === "same").length;
  const changes = await changesIn(root, base, made.base);
  return { wrong, open, played, same, fresh, ...changes, keep: !kept && !!old };
}

// --- Tell ---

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

/** What the reader sees, in this order. The first thing is whether the lock itself changed: then the rest needs more than a look. */
export function tellAll({ wrong, open, played, same, fresh, lock, quiet, edited }, strict) {
  const notice =
    lock.length > 0
      ? `THE LOCK ITSELF CHANGED. Whoever reviews this has to read these files by hand: they decide what "the same" means.\n${lock.map((f) => `  ${f}`).join("\n")}`
      : undefined;
  const title =
    wrong.length > 0
      ? `Not the same as the base: ${wrong.map(([name]) => name).join(", ")}`
      : `The same as the base: ${same} scenes${fresh > 0 ? `. New, so NOT compared: ${fresh}` : ""}`;
  const lines = [`Played: ${played.base} on the base, ${played.head} on the pull request.`];
  for (const name of quiet) lines.push(`${name}: only import paths changed.`);
  if (wrong.length > 0 && !strict) {
    lines.push("This branch has no `refactor` in its name, so this only reports.");
  }
  // For the reader too, so right under that first thing: a scene can hide what it does itself.
  const changed = edited.map((name) => `scene changed: ${name}`);
  return { notice, changed, title, lines, details: [...wrong, ...open].map(([, text]) => text) };
}

async function main() {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      films: { type: "string" },
      strict: { type: "boolean", default: false },
      key: { type: "boolean", default: false },
      kept: { type: "boolean", default: false },
    },
  });
  if (!values.base) throw new Error("Where is the base? --base <a checkout of it>");
  const base = resolve(values.base);
  if (base === ROOT) throw new Error("The base has to be another checkout");
  if (values.key) return console.log(keyOf(madeOf(ROOT, base)));
  if (!values.films) throw new Error("Where do the films go? --films <folder>");
  const films = resolve(values.films);
  if (values.kept) {
    const right = keptIn(join(films, "base"), madeOf(ROOT, base)) !== undefined;
    console.log(right ? "The films of the base are here." : "The base has to be played.");
    process.exitCode = right ? 0 : 1;
    return;
  }

  const begun = performance.now();
  const result = await check({ base, films });
  if (result.keep) append(GITHUB_OUTPUT, "keep=true");
  const { wrong, open, lock } = result;
  const { notice, changed, title, lines, details } = tellAll(result, values.strict);
  const seconds = Math.round((performance.now() - begun) / 1000);
  const top = [...(notice ? [notice] : []), ...changed];
  const first = top.length > 0 ? [...top, ""] : [];
  console.log(`\n${[...first, title, ...lines, ...details].join("\n")}\n\nIn ${seconds} seconds.`);
  if (notice) note("warning", "The lock itself changed", lock.join("\n"));
  for (const [name, text] of wrong) note(values.strict ? "error" : "warning", name, text);
  for (const [name, text] of open) note("warning", name, text);
  const block = (texts) => (texts.length > 0 ? ["````", ...texts, "````", ""] : []);
  const summary = [...block(top), `### ${title}`, "", ...lines, ""];
  append(GITHUB_STEP_SUMMARY, [...summary, ...block(details)].join("\n"));
  if (wrong.length > 0 && values.strict) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
