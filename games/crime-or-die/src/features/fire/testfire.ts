/**
 * Buildings of paper, for the tests of fire in a building: rooms with the walls and the things that a test needs, so a flame can stand just
 * close enough to something, or just too far. They stand at a slant, and no two of them measure the same.
 *
 * **Only the rooms are made up.** Which squares a floor has, what of a wall can break, which shop is open to the street, what stands beside
 * a building and how the floors of a mall lie above each other: that is all worked out by the game itself, from this small map. And what the
 * town is asked goes in a list, in its order, together with every throw of the dice.
 */
import { vi } from "vitest";
import { STEP } from "../../drive/car";
import { DESIGNS } from "../../map/designs";
import { finderOf, type House } from "../../map/finder";
import { hashText } from "../../map/num";
import { BUILDING_STRIDE, type City } from "../../map/types";
import type { Guest } from "../../play/guest";
import { Stands } from "../../play/nearby";
import type { Town } from "../../play/town";
import { SOLID } from "../../shops/cells";
import { shopId } from "../../shops/company";
import { Grid } from "../../shops/grid";
import type { ThingName } from "../../shops/kind";
import { floorsOf } from "../../shops/mall";
import { type Piece, piecesOf } from "../../shops/pieces";
import type { Lift, Room } from "../../shops/room";
import type { Point, Rect, Side } from "../../shops/spots";
import type { Mall, Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import { Spread } from "./rules-spread";

/** How thick a wall is. */
const WALL = 0.15;
const designOf = (name: string) => DESIGNS.findIndex((d) => d.name === name);

/** A building: where its middle is, which way its front runs, and how big it is. */
interface Plan {
  design: string;
  x: number;
  y: number;
  ux: number;
  uy: number;
  width: number;
  depth: number;
  height: number;
}
/**
 * By island. The second one has a building with the same number as the first of the other one: who only looks at the number takes the one for
 * the other. The row is low. Its second part stands a bit back from the street and is higher, and the third one is not as deep.
 */
const PLANS: readonly (readonly Plan[])[] = [
  [
    { design: "shop-row", x: 100, y: 60, ux: 0.6, uy: -0.8, width: 40, depth: 16, height: 6 },
    { design: "mall-low", x: 300, y: 90, ux: 0.8, uy: 0.6, width: 20, depth: 14, height: 12 },
    { design: "mall-low", x: 500, y: 80, ux: 0.6, uy: 0.8, width: 32, depth: 30, height: 12 },
  ],
  [{ design: "mall-low", x: 1500, y: 70, ux: -0.8, uy: 0.6, width: 30, depth: 32, height: 12 }],
];
function cityOf(): City {
  const islands = PLANS.map((plans) => ({
    buildings: plans.flatMap((p) => {
      const own = [p.x, p.y, p.ux, p.uy, p.width, p.depth, p.height, 0.5, 0];
      if (own.length !== BUILDING_STRIDE) throw new Error("A building has other numbers now");
      return own;
    }),
    buildingKind: plans.map((p) => designOf(p.design)),
    ...{ places: [], blocks: { kind: [] }, paths: { kind: [] } },
  }));
  return { islands } as unknown as City;
}

/** The four walls round a room. `front`: in place of the one along the street. */
function round(wide: number, deep: number, front?: Side[]): Side[] {
  return [
    ...(front ?? [{ a0: 0, a1: wide, b0: 0, b1: WALL }]),
    { a0: 0, a1: WALL, b0: 0, b1: deep },
    { a0: wide - WALL, a1: wide, b0: 0, b1: deep },
    { a0: 0, a1: wide, b0: deep - WALL, b1: deep },
  ];
}
/** Something that stands in a room, by its middle. */
const thing = (name: ThingName, a: number, b: number, long = 1, far = long) => ({
  ...{ thing: name, turn: 0, high: 1, dice: 0.5, tone: undefined, behind: false },
  ...{ a0: a - long / 2, a1: a + long / 2, b0: b - far / 2, b1: b + far / 2 },
});
/** Stairs to another floor: where they begin, and where somebody comes off. */
export const stairs = (to: number, at: Point, out: Point): Lift => ({
  ...{ ...at, da: 1, db: 0, to, stairs: true },
  out: { ...out, da: 1, db: 0 },
});
interface Inner {
  walls?: Side[];
  front?: Side[];
  things?: ReturnType<typeof thing>[];
  counters?: Rect[];
  lifts?: Lift[];
  /** Where its door is, when that is not in the middle. */
  door?: number;
  /** Where there is floor, when that is not everywhere. */
  floor?: Rect[];
}
const roomOf = ({ kind, wide, deep }: Unit, inner: Inner = {}): Room => {
  const { door = wide / 2, lifts = [], floor } = inner;
  // Where somebody can walk: not through a wall, and not over what stands there.
  const grid = new Grid(wide, deep);
  for (const r of [...(inner.walls ?? []), ...(inner.things ?? []), ...(inner.counters ?? [])]) {
    grid.fill(grid.col(r.a0), grid.row(r.b0), grid.col(r.a1) + 1, grid.row(r.b1) + 1, SOLID);
  }
  return {
    ...{ kind, wide, deep, door, half: 0.8, split: deep, inner: wide / 2, grid },
    walls: [...round(wide, deep, inner.front), ...(inner.walls ?? [])],
    ...{ counters: inner.counters ?? [], tills: [], things: inner.things ?? [], spots: [] },
    ...((inner.lifts || floor) && {
      halls: { ...{ stalls: [], exits: [], dark: [], lifts }, ...(floor && { floor }) },
    }),
  } as unknown as Room;
};

/** Who does it, by their name in the list. They stand in the row, unless a test sends them somewhere. */
export const someone = (name: string, x = 100, y = 40) =>
  ({ name, shop: 0, hero: { x, y, h: 0 } }) as unknown as Guest & { name: string };

export function paperFire() {
  const city = cityOf();
  const finder = finderOf(city);
  const houses = [...finder.everyHouse()];
  const houseAt = (island: number, index: number) =>
    houses.find((h) => h.island === island && h.index === index) as House;
  const [row, mall, hall, far] = [houseAt(0, 0), houseAt(0, 1), houseAt(0, 2), houseAt(1, 0)];
  /** From the left front corner of a building: a spot so many metres along its front, and so far back. */
  const inHouse = (h: House, a: number, b: number) => onMapOf(h, a - h.width / 2, b - h.depth / 2);
  /** Shop number `n` of a building: from so many metres along its front, and so far back. */
  const shop = (
    h: House,
    n: number,
    from: number,
    back: number,
    wide: number,
    deep: number,
  ): Unit => {
    const [x, y] = inHouse(h, from, back);
    const own = {
      key: `${h.island}:${h.index}:${n}`,
      kind: { id: "paper" },
      face: "front",
      seed: n,
    };
    return { ...own, house: h, ...{ x, y, ux: h.ux, uy: h.uy, wide, deep } } as unknown as Unit;
  };
  const floors = (house: House, levels: number) =>
    floorsOf({
      house,
      levels,
      seed: 7,
      zone: "downtown",
      title: { name: "Paper" },
    } as unknown as Mall);
  const up = floors(mall, 3) as [Unit, Unit, Unit];
  const units = {
    // Two floors of five squares by four, and one of five by eight. Behind the first two there is only wall.
    A: shop(row, 0, 0, 0, 9.6, 8),
    B: shop(row, 1, 9.6, 0.48, 10.4, 8),
    C: shop(row, 2, 20, 0, 9.6, 15),
    ...{ M0: up[0], M1: up[1], M2: up[2] },
    // Against the right side of the mall, and a part of that building.
    D: shop(mall, 1, 20, 4, 6, 6),
    ...{ H: floors(hall, 1)[0] as Unit, F: floors(far, 1)[0] as Unit },
  };
  type Name = keyof typeof units;
  const inner: Partial<Record<Name, Inner>> = {
    A: {
      // A window on the left, and wall to the right of it.
      front: [
        { a0: WALL, a1: 3.84, b0: 0, b1: WALL, glass: "f0" },
        { a0: 3.84, a1: 9.6, b0: 0, b1: WALL },
      ],
      // Halfway in, from the left. On the right you walk round it.
      walls: [{ a0: WALL, a1: 5.76, b0: 3.92, b1: 4.08 }],
      things: [thing("goods", 2.88, 6), thing("oven", 8.64, 3), thing("plant", 6.72, 7, 0.5)],
    },
    M0: {
      // A vault, in which nothing burns through.
      walls: [{ a0: 14, a1: 14 + WALL, b0: 9, b1: 14, steel: true }],
      lifts: [
        stairs(1, { a: 5, b: 5 }, { a: 13, b: 3 }),
        stairs(2, { a: 17, b: 3 }, { a: 3, b: 11 }),
      ],
      // The first stairs themselves: of concrete.
      counters: [{ a0: 6.5, a1: 8.5, b0: 3.7, b1: 4.5 }],
    },
    M1: {
      // A window with wall beside it, and a thin wall between two rooms.
      front: [
        { a0: 0, a1: 4, b0: 0, b1: WALL, glass: "f0" },
        { a0: 4, a1: 20, b0: 0, b1: WALL },
      ],
      walls: [{ a0: 4, a1: 4 + WALL, b0: 9, b1: 13.8 }],
      lifts: [
        stairs(0, { a: 13, b: 3 }, { a: 5, b: 5 }),
        stairs(2, { a: 7, b: 9 }, { a: 15, b: 9 }),
      ],
      door: 4,
    },
    // To a floor that is not there.
    M2: { lifts: [stairs(3, { a: 9, b: 5 }, { a: 9, b: 9 })] },
    H: { things: [3, 9, 15, 21].map((a) => thing("goods", a, 1)) },
    // No floor in the two metres closest to the mall.
    D: { floor: [{ a0: 2, a1: 6, b0: 0, b1: 6 }] },
  };
  const rooms = new Map<string, { room: Room; pieces: Piece[] }>();
  for (const [name, u] of Object.entries(units)) {
    const room = roomOf(u, inner[name as Name]);
    rooms.set(u.key, { room, pieces: piecesOf(u, room) });
  }

  /** What happened, in that order. */
  const told: string[] = [];
  const nameOf = (u: Pick<Unit, "key">) =>
    (Object.keys(units) as Name[]).find((name) => units[name].key === u.key) ?? "?";
  const short = (v: number) => `${Math.round(v * 10) / 10}`;
  /** The name of a thing as a test reads it: `A 3_1` is a square of the floor, and `A glass 2,0.1` a pane with its middle there. */
  const called = (key: string): string => {
    const [what = "", ...rest] = key.split(":");
    for (const [name, u] of Object.entries(units)) {
      if (rest.join(":") === u.key) return `${what} of ${name}`;
      if (what === "char" && key.startsWith(`char:${u.key}:`)) return `${name} ${rest.at(-1)}`;
      const plain = what === "ash" ? key.replace("ash:", "stuff:") : key;
      const p = rooms.get(u.key)?.pieces.find((o) => o.key === plain);
      if (p) return `${name} ${what} ${short((p.a0 + p.a1) / 2)},${short((p.b0 + p.b1) / 2)}`;
    }
    return key;
  };
  const whose = (by: Guest | null) => (by as { name?: string } | null)?.name ?? "nobody";
  /** The same things once more, with where the town was told that it happened: in metres of that shop. */
  const spots: string[] = [];
  const notes = (what: string, key: string, x: number, y: number) => {
    const [, ...rest] = key.split(":");
    const u = Object.values(units).find((o) => `${rest.join(":")}:`.startsWith(`${o.key}:`));
    if (!u) return;
    const { a, b } = inUnit(u, x, y);
    spots.push(`${what} ${called(key)} at ${[a, b].map((v) => Math.round(v * 100) / 100 || 0)}`);
  };

  const flow = { now: 500, city, finder };
  // The real one, without all that else stands in a city: its own methods, and as much of its state as they ask for.
  const stands: Stands = Object.assign(Object.create(Stands.prototype), {
    ...{ city, flow, rooms, taken: new Set(), changed: [], opened: new Set(), watched: new Set() },
    ...{ walls: new Map(), bitten: new Map(), wounds: new Map(), dens: new Set(), onPier: null },
    units: new Map<House, Unit[]>([
      [row, [units.A, units.B, units.C]],
      [mall, [units.M0, units.D]],
      [hall, [units.H]],
      [far, [units.F]],
    ]),
    took(key: string, x: number, y: number) {
      told.push(`gone ${called(key)}`);
      notes("gone", key, x, y);
    },
  });
  const guests = [someone("me")];
  const town = {
    ...{ now: 50, flow, stands, guests },
    police: {
      crime(by: Guest | null, what: string, x: number, y: number) {
        told.push(`crime ${what} ${short(x)},${short(y)} by ${whose(by)}`);
      },
    },
    /** As in the game: what is gone already does not break twice, but it is asked all the same. */
    tearDown(key: string, x: number, y: number, ...[vx, vy, made, by]: Rest) {
      told.push(`tear ${called(key)} as ${made} by ${whose(by)}${vx || vy ? " and it flies" : ""}`);
      notes("tear", key, x, y);
      stands.take(key, x, y);
    },
  };
  type Rest = [vx: number, vy: number, made: string, by: Guest | null];
  const spread = new Spread(town as unknown as Town);

  /** Its own dice, one throw after the other. In the list each of them is the word `throw`. */
  const real = (spread as unknown as { roll(): number }).roll.bind(spread);
  let next = (): number => real();
  vi.spyOn(spread as unknown as { roll(): number }, "roll").mockImplementation(() => {
    told.push("throw");
    return next();
  });

  const numberOf = (u: Unit) => shopId(hashText(u.key));
  const burning = () => spread.all.map((f) => called(f.at.key));
  /** One step of the game: first the clocks, as `begin` of the town and the traffic do, then the fire. */
  const step = () => {
    town.now += STEP;
    flow.now += STEP;
    spread.step(STEP);
  };
  return {
    ...{ town, flow, stands, spread, told, spots, units, rooms, city },
    ...{ numberOf, nameOf, called, burning },
    step,
    /** That many seconds, one step at a time. `each`: after every step, with the seconds since the first. It stops when that gives true. */
    run(seconds: number, each?: (after: number) => unknown) {
      const many = Math.round(seconds / STEP);
      for (let k = 1; k <= many; k++) {
        step();
        if (each?.(k * STEP) === true) return k * STEP;
      }
      return seconds;
    },
    /**
     * The same as the owner's device does it: the traffic moves on by a tenth of a second at once, and then the town takes its six steps.
     * `each`: after every tick.
     */
    ticks(seconds: number, each?: (after: number) => unknown) {
      const many = Math.round(seconds * 10);
      for (let k = 1; k <= many; k++) {
        flow.now += 0.1;
        for (let n = 0; n < Math.round(0.1 / STEP); n++) {
          town.now += STEP;
          spread.step(STEP);
        }
        if (each?.(k / 10) === true) return k / 10;
      }
      return seconds;
    },
    /** From now on every throw gives these, one after the other, and then the last one for ever. */
    dice(...throws: number[]) {
      let k = 0;
      next = () => throws[Math.min(k++, throws.length - 1)] as number;
    },
    /** The dice of the game again. */
    ownDice() {
      next = real;
    },
    /** A spot in a shop on the map. */
    at: (u: Unit, a: number, b: number) => onMapOf(u, a, b),
    inHouse,
    /** What the list has since the last time somebody asked. */
    news: () => told.splice(0),
  };
}
export type PaperFire = ReturnType<typeof paperFire>;
