/**
 * The text of every program of the graphics card. No test can run one, and a card only says in a browser what is wrong with it: then all
 * that it draws is gone. So here stands a code for each text, and a change that nobody meant is red.
 *
 * A change that is meant gets its new code here in the same commit, after a look at the picture in a browser. What they share, such as a
 * colour of the ground, changes more than one.
 */
import { expect, test } from "vitest";
import { hashText } from "../map/num";
import * as building from "./shaders/building";
import * as field from "./shaders/field";
import * as flat from "./shaders/flat";
import * as ground from "./shaders/ground";
import * as leaf from "./shaders/leaf";
import * as road from "./shaders/road";
import * as solid from "./shaders/solid";
import * as skies from "./skyshaders";

const PROGRAMS = Object.entries({
  ...building,
  ...field,
  ...flat,
  ...ground,
  ...leaf,
  ...road,
  ...solid,
  ...skies,
}).flatMap(([name, text]) =>
  typeof text === "string" && /_(?:VERTEX|FRAGMENT)$/.test(name) ? [[name, text] as const] : [],
);

test("every program has the text it had", () => {
  const now = PROGRAMS.map(([name, text]) => [
    name,
    `${text.length} ${hashText(text).toString(36)}`,
  ]);
  expect(Object.fromEntries(now)).toEqual({
    BUILDING_VERTEX: "5992 1hmew7v",
    BUILDING_FRAGMENT: "15178 euc7hy",
    SHADOW_VERTEX: "4481 1fxyiu8",
    SHADOW_FRAGMENT: "122 18vda9t",
    FIELD_VERTEX: "3760 gipszo",
    FIELD_FRAGMENT: "16028 1pv1ea1",
    SPRITE_VERTEX: "4276 10mga4m",
    SPRITE_FRAGMENT: "6622 n8te26",
    GLOW_VERTEX: "3993 1psoibq",
    GLOW_FRAGMENT: "1053 bawes5",
    SIGNS_VERTEX: "4476 1gse9l7",
    SIGNS_FRAGMENT: "7258 yl8tah",
    GROUND_VERTEX: "3812 1oh0zoy",
    GROUND_FRAGMENT: "23120 1vvnfs2",
    LEAF_VERTEX: "4163 1np2d9p",
    LEAF_FRAGMENT: "7548 f2ep2x",
    ROAD_VERTEX: "3710 134sfo4",
    ROAD_FRAGMENT: "9836 1351q4j",
    SOLID_VERTEX: "6677 1f8j1pm",
    SOLID_FRAGMENT: "12315 nd3rgd",
    SOLID_SHADOW_VERTEX: "5046 1u83atj",
    FALL_VERTEX: "2292 aoc74x",
    FALL_FRAGMENT: "112 8cdiky",
  });
});

test("no program has a hole in it, where something was not there yet while the files loaded", () => {
  const holes = PROGRAMS.filter(([, text]) => /undefined|NaN|\[object/.test(text));
  expect(holes.map(([name]) => name)).toEqual([]);
});
