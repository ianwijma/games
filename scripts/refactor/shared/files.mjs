// The code of the game as files: now, and in a commit. A file goes by its name without its ending, such as `src/play/town`.
//
// The shared packages are there too, as `packages/wheels/src/index`, but only to look into: what a function of theirs does when
// a file of the game calls it while it loads. Their tests are left out. `ways` says which file `@games/wheels/slots` is.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

export const ROOT = path.join(import.meta.dirname, "../../..");
export const GAME = "games/crime-or-die";

export const fail = (why) => {
  throw new Error(why);
};
export const bare = (file) => file.replace(/\.tsx?$/, "");
export const isTest = (name) => /(^|\/)test[^/]*$|\.test$/.test(name);
export const isOurs = (name) => /^(src|cli)\//.test(name);

const isCode = (at) =>
  /(?<!\.d)\.tsx?$/.test(at) &&
  (/^games\/crime-or-die\/(src|cli)\//.test(at) ||
    /^packages\/[^/]+\/src\/(?!.*\.test\.)/.test(at));
const isManifest = (at) => /^packages\/[^/]+\/package\.json$/.test(at);
const PLACES = [`${GAME}/src/`, `${GAME}/cli/`, "packages/"];

/**
 * `{ "src/play/town.ts": "…" }` as the map that everything here works with: the name, then where it is and its text.
 * `ways`: the packages by the name that an import gives them, such as `{ "@games/bonk": "packages/bonk/src/index" }`.
 */
export function filesFrom(texts, ways = {}) {
  const files = new Map();
  for (const [file, text] of Object.entries(texts)) {
    if (files.has(bare(file))) fail(`Two files are called ${bare(file)}`);
    files.set(bare(file), { file, text });
  }
  return Object.assign(files, { ways: new Map(Object.entries(ways)) });
}

/** The same files with other texts. */
export const copyOf = (files) => Object.assign(new Map(files), { ways: files.ways });

/** Where each of these is in the repository, with its text, as the files above. */
function sorted(all) {
  const [texts, ways] = [{}, {}];
  for (const [at, text] of all) {
    if (isCode(at)) texts[at.startsWith(`${GAME}/`) ? at.slice(GAME.length + 1) : at] = text;
    else {
      const { name, exports } = JSON.parse(text);
      for (const [way, to] of Object.entries(exports ?? {})) {
        if (/\.tsx?$/.test(to))
          ways[path.posix.join(name, way)] = path.posix.join(path.posix.dirname(at), bare(to));
      }
    }
  }
  return filesFrom(texts, ways);
}
const git = (what, input) => execFileSync("git", what, { cwd: ROOT, input, maxBuffer: 1 << 28 });
const listed = (list) =>
  list
    .toString()
    .split("\n")
    .filter((at) => isCode(at) || isManifest(at));

/** The code now, also what git does not know yet. */
export function filesNow() {
  const list = git(["ls-files", "--cached", "--others", "--exclude-standard", ...PLACES]);
  const paths = [...new Set(listed(list))].filter((at) => existsSync(path.join(ROOT, at)));
  return sorted(paths.sort().map((at) => [at, readFileSync(path.join(ROOT, at), "utf8")]));
}

/** The same in a commit. In one question to git: one for each file takes half a minute. */
export function filesOf(ref) {
  const paths = listed(git(["ls-tree", "-r", "--name-only", ref, ...PLACES]));
  const all = git(["cat-file", "--batch"], paths.map((at) => `${ref}:${at}\n`).join(""));
  const found = [];
  let from = 0;
  for (const at of paths) {
    // Every file comes as a line with its code, `blob` and its size, then its text and the end of a line.
    const line = all.indexOf("\n", from);
    const [, kind, size] = all.toString("utf8", from, line).split(" ");
    if (kind !== "blob") fail(`Git does not give ${at}`);
    const end = line + 1 + Number(size);
    found.push([at, all.toString("utf8", line + 1, end)]);
    from = end + 1;
  }
  return sorted(found);
}

/** Writes what differs between the two, and takes away what is gone. Only in the game. */
export function write(before, after) {
  const where = (name, file) =>
    isOurs(name) ? path.join(ROOT, GAME, file) : fail(`${file} is not of the game`);
  for (const [name, { file, text }] of after) {
    if (before.get(name)?.text === text) continue;
    const at = where(name, file);
    if (!before.has(name) && existsSync(at)) fail(`${file} is there already`);
    mkdirSync(path.dirname(at), { recursive: true });
    writeFileSync(at, text);
  }
  for (const [name, { file }] of before) if (!after.has(name)) unlinkSync(where(name, file));
}

const placeOf = (name) => path.join(ROOT, GAME, name);
/** A path that begins at the style sheet it stands in means another file in another folder. In a pin a path is only a text. */
const hasWay = (name, text) => name.endsWith(".css") && /@import|url\(\s*["']?\.{1,2}\//.test(text);

/** What stops the pins and style sheets of a plan from going along, as sentences. What is there already is fine: a second run. */
export function besideStops(beside, at = placeOf) {
  return [...beside].flatMap(([from, to]) => {
    if (!existsSync(at(from))) return existsSync(at(to)) ? [] : [`Too old: ${from} is gone`];
    if (existsSync(at(to))) return [`Both ${from} and ${to} are there`];
    return hasWay(from, readFileSync(at(from), "utf8")) ? [`${from} has a path in it`] : [];
  });
}
/** Takes them along. Their bytes are not touched. */
export function moveBeside(beside, at = placeOf) {
  for (const [from, to] of beside) {
    if (!existsSync(at(from))) continue;
    mkdirSync(path.dirname(at(to)), { recursive: true });
    renameSync(at(from), at(to));
  }
}
const bytesAt = (ref) => (name) => git(["cat-file", "blob", `${ref}:${GAME}/${name}`]);
/** What is not the same any more of those, against a commit. `was`: the bytes that a file had there. */
export function besideWrongs(beside, ref, at = placeOf, was = bytesAt(ref)) {
  return [...beside].flatMap(([from, to]) => {
    if (existsSync(at(from))) return [`${from} is still there`];
    if (!existsSync(at(to))) return [`${to} is not there`];
    return was(from).equals(readFileSync(at(to))) ? [] : [`${to} is not what ${from} was`];
  });
}

/** All documents that could name a file of the game, as `{ file, text }`. */
export function documents() {
  const list = git(["ls-files", "*.md"]).toString().split("\n");
  return list
    .filter((file) => file && !file.startsWith("scripts/refactor/"))
    .filter((file) => existsSync(path.join(ROOT, file)))
    .map((file) => ({ file, text: readFileSync(path.join(ROOT, file), "utf8") }));
}
