/** What a save keeps of a land on which somebody cut their way through. */
import { deflateRawSync } from "node:zlib";
import { expect, test } from "vitest";
import { landsOf } from "../map/lands";
import { WILD, way, wildMaker } from "../play/testwild";
import { LiveCity } from "./city";
import { readWorld, type SavedWorld } from "./saved";
import { openSea } from "./testsea";

const { middle } = WILD;
/** Bytes of a save as it goes to the relay: packed, and then as text. */
const packed = (save: SavedWorld) =>
  Math.ceil((deflateRawSync(JSON.stringify(save)).length * 4) / 3);
function onWild() {
  const { live } = openSea();
  landsOf(live.city).join(WILD, wildMaker);
  return live;
}
/** The same city from that save, as text and checked again. */
function again(of: LiveCity, save = of.save()) {
  const live = new LiveCity(of.city, of.settings, 100);
  live.load(readWorld(JSON.parse(JSON.stringify(save))));
  return live;
}

test.each([0.05, 0.3])("20 km comes back to the last dot, and is a few KB (bend %d)", (bend) => {
  const live = onWild();
  const bare = packed(live.save());
  const all = way(20_000, bend);
  for (const [x, y] of all) live.town.paths.cut(x, y, 3);
  const save = live.save();
  expect(packed(save) - bare).toBeLessThan(11_000);
  const back = again(live, save);
  for (const [x, y] of all) expect(back.town.paths.isCut(x, y)).toBe(true);
  const dots = ({ town }: LiveCity) =>
    [...town.paths.patches()].reduce((sum, p) => sum + p.dots.length, 0);
  expect(dots(back)).toBe(dots(live));
  // And once more it is the very same.
  expect(again(back).save().paths).toEqual(save.paths);
});

test("far too much never makes a save too big: what was cut longest ago is grown shut", () => {
  const live = onWild();
  const { paths } = live.town;
  const all = way(120_000, 0.3);
  for (const [x, y] of all) paths.cut(x, y, 3);
  const save = live.save();
  expect(JSON.stringify(save.paths).length).toBeLessThan(25_000);
  expect(packed(save)).toBeLessThan(25_000);
  const back = again(live, save).town.paths;
  const [last, first] = [all.slice(-20_000), all.slice(0, 2000)];
  expect(last.every(([x, y]) => back.isCut(x, y))).toBe(true);
  expect(first.some(([x, y]) => !back.isCut(x, y))).toBe(true);
});

test("what is gone there is in the list of the save, and finds its own piece again", () => {
  const live = onWild();
  live.town.stands.take("thing:1", 5, 6);
  live.town.stands.take("thing:2", middle.x + 5, middle.y + 6);
  const save = live.save();
  expect(save.log).toEqual([
    ["thing:1", 5, 6],
    ["thing:2", middle.x + 5, middle.y + 6],
  ]);
  expect(save).not.toHaveProperty("paths");
  const back = again(live, save);
  expect(back.log).toEqual([["thing:1", 5, 6]]);
  expect([...back.town.paths.patches()].map(({ lost }) => lost)).toEqual([
    [["thing:2", middle.x + 5, middle.y + 6]],
  ]);
});

test("a save in which nobody cut anything is what it was, and so is one of before", () => {
  const { live } = openSea();
  const save = live.save();
  expect(save).not.toHaveProperty("paths");
  expect(readWorld(JSON.parse(JSON.stringify(save)))).not.toHaveProperty("paths");
});

test("a path that cannot be true makes the whole save refused", () => {
  const save = JSON.parse(JSON.stringify(onWild().save()));
  const good = ["wild", 0, 0, ""];
  expect(readWorld({ ...save, paths: [good] }).paths).toEqual([good]);
  const made = [null, ["wild", 0, 0], ["wild", 0.5, 0, ""], [7, 0, 0, ""], ["wild", 0, 0, "?"]];
  for (const bad of made) {
    expect(() => readWorld({ ...save, paths: [good, bad] }), JSON.stringify(bad)).toThrow();
  }
  expect(() => readWorld({ ...save, paths: Array.from({ length: 601 }, () => good) })).toThrow();
});
