/**
 * Messages between the devices of a room, byte for byte as they were on 31 December 2026. A page that is open goes on with the version
 * it has, so these bytes may only change on purpose. Every message here is made by hand, in `testnear.ts` and below.
 */
import { describe, expect, test } from "vitest";
import { asSent, inLines, pinsIn } from "../map/testpins";
import { CREW, FOLK, type Kind } from "../people/folk";
import type { Flying } from "../play/chopper";
import { NO_SIGHT } from "../play/jobconsts";
import type { JobSight } from "../play/jobsight";
import { MOST_HEAT, noLaw } from "../play/law";
import type { RaceSight } from "../play/races";
import { body, bytesOf, car, carLook, folkLook, near, quiet, seen, walker } from "./testnear";
import {
  type Controls,
  MOST_REPORTS,
  NEAR_MOST,
  NEUTRAL,
  type Near,
  type NearOil,
  type NearRaft,
  type Pose,
  packControls,
  packNear,
  packSeats,
  parseControls,
  type Report,
  type Rig,
  readNear,
  readSeats,
  type Wheels,
} from "./wire";

const holds = pinsIn(new URL("./packets.json", import.meta.url));

/** The bytes are those that were stored, and what a page reads out of them is what went in: it packs to the same bytes. */
function pinned(name: string, message: Near) {
  const { text, ...counts } = packNear(message);
  holds(name, { counts, bytes: inLines(text) });
  expect(packNear(readNear(text)).text, "read and packed again").toBe(text);
  return { text, counts };
}

const guide = FOLK.find((k) => k.name === "tourist") as Kind;
const raft = (id: number, more: Partial<NearRaft> = {}): NearRaft => ({
  ...{ id, ...near(id, -id), dir: 0.5, vx: 0.31, vy: -0.27, spin: 0.0123, look: null },
  ...more,
});
/** Out of two piers, and not every piece of them. */
const PIECES = ["pier:1:300:4:0", "pier:1:300:4:2", "pier:1:300:6:1", "pier:2:7:0:0"];
const patch = (id: number, more: Partial<NearOil> = {}): NearOil => ({
  ...{ id, ...near(-id, id), wide: 9.5, old: 12.3, lit: -1, burns: 50 },
  ...more,
});

const chopper: Flying = {
  ...{ ...near(16, 17), lx: near(18, 0).x, ly: near(0, 19).y, h: 9.5, dir: 4.4, whole: 0.8 },
  ...{ sees: true, falls: false, army: true, gun: "aims", gx: near(24, 0).x, gy: near(0, 25).y },
};
/** What somebody in a job sees, with something in every list. */
const sight: JobSight = {
  marks: [
    ["goal", 1.234, 5.678],
    ["foe", 7.5, 8.25],
  ],
  lies: [[9.5, 10.75]],
  piles: [[11.5, 12.75, 3]],
  ...{ looks: "powder", part: 0.333, work: "film", can: "load", into: "Goliard", carries: true },
  ...{ loaded: 4, step: "gate", cone: [13.5, 14.75, 0.55, true], ship: [15, 6], raids: [[16, 5]] },
  clues: [["pile", 7]],
  said: 2,
};
/** And in a boat race. */
const race: RaceSight = {
  ...{ phase: "on", kind: "clock", mine: true, by: "ann", time: 1.23, lap: 2, laps: 3, next: 4 },
  ...{ place: 5, of: 6, medals: [71.25, 82.5, 93.75], best: 64.125, foes: [17, 18], end: null },
};

/** Something of everything, and every flag at least once on and once off. */
const busy = quiet({
  ...{ ack: 70_001, money: -1234, health: 62.4, armour: 17.2, helped: 254, asks: true },
  gear: [0, -1, 48, 9999],
  ups: { body: 1, vest: 2, aid: 3, bag: 1 },
  law: {
    ...{ heat: 5, seen: false, hides: 0.4, circle: { ...near(-900, 1500), r: 260 } },
    ...{ grip: 0.7, caller: { ...near(12, 13), left: 3.5 }, known: 170.2, looks: 33.3 },
    cuffs: true,
  },
  ...{ jails: 7, car: 501, along: 502, load: 503 },
  bodies: [
    body(601, { line: { service: 4, number: 3, leg: 2, at: 1234.56 }, siren: true }),
    body(602, { look: { vehicle: 25, colour: [9, 8, 7], dice: 0.6, trailer: "logs" }, tail: 1.2 }),
    body(603, { h: 6.25, braking: true, look: { ...carLook(), vehicle: 3 } }),
  ],
  walkers: [
    walker(701, { look: { look: folkLook(guide), hangs: true } }),
    walker(702, { hurt: true, z: 1.5, state: "fly", v: 6.2 }),
    walker(703, { burns: true, low: -3.2, state: "flee" }),
    walker(704, {
      state: "kneel",
      look: { look: folkLook(CREW.medic, { item: "camera", head: "beanie" }), hangs: false },
    }),
  ],
  cars: [
    car(501, {
      ...{ vx: 12.34, vy: -5.67, spin: 1.5, damage: 40, mends: 3, braking: true, police: "on" },
      ...{ driver: 6, along: 2, dim: true, burst: true, look: carLook() },
    }),
    car(502, { trailer: { ...near(20, 21), dir: 2.2 }, look: carLook({ trailer: "cars" }) }),
    car(503, { h: 2.5, tilt: [0.5, 0.5, 0.5, 0.5], fuse: true, damage: 90, held: true }),
    car(504, { doused: true, flat: true, damage: 100, police: "off", vy: 0.5 }),
    car(505, { arm: 1.1, locks: true, load: 12, driver: 0, look: carLook({ moor: "anchor" }) }),
  ],
  trailers: [{ id: 801, kind: "livestock", ...near(-22, 23), dir: 5.5 }],
  rafts: [raft(901, { look: { stamp: 77, keys: PIECES } }), raft(902)],
  oil: [patch(951), patch(952, { lit: 7.7, burns: 300 })],
  fires: [{ ...near(3, 4), h: 1.2, left: 33, water: 5.5 }],
  jets: [{ ...near(5, 6), tx: near(7, 0).x, ty: near(0, 8).y }],
  cranes: [
    { key: "spot:3:70000", mine: true, turn: 1.7, out: 21.5, high: 14.25 },
    { key: "spot:0:12", mine: false, turn: 2.7, out: 1.5, high: 4.25 },
  ],
  missing: [{ service: 6, number: 5 }],
  drops: [{ id: 41, what: "smg", ...near(9, 10), h: -31.5 }],
  pools: [
    { ...near(11, 12), h: 0.5, left: 3.5, wide: 1.4, mine: true },
    { ...near(13, 14), h: 4.5, left: 7, wide: 1, mine: false, behind: "wall", out: Math.PI },
  ],
  hoses: [
    { line: [near(1, 2), near(3, 5), near(8, 13)], spray: near(21, 34) },
    { line: [near(2, 1)], spray: null },
  ],
  strips: [{ id: 300, ...near(-14, 15), dir: 0.9, long: 6.25, out: true }],
  closed: [{ ...near(-700, 800), dx: 0, dy: 1, half: 8.5 }],
  bags: [
    { id: 42, ...near(1000, -1100), much: 750, mine: true },
    { id: 43, ...near(-1200, 1300), much: 1_000_001, mine: false },
  ],
  air: chopper,
  // What a game sends belongs to that game. Here it is only text.
  table: { game: "roulette", sum: -5, mates: [[1, "bo"]] } as unknown as Near["table"],
  watched: { nerves: 2, blind: true, card: 31, told: true },
  barred: [3_000_000_001, 42],
  // A job and a race have a message of their own below: with those there is less room for rafts.
  locked: 504,
});

describe("what is close to a player", () => {
  test("nothing at all", () => {
    const { text, counts } = pinned("quiet", quiet());
    expect(counts).toEqual({ cars: 0, bodies: 0, walkers: 0, rafts: 0, oil: 0 });
    expect(bytesOf(text).length).toBeLessThan(90);
  });

  test("something of everything", () => {
    const { text, counts } = pinned("busy", busy);
    expect(counts).toEqual({ cars: 5, bodies: 3, walkers: 4, rafts: 2, oil: 2 });
    // What a page makes of it, by name: so two that change places in the writer and in the reader show as well.
    const read = readNear(text);
    expect(read).toMatchObject({ ack: 70_001, money: -1234, health: 63, armour: 18, helped: 254 });
    expect(read).toMatchObject({ jails: 7, car: 501, along: 502, load: 503, locked: 504 });
    expect(read.gear).toEqual(busy.gear);
    expect(read.ups).toEqual(busy.ups);
    expect(read.watched).toEqual(busy.watched);
    expect(read.rafts?.map((r) => r.look)).toEqual([{ stamp: 77, keys: PIECES }, null]);
    expect(read.cars.map((c) => c.id)).toEqual([501, 502, 503, 504, 505]);
    expect(read.cars[0]).toMatchObject({ driver: 6, along: 2, dim: true, burst: true, mends: 3 });
    expect(read.cars[0]?.look).toMatchObject({ was: 0xdeadbeef, aboard: 2, mates: 3, moor: null });
    expect(read.bodies[0]?.line).toEqual({ service: 4, number: 3, leg: 2, at: 1234.56 });
    expect(read.walkers.map((p) => p.state)).toEqual(["walk", "fly", "flee", "kneel"]);
    expect(read.air).toMatchObject({ sees: true, falls: false, army: true, gun: "aims" });
    expect(read.bags.map(({ id, much, mine }) => [id, much, mine])).toEqual([
      [42, 750, true],
      [43, 1_000_001, false],
    ]);
  });

  test("rafts and oil share a flag", () => {
    // Null: this message says nothing about rafts. None at all is something else, because then a page forgets them.
    for (const rafts of [null, [], [raft(1)]]) {
      for (const oil of [[], [patch(2)]]) {
        const name = `rafts: ${rafts?.length ?? "untold"}, oil: ${oil.length}`;
        const read = readNear(pinned(name, quiet({ rafts, oil })).text);
        expect(read.rafts?.map((r) => r.id) ?? null, name).toEqual(rafts?.map((r) => r.id) ?? null);
        expect(
          read.oil.map((p) => p.id),
          name,
        ).toEqual(oil.map((p) => p.id));
      }
    }
  });

  test("a police helicopter", () => {
    const { gx, gy, ...body } = chopper;
    const all: [string, Partial<Flying>][] = [
      ["aims", { gun: "aims" }],
      ["fires", { gun: "fires" }],
      ["off", { gun: "off", army: false }],
      ["falls", { gun: "off", army: false, sees: false, falls: true, whole: 0 }],
      ["falls and fires", { gun: "fires", falls: true }],
    ];
    for (const [name, more] of all) {
      const { text } = pinned(`air: ${name}`, quiet({ air: { ...chopper, ...more } }));
      const { air } = readNear(text);
      const { sees, falls, army, gun } = { ...chopper, ...more };
      expect(air, name).toMatchObject({ sees, falls, army, gun });
      // Without a gun there is no spot for its bullets: that is where its light is.
      const [x, y] = gun === "off" ? [body.lx, body.ly] : [gx, gy];
      expect([air?.gx, air?.gy], name).toEqual([expect.closeTo(x, 1), expect.closeTo(y, 1)]);
    }
  });

  test("a job and a race, busy and with nothing to say", () => {
    const both = readNear(pinned("job and race", quiet({ job: sight, race })).text);
    // Rounded to half a decimetre. A race is not.
    const [, foe] = sight.marks;
    expect(both.job).toEqual({ ...sight, marks: [["goal", 1.25, 5.7], foe], part: 0.35 });
    expect(both.race).toEqual(race);
    const plain: JobSight = { ...NO_SIGHT, marks: [] };
    const { job } = readNear(pinned("job: nothing", quiet({ job: plain })).text);
    expect(job).toEqual(plain);
    const end = { place: 2, time: 75.5, pay: 1200, medal: "silver" as const, record: true };
    const over: RaceSight = { ...race, phase: "over", kind: "race", mine: false, end };
    expect(readNear(pinned("race: over", quiet({ race: over })).text).race).toEqual(over);
  });

  test("what the police know", () => {
    const [circle, caller] = [
      { ...near(40, 50), r: 90 },
      { ...near(4, 5), left: 2 },
    ];
    const all: [string, Partial<Near["law"]>][] = [
      // Without heat there is nothing to hide from, so how far they are with that stays home.
      ["looks", { looks: 12, hides: 0.5 }],
      ["seen", { heat: 3, seen: true, grip: 0.6, hides: 0.2 }],
      ["hides", { heat: 3, seen: false, grip: 0.6, hides: 0.2 }],
      ["circle", { heat: 1, circle }],
      ["caller", { caller }],
      ["known", { known: 9999 }],
      ["all", { heat: MOST_HEAT, seen: true, circle, caller, known: 5, looks: 6, cuffs: true }],
    ];
    for (const [name, law] of all) pinned(`law: ${name}`, quiet({ law: { ...noLaw(), ...law } }));
  });
});

describe("a message that is read", () => {
  test("has nothing together with another one that somebody could write in", () => {
    const { text } = packNear(quiet());
    const [one, other] = [readNear(text), readNear(text)];
    for (const name of Object.keys(one) as (keyof Near)[]) {
      if (typeof one[name] !== "object" || one[name] === null) continue;
      expect(one[name], name).not.toBe(other[name]);
      expect(Object.isFrozen(one[name]), name).toBe(false);
    }
  });

  test("knows things by any number of two bytes", () => {
    const id = 65_535;
    const read = readNear(
      packNear(
        quiet({
          ...{ car: id, along: id, load: id, locked: id },
          ...{ walkers: [walker(id)], bodies: [body(id)], cars: [car(id)] },
          ...{ rafts: [raft(1, { id })], oil: [patch(1, { id })] },
          trailers: [{ id, kind: "tank", ...near(1, 1), dir: 0 }],
          drops: [{ id, what: "crate", ...near(1, 2), h: 0 }],
          bags: [{ id, ...near(1, 3), much: 5, mine: false }],
        }),
      ).text,
    );
    expect(read).toMatchObject({ car: id, along: id, load: id, locked: id });
    const all = ["walkers", "bodies", "cars", "rafts", "oil", "trailers", "drops", "bags"] as const;
    for (const name of all) expect(read[name]?.[0]?.id, name).toBe(id);
  });

  test("measures from where the player is to the centimetre, as the page hears it", () => {
    // Half a centimetre from what is sent. A thing seven millimetres further lies in the next step of two centimetres.
    const x = 1234.5649;
    const things = quiet({ x, walkers: [walker(1, { x: x + 0.007 })] });
    const read = readNear(packNear(things).text);
    expect(read.x).toBe(1234.56);
    expect(read.walkers[0]?.x).toBeCloseTo(1234.58, 6);
  });
});

describe("a message that is full", () => {
  const many = <T>(count: number, make: (id: number) => T) =>
    Array.from({ length: count }, (_, i) => make(i + 1));
  const looks = { look: carLook({ trailer: "box" }), trailer: { ...near(1, 1), dir: 1 } };
  /** More of everything than fits. */
  const full = quiet({
    rafts: many(40, (id) => raft(id, { look: { stamp: id, keys: PIECES } })),
    oil: many(60, (id) => patch(id)),
    cars: many(80, (id) => car(id, { ...(id <= 10 && looks), vx: id / 10, driver: id % 8 })),
    trailers: many(60, (id) => ({ id, kind: "tank" as const, ...near(id, id), dir: 0 })),
    fires: many(60, (id) => ({ ...near(id, 0), h: 1, left: 9, water: 1 })),
    jets: many(60, (id) => ({ ...near(id, 0), tx: near(0, 0).x, ty: near(0, id).y })),
    cranes: many(60, (id) => ({ key: `spot:1:${id}`, mine: false, turn: 1, out: 2, high: 3 })),
    missing: many(60, (id) => ({ service: id, number: 1 })),
    drops: many(60, (id) => ({ id, what: "crate" as const, ...near(id, 2), h: 0 })),
    pools: many(60, (id) => ({ ...near(id, 3), h: 0, left: 2, wide: 1, mine: false })),
    hoses: many(9, (id) => ({ line: many(30, (n) => near(n, id)), spray: null })),
    strips: many(60, (id) => ({ id, ...near(id, 4), dir: 0, long: 5, out: false })),
    closed: many(60, (id) => ({ ...near(id, 5), dx: 1, dy: 0, half: 4 })),
    bags: many(60, (id) => ({ id, ...near(id, 6), much: id, mine: false })),
    bodies: many(90, (id) => body(id, id <= 14 ? { look: carLook() } : {})),
    walkers: many(200, (id) =>
      walker(id, id <= 20 ? { look: { look: folkLook(guide), hangs: false } } : {}),
    ),
  });

  /**
   * The host writes down which looks went out by these counts: one too many, and a page waits for a car it never heard of. Only the
   * counts and the bytes that are stored for this one say up to which share of the message each list goes, such as 0.82 for the traffic.
   */
  test("says how many of each really went along", () => {
    const { text, counts } = pinned("full", full);
    const read = readNear(text);
    const came = { cars: read.cars.length, bodies: read.bodies.length };
    const others = { walkers: read.walkers.length, rafts: read.rafts?.length };
    expect(counts).toEqual({ ...came, ...others, oil: read.oil.length });
    // Never longer than this, and nothing was left out while there was room for it.
    const { length } = bytesOf(text);
    expect(length).toBeLessThanOrEqual(NEAR_MOST);
    expect(length).toBeGreaterThan(NEAR_MOST - 30);
    // Of every list something did not fit, and that is the end of it.
    for (const name of Object.keys(full) as (keyof Near)[]) {
      const [all, got] = [full[name], read[name]];
      if (!Array.isArray(all) || !Array.isArray(got) || all.length < 9) continue;
      expect(got.length, name).toBeLessThan(all.length);
    }
    expect(read.cars.map((c) => c.id)).toEqual(full.cars.slice(0, counts.cars).map((c) => c.id));
  });

  test("people get all the room that the rest leaves", () => {
    const [bodies, walkers] = [full.bodies.slice(0, 20), full.walkers];
    const { counts } = pinned("full of people", quiet({ bodies, walkers }));
    expect(counts.bodies).toBe(20);
    expect(counts.walkers).toBeGreaterThan(100);
    expect(counts.walkers).toBeLessThan(walkers.length);
  });

  test("a hose with too many bends is shown from the end in their hands", () => {
    const line = many(30, (n) => near(n, 0));
    const { text } = pinned("long hose", quiet({ hoses: [{ line, spray: near(31, 0) }] }));
    const [hose] = readNear(text).hoses;
    expect(hose?.line).toHaveLength(24);
    expect(hose?.line[23]?.x).toBeCloseTo(near(30, 0).x, 1);
  });

  test("numbers that are too big stop at the edge, and what is no number is 0", () => {
    pinned(
      "edges",
      quiet({
        ...{ ack: 2 ** 40, money: -(2 ** 40), health: 900, jails: 900, car: 90_000 },
        cars: [car(1, { ...near(900, -900), vx: 900, vy: -900, spin: -90, h: Number.NaN })],
        bags: [{ id: 1, ...near(90_000, -90_000), much: 2 ** 40, mine: false }],
      }),
    );
  });
});

describe("where everybody is", () => {
  test("players in the order of their seats, and empty ones", () => {
    const all = [
      seen(),
      null,
      seen({ state: "drive", burns: true, cash: true, armour: 0.2 }),
      seen({ state: "down", sprays: true, flashy: true, dir: -0.75, health: 0 }),
      seen({ state: "bin", helmet: true, x: -20_000.5, h: -12.5, v: 900 }),
      null,
    ];
    const text = packSeats(all);
    holds("seats", inLines(text));
    const read = readSeats(text);
    expect(packSeats(read)).toBe(text);
    expect(read.map((s) => s?.state)).toEqual(all.map((s) => s?.state));
    const { car: number, shop, arm, blows, sound, health, armour, left } = read[0] ?? seen();
    expect({ number, shop }).toEqual({ number: 40_001, shop: 0xcafebabe });
    expect({ arm, blows, sound }).toEqual({ arm: 13, blows: 201, sound: 9 });
    expect({ health, armour, left }).toEqual({ health: 87, armour: 45, left: 21 });
  });
});

describe("what a page says", () => {
  const pose: Pose = {
    ...{ x: 12.34567, y: -89.01234, h: 1.5, z: 0.25, dir: 3.33333, v: 4.4444, state: "along" },
    ...{ shop: 4_000_000_000, burns: true, sprays: false, helmet: true, health: 77.7777 },
    ...{ armour: 12, left: 3, arm: 5, blows: 250, sound: 15 },
  };
  const wheels: Wheels = {
    ...{ ref: "c:12", x: 1.00049, y: 2, dir: 700.12345, vx: 3, vy: 4, spin: 5, h: 6, vh: 7 },
    ...{ steer: -0.5, braking: true, burst: false, dim: true, damage: 33.3333, mends: 2 },
    ...{ tilt: [0, 0, 0, 1], arm: 0.7, trailer: { x: 8.00001, y: 9, dir: 10 } },
  };
  const rig: Rig = {
    ...{ crane: "spot:1:22", turn: 1.2345, out: 20, high: 30, x: 40, y: 50 },
    load: { ref: "thing:7", x: 60.0004, y: 61, h: 62, dir: 63, vx: 64, vy: 65 },
  };
  /** One of every kind. A kind that is new has to come in here, or this does not compile. */
  const REPORTS: Record<Report[0], Report> = {
    in: ["in", "c:12"],
    out: ["out", 1, 2, 3, 4, 5, 6, 7, 8, true],
    along: ["along", "c:13"],
    off: ["off"],
    hit: ["hit", "b:14", 1, 2, 3, 4, 5, 6, 700.5, 7, 8, 9, 10, 11, 12],
    ram: ["ram", "c:15", 1, 2, 3, 4],
    pull: ["pull", "thing:16"],
    shove: ["shove", "c:17", 1, 2],
    batter: ["batter", "b:18", 19],
    run: ["run", 20, 1, 2, null],
    push: ["push", 21, 1, 2, false],
    smash: ["smash", "thing:22", 1, 2],
    cart: ["cart", "cart:23", 1, 2],
    panel: ["panel", "pier:1:2:3:4", 1, 2],
    kindle: ["kindle", 1, 2],
    glass: ["glass", "front:0:12:3", 1, 2, 3, 4],
    drop: ["drop"],
    hook: ["hook", 24],
    sell: ["sell"],
    pay: ["pay", 25],
    spend: ["spend", 26],
    lose: ["lose", 27],
    better: ["better", 6, 3],
    garage: ["garage", 2, 5, 6],
    bank: ["bank"],
    bag: ["bag", 1, 2, true],
    grab: ["grab", 28],
    mend: ["mend", "c:29"],
    unbox: ["unbox", "c:30"],
    boards: ["boards", "boat:31"],
    look: ["look", [1, 2, 3], null, [4, 5, 6]],
    help: ["help", "bo"],
    rob: ["rob", "bo"],
    punch: ["punch", 32, 1, 2, 3, true],
    dent: ["dent", "c:33", 1, 2, 3],
    strike: ["strike", "bo", 1, 2, 3],
    seat: ["seat", "c:34", [1, 2, 3, 4, 5, 6]],
    launch: ["launch", 6, 1, 2, 3, 4, 5],
    torch: ["torch", 35, 1, 2],
    light: ["light", "tree:36"],
    scald: ["scald", "bo", 37],
    yield: ["yield"],
    caught: ["caught"],
    wanted: ["wanted", 3],
    air: ["air", 38],
    paint: ["paint", "c:39", [7, 8, 9]],
    sit: ["sit", 4_000_000_001, 2, 1],
    rise: ["rise"],
    cough: ["cough"],
    job: ["job", 4, true],
    race: ["race", 3],
    moor: ["moor", "c:40", -1, 1, 2],
    gate: ["gate", 4_000_000_002],
    door: ["door", 4_000_000_003, 412, true],
    search: ["search", 4_000_000_004, 413],
    stock: ["stock", "thing:41", "c:42"],
    holdup: ["holdup", 4_000_000_005, -1],
    till: ["till", 43],
    jump: ["jump", 44],
    bet: ["bet", 45, 46],
    dice: ["dice", 47, [1.5, 2, 3]],
    inside: ["inside", 4_000_000_006, 48, 1, 2, 3, true, false, "clerk"],
    leaves: ["leaves", 4_000_000_007, 63, -5, 900_000, 2],
    end: ["end", 15],
    stats: ["stats"],
  };
  const reports = Object.values(REPORTS);

  test("where they are and what they drive", () => {
    const all: Controls = {
      ...{ p: pose, w: wheels, k: rig, g: [0, -1, 48], want: true, n: 9, r: [] },
      ...{ city: 3, at: 4321.00049, see: [60.4, 39.6] },
    };
    const packed = packControls(all);
    holds("controls", asSent(packed));
    holds("neutral controls", asSent(packControls(NEUTRAL)));
    // The city is put in later, by `page.ts`: see `reports.test.ts`.
    const sent = JSON.parse(JSON.stringify({ ...packed, city: 3 }));
    expect(parseControls(sent)).toEqual(sent);
  });

  test("everything they can say that they did", () => {
    expect(reports.map((r) => r[0])).toEqual(Object.keys(REPORTS));
    // What a page really sends is in `reports.test.ts`. This is what the town accepts.
    holds("reports", asSent(reports));
    // Only so many go in one message.
    for (let from = 0; from < reports.length; from += MOST_REPORTS) {
      const sent = { ...NEUTRAL, n: 1 + from, r: reports.slice(from, from + MOST_REPORTS) };
      const raw = JSON.parse(JSON.stringify(packControls(sent)));
      expect(parseControls(raw)?.r).toEqual(sent.r);
    }
    expect(parseControls({ ...NEUTRAL, r: reports.slice(0, 60) })).not.toBeNull();
    expect(parseControls({ ...NEUTRAL, r: reports.slice(0, 61) })).toBeNull();
  });

  test("one that is too short, too long or unknown is refused", () => {
    const read = (r: unknown[]) => parseControls({ ...NEUTRAL, r: [r] });
    for (const r of reports) {
      expect(read([...r, 1]), `${r[0]} with more`).toBeNull();
      if (r.length > 1) expect(read(r.slice(0, -1)), `${r[0]} with less`).toBeNull();
      // Nothing in it may be something else.
      for (let i = 1; i < r.length; i++) {
        const other = r.map((v, k) => (k === i ? { odd: v } : v));
        expect(read(other), `${r[0]} with something odd at ${i}`).toBeNull();
      }
    }
    expect(read(["dance"])).toBeNull();
    expect(read(["toString"])).toBeNull();
  });
});
