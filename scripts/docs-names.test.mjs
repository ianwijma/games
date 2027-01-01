// Every file that the documents of Crime or Die name is there. A move takes its file along and leaves the old name in a text, and then
// whoever reads that looks for something that is gone.
//
// A name counts when it has a folder in it and a known ending, between backticks or as a link. Not looked at: `refactor/` and `worlds/`.
// Those tell what was there before, and what is still to come.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..");
const LOOKS_AT = [
  /^(AGENTS|CLAUDE|README)\.md$/,
  /^docs\/(architecture|design|game-catalog|limitations|testing)\.md$/,
  /^docs\/crime-or-die\/(research\/)?[^/]+\.md$/,
  /^games\/crime-or-die\/.*\.md$/,
];
/** From where a name in a text can begin. And at the folder of the text itself. */
const FROM = ["", "games/crime-or-die/src/", "games/crime-or-die/", "docs/crime-or-die/", "docs/"];
const ENDS = /\.(tsx?|m?js|json|css|md|ya?ml)$/;
/** Named on purpose, and not there: by text, with why. */
const NOT_HERE = {
  // In three packages that have an engine.
  "docs/architecture.md": ["engine/README.md"],
  // The text says in which folder.
  "games/crime-or-die/AGENTS.md": ["town/testcrash.ts"],
  // On the branch of that trial.
  "docs/crime-or-die/first-person-trial.md": ["draw/eyes.ts", "draw/shaders.ts"],
  // On the branch of the custom maps.
  "docs/crime-or-die/research/33-weather.md": ["draw/shaders.ts", "map/weather.ts"],
  "docs/crime-or-die/research/38-more-zones.md": [
    ...["draw/shaders.ts", "map/open.ts", "sketch/world.ts"],
    "docs/crime-or-die/map-from-sketch.md",
  ],
  // Of somebody else's game.
  "docs/crime-or-die/research/52-boats-that-move.md": ["src/boat.ts"],
};

/** The names of files in a text, each with the number of its line. */
export function namesIn(text) {
  return text.split("\n").flatMap((line, n) =>
    [...line.matchAll(/`([^`\s]+)`|\]\(([^)\s]+)\)/g)]
      .map(([, code, link]) => ({
        name: (code ?? link).replace(/[#?].*$|:\d+(-\d+)?$/g, ""),
        line: n + 1,
        isLink: link !== undefined,
      }))
      .filter(({ name, isLink }) => ENDS.test(name) && (isLink || name.includes("/")))
      .filter(({ name }) => !/^[a-z]+:|^[~/]|[*<>{}$…]/.test(name)),
  );
}
/** Whether this name in this text leads to one of these files. */
export function leads(name, doc, files) {
  const own = path.posix.join(path.posix.dirname(doc), name);
  return [own, ...FROM.map((from) => path.posix.normalize(from + name))].some((f) => files.has(f));
}

test("a name is found between backticks and in a link, and nothing else is one", () => {
  const text =
    "See `play/town.ts:12` and [it](../boats.md#far).\n`town.ts` `a/*.ts` `<f>/x.ts` x/y.ts";
  assert.deepEqual(
    namesIn(text).map(({ name, line }) => [name, line]),
    [
      ["play/town.ts", 1],
      ["../boats.md", 1],
    ],
  );
  const files = new Set(["games/crime-or-die/src/play/town.ts", "docs/crime-or-die/boats.md"]);
  const doc = "docs/crime-or-die/research/51-group-jobs.md";
  assert.ok(leads("play/town.ts", doc, files));
  assert.ok(leads("../boats.md", doc, files));
  assert.ok(!leads("play/gone.ts", doc, files));
});

test("every file that the documents of Crime or Die name is there", () => {
  const listed = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1e8 });
  const files = new Set(listed.trim().split("\n"));
  const docs = [...files].filter((f) => LOOKS_AT.some((one) => one.test(f)));
  assert.ok(docs.length > 80, `only ${docs.length} documents were found`);
  const used = new Set();
  const gone = docs.flatMap((doc) =>
    namesIn(readFileSync(path.join(ROOT, doc), "utf8")).flatMap(({ name, line }) => {
      if (leads(name, doc, files)) return [];
      if (!NOT_HERE[doc]?.includes(name)) return [`${doc}:${line} names ${name}`];
      used.add(`${doc} ${name}`);
      return [];
    }),
  );
  assert.deepEqual(gone, [], "these files are not there. Were they moved? Then give the new name");
  const all = Object.entries(NOT_HERE).flatMap(([doc, names]) => names.map((n) => `${doc} ${n}`));
  assert.deepEqual(
    all.filter((one) => !used.has(one)),
    [],
    "these are in NOT_HERE for nothing",
  );
});
