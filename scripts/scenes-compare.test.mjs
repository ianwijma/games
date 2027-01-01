// Run with `npm run check` (or `node --test scripts/scenes-compare.test.mjs`).
// The game is not played here: what a scene does is tested in games/crime-or-die/src/scenes. In the first half the films are made up.
// In the second half the script runs as a whole, on two real checkouts with a tiny game in them.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import {
  DOOR as DOOR_FILES,
  doorIn,
  keepsDoor,
} from "../games/crime-or-die/src/scenes/doorfiles.mjs";
import * as own from "./scenes-compare.mjs";

const REPO = join(import.meta.dirname, "..");

const kit = await own.loadKit();
const tmp = fs.mkdtempSync(join(tmpdir(), "scenes-"));
after(() => fs.rmSync(tmp, { recursive: true }));
let made = 0;
const place = () => join(tmp, `${++made}`);
function put(at, files) {
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(dirname(join(at, name)), { recursive: true });
    fs.writeFileSync(
      join(at, name),
      typeof content === "string" ? content : JSON.stringify(content),
    );
  }
}

// --- With made-up films ---

/** A film with a fingerprint for each of these numbers. */
const film = (...money) => ({ prints: money.map((m, k) => ({ step: 60 * (k + 1), money: m })) });
/** A folder with films, as play.mjs leaves it. */
function folder(films) {
  const at = place();
  fs.mkdirSync(at);
  for (const [scene, { prints = [], ...rest }] of Object.entries(films)) {
    const lines = [{ scene, ...rest }, ...prints].map((v) => JSON.stringify(v));
    put(at, { [kit.filesOf([scene])[scene]]: lines.join("\n") });
  }
  return at;
}
const judged = (base, head, again) =>
  own.judge(kit, { base: folder(base), head: folder(head), again: again && folder(again) });
const says = (all) => all.map(({ scene, says, side, fine }) => [scene, says, side, fine]);

test("the same films are fine", () => {
  const films = { "road/a": film(1, 2), "law/b": film(3) };
  assert.deepEqual(says(judged(films, films)), [
    ["law/b", "same", undefined, true],
    ["road/a", "same", undefined, true],
  ]);
});

test("a rule that changed is not, and says at which second and field", () => {
  const head = { "road/a": film(1, 2, 4) };
  const [v] = judged({ "road/a": film(1, 2, 3) }, head, head);
  assert.equal(v.fine, false);
  assert.match(v.text, /^road\/a: DIFFERENT after 3 seconds, at money\n {2}was 3\n {2}is {2}4$/);
});

test("a scene that depends on another one is told apart from a change", () => {
  const [v] = judged({ "road/a": film(1) }, { "road/a": film(2) }, { "road/a": film(1) });
  assert.equal(v.fine, false);
  assert.match(v.text, /DEPENDS ON THE SCENES BEFORE IT.*the game did not change here/);
  const [both] = judged({ "road/a": film(1) }, { "road/a": film(2) }, { "road/a": film(3) });
  assert.match(both.text, /DEPENDS ON THE SCENES BEFORE IT.*may have changed too/);
});

test("a new scene is fine, but not when it depends on another one", () => {
  const lacks = { failed: "The door has no ship", lacks: "ship" };
  const head = { "water/a": film(1) };
  const [v] = judged({ "water/a": lacks }, head, head);
  assert.deepEqual([v.says, v.fine], ["new", true]);
  const [other] = judged({ "water/a": lacks }, head, { "water/a": film(2) });
  assert.deepEqual([other.says, other.fine], ["new", false]);
  assert.match(other.text, /It is new, so there is no base/);
});

test("the extra play counts for every scene, also for one that was the same before", () => {
  const lacks = { failed: "The door has no ship", lacks: "ship" };
  const base = { "road/a": film(1), "road/b": film(1), "water/new": lacks };
  const head = { "road/a": film(1), "road/b": film(1), "water/new": film(1) };
  const all = judged(base, head, { ...head, "road/a": film(2) });
  assert.deepEqual(
    all.map((v) => [v.scene, v.fine]),
    [
      ["road/a", false],
      ["road/b", true],
      ["water/new", true],
    ],
  );
  assert.match(all[0].text, /Against the base, in its order: road\/a: DIFFERENT after 1 seconds/);
  const [stopped] = judged(base, head, { ...head, "road/a": { failed: "a wall" } });
  assert.equal(stopped.fine, false);
});

test("a scene that the extra play did not play is not fine when it is open", () => {
  const lacks = { failed: "The door has no ship", lacks: "ship" };
  const base = { "road/a": film(1), "water/new": lacks };
  const head = { "road/a": film(2), "water/new": film(1) };
  const all = judged(base, head, {});
  assert.deepEqual(says(all), [
    ["road/a", "differs", undefined, false],
    ["water/new", "new", undefined, false],
  ]);
  for (const v of all) assert.match(v.text, /The extra play has no film of it/);
});

test("a scene that stops, or that one side did not play, is not fine", () => {
  const all = judged(
    { "a/gone": film(1), "a/stops": film(1) },
    { "a/more": film(1), "a/stops": { failed: "a wall" } },
  );
  assert.deepEqual(says(all), [
    ["a/gone", "missing", "head", false],
    ["a/more", "missing", "base", false],
    ["a/stops", "broken", "head", false],
  ]);
});

test("two scenes with the same file are refused", () => {
  assert.deepEqual(kit.filesOf(["road/a", "road/b"]), {
    "road/a": "road-a.jsonl",
    "road/b": "road-b.jsonl",
  });
  assert.throws(() => kit.filesOf(["road/a-b", "law/c", "road/a/b"]), /road\/a-b and road\/a\/b/);
  assert.throws(() => kit.filesOf(["road/a", "road/a"]), /same file/);
});

test("films only count when every part wrote its record, and every film is there", () => {
  const at = folder({ "road/a": film(1), "road/b": film(1) });
  const part = (n, scenes, unused, parts = 2) =>
    put(at, { [`part-${n}.json`]: { parts, scenes, unused } });
  part(1, { "road/a": "road-a.jsonl" }, ["town: a", "town: b"]);
  assert.equal(own.recordOf(at), undefined);
  part(2, { "road/b": "road-b.jsonl" }, ["town: b", "host: c"]);
  // A rule of MOVED is unused when no part found it.
  assert.deepEqual(own.recordOf(at), { scenes: ["road/a", "road/b"], unused: ["town: b"] });
  part(2, { "road/b": "road-b.jsonl" }, [], 3);
  assert.equal(own.recordOf(at), undefined);
  part(2, { "road/c": "road-c.jsonl" }, []);
  assert.equal(own.recordOf(at), undefined);
});

test("the files of the lock", () => {
  const scenes = "games/crime-or-die/src/scenes";
  for (const file of [
    ...[".github/workflows/crime-or-die.yml", "scripts/scenes-compare.mjs"],
    ...["door.ts", "shape.ts", "doorfiles.mjs", "kit.ts"].map((f) => `${scenes}/${f}`),
    ...["play.mjs", "all.ts", "example.ts"].map((f) => `${scenes}/${f}`),
    ...[`${scenes}/road/index.ts`, `${scenes}/new/a.ts`],
  ]) {
    assert.ok(own.isLock(file), file);
  }
  for (const file of [
    ...[`${scenes}/road/crash.ts`, `${scenes}/indoors/deep/a.ts`],
    ...["games/crime-or-die/src/play/town.ts", ".github/workflows/ci.yml"],
  ]) {
    assert.ok(!own.isLock(file), file);
  }
  // Nobody would hear that one of these is there: an import without an ending takes them before the scene, or in its place.
  const at = (name) => `${scenes}/law/${name}`;
  for (const name of [
    "chase.mjs",
    "chase.js",
    "chase.mts",
    "chase.tsx",
    "chase.json",
    "deep/a.mjs",
  ])
    assert.ok(own.isLock(at(name), [at("chase.ts"), at(name)]), name);
  for (const twin of ["chase.mjs", "chase.json", "chase/index.ts", "chase/index.mjs"]) {
    assert.ok(own.isLock(at("chase.ts"), [at("chase.ts"), at(twin)]), twin);
  }
  for (const other of ["chase.ts", "chase.md", "chase.test.ts", "chaser.ts", "chase/a.ts", "a.mjs"])
    assert.ok(!own.isLock(at("chase.ts"), [at("chase.ts"), at(other)]), other);
  assert.ok(!own.isLock(at("README.md"), [at("README.md")]));
});

const DOOR = `/** The door. */
import { Pusher } from "../casino/pusher";
import { Nearby, Stands } from "../play/nearby";
import { digest, type Shape } from "./snap";

// --- For the kit ---

export { STEP } from "../drive/car";
export type { Loose, Town } from "../play/town";

const WITHOUT = [
  [Stands, "blocks kerbs"],
];
export const same = (o: Shape) => digest(o) + WITHOUT.length;
`;

test("a door in which only paths changed is quiet", async () => {
  const quiet = async (...changes) => {
    const now = changes.reduce((text, [from, to]) => {
      assert.ok(text.includes(from), from);
      return text.replace(from, to);
    }, DOOR);
    return own.onlyPathsChanged(DOOR, now);
  };
  assert.ok(await quiet());
  assert.ok(await quiet(['"../casino/pusher"', '"../features/pusher/rules"']));
  assert.ok(await quiet(['STEP } from "../drive/car"', 'STEP } from "../drive/step"']));
  // One file that became two, and the formatter puts them somewhere else.
  assert.ok(
    await quiet(
      ['import { Nearby, Stands } from "../play/nearby";\n', ""],
      ["/** The door. */\n", '/** The door. */\nimport { Stands } from "../a";\n'],
      ["import { Pusher }", 'import {\n  Nearby,\n} from "../b";\nimport { Pusher }'],
    ),
  );

  for (const [what, ...change] of [
    ["what a fingerprint leaves out", '"blocks kerbs"', '"blocks kerbs taken"'],
    ["code", "WITHOUT.length", "WITHOUT.length * 0"],
    ["a comment", "/** The door. */", "/** A door. */"],
    ["spaces in a text", '"blocks kerbs"', '"blocks  kerbs"'],
    ["another thing under the same name", "{ Pusher }", "{ Slots as Pusher }"],
    ["a name that is gone", "Loose, Town", "Town"],
    ["a new name", "{ STEP }", "{ STEP, speedOf }"],
    ["a type that was a value", "export { STEP }", "export type { STEP }"],
    ["everything of a file", "const WITHOUT", 'export * from "../play/arms";\nconst WITHOUT'],
    ...['import "./setup";', 'import {} from "./setup";', 'export {} from "./setup";'].map(
      (line) => [`a file that only runs: ${line}`, ...["const WITHOUT", `${line}\nconst WITHOUT`]],
    ),
    ["something with a path that is no import", "= [\n", '= [\n  [Stands, "../play/town"],\n'],
    ["a text that is no code", "const WITHOUT = [", "const WITHOUT = = ["],
  ]) {
    assert.equal(await quiet(change), false, what);
  }
});

// --- As a whole, with a tiny game ---

const GAME = "games/crime-or-die";
const SCENES = `${GAME}/src/scenes`;
/**
 * In place of play.mjs, with the same arguments and the same files at the end. A scene can leave something behind (`leaves`), read
 * that (`reads`), or need something of the door (`asks`). `game.json` is the game of a side: its rule, whether things leak from one
 * scene to the next, and how its processes end.
 */
const PLAY = `
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
const text = { type: "string" };
const { values } = parseArgs({ options: { out: text, part: text, names: text, reverse: { type: "boolean" } } });
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
if (values.names) {
  console.log(JSON.stringify(read("src/" + values.names + "/all.ts").map((s) => s.name)));
  process.exit(0);
}
const [game, all] = [read("game.json"), read("src/scenes/all.ts")];
const door = JSON.parse(readFileSync("src/scenes/door.ts", "utf8").trim().split("\\n").at(-1));
const [part, parts] = values.part.split("/").map(Number);
const how = values.reverse ? game.reverse : game.forward;
const mine = all.filter((_, k) => k % parts === part - 1).slice(how === "fewer" ? 1 : 0);
const file = (s) => s.name.replaceAll("/", "-") + ".jsonl";
mkdirSync(values.out, { recursive: true });
let left = 0;
for (const s of values.reverse ? mine.toReversed() : mine) {
  const lacks = s.asks && !door.includes(s.asks) ? { failed: "no " + s.asks, lacks: s.asks } : {};
  const money = game.rule + (s.reads && game.leaks ? left : 0);
  if (s.leaves) left = 1;
  writeFileSync(values.out + "/" + file(s), JSON.stringify({ scene: s.name, ...lacks }) + "\\n" + JSON.stringify({ step: 60, money }));
  if (how === "is killed" && part === 1) process.kill(process.pid, "SIGKILL");
  if (how?.half && part === 1 && s !== mine[values.reverse ? mine.length - 1 : 0]) {
    const path = values.out + "/" + file(s);
    const whole = readFileSync(path, "utf8");
    writeFileSync(path, whole.slice(0, how.half === "first" ? 5 : -5));
    process.kill(process.pid, "SIGKILL");
  }
}
if (how !== "no record") {
  const scenes = Object.fromEntries(mine.map((s) => [s.name, file(s)]));
  const record = JSON.stringify({ parts, scenes, unused: [] });
  writeFileSync(values.out + "/part-" + part + ".json", how === "cut off" ? record.slice(0, 20) : record);
}
process.exit(how === "fails" && part === 2 ? 3 : 0);
`;
const run = (at, ...args) =>
  execFileSync("git", ["-C", at, "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
const sceneFiles = (scenes, door) => ({
  [`${SCENES}/all.ts`]: scenes,
  [`${SCENES}/door.ts`]: door,
});
const A = { name: "road/a" };
const B = { name: "road/b" };
const C = { name: "law/c" };

/** A repository with a pull request in it, and its base next to it. What a side does not say is the same as in the base. */
function sides({ base = {}, head = {} } = {}) {
  const root = place();
  const was = { scenes: [A, B, C], door: ["car"], game: { rule: 1 }, files: {}, play: PLAY };
  Object.assign(was, base);
  const is = { ...was, ...head };
  fs.mkdirSync(root);
  run(root, "init", "-q", "-b", "develop");
  run(root, "config", "user.name", "a");
  run(root, "config", "user.email", "a@example.com");
  const commit = ({ scenes, door, game, files, play }) => {
    put(root, { [`${SCENES}/play.mjs`]: play, [`${GAME}/game.json`]: game });
    put(join(root, SCENES), files);
    put(root, sceneFiles(scenes, door));
    run(root, "add", "-A");
    run(root, "commit", "-q", "--allow-empty", "-m", "a");
  };
  commit(was);
  const other = `${root}-base`;
  run(root, "worktree", "add", "-q", "--detach", other);
  commit(is);
  return { root, base: other, films: `${root}-films`, log: () => {} };
}
/** These mostly wait for processes, and each has folders of its own. So they run a few at a time, at the end of this file. */
const cases = [];
const whole = (name, run) => cases.push([name, run]);
/** Whether a refactor branch is red with this, and what it says. */
async function result(at) {
  const all = await own.check(at);
  const { notice = "", title, details } = own.tellAll(all, true);
  return { ...all, red: all.wrong.length > 0, notice, title, text: details.join("\n") };
}

whole("the same is green, and says how many scenes each side played", async () => {
  const at = sides();
  const r = await result(at);
  assert.deepEqual([r.red, r.same, r.played, r.keep], [false, 3, { base: 3, head: 3 }, true]);
  assert.equal(r.notice, "");
  assert.match(own.tellAll(r, true).lines[0], /^Played: 3 on the base, 3 on the pull request/);
});

whole("a changed rule is red, and so is a leak, each with its own words", async () => {
  const rule = await result(sides({ head: { game: { rule: 2 } } }));
  assert.ok(rule.red);
  assert.match(rule.text, /road\/a: DIFFERENT after 1 seconds, at money\n {2}was 1\n {2}is {2}2/);
  // The first and the third scene are played by the same process.
  const leaky = [{ ...A, leaves: true }, B, { ...C, reads: true }];
  const leak = await result(sides({ base: { scenes: leaky, game: { rule: 1, leaks: true } } }));
  assert.ok(leak.red);
  assert.match(leak.text, /law\/c: DEPENDS ON THE SCENES.*did not change here/);
});

whole("a process that fails is red, also when all of its films are the same", async () => {
  for (const [side, how] of [
    ["base", { rule: 1, forward: "fails" }],
    ["base", { rule: 1, forward: "no record" }],
    ["base", { rule: 1, forward: "cut off" }],
    ["head", { rule: 1, reverse: "fails" }],
    ["head", { rule: 1, reverse: "no record" }],
    ["head", { rule: 1, reverse: "cut off" }],
  ]) {
    const at = sides({ base: { game: { rule: 1 } }, head: { game: { rule: 1 } } });
    put(side === "base" ? at.base : at.root, { [`${GAME}/game.json`]: how });
    const r = await result(at);
    assert.equal(r.same, 3, "the films are the same");
    assert.ok(r.red, `${side} ${JSON.stringify(how)}`);
    assert.match(
      r.text,
      new RegExp(`a process of the ${side === "base" ? "base" : "pull request"}`),
    );
    assert.equal(r.keep, side === "head");
    // How it ended, and only when it did not end well by itself.
    const fails = (how.forward ?? how.reverse) === "fails";
    assert.equal(r.text.includes("(process 2/2 ended with exit code 3)"), fails);
  }
});

whole("a side that dies says so, and not that each scene after it is missing", async () => {
  for (const [side, how, who, less] of [
    ["base", { forward: "is killed" }, "base", "law/c"],
    ["head", { reverse: "is killed" }, "pull request", "road/a"],
    // In the middle of a line of its second film: the first line, or the last.
    ["base", { forward: { half: "first" } }, "base", "law/c"],
    ["base", { forward: { half: "last" } }, "base", "law/c"],
    ["head", { reverse: { half: "first" } }, "pull request", "road/a"],
    ["head", { reverse: { half: "last" } }, "pull request", "road/a"],
  ]) {
    const at = sides();
    put(side === "base" ? at.base : at.root, { [`${GAME}/game.json`]: { rule: 1, ...how } });
    const r = await result(at);
    assert.deepEqual([r.red, r.same], [true, 2]);
    const why = `BROKEN: a process of the ${who} did not come to a good end (process 1/2 was killed by SIGKILL).`;
    assert.ok(r.text.startsWith(why), r.text);
    assert.match(r.text, new RegExp(`\nNot played, because of that: 1\\. ${less}$`));
    assert.doesNotMatch(r.text, /MISSING/);
  }
  // One that only the other side has is missing all the same when nobody died.
  const gone = await result(sides({ head: { scenes: [A, C] } }));
  assert.match(gone.text, /road\/b: REMOVED/);
  assert.doesNotMatch(gone.text, /Not played/);
});

test("a film that cannot be read stops everything, also when both sides have the same one", () => {
  const good = folder({ "road/a": film(1, 2) });
  const text = fs.readFileSync(join(good, "road-a.jsonl"), "utf8");
  // In the first line, in the last one, and without any fingerprint.
  for (const cut of [text.slice(0, 5), text.slice(0, -3), text.split("\n")[0]]) {
    const [a, b] = [folder({}), folder({})];
    for (const at of [a, b]) put(at, { "road-a.jsonl": cut });
    const why = /film cannot be read: .*road-a\.jsonl/;
    assert.throws(() => own.compareFolders(kit, a, good), why);
    assert.throws(() => own.compareFolders(kit, good, b), why);
    assert.throws(() => own.compareFolders(kit, a, b), why, "the same on both sides");
  }
  // A scene that stopped at once has none, and that is a whole film.
  const stops = folder({ "road/a": { failed: "a wall" } });
  assert.deepEqual(says(own.judge(kit, { base: good, head: stops })), [
    ["road/a", "broken", "head", false],
  ]);
});

whole("an extra play that finds something, or that fails, is red", async () => {
  const D = { name: "law/d", asks: "gun" };
  const scenes = [{ ...A, leaves: true }, B, { ...C, reads: true }];
  const head = { scenes: [...scenes, D], door: ["car", "gun"] };
  const fine = await result(sides({ base: { scenes }, head }));
  assert.deepEqual([fine.red, fine.fresh, fine.same], [false, 1, 3]);
  // Only the pull request leaks, so from the last to the first scene there is nothing to see.
  const leaks = { ...head, game: { rule: 1, leaks: true } };
  const found = await result(sides({ base: { scenes }, head: leaks }));
  assert.ok(found.red);
  assert.match(found.text, /law\/c: DEPENDS ON THE SCENES.*may have changed too/);
  const fails = { ...head, game: { rule: 1, forward: "fails" } };
  const failed = await result(sides({ base: { scenes }, head: fails }));
  assert.ok(failed.red);
  assert.match(failed.text, /a process of the extra play/);
  // Both processes end well and say what they played, but leave out their first scene. The new one is one of those.
  const fewer = { ...head, scenes: [D, ...scenes], game: { rule: 1, forward: "fewer" } };
  const less = await result(sides({ base: { scenes }, head: fewer }));
  assert.ok(less.red);
  assert.match(less.text, /did not play the same scenes.*\n {2}not played: law\/d\n/);
  assert.match(less.text, /law\/d: new[\s\S]*The extra play has no film of it/);
});

whole("a scene that the base has cannot become new", async () => {
  const head = { scenes: [{ ...A, asks: "gun" }, B, C, { name: "law/d", asks: "gun" }] };
  const r = await result(sides({ head: { ...head, door: ["car", "gun"] } }));
  assert.deepEqual([r.red, r.fresh, r.same], [true, 1, 2]);
  assert.deepEqual(
    r.wrong.map(([name]) => name),
    ["road/a"],
  );
  assert.match(r.text, /road\/a: NOT COMPARED\. .*needs gun and the door of the base lacks that/);
  assert.match(r.text, /law\/d: new\./);
});

whole("films that were kept only count for exactly the same", async () => {
  const at = sides();
  const kept = join(at.films, "base");
  const now = () => own.madeOf(at.root, at.base);
  assert.equal(own.keptIn(kept, now()), undefined);
  assert.ok((await result(at)).keep);
  assert.deepEqual(own.keptIn(kept, now())?.own, ["road/a", "road/b", "law/c"]);
  const again = await result(at);
  assert.deepEqual([again.red, again.keep], [false, false]);

  for (const [what, other] of Object.entries({
    ...{ base: "0".repeat(40), scenes: "1", node: "v1.0.0", arch: "z80", parts: 3 },
  })) {
    const changed = { ...now(), [what]: other };
    assert.notEqual(own.keyOf(changed), own.keyOf(now()), `${what} is not in the key`);
    assert.equal(own.keptIn(kept, changed), undefined, what);
  }

  // Films of another game, under the right name but with the wrong things in it: they are thrown away.
  const file = join(kept, "road-a.jsonl");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace('"money":1', '"money":7'));
  const record = JSON.parse(fs.readFileSync(join(kept, "made.json"), "utf8"));
  put(kept, { "made.json": { ...record, made: { ...record.made, parts: 3 } } });
  const fresh = await result(at);
  assert.deepEqual([fresh.red, fresh.keep], [false, true]);
  // One film less is not whole.
  fs.rmSync(file);
  assert.equal(own.keptIn(kept, now()), undefined);

  // Another scene in the pull request: other films. Another door only when the base has none.
  const before = now();
  put(at.root, { [`${SCENES}/door.ts`]: ["car", "gun"], [`${SCENES}/README.md`]: "a" });
  assert.deepEqual(now(), before);
  put(at.root, { [`${SCENES}/shape.ts`]: "a" });
  assert.deepEqual(now(), before);
  put(at.root, { [`${SCENES}/all.ts`]: [A, B] });
  assert.notEqual(now().scenes, before.scenes);
});

whole("kept films that were cut off are played again", async () => {
  const at = sides();
  const kept = join(at.films, "base");
  await result(at);
  const cut = (text) => text.slice(0, -5);
  for (const [file, change] of [
    ...["made.json", "part-1.json", "part-2.json", "road-a.jsonl"].map((f) => [f, cut]),
    ["made.json", () => ""],
    ["made.json", () => "null"],
    ["made.json", (text) => JSON.stringify({ ...JSON.parse(text), own: undefined })],
    ["part-1.json", () => "null"],
    ["part-1.json", () => JSON.stringify({ parts: 2, unused: [] })],
    ["part-2.json", () => JSON.stringify({ parts: 2, scenes: {} })],
  ]) {
    const path = join(kept, file);
    const text = fs.readFileSync(path, "utf8");
    fs.writeFileSync(path, change(text));
    const what = `${file} ${change}`;
    assert.equal(own.keptIn(kept, own.madeOf(at.root, at.base)), undefined, what);
    if (change === cut) {
      const r = await result(at);
      assert.deepEqual([r.red, r.keep, r.same], [false, true, 3], what);
    } else fs.writeFileSync(path, text);
  }
  assert.ok(own.keptIn(kept, own.madeOf(at.root, at.base)));
});

whole("a scene that the pull request takes away is red, also with kept films", async () => {
  const at = sides({ head: { scenes: [A, C] } });
  for (const keep of [true, false]) {
    const r = await result(at);
    assert.deepEqual([r.red, r.keep, r.same], [true, keep, 2]);
    assert.match(r.text, /^road\/b: REMOVED/);
  }
  const more = await result(sides({ base: { scenes: [A] }, head: { scenes: [A, B] } }));
  assert.deepEqual([more.red, more.same], [false, 2]);
});

whole("no scenes at all is red", async () => {
  const r = await result(sides({ base: { scenes: [] } }));
  assert.ok(r.red);
  assert.deepEqual(r.played, { base: 0, head: 0 });
  assert.match(r.text, /No scene was played on the base/);
});

whole("a change of the lock itself is the first thing it says", async () => {
  const r = await result(sides({ head: { door: ["car", "gun"] } }));
  assert.equal(r.red, false);
  assert.deepEqual(r.lock, [`${SCENES}/door.ts`]);
  assert.match(r.notice, /^THE LOCK ITSELF CHANGED[\s\S]*scenes\/door\.ts$/);
  assert.ok(!own.tellAll(r, true).lines.some((line) => line.startsWith("door.ts")));
});

whole("only paths in the door is one quiet line, next to what else changed", async () => {
  const [was, is] = ["../play/town", "../town/town"].map(
    (path) => `import { Town } from "${path}";\n["car"]\n`,
  );
  const quiet = await result(sides({ base: { door: was }, head: { door: is } }));
  assert.deepEqual([quiet.red, quiet.lock, quiet.notice], [false, [], ""]);
  assert.equal(own.tellAll(quiet, true).lines.at(-1), "door.ts: only import paths changed.");
  const both = await result(sides({ base: { door: was }, head: { door: is, scenes: [A, B] } }));
  assert.deepEqual([both.lock, both.quiet], [[`${SCENES}/all.ts`], ["door.ts"]]);
  assert.match(both.notice, /^THE LOCK ITSELF CHANGED[\s\S]*scenes\/all\.ts$/);
  // Each file of the door for itself.
  const files = (shape, more = "") => ({ files: { "shape.ts": shape + more } });
  const two = await result(sides({ base: files(was), head: { ...files(is), door: ["gun"] } }));
  assert.deepEqual([two.lock, two.quiet], [[`${SCENES}/door.ts`], ["shape.ts"]]);
  const code = await result(sides({ base: files(was), head: files(is, '["gun"]\n') }));
  assert.deepEqual([code.lock, code.quiet], [[`${SCENES}/shape.ts`], []]);
});

whole(
  "a file that plays in the place of a scene is the lock, and the first thing it says",
  async () => {
    const files = { "law/chase.ts": "1", "law/deep/index.ts": "1" };
    const notice = (name) =>
      new RegExp(`^THE LOCK ITSELF CHANGED[\\s\\S]*scenes/${name.replaceAll(".", "\\.")}$`);
    for (const name of ["law/chase.mjs", "law/deep.ts", "law/new.json"]) {
      const r = await result(
        sides({ base: { files }, head: { files: { ...files, [name]: "1" } } }),
      );
      assert.deepEqual([r.red, r.lock, r.edited], [false, [`${SCENES}/${name}`], []]);
      assert.match(r.notice, notice(name));
    }
    // By hand, before it is in git.
    const by = sides({ base: { files } });
    put(by.root, { [`${SCENES}/law/chase.mjs`]: "1", [`${SCENES}/law/more.ts`]: "1" });
    assert.deepEqual((await result(by)).lock, [`${SCENES}/law/chase.mjs`]);
    // It was there already, and now the scene beside it changes: nobody can say which of the two plays.
    const both = { ...files, "law/chase.mjs": "1" };
    const now = { ...both, "law/chase.ts": "2" };
    const r = await result(sides({ base: { files: both }, head: { files: now } }));
    assert.deepEqual([r.lock, r.edited], [[`${SCENES}/law/chase.ts`], []]);
  },
);

whole("every scene that was there and changed has a line, right under the warning", async () => {
  const files = { "road/a.ts": "1", "law/deep/c.ts": "1", "road/index.ts": "1", "road/b.ts": "1" };
  const now = { ...files, "road/a.ts": "2", "law/deep/c.ts": "2", "road/new.ts": "1" };
  const r = await result(sides({ base: { files }, head: { files: now } }));
  assert.deepEqual([r.red, r.lock, r.notice], [false, [], ""]);
  const { changed, lines } = own.tellAll(r, true);
  assert.deepEqual(changed, ["scene changed: law/deep/c", "scene changed: road/a"]);
  assert.equal(lines.length, 1);
  const list = await result(
    sides({ base: { files }, head: { files: { ...files, "road/index.ts": "2" } } }),
  );
  assert.deepEqual([list.lock, list.edited], [[`${SCENES}/road/index.ts`], []]);
});

// --- Who decides what a fingerprint leaves out ---

/**
 * A game that is one town, and a door that says what of it is left out (`without`) and where something was before (`moved`). The walk through
 * the town is the real one, `snap.ts` of the scenes. So these are pull requests on paper that try to get something past the lock.
 */
const TOWN = `
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { Snap } from "./snap.mjs";
const text = { type: "string" };
const { values } = parseArgs({ options: { out: text, part: text, names: text, reverse: { type: "boolean" } } });
const read = (f) => JSON.parse(readFileSync(f, "utf8").trim().split("\\n").at(-1));
if (values.names) {
  console.log(JSON.stringify(read("src/" + values.names + "/all.ts").map((s) => s.name)));
  process.exit(0);
}
const door = read("src/scenes/door.ts");
const rules = door.from ? read("src/scenes/" + door.from) : door;
const town = read("game.json");
const nothing = () => undefined;
const without = (o) => (o === town ? new Set(rules.without) : undefined);
const [part, parts] = values.part.split("/").map(Number);
const mine = read("src/scenes/all.ts").filter((_, k) => k % parts === part - 1);
const file = (s) => s.name.replaceAll("/", "-") + ".jsonl";
mkdirSync(values.out, { recursive: true });
for (const s of mine) {
  const lines = [];
  try {
    const snap = new Snap({ named: nothing, titled: nothing, without, unordered: nothing, also: nothing });
    snap.before(town, rules.moved);
    lines.push({ scene: s.name }, { step: 60, town: snap.whole(town, "town") });
  } catch (e) {
    lines.push({ scene: s.name, failed: e.message });
  }
  writeFileSync(values.out + "/" + file(s), lines.map((l) => JSON.stringify(l)).join("\\n"));
}
const scenes = Object.fromEntries(mine.map((s) => [s.name, file(s)]));
writeFileSync(values.out + "/part-" + part + ".json", JSON.stringify({ parts, scenes, unused: [] }));
`;
const SNAP = await own.toScript("snap.ts");
/** What the base has: how much somebody is wanted, and where boats lie, that nobody guards. */
const BASE = { town: { heat: 1, berths: 5 }, door: { without: ["berths"], moved: {} } };
/** This pull request on that base, with what it does not say as the base has it. */
function attempt({ town = BASE.town, door = {} }) {
  const side = (game, rules) => ({ game, door: rules, play: TOWN, files: { "snap.mjs": SNAP } });
  const head = side(town, { ...BASE.door, ...door });
  return result(sides({ base: side(BASE.town, BASE.door), head }));
}
const DOOR_CHANGED = [`${SCENES}/door.ts`];
const SHAPE_CHANGED = [`${SCENES}/shape.ts`];
/** A side with its rules in the door, and one with a door that takes them from the file beside it. */
const inOne = (rules) => ({ door: rules, files: { "snap.mjs": SNAP } });
const inTwo = (rules) => ({
  door: { from: "shape.ts" },
  files: { "snap.mjs": SNAP, "shape.ts": rules },
});
/** The same as `attempt`, where each side says in how many files its door is. */
const apart = ({ was = inTwo, is = inTwo, town = BASE.town, door = {} }) =>
  sides({
    base: { game: BASE.town, play: TOWN, ...was(BASE.door) },
    head: { game: town, play: TOWN, ...is({ ...BASE.door, ...door }) },
  });

whole("rules in a second file: the base keeps its own of that one too", async () => {
  const town = { heat: 2, berths: 5 };
  const door = { without: ["berths", "heat"] };
  const same = await result(apart({}));
  assert.deepEqual([same.red, same.same, same.lock], [false, 3, []]);
  // If only the door itself would be that of the base, both sides took these rules and nobody saw the heat.
  const hidden = await result(apart({ town, door }));
  assert.ok(hidden.red);
  assert.match(hidden.text, /road\/a: DIFFERENT after 1 seconds, at town\.heat\n {2}was 1\n/);
  assert.deepEqual([hidden.same, hidden.lock], [0, SHAPE_CHANGED]);
  assert.match(hidden.notice, /^THE LOCK ITSELF CHANGED[\s\S]*scenes\/shape\.ts$/);
  assert.ok((await result(apart({ door }))).red, "nothing changed but that it is hidden now");
  assert.ok((await result(apart({ town }))).red, "and without hiding it");
});

whole("a door that is cut in two, or put together again, goes by its own rules too", async () => {
  const town = { heat: 2, berths: 5 };
  const door = { without: ["berths", "heat"] };
  const both = [...DOOR_CHANGED, ...SHAPE_CHANGED];
  for (const [ways, lock] of [
    [{ was: inOne }, both],
    [{ is: inOne }, DOOR_CHANGED],
  ]) {
    const fine = apart(ways);
    const same = await result(fine);
    assert.deepEqual([same.red, same.same, same.lock], [false, 3, lock]);
    // A base that has no such file does not get that of the pull request.
    const own = join(fine.base, SCENES, "shape.ts");
    assert.equal(fs.existsSync(own), ways.was !== inOne);
    const hidden = await result(apart({ ...ways, town, door }));
    assert.match(hidden.text, /road\/a: DIFFERENT after 1 seconds, at town\.heat\n {2}was 1\n/);
  }
});

test("another commit keeps every file of its door, or gets the whole door when it has none", () => {
  const now = Object.fromEntries(DOOR_FILES.map((file) => [file, `new ${file}`]));
  const keeps = (own) => {
    const at = place();
    put(at, { ...now, "kit.ts": "new kit.ts" });
    keepsDoor(at, (file) => own[file]);
    return Object.fromEntries(
      fs.readdirSync(at).map((f) => [f, fs.readFileSync(join(at, f), "utf8")]),
    );
  };
  const kit = { "kit.ts": "new kit.ts" };
  const old = Object.fromEntries(DOOR_FILES.map((file) => [file, `old ${file}`]));
  assert.deepEqual(keeps(old), { ...kit, ...old });
  assert.deepEqual(keeps({ "door.ts": "old" }), { ...kit, "door.ts": "old" });
  // An empty one is one.
  assert.deepEqual(keeps({ ...old, "shape.ts": "" }), { ...kit, ...old, "shape.ts": "" });
  assert.deepEqual(keeps({}), { ...kit, ...now });

  // The pull request took a file out of the list, and left it in the folder. The list of the other commit still has it.
  now["rules.ts"] = "new rules.ts";
  const text = fs.readFileSync(join(REPO, SCENES, "doorfiles.mjs"), "utf8");
  assert.deepEqual(doorIn(text), DOOR_FILES);
  const list = text.replace('"shape.ts"', '"shape.ts",\n  "rules.ts"');
  assert.deepEqual(doorIn(list), [...DOOR_FILES, "rules.ts"]);
  const three = { ...old, "rules.ts": "old rules.ts" };
  assert.deepEqual(keeps({ ...three, "doorfiles.mjs": list }), { ...kit, ...three });
  // And one in that list that is gone there is gone here too. Only without that file it is the list of now.
  assert.deepEqual(keeps({ ...old, "doorfiles.mjs": list }), { ...kit, ...old });
  assert.deepEqual(keeps({ ...old, "doorfiles.mjs": undefined }), { ...kit, ...now, ...old });
  // Written in another way it is the same list. And one that cannot be read, or only for a part, is not the same as none.
  for (const same of [
    'DOOR=["door.ts","rules.ts"]',
    'let DOOR = [\n  "door.ts",\n  "rules.ts",\n]',
  ])
    assert.deepEqual(doorIn(same), ["door.ts", "rules.ts"]);
  for (const bad of [
    ...["", "export const DOOR = [];", "export const OTHER = [1];", "const DOOR = all();"],
    ...['const DOOR = ["door.ts", ...RULES];', "const DOOR = [\"door.ts\", 'rules.ts'];"],
  ])
    assert.throws(() => keeps({ ...three, "doorfiles.mjs": bad }), /DOOR in doorfiles\.mjs/, bad);
});

whole(
  "a field that the pull request leaves out is red: the base goes by its own rules",
  async () => {
    const same = await attempt({});
    assert.deepEqual([same.red, same.same, same.lock], [false, 3, []]);
    // What nobody guards may change.
    assert.equal((await attempt({ town: { heat: 1, berths: 6 } })).red, false);

    const changed = await attempt({ town: { heat: 2, berths: 5 } });
    assert.match(changed.text, /road\/a: DIFFERENT after 1 seconds, at town\.heat\n {2}was 1\n/);
    // The same change, hidden. If the base would take the rules of the pull request, neither side had it, and this was green.
    const door = { without: ["berths", "heat"] };
    const hidden = await attempt({ town: { heat: 2, berths: 5 }, door });
    assert.ok(hidden.red);
    assert.match(hidden.text, /road\/a: DIFFERENT after 1 seconds, at town\.heat\n {2}was 1\n/);
    assert.deepEqual([hidden.same, hidden.lock], [0, DOOR_CHANGED]);
    // And when nothing changed but that it is hidden now.
    assert.ok((await attempt({ door })).red);
    // The other way round: what the base leaves out and the pull request does not.
    const shown = await attempt({ door: { without: [] } });
    assert.match(shown.text, /road\/a: DIFFERENT after 1 seconds, at town\.berths/);
  },
);

whole("something that is called by an old name and did not move from there is red", async () => {
  // This one did move.
  const moved = {
    town: { desk: { heat: 1 }, berths: 5 },
    door: { moved: { "desk.heat": "heat" } },
  };
  const fine = await attempt(moved);
  assert.deepEqual([fine.red, fine.same, fine.lock], [false, 3, DOOR_CHANGED]);
  assert.ok((await attempt({ ...moved, door: {} })).red, "nobody said that it moved");
  assert.ok((await attempt({ ...moved, town: { desk: { heat: 2 }, berths: 5 } })).red);

  // The old one is gone, and something else is shown in its place.
  const other = { desk: { calls: 3 }, berths: 5 };
  const faked = await attempt({ town: other, door: { moved: { "desk.calls": "heat" } } });
  assert.ok(faked.red);
  assert.match(
    faked.text,
    /road\/a: DIFFERENT after 1 seconds, at town\.heat\n {2}was 1\n {2}is {2}3/,
  );
  // It is still there, and changed. What is put over it is what it was.
  const copy = { heat: 2, desk: { heat: 1 }, berths: 5 };
  const covered = await attempt({ town: copy, door: { moved: { "desk.heat": "heat" } } });
  assert.ok(covered.red);
  assert.match(covered.text, /MOVED puts desk\.heat at heat, but heat is taken by something else/);
  // Nor by leaving out the one that is in the way.
  const both = { moved: { "desk.heat": "heat" }, without: ["berths", "heat"] };
  const twice = await attempt({ town: copy, door: both });
  assert.match(twice.text, /MOVED puts desk\.heat at heat, but heat is taken by something else/);
});

whole("a new field is red, and who leaves it out by name has to say so", async () => {
  const town = { heat: 1, berths: 5, rage: 0 };
  const more = await attempt({ town });
  assert.ok(more.red);
  assert.match(more.text, /road\/a: DIFFERENT after 1 seconds, at town\.rage/);
  // The base has none, so only a reader can judge this one. It is the first thing that is said.
  const named = await attempt({ town, door: { without: ["berths", "rage"] } });
  assert.deepEqual([named.red, named.lock], [false, DOOR_CHANGED]);
  assert.match(named.notice, /^THE LOCK ITSELF CHANGED[\s\S]*scenes\/door\.ts$/);
});

whole("a base from before the scenes gets the door of the pull request", async () => {
  const at = sides();
  run(at.base, "rm", "-rq", SCENES);
  run(at.base, "commit", "-q", "-m", "a");
  const r = await result(at);
  assert.deepEqual([r.red, r.same], [false, 3]);
  assert.match(r.text, /The base has no door\.ts/);
});

test("as a whole", { concurrency: 4 }, (t) =>
  Promise.all(cases.map(([name, run]) => t.test(name, run))),
);
