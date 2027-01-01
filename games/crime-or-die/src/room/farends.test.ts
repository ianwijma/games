/**
 * The message for one player at the far end of every number: a byte over 127, two bytes over 32,767, and below zero where that can be. One
 * that is written or read with the wrong sign only shows there. Of these messages also all that a page reads out of them is stored, so two
 * mistakes that hide each other show as well. The messages of every day: `packets.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Flying } from "../features/helicopters/types";
import { inLines, pinsIn } from "../map/testpins";
import { dressedAs, lookFrom } from "../people/dressed";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import { noLaw } from "../play/law";
import { body, car, carLook, folkLook, quiet, seen, walker } from "./testnear";
import {
  fleetAt,
  isNewer,
  NEAR_MOST,
  type Near,
  type NearBody,
  type NearOil,
  type NearWalker,
  packNear,
  packSeats,
  readNear,
  readSeats,
  soundOfCar,
  soundsOf,
} from "./wire";

const holds = pinsIn(new URL("./farends.json", import.meta.url));

/**
 * What a page reads, every number to its last digit. A look goes by the name of its kind. So nothing in a message that is stored may need a
 * sine or a root, which another machine can work out a little differently: those are in `what a page works out` below.
 */
const asRead = (v: unknown): unknown =>
  JSON.parse(
    JSON.stringify(v, (key, one) => (key === "kind" && typeof one === "object" ? one.name : one)),
  );

const TURN = 2 * Math.PI;
/** Three quarters of a round: in two bytes that is over 32,767, and it comes back as it was. */
const WEST = 0.75 * TURN;
/** Below zero on both sides. */
const FAR = { x: -20_000.25, y: -30_000.75 };
const by = (dx: number, dy: number) => ({ x: FAR.x + dx, y: FAR.y + dy });
const many = <T>(count: number, make: (id: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i + 1));
const guide = FOLK.find((k) => k.name === "tourist") as Kind;

const patch = (id: number, lit: number, more: Partial<NearOil> = {}): NearOil => ({
  ...{ id, ...by(12, -13), wide: 1, old: 2, lit, burns: 3 },
  ...more,
});
const person = (id: number, more: Partial<NearWalker>) =>
  walker(id, { ...by(-id, id), dir: 0, ...more });
const driving = (id: number, more: Partial<NearBody>) =>
  body(id, { ...by(id, id), dir: 0, tail: more.dir ?? 0, ...more });

describe("the far end of", () => {
  const all: Record<string, Partial<Near>> = {
    "the player": {
      ...{ ack: 4_000_000_001, money: -2_000_000_001, health: 200.2, armour: 201.2, helped: 202 },
      ...{ gear: [9999, -1], ups: { body: 3, vest: 3, aid: 3, bag: 3 }, jails: 203 },
      barred: [4_000_000_002, 1],
      watched: { nerves: 1, blind: false, card: 201, told: false },
    },
    "the police": {
      law: {
        ...{ ...noLaw(), heat: 1, hides: 0.8, circle: { ...by(-900, -1500), r: 40_000 } },
        ...{ caller: { ...by(-300, 400), left: 4.5 }, known: 179.2, looks: 178.2 },
      },
      strips: [
        { id: 200, ...by(-30, 31), dir: WEST, long: 6.2, out: false },
        { id: 3, ...by(30, -31), dir: 0, long: 40, out: false },
        { id: 4, ...by(30, -31), dir: 0, long: 6.2, out: true },
      ],
      closed: [{ ...by(-700, -800), dx: 1, dy: 0, half: 15 }],
      air: {
        ...{ ...by(-200, -201), lx: by(-202, 0).x, ly: by(0, -203).y, h: 20.5, dir: WEST },
        ...{ whole: 0.8, sees: false, falls: false, army: false, gun: "fires" },
        ...{ gx: by(-204, 0).x, gy: by(0, -205).y },
      },
    },
    // Less than a second is still a second, and the byte for it is there.
    "the police in the last second": {
      law: { ...noLaw(), known: 0.5, looks: 0.5, caller: { ...by(3, 4), left: 0.02 } },
    },
    "what floats": {
      rafts: [
        {
          ...{ id: 40_005, ...by(-10, -11), dir: WEST, vx: -30.21, vy: 40.32, spin: -0.5 },
          look: {
            stamp: 40_006,
            // Very long, very wide, and with pieces in every bit of a byte.
            keys: [
              ...["pier:200:40007:201:0", "pier:200:40007:201:150", "pier:200:40007:203:17"],
              ...["pier:201:9:0:0", "pier:201:9:7:0", "pier:201:9:140:0"],
            ],
          },
        },
        { id: 1, ...by(10, 11), dir: 0, vx: 30.21, vy: -40.32, spin: 2.5, look: null },
      ],
      oil: [
        patch(40_008, 4000.06, { wide: 20.04, old: 21.06, burns: 4100.06 }),
        // The last three: right now, a moment ago, and not at all.
        ...[patch(2, 0), patch(3, 0.5), patch(4, -1)],
      ],
    },
    cars: {
      cars: [
        car(40_010, {
          ...{ ...by(-400, 300), h: -31.5, dir: WEST, vx: -12.34, vy: -56.78, spin: -5.5 },
          // On its roof, so its turn in space is as long as one without a root.
          ...{ damage: 60, mends: 200, tilt: [0, -1, 0, 0], arm: WEST, load: 200 },
          ...{ driver: 7, along: 9, trailer: { ...by(-401, 302), dir: WEST } },
          look: carLook({ dice: 0.8, aboard: 200, mates: 201, moor: "tie" }),
        }),
        // Without a look, and with it goes everything that could be taken for one.
        car(2, {
          ...{ ...by(1, 2), dir: 0, trailer: { ...by(3, 4), dir: 0 } },
          ...{ driver: 0, braking: true },
        }),
        car(3, { ...by(1, 2), dir: 0, spin: 1.25 }),
      ],
      trailers: [{ id: 40_013, kind: "livestock", ...by(-300, -301), dir: WEST }],
    },
    "fire and cranes": {
      fires: [{ ...by(-20, -21), h: -12, left: 200, water: 12.5 }],
      jets: [{ ...by(-22, -23), tx: by(-24, 0).x, ty: by(0, -25).y }],
      cranes: [
        { key: "spot:2:4000000003", mine: true, turn: WEST, out: -21.5, high: -14.25 },
        { key: "spot:3:5", mine: false, turn: 0, out: 1, high: 2 },
        // The name of a crane comes from the page of who works it.
        { key: "odd", mine: false, turn: 0, out: 1, high: 2 },
      ],
      pools: [
        { ...by(-26, -27), h: -4.5, left: 3.53, wide: 1.43, mine: false },
        { ...by(-26, -27), h: 1, left: 7.5, wide: 6.5, mine: false },
        { ...by(-26, -27), h: 1, left: 7.5, wide: 1, mine: true },
        { ...by(-28, -29), h: 5, left: 7, wide: 1, mine: false, behind: "smoke", out: WEST },
        { ...by(-28, -29), h: 5, left: 7, wide: 1, mine: false, behind: "roof" },
      ],
    },
    "what lies about": {
      drops: [{ id: 40_014, what: "smg", ...by(-32, -33), h: -31.5 }],
      bags: [{ id: 40_015, ...by(-1000, 1100), much: 750.6, mine: false }],
    },
    "the traffic": {
      missing: [{ service: 200, number: 201 }],
      bodies: [
        driving(40_016, {
          ...{ ...by(-400, -401), h: -6.25, dir: WEST, tail: 0.25 * TURN, v: 40 },
          line: { service: 202, number: 203, leg: 204, at: -1234.56 },
        }),
        // A slope only counts from so high on. And each thing by itself, without a look.
        ...[0.01, 0.04, 0.045, 3].map((h, i) => driving(i + 1, { h })),
        ...[driving(5, { braking: true }), driving(6, { tail: 0.5 * TURN })],
      ],
    },
    people: {
      walkers: [
        person(400, {
          ...{ id: 40_017, dir: WEST, v: 20, z: 10, low: -3, state: "call" },
          look: { look: folkLook(guide, { dice: 0.8, size: 1.2, head: "long" }), hangs: true },
        }),
        person(2, { look: { look: folkLook(guide, { item: "camera" }), hangs: false } }),
        ...[0.02, 0.025].map((z) => person(3, { z })),
        ...[-0.05, 0.055].map((low) => person(4, { low })),
        person(5, { burns: true }),
        person(6, { hurt: true }),
      ],
    },
  };
  test.each(Object.keys(all))("%s", (name) => {
    const { text, ...counts } = packNear(quiet({ ...FAR, ...all[name] }));
    const { ack, x, y, ...read } = readNear(text);
    expect({ x, y }).toEqual(FAR);
    // Of the others only what is not as for somebody alone: that is most of it.
    const alone = readNear(packNear(quiet(FAR)).text);
    const told = Object.entries(read).filter(
      ([key, v]) => JSON.stringify(v) !== JSON.stringify(alone[key as keyof Near]),
    );
    const own = asRead({ ack, ...Object.fromEntries(told) });
    holds(name, { counts, bytes: inLines(text), read: own });
  });

  test("somebody alone", () => {
    holds("alone", asRead(readNear(packNear(quiet(FAR)).text)));
  });

  test("everybody", () => {
    const list = [
      seen({
        ...{ ...FAR, dir: WEST, z: -3.5, h: -12.5, v: 40, arm: 200, sound: 202, cash: true },
        ...{ health: 62.2, armour: 200.2, left: 150.2 },
      }),
      seen({ flashy: true }),
      seen({ helmet: true }),
      seen({ sprays: true }),
      seen({ burns: true }),
    ];
    const text = packSeats(list);
    const [first, ...others] = readSeats(text);
    holds("seats", { bytes: inLines(text), first: asRead(first) });
    const flags = ["cash", "flashy", "helmet", "sprays", "burns"] as const;
    expect(others.map((one) => flags.filter((flag) => one?.[flag]))).toEqual([
      ...[["flashy"], ["helmet"], ["sprays"], ["burns"]],
    ]);
  });
});

describe("what is easily taken for something else", () => {
  const readOf = (more: Partial<Near>) => readNear(packNear(quiet({ ...FAR, ...more })).text);

  test("somebody who only stands there: the number of that sits in the same byte as what else is with them", () => {
    const [one, next] = readOf({ walkers: [person(1, { state: "stand" }), person(2, {})] }).walkers;
    const plain = { z: 0, low: 0, burns: false, hurt: false, look: null };
    expect(one).toMatchObject({ id: 1, state: "stand", ...plain });
    expect(next).toMatchObject({ id: 2, state: "walk", ...plain });
  });

  test("somebody who carries another thing than their kind does", () => {
    const look = folkLook(guide, { item: "none", dice: 0.8 });
    const [one] = readOf({ walkers: [person(1, { look: { look, hangs: false } })] }).walkers;
    expect(one?.look).toMatchObject({ look: { item: "none", head: "hair" }, hangs: false });
    expect(one?.look?.look.dice).toBe(204 / 255);
  });

  test("somebody of a kind that is not in the list, though it looks like one that is", () => {
    // Kinds are known by the thing itself, so a copy is none of them. Then it is the first one.
    const look = folkLook({ ...guide }, { item: guide.item });
    const [one] = readOf({ walkers: [person(1, { look: { look, hangs: false } })] }).walkers;
    expect(one?.look?.look.kind).toBe(FOLK[0]);
  });

  test("a car with one thing on it, of a kind that this page does not know", () => {
    const look = carLook({ vehicle: 250 });
    const [one] = readOf({ cars: [car(1, { ...by(1, 2), load: 1, look })] }).cars;
    expect(one?.load).toBe(1);
    expect(one?.look?.vehicle).toBe(0);
  });

  test("a police helicopter that sees nobody and aims at nothing", () => {
    const air: Flying = {
      ...{ ...by(1, 2), lx: by(3, 0).x, ly: by(0, 4).y, h: 9, dir: 0, whole: 1 },
      ...{ sees: false, falls: false, army: false, gun: "off", gx: 0, gy: 0 },
    };
    // Without a gun there is no spot for its bullets: that is where its light is.
    expect(readOf({ air }).air).toEqual({ ...air, gx: air.lx, gy: air.ly });
  });

  test("a hose with two ends and no water", () => {
    const lines = [[by(1, 1), by(2, 2)], [by(3, 3)]];
    const hoses = lines.map((line) => ({ line, spray: null }));
    expect(readOf({ hoses }).hoses).toEqual(hoses);
  });

  test("a number that is too big stays on its own side of zero", () => {
    const { money, fires } = readOf({
      money: 2 ** 40,
      fires: [90, -90].map((h) => ({ ...by(1, 1), h, left: 1, water: 0 })),
    });
    expect(money).toBe(2 ** 31 - 1);
    expect(fires.map(({ h }) => h)).toEqual([12.7, -12.8]);
  });

  test("more doors that stay closed to them than a byte can count", () => {
    const doors = (count: number) => many(count, (n) => 4_000_000_000 + n);
    expect(readOf({ barred: doors(200) }).barred).toEqual(doors(200));
    const { barred, locked } = readOf({ barred: doors(300), locked: 7 });
    expect(barred).toEqual(doors(255));
    expect(locked).toBe(7);
  });

  test("a fire of their own that is nearly out, and a strip with no length", () => {
    const pool = { ...by(1, 1), h: 0, wide: 1, mine: true };
    const { pools, strips } = readOf({
      pools: [
        { ...pool, left: 2 },
        { ...pool, left: 0 },
      ],
      strips: [{ id: 1, ...by(1, 1), dir: 0, long: 0, out: true }],
    });
    expect(pools.map(({ left, mine }) => [left, mine])).toEqual([
      [2, true],
      [0, true],
    ]);
    expect(strips[0]).toMatchObject({ long: 0, out: true });
  });

  test("pieces of a pier that share a byte, and not the first one", () => {
    const keys = ["pier:1:2:3:3", "pier:1:2:3:8", "pier:1:2:3:9"];
    const raft = { id: 1, ...by(1, 1), dir: 0, vx: 0, vy: 0, spin: 0, look: { stamp: 1, keys } };
    expect(readOf({ rafts: [raft] }).rafts?.[0]?.look?.keys).toEqual(keys);
  });

  test("a table without a hidden card", () => {
    const watched = { nerves: 0 as const, blind: true, card: null, told: true };
    expect(readOf({ watched }).watched).toEqual(watched);
  });

  test("a place that lies between two centimetres: all else is measured from the nearest one", () => {
    const at = { x: 1234.5675, y: -789.0125 };
    const { x, y, walkers } = readOf({
      ...at,
      walkers: [walker(1, { x: at.x + 10.008, y: at.y + 10.008 })],
    });
    expect({ x, y }).toEqual({ x: 1234.57, y: -789.01 });
    // In steps of two centimetres.
    expect(walkers[0]).toMatchObject({ x: x + 500 / 50, y: y + 500 / 50 });
  });
});

/** Not stored, because it needs a sine or a root. */
describe("what a page works out", () => {
  const readOf = (more: Partial<Near>) => readNear(packNear(quiet({ ...FAR, ...more })).text);

  test("a turn in space, which is as long as one again after it went in four bytes", () => {
    const tilt: [number, number, number, number] = [0.5, -0.5, 0.1, 0.7];
    const [one] = readOf({ cars: [car(1, { ...by(1, 2), tilt })] }).cars;
    const sent = [64, -63, 13, 89].map((v) => v / 127);
    const long = Math.hypot(...sent);
    expect(one?.tilt).toEqual(sent.map((v) => expect.closeTo(v / long, 14)));
  });

  test("which way a closed bridge lies", () => {
    const [one] = readOf({ closed: [{ ...by(1, 2), dx: -0.6, dy: -0.8, half: 4 }] }).closed;
    const steps = Math.round(((Math.atan2(-0.8, -0.6) + TURN) / TURN) * 65_536);
    const dir = (steps / 65_536) * TURN;
    expect(one).toMatchObject({ dx: Math.cos(dir), dy: Math.sin(dir) });
  });
});

test("the names of a message come in their own order, whichever piece fills them in", () => {
  // `scenes/print.ts` writes them down in this order.
  expect(Object.keys(readNear(packNear(quiet()).text)).join(" ")).toBe(
    "ack money health armour helped asks gear ups law jails table watched barred job race locked car along load x y bodies " +
      "walkers cars trailers rafts oil fires jets pools hoses cranes missing drops strips closed bags air",
  );
});

test("a message that is cut off anywhere is no message at all", () => {
  const all = { cars: [car(1, by(1, 2))], walkers: many(3, (id) => person(id, {})), rafts: [] };
  const { text } = packNear(quiet({ ...FAR, ...all }));
  expect(readNear(text).walkers).toHaveLength(3);
  const bytes = atob(text);
  // Also right between two people, where a list that is too short looks whole.
  for (let end = 0; end < bytes.length; end++) {
    const cut = btoa(bytes.slice(0, end));
    expect(() => readNear(cut), `${end} of ${bytes.length}`).toThrow();
  }
});

test("how much of a message each list may fill when it is alone", () => {
  expect(NEAR_MOST).toBe(2_100);
  const spot = by(1, 1);
  const lists: Partial<Near> = {
    rafts: many(400, (id) => ({ id, ...spot, dir: 0, vx: 0, vy: 0, spin: 0, look: null })),
    oil: many(400, (id) => patch(id, -1)),
    cars: many(400, (id) => car(id, spot)),
    trailers: many(400, (id) => ({ id, kind: "tank" as const, ...spot, dir: 0 })),
    fires: many(400, () => ({ ...spot, h: 1, left: 9, water: 1 })),
    jets: many(400, () => ({ ...spot, tx: spot.x, ty: spot.y })),
    cranes: many(400, (id) => ({ key: `spot:1:${id}`, mine: false, turn: 1, out: 2, high: 3 })),
    missing: many(800, () => ({ service: 1, number: 1 })),
    drops: many(400, (id) => ({ id, what: "crate" as const, ...spot, h: 0 })),
    pools: many(400, () => ({ ...spot, h: 0, left: 2, wide: 1, mine: false })),
    hoses: many(400, () => ({ line: [spot], spray: null })),
    strips: many(400, (id) => ({ id, ...spot, dir: 0, long: 5, out: false })),
    closed: many(400, () => ({ ...spot, dx: 1, dy: 0, half: 4 })),
    bags: many(400, (id) => ({ id, ...spot, much: id, mine: false })),
    bodies: many(400, (id) => body(id, spot)),
    walkers: many(400, (id) => walker(id, spot)),
  };
  const fits = Object.entries(lists).map(([name, list]) => {
    const { text, ...counts } = packNear(quiet({ ...FAR, [name]: list }));
    const read = readNear(text)[name as keyof Near] as readonly unknown[];
    // Of five of them the host hears it back.
    if (name in counts) expect(counts[name as keyof typeof counts], name).toBe(read.length);
    return [name, read.length];
  });
  holds("shares", Object.fromEntries(fits));
});

describe("small things", () => {
  test("a count that begins again after 255", () => {
    const newerThan = (count: number) =>
      Array.from({ length: 256 }, (_, n) => n).filter((n) => isNewer(n, count));
    // The next 127 are newer. The same one and all others are not.
    expect(newerThan(0)).toEqual(many(127, (n) => n));
    expect(newerThan(250)).toEqual([...many(122, (n) => n - 1), ...many(5, (n) => n + 250)]);
  });

  test("how somebody looks goes by the name of their kind, and an unknown one is nobody", () => {
    const look = folkLook(guide, { head: "bun" });
    const told = dressedAs(look);
    expect(told.kind).toBe("tourist");
    expect(told.look).not.toHaveProperty("kind");
    expect(lookFrom(told)).toEqual(look);
    expect(lookFrom(told)?.kind).toBe(guide);
    expect(lookFrom({ ...told, kind: "nobody" })).toBeNull();
  });

  test("a vehicle that this page does not know is the first one", () => {
    expect(fleetAt("no such thing")).toBe(0);
  });

  test("the horn and the radio of a car", () => {
    expect(soundsOf(soundOfCar(false, 200))).toEqual({ horn: false, radio: 127 });
    expect(soundsOf(soundOfCar(true, 126))).toEqual({ horn: true, radio: 126 });
    expect(soundsOf(soundOfCar(false, 1))).toEqual({ horn: false, radio: 1 });
  });
});
