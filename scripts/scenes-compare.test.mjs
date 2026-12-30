// Run with `npm run check` (or `node --test scripts/scenes-compare.test.mjs`).
// Only with made-up films: what a scene plays is tested in games/crime-or-die/src/scenes.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { compareFolders, judge, loadKit, unusedIn } from "./scenes-compare.mjs";

const kit = await loadKit();
const tmp = mkdtempSync(join(tmpdir(), "scenes-"));
after(() => rmSync(tmp, { recursive: true }));

/** A film with a fingerprint for each of these numbers. */
const film = (...money) => ({ prints: money.map((m, k) => ({ step: 60 * (k + 1), money: m })) });
let made = 0;
/** A folder with films, as play.mjs leaves it. */
function folder(films) {
  const at = join(tmp, `${++made}`);
  mkdirSync(at);
  for (const [scene, { prints = [], ...rest }] of Object.entries(films)) {
    const lines = [{ scene, ...rest }, ...prints].map((v) => JSON.stringify(v));
    writeFileSync(join(at, `${scene.replaceAll("/", "-")}.jsonl`), lines.join("\n"));
  }
  return at;
}
const judged = (base, head, again = head) =>
  judge(kit, { base: folder(base), head: folder(head), again: folder(again) });

test("the same films are fine", () => {
  const all = judged(
    { "road/a": film(1, 2), "law/b": film(3) },
    { "road/a": film(1, 2), "law/b": film(3) },
  );
  assert.deepEqual(
    all.map(({ scene, says, fine }) => [scene, says, fine]),
    [
      ["law/b", "same", true],
      ["road/a", "same", true],
    ],
  );
});

test("a rule that changed is not, and says at which second and field", () => {
  const [v] = judged({ "road/a": film(1, 2, 3) }, { "road/a": film(1, 2, 4) });
  assert.equal(v.fine, false);
  assert.match(v.text, /^road\/a: DIFFERENT after 3 seconds, at money\n {2}was 3\n {2}is {2}4$/);
});

test("a scene that depends on another one is told apart from a change", () => {
  const [v] = judged({ "road/a": film(1) }, { "road/a": film(2) }, { "road/a": film(1) });
  assert.equal(v.fine, false);
  assert.match(v.text, /DEPENDS ON THE SCENES BEFORE IT.*the game did not change here/);
  const [both] = judged({ "road/a": film(1) }, { "road/a": film(2) }, { "road/a": film(3) });
  assert.match(both.text, /DEPENDS ON THE SCENES BEFORE IT.*says nothing about the game yet/);
});

test("without the extra play a difference stays a difference", () => {
  const [v] = judged({ "road/a": film(1) }, { "road/a": film(2) }, {});
  assert.equal(v.fine, false);
  assert.match(v.text, /^road\/a: DIFFERENT after 1 seconds, at money/);
});

test("a new scene is fine, but not when it depends on another one", () => {
  const lacks = { failed: "The door has no ship", lacks: "ship" };
  const [v] = judged({ "water/a": lacks }, { "water/a": film(1) });
  assert.deepEqual([v.says, v.fine], ["new", true]);
  const [other] = judged({ "water/a": lacks }, { "water/a": film(1) }, { "water/a": film(2) });
  assert.deepEqual([other.says, other.fine], ["new", false]);
});

test("a scene that stops, or that one side did not play, is not fine", () => {
  const all = judged(
    { "a/gone": film(1), "a/stops": film(1) },
    { "a/more": film(1), "a/stops": { failed: "a wall" } },
  );
  assert.deepEqual(
    all.map(({ scene, says, side, fine }) => [scene, says, side, fine]),
    [
      ["a/gone", "missing", "head", false],
      ["a/more", "missing", "base", false],
      ["a/stops", "broken", "head", false],
    ],
  );
});

test("a rule of MOVED is unused when no part found it", () => {
  const at = folder({ "road/a": film(1) });
  assert.deepEqual(unusedIn(at), []);
  writeFileSync(join(at, "unused-1.json"), JSON.stringify(["town: a", "town: b"]));
  writeFileSync(join(at, "unused-2.json"), JSON.stringify(["town: b", "host: c"]));
  assert.deepEqual(unusedIn(at), ["town: b"]);
});

test("a side that was never played has no films", () => {
  assert.deepEqual(compareFolders(kit, join(tmp, "nowhere"), join(tmp, "nor-here")), []);
  const [v] = compareFolders(kit, join(tmp, "nowhere"), folder({ "road/a": film(1) }));
  assert.deepEqual([v.says, v.side], ["missing", "base"]);
});
