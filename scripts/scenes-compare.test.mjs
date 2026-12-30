// Run with `npm run check` (or `node --test scripts/scenes-compare.test.mjs`).
// The game is not played here: what a scene does is tested in games/crime-or-die/src/scenes. In the first half the films are made up.
// In the second half the script runs as a whole, on two real checkouts with a tiny game in them.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import * as own from "./scenes-compare.mjs";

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
    ...["door.ts", "kit.ts", "play.mjs", "all.ts", "example.ts"].map((f) => `${scenes}/${f}`),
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
    ["a file that only runs", "const WITHOUT", 'import "../play/arms";\nconst WITHOUT'],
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
const mine = all.filter((_, k) => k % parts === part - 1);
const file = (s) => s.name.replaceAll("/", "-") + ".jsonl";
mkdirSync(values.out, { recursive: true });
let left = 0;
for (const s of values.reverse ? mine.toReversed() : mine) {
  const lacks = s.asks && !door.includes(s.asks) ? { failed: "no " + s.asks, lacks: s.asks } : {};
  const money = game.rule + (s.reads && game.leaks ? left : 0);
  if (s.leaves) left = 1;
  writeFileSync(values.out + "/" + file(s), JSON.stringify({ scene: s.name, ...lacks }) + "\\n" + JSON.stringify({ step: 60, money }));
}
const how = values.reverse ? game.reverse : game.forward;
if (how !== "no record") {
  const scenes = Object.fromEntries(mine.map((s) => [s.name, file(s)]));
  writeFileSync(values.out + "/part-" + part + ".json", JSON.stringify({ parts, scenes, unused: [] }));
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
  const was = { scenes: [A, B, C], door: ["car"], game: { rule: 1 }, ...base };
  const is = { ...was, ...head };
  fs.mkdirSync(root);
  run(root, "init", "-q", "-b", "develop");
  run(root, "config", "user.name", "a");
  run(root, "config", "user.email", "a@example.com");
  const commit = ({ scenes, door, game }) => {
    put(root, { [`${SCENES}/play.mjs`]: PLAY, [`${GAME}/game.json`]: game });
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
/** Whether a refactor branch is red with this, and what it says. */
async function result(at) {
  const all = await own.check(at);
  const { notice = "", title, details } = own.tellAll(all, true);
  return { ...all, red: all.wrong.length > 0, notice, title, text: details.join("\n") };
}

test("as a whole: the same is green, and says how many scenes each side played", async () => {
  const at = sides();
  const r = await result(at);
  assert.deepEqual([r.red, r.same, r.played, r.keep], [false, 3, { base: 3, head: 3 }, true]);
  assert.equal(r.notice, "");
  assert.match(own.tellAll(r, true).lines[0], /^Played: 3 on the base, 3 on the pull request/);
});

test("as a whole: a changed rule is red, and so is a leak, each with its own words", async () => {
  const rule = await result(sides({ head: { game: { rule: 2 } } }));
  assert.ok(rule.red);
  assert.match(rule.text, /road\/a: DIFFERENT after 1 seconds, at money\n {2}was 1\n {2}is {2}2/);
  // The first and the third scene are played by the same process.
  const leaky = [{ ...A, leaves: true }, B, { ...C, reads: true }];
  const leak = await result(sides({ base: { scenes: leaky, game: { rule: 1, leaks: true } } }));
  assert.ok(leak.red);
  assert.match(leak.text, /law\/c: DEPENDS ON THE SCENES.*did not change here/);
});

test("as a whole: a process that fails is red, also when all of its films are the same", async () => {
  for (const [side, how] of [
    ["base", { rule: 1, forward: "fails" }],
    ["base", { rule: 1, forward: "no record" }],
    ["head", { rule: 1, reverse: "fails" }],
    ["head", { rule: 1, reverse: "no record" }],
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
  }
});

test("as a whole: an extra play that finds something, or that fails, is red", async () => {
  const scenes = [{ ...A, leaves: true }, B, { ...C, reads: true }, { name: "law/d", asks: "gun" }];
  const head = { scenes, door: ["car", "gun"] };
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
});

test("as a whole: films that were kept only count for exactly the same", async () => {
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
  put(at.root, { [`${SCENES}/all.ts`]: [A, B] });
  assert.notEqual(now().scenes, before.scenes);
});

test("as a whole: a scene that the pull request takes away is red, also with kept films", async () => {
  const at = sides({ head: { scenes: [A, C] } });
  for (const keep of [true, false]) {
    const r = await result(at);
    assert.deepEqual([r.red, r.keep, r.same], [true, keep, 2]);
    assert.match(r.text, /^road\/b: REMOVED/);
  }
  const more = await result(sides({ base: { scenes: [A] }, head: { scenes: [A, B] } }));
  assert.deepEqual([more.red, more.same], [false, 2]);
});

test("as a whole: no scenes at all is red", async () => {
  const r = await result(sides({ base: { scenes: [] } }));
  assert.ok(r.red);
  assert.deepEqual(r.played, { base: 0, head: 0 });
  assert.match(r.text, /No scene was played on the base/);
});

test("as a whole: a change of the lock itself is the first thing it says", async () => {
  const r = await result(sides({ head: { door: ["car", "gun"] } }));
  assert.equal(r.red, false);
  assert.deepEqual(r.lock, [`${SCENES}/door.ts`]);
  assert.match(r.notice, /^THE LOCK ITSELF CHANGED[\s\S]*scenes\/door\.ts$/);
  assert.ok(!own.tellAll(r, true).lines.some((line) => line.startsWith("door.ts")));
});

test("as a whole: only paths in the door is one quiet line, next to what else changed", async () => {
  const [was, is] = ["../play/town", "../town/town"].map(
    (path) => `import { Town } from "${path}";\n["car"]\n`,
  );
  const quiet = await result(sides({ base: { door: was }, head: { door: is } }));
  assert.deepEqual([quiet.red, quiet.lock, quiet.notice], [false, [], ""]);
  assert.equal(own.tellAll(quiet, true).lines.at(-1), "door.ts: only import paths changed.");
  const both = await result(sides({ base: { door: was }, head: { door: is, scenes: [A, B] } }));
  assert.deepEqual([both.lock, both.quiet], [[`${SCENES}/all.ts`], true]);
  assert.match(both.notice, /^THE LOCK ITSELF CHANGED[\s\S]*scenes\/all\.ts$/);
});

test("as a whole: a base from before the scenes gets the door of the pull request", async () => {
  const at = sides();
  run(at.base, "rm", "-rq", SCENES);
  run(at.base, "commit", "-q", "-m", "a");
  const r = await result(at);
  assert.deepEqual([r.red, r.same], [false, 3]);
  assert.match(r.text, /The base has no door\.ts/);
});
