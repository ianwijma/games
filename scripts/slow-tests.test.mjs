// Every test file of Crime or Die that takes over a minute has its reason in docs/testing.md. A machine of CI is never done before its
// slowest file, so somebody has to look at such a one: cut it, or say why it stays.
//
// The seconds come from games/crime-or-die/test-times.json and never from a run: in the next one the same file can take 30% more. So this
// only turns red when somebody changes that list, the text, or the name of a test file.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { loadSplit } from "./test-times.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const GAME = path.join(ROOT, "games/crime-or-die");
const PART = "These can take over a minute on CI, and stay";
const { LONG, TEST_FILE } = await loadSplit();

/** How the text names a test file: `draw/frames` is `src/draw/frames.test.ts`. */
const shortOf = (file) => file.replace(/^src\//, "").replace(TEST_FILE, "");

/** The reasons in that part of the text, by name: what stands behind the colon of its line. Null when the part is not there. */
export function reasonsIn(text) {
  const lines = text.split("\n");
  const first = lines.findIndex((line) => line.startsWith(`- **${PART}`));
  if (first < 0) return null;
  const rest = lines.slice(first + 1);
  const end = rest.findIndex((line) => !line.startsWith("  "));
  const part = rest.slice(0, end < 0 ? rest.length : end);
  const [, ...items] = ["", ...part].join("\n").split("\n  - ");
  return new Map(
    items.flatMap((item) => {
      const [names, ...why] = item.split(":");
      return [...names.matchAll(/`([^`]+)`/g)].map(([, name]) => [name, why.join(":").trim()]);
    }),
  );
}

/** What is wrong, for a person to read. `files`: the test files of today. One that is only in `times` is gone, and CI warns of that. */
export function problemsOf(files, times, reasons) {
  const slow = files.filter((file) => times[file] > LONG && !reasons.get(shortOf(file)));
  const names = new Set(files.map(shortOf));
  return [
    ...slow.map(
      (file) =>
        `${file} takes ${times[file]} s by test-times.json, and nobody wrote why. Cut it with scripts/refactor/cut-by-subject.mjs, ` +
        `or write why it stays in docs/testing.md, under "${PART}": - \`${shortOf(file)}\`: <why>`,
    ),
    ...[...reasons.keys()]
      .filter((name) => !names.has(name))
      .map(
        (name) =>
          `docs/testing.md says why ${name} may take over a minute, and there is no such test file. Did it move? Then write its new ` +
          "name. Was it cut? Then take it out",
      ),
  ];
}

test("a reason counts for every name before its colon, and only in that part", () => {
  const text = [
    "- **Some stay whole:** `play/step`: not in the part.",
    `- **${PART}.** With \`npm run check\` and`,
    "  a second line:",
    "  - `draw/frames`: all of it is pictures: the same ones.",
    "  - `map/sliders` and `play/beaches`: each is one test,",
    "    so a cut would change it.",
    "  - `map/presets`:",
    "  - `map/rivers` stays",
    "- **Another one:** `play/world`: not in it either.",
  ].join("\n");
  assert.deepEqual(Object.fromEntries(reasonsIn(text)), {
    "draw/frames": "all of it is pictures: the same ones.",
    "map/sliders": "each is one test,\n    so a cut would change it.",
    "play/beaches": "each is one test,\n    so a cut would change it.",
    "map/presets": "",
    "map/rivers": "",
  });
  assert.equal(reasonsIn("- **Some stay whole:** `play/step`: why."), null);
});

test("names a slow file without a reason, and a reason for a file that is not there", () => {
  const files = ["src/draw/frames.test.ts", "src/map/presets.test.tsx", "cli/inspect.test.ts"];
  const times = {
    "src/draw/frames.test.ts": LONG + 1,
    "src/map/presets.test.tsx": LONG + 1,
    "cli/inspect.test.ts": LONG,
    "src/gone.test.ts": LONG + 1,
  };
  const why = (...names) => new Map(names.map((name) => [name, "It is one test."]));
  assert.deepEqual(problemsOf(files, times, why("draw/frames", "map/presets")), []);
  // One that is quick by the list may keep its reason: in the next list it can be over a minute again.
  assert.deepEqual(problemsOf(files, times, why("draw/frames", "map/presets", "cli/inspect")), []);

  const [first, ...others] = problemsOf(files, times, why("draw/frames"));
  assert.match(first, /^src\/map\/presets\.test\.tsx takes .*cut-by-subject\.mjs.*`map\/presets`/);
  assert.deepEqual(others, []);
  const empty = new Map([...why("draw/frames"), ["map/presets", ""]]);
  assert.deepEqual(problemsOf(files, times, empty), [first]);

  const [gone, ...more] = problemsOf(files, times, why("draw/frames", "map/presets", "map/old"));
  assert.match(gone, /why map\/old may take/);
  assert.deepEqual(more, []);
});

test("every test file of Crime or Die over a minute has its reason in docs/testing.md", () => {
  const files = ["src", "cli"].flatMap((folder) =>
    readdirSync(path.join(GAME, folder), { recursive: true })
      .map((file) => `${folder}/${file.split(path.sep).join("/")}`)
      .filter((file) => TEST_FILE.test(file)),
  );
  const times = JSON.parse(readFileSync(path.join(GAME, "test-times.json"), "utf8"));
  const timed = files.filter((file) => file in times);
  assert.ok(timed.length > 500, `only ${timed.length} test files have a time`);
  const reasons = reasonsIn(readFileSync(path.join(ROOT, "docs/testing.md"), "utf8"));
  assert.ok(reasons, `docs/testing.md has no line that begins with "- **${PART}"`);
  const problems = problemsOf(files, times, reasons);
  assert.ok(problems.length === 0, `\n${problems.join("\n")}`);
});
