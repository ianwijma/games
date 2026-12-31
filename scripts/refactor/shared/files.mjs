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

/** Whether the proof reads this file as code, by its place in the repository. */
export const isCode = (at) =>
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

/** The same in a commit. */
export const filesOf = (ref) =>
  sorted(textsIn(ref, listed(git(["ls-tree", "-r", "--name-only", ref, ...PLACES]))));

/** The texts of these files in a commit, as `[at, text]`. In one question to git: one for each file takes half a minute. */
function textsIn(ref, paths) {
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
  return found;
}

/** What git lists, one by one. With `-z` in the question, so a name with an accent is not written in another way. */
const eachOf = (what) => git(what).toString().split("\0").filter(Boolean);
/** Every file of the repository that is another one than in that commit, that is new or that is gone, also when git does not know it yet. */
export const changedSince = (ref) =>
  [
    ...new Set([
      ...eachOf(["diff", "-z", "--name-only", "--no-renames", ref]),
      ...eachOf(["ls-files", "-z", "--others", "--exclude-standard"]),
    ]),
  ].sort();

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

/**
 * The paths in a style sheet that begin at the sheet itself: of `@import "x"`, `url(x)` and `image-set("x" 1x)`. Not data, not an
 * address, not a part of the page (`#a`), and not a path from the top of the site. In a comment they count too: rather one too many.
 */
export function pathsOfSheet(text) {
  // Data has a `;` in it, and there a set would seem to end.
  const short = text.replace(/data:[^"')]*/gi, "data:");
  const inSet = [...short.matchAll(/image-set\(([^;{}]*)/gi)].map(([, all]) =>
    all.replace(/type\([^)]*\)/gi, ""),
  );
  const found = [
    ...text.matchAll(/@import\s*(["'])(.*?)\1/gi),
    ...text.matchAll(/url\(\s*(["'])(.*?)\1\s*\)/gi),
    ...text.matchAll(/url\((\s*)([^"'\s)][^)]*)\)/gi),
    ...inSet.flatMap((all) => [...all.matchAll(/(["'])(.*?)\1/g)]),
  ].map(([, , way]) => way.trim());
  return [...new Set(found)].filter((way) => way && !/^([a-z][a-z0-9+.-]*:|[/#])/i.test(way));
}
const isSheet = (name) => name.endsWith(".css");
/** All style sheets of the game, as `[name, text]`: now, and in a commit. */
export function sheetsNow() {
  const all = eachOf(["ls-files", "-z", "--cached", "--others", "--exclude-standard", GAME]);
  return named([...new Set(all)].filter((at) => isSheet(at) && existsSync(path.join(ROOT, at))));
}
const named = (all) =>
  all.map((at) => [at.slice(GAME.length + 1), readFileSync(path.join(ROOT, at), "utf8")]);
export const sheetsOf = (ref) =>
  textsIn(ref, eachOf(["ls-tree", "-z", "-r", "--name-only", ref, `${GAME}/`]).filter(isSheet)).map(
    ([at, text]) => [at.slice(GAME.length + 1), text],
  );
/** Style sheets that take one that goes along. Nobody writes such an `@import` new, so it would name a file that is gone. */
export function sheetStops(beside, sheets) {
  const goes = new Map(beside);
  return sheets.flatMap(([name, text]) =>
    pathsOfSheet(text)
      .map((way) => path.posix.join(path.posix.dirname(name), way.replace(/[?#].*$/, "")))
      .filter((one) => goes.has(one))
      .map((one) => `${name} takes ${one}, and that goes to ${goes.get(one)}`),
  );
}

const placeOf = (name) => path.join(ROOT, GAME, name);
/** What stops the pins and style sheets of a plan from going along, as sentences. What is there already is fine: a second run. */
export function besideStops(beside, at = placeOf) {
  return [...beside].flatMap(([from, to]) => {
    if (!existsSync(at(from))) return existsSync(at(to)) ? [] : [`Too old: ${from} is gone`];
    if (existsSync(at(to))) return [`Both ${from} and ${to} are there`];
    // A path that begins at the sheet means another file in another folder. In a pin a path is only a text.
    const ways = isSheet(from) ? pathsOfSheet(readFileSync(at(from), "utf8")) : [];
    return ways.length > 0 ? [`${from} has a path in it: ${ways.join(", ")}`] : [];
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

/**
 * What could name a file of the game and is no code of it, as `{ file, text }`: every document, and the lists and programs of the game,
 * of `scripts/` and of CI. So also `vitest.config.ts`, that says which test needs a process of its own, and `scripts/tests-to-run.mjs`.
 * Also the tests of those programs. Most names in there are made up, but the one of the guard takes a file of the real game, and is red
 * when that has moved. Not the pins, and not this folder.
 */
export function others() {
  return eachOf(["ls-files", "-z"])
    .filter(
      (file) =>
        file.endsWith(".md") ||
        (/^(games\/crime-or-die|scripts|\.github)\//.test(file) &&
          /\.(css|html|js|json|mjs|sh|ya?ml)$|\/vitest\.config\.ts$/.test(file)),
    )
    .filter((file) => !file.startsWith("scripts/refactor/"))
    .filter((file) => !/^games\/crime-or-die\/src\/.*\.json$/.test(file))
    .filter((file) => existsSync(path.join(ROOT, file)))
    .map((file) => ({ file, text: readFileSync(path.join(ROOT, file), "utf8") }));
}
