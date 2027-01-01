/**
 * The red lines of the army: of a sharpshooter who aims, and of a tank that holds still. Who has one, from where to where it goes, and how it
 * trembles. In a real street, with layers that only write down what they are told.
 */
import { describe, expect, test, vi } from "vitest";
import { NAMED } from "../../draw/drawers";
import { PATTERN } from "../../draw/solids";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { CREW, lookOf } from "../../people/folk";
import type { Loose } from "../../play/loose";
import { PLAIN, testSpot } from "../../play/testspot";
import { sameStreet } from "../../play/teststreet";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const street = sameStreet(city, HERE);

type Box = [along: number[], across: number[], high: number[], colour: number[], pattern: number];
interface Line {
  /** Which layer was asked for, and where the line begins and which way it goes in there. */
  room: number[];
  at: number[];
  boxes: Box[];
}
/** Who plays stands on the road. Everybody else is so many metres from there. */
function start() {
  const own = street();
  const { me, hero, town, flow } = own;
  Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0 });
  me.near.look(hero.x, hero.y);
  const aims = (x: number, is: Partial<Walker> = {}, kind: keyof typeof CREW = "sharpshooter") => {
    const w = flow.people.join(HERE.x + x, HERE.y, lookOf(CREW[kind], 3), undefined, 900);
    if (!w) throw new Error("no street");
    return Object.assign(w, { state: "fight", dx: 1, dy: 0, low: 0 }, is);
  };
  const tank = (x: number, is: Partial<Loose> = {}) =>
    Object.assign(
      town.free(vehicleOf("army-tank"), [94, 104, 62], 0.4, HERE.x + x, HERE.y, 0),
      { driven: false, locks: true },
      is,
    );
  const draws = (clock = 0): Line[] => {
    const lines: Line[] = [];
    const life = {
      roomAt(of: unknown, ...room: number[]) {
        expect(of === flow).toBe(true);
        const line: Line = { room, at: [], boxes: [] };
        lines.push(line);
        const layer = {
          at(...at: number[]) {
            line.at = at;
            return layer;
          },
          box: (...box: Box) => void line.boxes.push(box),
        };
        return layer;
      },
    };
    NAMED.lasers.street({ life, world: me, others: [], clock } as never);
    return lines;
  };
  /** No building in the way, and who plays is somewhere else: then nothing stops a line. */
  const isEmpty = () => {
    vi.spyOn(town.stands, "wallsOf").mockReturnValue([]);
    vi.spyOn(me.near, "wallsAt").mockReturnValue([]);
    Object.assign(hero, { x: HERE.x + 5000 });
  };
  return { ...own, aims, tank, draws, isEmpty };
}
const close = (all: readonly number[] | undefined, to: readonly number[]) => {
  expect(all).toHaveLength(to.length);
  to.forEach((v, k) => void expect(all?.[k]).toBeCloseTo(v, 6));
};
const [RED, SPOT] = [
  [255, 44, 40],
  [255, 90, 80],
];

describe("of a sharpshooter", () => {
  test("from before their eyes to who stands in it, with a spot at the end", () => {
    const { aims, draws } = start();
    aims(-30);
    const [line, ...more] = draws();
    expect(more).toEqual([]);
    close(line?.room, [HERE.x - 28.3, HERE.y, 0]);
    close(line?.at, [HERE.x - 28.3, HERE.y, 1, 0, 0]);
    const [long, spot] = line?.boxes ?? [];
    const stop = long?.[0][1] as number;
    // To the edge of whoever it is.
    expect(stop).toBeGreaterThan(27.3);
    expect(stop).toBeLessThan(28.3);
    close(long?.[0], [0, stop]);
    close(long?.[1], [-0.06, 0.06]);
    expect(long?.slice(2)).toEqual([[1.18, 1.21], RED, PATTERN.light]);
    close(spot?.[0], [stop - 0.2, stop + 0.1]);
    expect(spot?.slice(1)).toEqual([[-0.16, 0.16], [1.95, 2.02], SPOT, PATTERN.light]);
  });

  test("it goes the way they look, from as high as they stand, and no further than they shoot", () => {
    const { aims, draws, isEmpty } = start();
    isEmpty();
    // High over everything that stands round them.
    aims(0, { dx: 0, dy: -1, low: 30 });
    const [line] = draws();
    close(line?.room, [HERE.x, HERE.y - 1.7, 30]);
    close(line?.at, [HERE.x, HERE.y - 1.7, 0, -1, 30]);
    close(line?.boxes[0]?.[0], [0, 42]);
  });

  test("it trembles a bit", () => {
    const { aims, draws } = start();
    aims(-30);
    const wide = (clock: number) => draws(clock)[0]?.boxes[0]?.[1];
    const most = Math.PI / 2 / 23;
    close(wide(most), [-0.072, 0.072]);
    close(wide(3 * most), [-0.048, 0.048]);
  });

  test("only of who aims, and of nobody else who shoots", () => {
    const { aims, draws } = start();
    aims(-30, { state: "work" });
    aims(-20, {}, "soldier");
    aims(-25, {}, "rocketeer");
    expect(draws()).toEqual([]);
    for (const x of [-30, -35]) aims(x);
    expect(draws()).toHaveLength(2);
  });

  test("in a shop only who is in there too, and there it is short", () => {
    const { me, aims, tank, draws } = start();
    const inside = aims(-30, { indoors: { id: 7 } as never });
    expect(draws()).toEqual([]);
    // What aims at somebody in the street is nothing to see in there, and neither is a tank.
    aims(-20);
    tank(-15);
    const shop = vi.spyOn(me, "shop", "get").mockReturnValue(7);
    const all = draws();
    expect(all).toHaveLength(1);
    close(all[0]?.at, [inside.x + 1.7, inside.y, 1, 0, 0]);
    close(all[0]?.boxes[0]?.[0], [0, 42 * 0.3]);
    shop.mockReturnValue(8);
    expect(draws()).toEqual([]);
  });
});

describe("of a tank", () => {
  test("only while it holds still, out of the end of its barrel, wider, and without a spot", () => {
    const { tank, draws } = start();
    const car = tank(-30);
    tank(-50, { locks: false });
    const [line, ...more] = draws();
    expect(more).toEqual([]);
    close(line?.room, [HERE.x - 25, HERE.y, 0]);
    close(line?.at, [HERE.x - 25, HERE.y, 1, 0, 0]);
    expect(line?.boxes).toHaveLength(1);
    const [long, wide, ...rest] = line?.boxes[0] ?? [];
    expect(long?.[0]).toBe(0);
    expect(long?.[1]).toBeGreaterThan(24);
    expect(long?.[1]).toBeLessThan(25);
    close(wide, [-0.13, 0.13]);
    expect(rest).toEqual([[1.86, 1.9], [255, 52, 40], PATTERN.light]);
    car.locks = false;
    expect(draws()).toEqual([]);
  });

  test("the way its turret points, from as high as it stands, to forty metres from its middle", () => {
    const { tank, draws, isEmpty } = start();
    isEmpty();
    tank(0, { dir: 0.5, arm: Math.PI / 2 - 0.5, h: 30 });
    const [line] = draws();
    close(line?.room, [HERE.x, HERE.y + 5, 30]);
    close(line?.at, [HERE.x, HERE.y + 5, 0, 1, 30]);
    close(line?.boxes[0]?.[0], [0, 35]);
  });

  test("it trembles more", () => {
    const { tank, draws } = start();
    tank(-30);
    const wide = (clock: number) => draws(clock)[0]?.boxes[0]?.[1];
    const most = Math.PI / 2 / 30;
    close(wide(most), [-0.18, 0.18]);
    close(wide(3 * most), [-0.08, 0.08]);
  });
});
