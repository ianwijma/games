/**
 * The pieces of a fight ask each other by way of the class: `fight.sight(…)`, and never the function behind it. A test or a page can put something
 * else in the place of such a line, and a piece that goes past it would not hear of that.
 *
 * So each of these does one thing, with an ear on every line that more than one piece asks, and has all that was asked in order. What a piece
 * asks past the class is missing here then.
 */
import { expect, test, vi } from "vitest";
import { numberOfArm } from "../../people/arms";
import type { Inside } from "../../shops/inside";
import type { Piece } from "../../shops/pieces";
import { only, paperFighter } from "../testfight";

type On = ReturnType<typeof paperFighter>;
const LINES = [
  ...["has", "put", "sight", "way", "look", "targets", "facing", "helped", "send", "shoot", "upTo"],
  ...["bang", "harm", "wreck", "smashes", "among"],
];
const GETTERS = ["mates", "rivals", "outdoors", "folk"];

/** An ear on all of those. Gives what they heard. */
function listens({ fight }: On): string[] {
  const all: string[] = [];
  const own = fight as unknown as Record<string, (...all: unknown[]) => unknown>;
  for (const name of LINES) {
    const real = own[name]?.bind(fight);
    vi.spyOn(own, name).mockImplementation((...given) => {
      all.push(name);
      return real?.(...given);
    });
  }
  for (const name of GETTERS) {
    const { get } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(fight), name) ?? {};
    Object.defineProperty(fight, name, {
      get() {
        all.push(name);
        return get?.call(fight);
      },
    });
  }
  return all;
}

const FROM = { x: 0, y: 0, h: 0, dir: 0 };
const wayOf = ({ hero }: On) => Math.atan2(hero.dy, hero.dx);
const shot = (on: On) => on.step({ fire: true, aim: wayOf(on), exact: true });
/** Only what this one does where it lands, and not how they came to it. */
const lands = (on: On) => {
  const blow = { t: 1, dir: wayOf(on), side: 1, landed: false };
  Object.assign(on.fight, { blow, rests: 1 });
  on.step();
};
/** They look that way in there: along the front, and into the shop. */
const looks = ({ hero }: On, inside: Inside, da: number, db: number) => {
  const [dx, dy] = inside.wayOnMap(da, db);
  Object.assign(hero, { dx, dy });
};
/** In a shop, with a thing right before them. */
const thing = (on: On) => {
  const inside = on.shop();
  const box = { key: "k", kind: { name: "wood" }, high: 2, less: 0, a0: 31, a1: 32, b0: 5, b1: 7 };
  vi.spyOn(inside, "pieces", "get").mockReturnValue([box as unknown as Piece]);
  vi.spyOn(inside, "wears").mockReturnValue(true);
  looks(on, inside, 1, 0);
};
/** In a shop, with one of its people four metres before them. */
const inShop = (on: On) => {
  const inside = on.shop({ guests: 1 });
  Object.assign(inside.people[0] as object, { a: 34, b: 6, down: 0 });
  looks(on, inside, 1, 0);
};
const atWindow = (on: On) => looks(on, on.shop({}, { a: 10, b: 3 }), 0, -1);

/** What they have and where, what they do, and all that is asked for that. */
const DOES: Record<string, [puts: (on: On) => unknown, does: (on: On) => unknown, asks: string]> = {
  "gets a gun": [() => {}, ({ fight }) => fight.give("smg"), "has has put has"],
  "comes in with a gun": [
    () => {},
    ({ fight }) => fight.wear(only({ smg: 1 })),
    // Of each weapon whether it is theirs, and then the same of what they hold.
    `has put has put has has put has${" has".repeat(13)}`,
  ],
  "gets a box": [
    ({ fight }) => fight.wear(only({ smg: 1 })),
    ({ fight }) => fight.refill(),
    "has has has has has has has put",
  ],
  "shoots without aiming": [
    (on) => on.holds("sniper"),
    (on) => on.step({ fire: true }),
    "facing targets folk outdoors mates put shoot rivals mates way upTo smashes bang",
  ],
  "aims with a thumb": [
    (on) => on.holds("sniper"),
    (on) => on.step({ aim: 0 }),
    "helped targets folk outdoors mates look",
  ],
  "holds back a grenade": [
    (on) => on.holds("grenade"),
    (on) => on.step({ fire: true }),
    "facing targets folk outdoors mates targets folk outdoors mates look",
  ],
  "fires a cannon": [
    (on) => {
      on.sits("tank", "car", { vehicle: { name: "army-tank" }, arm: 0 });
      on.step();
    },
    (on) => on.step({ fire: true, aim: 0 }),
    "helped targets folk outdoors mates look send sight rivals mates way bang look",
  ],
  "shoots somebody": [
    (on) => [on.holds("sniper"), on.walker("w", 9, 0)],
    shot,
    "put look shoot rivals mates way upTo smashes harm bang",
  ],
  "shoots out of a pocket that two guns share": [
    (on) => on.holds("pistol"),
    shot,
    "put has look shoot rivals mates way upTo smashes bang",
  ],
  "shoots a thing in a shop": [
    (on) => [on.holds("sniper"), thing(on)],
    shot,
    "put look shoot rivals mates way upTo smashes wreck bang",
  ],
  "sees somebody shoot": [() => {}, ({ fight }) => fight.seen(FROM, numberOfArm("sniper")), "way"],
  "a rocket leaves": [(on) => on.holds("rocket"), lands, "send sight rivals mates way bang look"],
  "a rocket leaves through a window": [
    (on) => [on.holds("rocket"), atWindow(on)],
    lands,
    "send sight rivals mates way smashes bang look",
  ],
  "a flame on somebody in a shop": [
    (on) => [on.holds("flamer"), inShop(on)],
    lands,
    "sight rivals mates way among smashes folk harm rivals mates bang",
  ],
  "a flame through a window": [
    (on) => [on.holds("flamer"), atWindow(on)],
    lands,
    "sight rivals mates way among smashes folk outdoors rivals mates bang",
  ],
  "a bat on somebody": [
    (on) => [on.holds("bat"), on.walker("w", 1, 0)],
    lands,
    "among folk harm mates",
  ],
  "a bat on a thing": [(on) => [on.holds("bat"), thing(on)], lands, "among folk mates wreck"],
  "looks where a bullet goes": [
    (on) => on.holds("smg"),
    ({ fight }) => fight.sight(0),
    "sight rivals mates way",
  ],
  "looks how far a flame goes": [() => {}, ({ fight }) => fight.flame(FROM, 7, null), "way"],
};

test("every piece goes by way of the class", () => {
  const all = Object.entries(DOES).map(([name, [puts, does]]) => {
    const on = paperFighter();
    puts(on);
    const heard = listens(on);
    does(on);
    return [name, heard.join(" ")];
  });
  expect(Object.fromEntries(all)).toEqual(
    Object.fromEntries(Object.entries(DOES).map(([name, [, , asks]]) => [name, asks])),
  );
});

test("how far their own car goes that way is asked by way of the class too: by who aims, shoots and burns", () => {
  const rims = (id: Parameters<On["holds"]>[0], does: (on: On) => unknown) => {
    const on = paperFighter();
    on.holds(id);
    on.sits("own");
    on.walker("w", 9, 0);
    const rim = vi.spyOn(on.fight as never as { rim(dir: number): number }, "rim");
    does(on);
    return rim.mock.calls.length;
  };
  // A shot: one for each bullet.
  expect([rims("sniper", shot), rims("shotgun", shot)]).toEqual([1, 7]);
  // A flame: for where it ends, and for who is in it.
  expect(rims("flamer", lands)).toBe(2);
  expect(rims("smg", (on) => on.fight.sight(0))).toBe(1);
  // Of everybody who is there.
  expect(rims("smg", (on) => on.step({ aim: 0 }))).toBe(1);
  const aims = (on: On) => {
    Object.assign(on.fight, { aims: 0 });
    return on.fight.barrel;
  };
  expect(rims("smg", aims)).toBe(1);
});
