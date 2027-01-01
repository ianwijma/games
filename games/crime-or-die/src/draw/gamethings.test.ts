/**
 * What stands in a casino, an arcade and a club, as it is drawn: every machine, table and stage at eight moments, each with dice of its own. In
 * `gamethings.json` stands for each moment how many calls it takes and a number for all of them in their order: what it draws, where, how high
 * and in which colour. To the millimetre, so the last bit of a sine never matters.
 *
 * Whoever only moves this code changes none of them. When a change is meant, store them again as `map/testpins.ts` says.
 */
import { describe, expect, test } from "vitest";
import type { GameDef } from "../casino/gamedef";
import { GAMES, type GameName } from "../casino/games";
import stools from "../casino/places.json";
import { hashText } from "../map/num";
import { THING_SIZE, type ThingName } from "../shops/kind";
import { ARCADE } from "./arcadethings";
import { CLUB } from "./clubthings";
import { GAME_THINGS } from "./gamethings";
import pins from "./gamethings.json";
import { HALL } from "./hallthings";
import { drawThing, MOVES } from "./shopthings";
import { Solids } from "./solids";

type Spot = readonly [a: number, b: number];
/** Writes down every call. `covers`: whether something stands on that spot, up to a height. */
class Told extends Solids {
  readonly calls: string[] = [];
  readonly rounds: { a: number; b: number; r: number; z: readonly [number, number] }[] = [];
  private readonly blocks: { a: Spot; b: Spot; z: Spot }[] = [];
  private tells(what: string, all: readonly unknown[]) {
    const mm = (_: string, v: unknown) =>
      typeof v === "number" ? Math.round(v * 1000) / 1000 + 0 : v;
    this.calls.push(`${what} ${JSON.stringify(all, mm)}`);
  }
  override box(...all: Parameters<Solids["box"]>) {
    this.tells("box", all);
    this.blocks.push({ a: all[0], b: all[1], z: all[2] });
    super.box(...all);
  }
  override round(...all: Parameters<Solids["round"]>) {
    this.tells("round", all);
    const [a, b, r, z] = all;
    this.rounds.push({ a, b, r, z });
    super.round(...all);
  }
  override beam(...all: Parameters<Solids["beam"]>) {
    this.tells("beam", all);
    super.beam(...all);
  }
  covers([a, b]: Spot): boolean {
    const isIn = ([from, to]: Spot, v: number) => from < v && v < to;
    return (
      this.blocks.some((o) => isIn(o.a, a) && isIn(o.b, b)) ||
      this.rounds.some((o) => Math.hypot(o.a - a, o.b - b) < o.r)
    );
  }
}

const TONES = [
  [200, 60, 60],
  [60, 60, 200],
  [60, 160, 60],
] as const;
function drawn(name: ThingName, dice: number, clock: number): Told {
  const o = new Told();
  const [long, deep] = THING_SIZE[name];
  drawThing(name, o, [long, deep], dice, TONES, undefined, clock);
  return o;
}
const names = Object.keys(pins) as (keyof typeof pins)[];
/**
 * Dice and a clock for each of the eight moments. At the second one all that is rare happens at once: the photo booth flashes, somebody pulls
 * the arm of a bandit, the dice still roll and the coins are in the air. At the sixth one the dome over the three dice is halfway up.
 */
const MOMENTS: readonly (readonly [dice: number, clock: number])[] = [
  [0.13, 0],
  [0.5, 2.217],
  [0.748, 7.7],
  [0.366, 15.4],
  [0.984, 23.3],
  [0.602, 32.3],
  [0.22, 41.9],
  [0.838, 64.3],
];

test.each(names)("%s is drawn as it always was", (name) => {
  const now = MOMENTS.map(([dice, clock]) => {
    const { calls } = drawn(name, dice, clock);
    return `${calls.length} ${hashText(calls.join("\n")).toString(36)}`;
  });
  expect(now.join(", ")).toBe(pins[name]);
});

test("what is made to measure is as long and as deep as the room says, and the rest always has one size", () => {
  const asWideAs = (name: ThingName, more: number) => {
    const o = new Told();
    const [long, deep] = THING_SIZE[name];
    drawThing(name, o, [long + more, deep + more], 0.5, TONES, undefined, 7.7);
    return hashText(o.calls.join("\n")).toString(36);
  };
  const grows = names.filter((name) => asWideAs(name, 0) !== asWideAs(name, 1));
  expect(Object.fromEntries(grows.map((name) => [name, asWideAs(name, 1)]))).toEqual({
    // The cabinets along a wall, and a claw with two of them in one.
    ...{
      fighter: "1mubqqz",
      lightgun: "fx2ex7",
      racer: "jo9g2x",
      moto: "xfh8i3",
      jetski: "2the0c",
    },
    ...{ claws: "y4ogrv", capsules: "15ilso5", prizewall: "1l5zd55", pitrope: "1il78v0" },
    ...{ stage: "mq6uru", smallstage: "o5ai80", dancefloor: "1hy7d70" },
  });
});

describe("the list", () => {
  const games = Object.keys(GAME_THINGS) as GameName[];
  test("what somebody can sit down at for a game is drawn in the file of that game", () => {
    const elsewhere = games.flatMap((game) => {
      const { at }: GameDef<never> = GAMES[game];
      return Object.keys(at).filter((thing) => !(thing in GAME_THINGS[game]));
    });
    // A bar has one of these too, so it stands among the things of the shops.
    expect(elsewhere).toEqual(["arcadegame"]);
  });
  test("a thing is drawn in one file only, or one of the two is never seen", () => {
    const all = [...Object.values(GAME_THINGS), ARCADE, HALL, CLUB].flatMap((o) => Object.keys(o));
    expect(all.filter((thing, k) => all.indexOf(thing) !== k)).toEqual([]);
    // And here each of them has a line in the pins, with the small stage, that is the same one in another size.
    expect([...all, "smallstage"].sort()).toEqual([...names].sort());
  });
});

describe("what moves", () => {
  const looks = (name: ThingName) =>
    new Set(MOMENTS.map(([, clock]) => drawn(name, 0.5, clock).calls.join()));
  test("a room is drawn again in every picture for all but these", () => {
    const still = ["capsules", "changer", "pool", "prizewall", "velvet"];
    expect(names.filter((name) => !MOVES.has(name)).sort()).toEqual(still);
  });
  test("those stand still, and all others do move, or the room is drawn again for nothing", () => {
    const moves = names.filter((name) => looks(name).size > 1);
    // A rope counts as something that moves, and never does. Nobody sees that.
    expect(names.filter((name) => MOVES.has(name) && !moves.includes(name))).toEqual(["pitrope"]);
    expect(moves.filter((name) => !MOVES.has(name))).toEqual([]);
  });
});

/** The rules say where somebody sits down, in `casino/games/`, and the drawing puts a stool there. Nothing else holds that both agree. */
describe("where they sit", () => {
  const all = Object.keys(stools) as (keyof typeof stools)[];
  const spotsOf = (name: keyof typeof stools) =>
    (stools[name].stools as number[][]).map(([a = 0, b = 0]) => [a, b] as const);
  /** The seat is a part of the machine, as in a car. */
  const BUILT_IN = ["racer", "racers", "moto"];
  const sat = all.filter((name) => !stools[name].stands);

  test.each(sat.filter((name) => !BUILT_IN.includes(name)))(
    "%s has a stool at every place, and nowhere else",
    (name) => {
      const seats = drawn(name, 0.37, 12.3).rounds.filter(
        ({ r, z }) => r === 0.17 && z[1] === 0.55,
      );
      const spots = spotsOf(name);
      expect(seats).toHaveLength(spots.length);
      // Within two millimetres, because the rules are kept to the millimetre.
      const near = ([a, b]: Spot) => seats.filter((o) => Math.hypot(o.a - a, o.b - b) < 0.002);
      expect(spots.map((at) => near(at).length)).toEqual(spots.map(() => 1));
    },
  );
  test.each(BUILT_IN as (keyof typeof stools)[])("in the %s they sit in its own seat", (name) => {
    expect(stools[name].stands).toBe(false);
    const o = drawn(name, 0.37, 12.3);
    expect(spotsOf(name).filter((at) => !o.covers(at))).toEqual([]);
  });
  test("who stands at one has nothing under their feet, and no stool in their way", () => {
    const standing = all.filter((name) => stools[name].stands);
    expect(standing.length).toBeGreaterThan(8);
    for (const name of standing) {
      const o = drawn(name, 0.37, 12.3);
      expect(
        spotsOf(name).filter((at) => o.covers(at)),
        name,
      ).toEqual([]);
    }
  });
});
