/**
 * What is inside a bank: a hall with tellers, and behind the counter whatever you may look at but not touch. There
 * are four, by the part of town. It takes up a piece at one end of its building, so it has a second way out: round the
 * back, or in the side wall. Works like the ground floor of a mall: one big room with its own doors. No screen.
 */
import { diceOf } from "../map/code";
import { finderOf, type House } from "../map/finder";
import { hash, Rng } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import { BANK_PLANS, type BankPlan, type BankStyle } from "./bankplans";
import type { Rgb, ShopKind, ThingName } from "./kind";
import { THING_SIZE } from "./kind";
import { Grid, type Placed, type Rect, type Room, type Stand, type Turn } from "./layout";
import type { Exit, Halls, Mall } from "./mall";
import { FREE, type Patch, patchesOf, reachable, type Scale, spotOf, stretch } from "./plan";
import { around, onHouse } from "./sides";
import { onMapOf, type Unit } from "./units";

export interface BankSite extends Scale {
  style: BankStyle;
  /** The left end of its front on the map. */
  x: number;
  y: number;
  /** The drawing, made to fit. */
  plan: readonly string[];
}

/** What is drawn in a way of its own: see `draw/bankthings.ts`. */
export interface BankParts {
  style: BankStyle;
  /** `glass`: up to the ceiling. */
  counters: (Rect & { glass: boolean })[];
  vault: Rect[];
  /** Its door, and which way that looks: into the bank. */
  doors: (Rect & Stand)[];
  /** Doors for who works here, and steel ones for the van with the cash. Nobody kicks these in. */
  staff: Rect[];
  windows: Rect[];
  /** Windows without a teller. "Back in 5." */
  closed: Stand[];
}

interface Look {
  name: string;
  sign: string;
  slogan: string;
  colours: readonly [Rgb, Rgb];
  floor: Rgb;
  pattern: ShopKind["floor"]["pattern"];
  wall: Rgb;
  light: Rgb;
  tones: readonly Rgb[];
  /** The most windows with a teller, and how many customers there are. */
  tellers: number;
  guests: readonly [number, number];
  seats: ThingName;
}
const LOOKS: Record<BankStyle, Look> = {
  shortfall: {
    name: "Shortfall Savings",
    sign: "SHORTFALL",
    slogan: "Your money is safe. From you.",
    colours: [
      [52, 96, 72],
      [240, 224, 120],
    ],
    floor: [112, 132, 108],
    pattern: "tiles",
    wall: [196, 180, 116],
    light: [0.92, 1.0, 0.94],
    tones: [
      [120, 150, 110],
      [170, 160, 110],
      [90, 100, 96],
    ],
    // The third window has been "back in five" for years.
    tellers: 2,
    guests: [5, 8],
    seats: "chairs",
  },
  distrust: {
    name: "Mutual Distrust",
    sign: "DISTRUST",
    slogan: "We do not know you either.",
    colours: [
      [44, 104, 150],
      [255, 240, 214],
    ],
    floor: [178, 138, 98],
    pattern: "planks",
    wall: [232, 220, 196],
    light: [1.08, 1.0, 0.88],
    tones: [
      [70, 130, 180],
      [226, 160, 90],
      [120, 160, 130],
    ],
    tellers: 2,
    guests: [3, 6],
    seats: "sofa",
  },
  overdraft: {
    name: "Overdraft",
    sign: "OVERDRAFT",
    slogan: "You spend it. We sell it back.",
    colours: [
      [150, 34, 46],
      [255, 236, 226],
    ],
    floor: [154, 154, 164],
    pattern: "border",
    wall: [58, 66, 104],
    light: [1.02, 1.04, 1.08],
    tones: [
      [170, 50, 60],
      [70, 80, 120],
      [200, 200, 210],
    ],
    tellers: 5,
    guests: [9, 15],
    seats: "chairs",
  },
  oldmoney: {
    name: "Old Money Trust",
    sign: "OLD MONEY",
    slogan: "If you have to ask, you are not in it.",
    colours: [
      [30, 66, 54],
      [240, 204, 116],
    ],
    floor: [214, 208, 200],
    pattern: "check",
    wall: [104, 70, 50],
    light: [1.12, 1.0, 0.82],
    tones: [
      [40, 90, 70],
      [140, 30, 40],
      [200, 160, 80],
    ],
    tellers: 6,
    guests: [5, 8],
    seats: "sofa",
  },
};

/** The names over their doors. */
export const BANK_SIGNS = Object.values(LOOKS).map((l) => l.sign);

/** The front of the building has a band that is wider than the rest: the bank is as wide as what is behind it. */
const [LEFT, RIGHT] = [0.04, 0.96];
/** How much the ground may climb under it, in metres, before the floor sticks out of the hill. */
const LEVEL = 0.8;
/** Metres outside a door that have to be free. */
const OUTSIDE = [0.8, 2] as const;

const STYLES: Partial<Record<ZoneName, BankStyle>> = {
  downtown: "overdraft",
  "rich-side": "oldmoney",
  "poor-side": "shortfall",
  industry: "shortfall",
};

/** The first bank of the first island is the grand one, wherever the middle of town is. */
const isFirst = (city: City, h: House) =>
  h.island === 0 && city.islands[0]?.places.find((p) => p.kind === "bank")?.building === h.index;

const known = new WeakMap<City, Map<number, BankSite | null>>();
export function bankSiteOf(city: City, house: House): BankSite | null {
  const island = city.islands[house.island];
  if (!island?.places.some((p) => p.kind === "bank" && p.building === house.index)) return null;
  let own = known.get(city);
  if (!own) {
    own = new Map();
    known.set(city, own);
  }
  const key = house.island * 1e6 + house.index;
  let site = own.get(key);
  if (site === undefined) {
    site = find(city, house);
    own.set(key, site);
  }
  return site;
}

function find(city: City, house: House): BankSite | null {
  const zone = ZONES[city.islands[house.island]?.buildingZone[house.index] as number] as ZoneName;
  const wish = isFirst(city, house) ? "oldmoney" : (STYLES[zone] ?? "distrust");
  const room = (RIGHT - LEFT) * house.width;
  const from = BANK_PLANS.findIndex((p) => p.style === wish);
  for (const p of BANK_PLANS.slice(from)) {
    if (room < p.wide[0] || house.depth < p.deep[0]) continue;
    const site = place(city, house, p, room);
    if (site) return site;
  }
  return null;
}

function place(city: City, house: House, p: BankPlan, room: number): BankSite | null {
  const wide = Math.min(p.wide[1], room);
  // A little deeper than the drawing goes: then it is all a bit bigger, and it still has a back door.
  const whole = house.depth < p.deep[1] + 1;
  const deep = whole ? house.depth : p.deep[1];
  const counter = p.plan.findIndex((line) => /[TGC]/.test(line));
  const plan = stretch(p.plan, Math.round(wide), Math.round(deep), counter);
  if (!plan) return null;
  let shutIn: BankSite | null = null;
  // At which end of the building it lies. The way out at the side has to be in an outside wall.
  for (const mirror of [false, true]) {
    const u = (mirror ? RIGHT - 0.5 : LEFT - 0.5) * house.width - (mirror ? wide : 0);
    const [x, y] = onHouse(house, u, -house.depth / 2);
    const at = (a: number, b: number) => onHouse(house, u + a, b - house.depth / 2);
    const heights = [at(0, 0), at(wide, 0), at(0, deep), at(wide, deep)].map(([px, py]) =>
      heightAt(city.terrain, px, py),
    );
    if (Math.max(...heights) - Math.min(...heights) > LEVEL) continue;
    const scale = { wide, deep, mirror };
    const clear = (e: Exit) =>
      OUTSIDE.every((far) => !around(city).built(...at(e.a + e.da * far, e.b + e.db * far)));
    const own = waysOut(plan, whole);
    const free = exitsIn(own, scale).filter((e) => e.db >= 0);
    const site = { style: p.style, x, y, ...scale };
    if (free.length > 0 && free.every(clear)) return { ...site, plan: own };
    // Better the other end than no second way out. When neither has one, the front door has to do.
    shutIn ??= { ...site, plan: shut(own, scale, clear) };
  }
  return shutIn;
}

/**
 * The corridor to the second way out ends in the back wall. In a building that goes on behind the bank it ends in the
 * side wall instead, and a corridor along the inside of the building goes nowhere.
 */
function waysOut(plan: readonly string[], whole: boolean): string[] {
  const [top] = plan;
  if (whole || !top?.includes("B")) return [...plan];
  // The right of the drawing always lies along the outside of the building: see `place`.
  const last = top.length - 1;
  const lines = plan.map((line) => [...line]);
  lines[0] = lines[0]?.map((c) => (c === "B" ? "#" : c)) as string[];
  for (const line of lines.slice(1, 3)) line[last] = "B";
  const inner = top.lastIndexOf("B", top.length / 2);
  if (inner >= 0) for (const line of lines) if (line[1] === "e") [line[1], line[2]] = ["#", "#"];
  return lines.map((line) => line.join(""));
}

/** Closes every way out that ends against something. */
function shut(plan: readonly string[], scale: Scale, clear: (e: Exit) => boolean): string[] {
  const lines = plan.map((line) => [...line]);
  for (const p of patchesOf(plan, scale, "B")) {
    if (clear(exitOf(p, plan))) continue;
    const [a0, a1] = [p.column - 1, p.column + Math.round(p.a1 - p.a0)];
    for (const [n, line] of lines.entries()) {
      for (let k = Math.max(0, a0); k <= Math.min(line.length - 1, a1); k++) {
        if (line[k] === "B" && patchHolds(p, n)) line[k] = "#";
        else if (line[k] === "e") line[k] = "#";
      }
    }
  }
  return lines.map((line) => line.join(""));
}
const patchHolds = (p: Patch, line: number) =>
  line >= p.line && line < p.line + Math.max(1, Math.round(p.b1 - p.b0));

/** Which way a door in the outer wall looks. */
function exitOf(p: Patch, plan: readonly string[]): Exit {
  const flat = p.line === 0 || p.line === plan.length - 1;
  const [a, b] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
  if (flat) {
    const out = p.line === 0;
    return { a, b: out ? p.b1 : 0, da: 0, db: out ? 1 : -1, half: (p.a1 - p.a0) / 2 };
  }
  const far = p.a0 > 0.5;
  return { a: far ? p.a1 : 0, b, da: far ? 1 : -1, db: 0, half: (p.b1 - p.b0) / 2 };
}
/** Every door to the outside, the front door first. */
const exitsIn = (plan: readonly string[], scale: Scale): Exit[] =>
  ["D", "L", "B"].flatMap((what) => patchesOf(plan, scale, what).map((p) => exitOf(p, plan)));
export const bankExits = (site: BankSite): Exit[] => {
  const all = exitsIn(site.plan, site);
  // Old Money has three doors beside each other. The widest is the one everybody takes.
  const front = all.filter((e) => e.db < 0).sort((p, q) => q.half - p.half);
  return [...front, ...all.filter((e) => e.db >= 0)];
};

export function bankOf(city: City, house: House): Mall | null {
  const site = bankSiteOf(city, house);
  const island = city.islands[house.island];
  if (!site || !island) return null;
  const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
  const { name, slogan, sign } = LOOKS[site.style];
  const seed = hash(diceOf(city), house.island, house.index, 331);
  return { house, zone, levels: 1, seed, title: { name, slogan, sign }, bank: { site } };
}

const kindOf = (look: Look): ShopKind => ({
  id: "bank",
  name: look.name,
  slogan: look.slogan,
  sign: look.sign,
  colours: look.colours,
  wide: [9, 50],
  deep: [13, 34],
  zones: {},
  floor: { colour: look.floor, pattern: look.pattern },
  wall: look.wall,
  tones: look.tones,
  light: look.light,
  back: [0, 0],
  till: "back",
  staffRoom: 0,
  staff: [0, 0],
  guests: look.guests,
  things: [],
  goods: [],
});

export function bankFloor(mall: Mall): Unit[] {
  const { house: h, seed, title, bank } = mall;
  if (!bank) return [];
  const { x, y, wide, deep, style } = bank.site;
  return [
    {
      key: `mall:${h.island}:${h.index}:0`,
      house: h,
      kind: kindOf(LOOKS[style]),
      title,
      ...{ x, y, ux: h.ux, uy: h.uy, wide, deep },
      seed: hash(seed, 0, 1, 332),
      face: "front",
      mall: { ...mall, level: 0 },
    },
  ];
}

const every = new WeakMap<City, Unit[]>();
/** Every bank of a city that is open. */
export function banksOf(city: City): Unit[] {
  let own = every.get(city);
  if (!own) {
    own = [];
    for (const h of finderOf(city).everyHouse()) {
      const bank = bankOf(city, h);
      if (bank) own.push(...bankFloor(bank));
    }
    every.set(city, own);
  }
  return own;
}
/** The spot before its front door. */
export function bankDoor(unit: Unit): [number, number] {
  const site = unit.mall?.bank?.site;
  const [front] = site ? bankExits(site) : [];
  return onMapOf(unit, front?.a ?? unit.wide / 2, -1.5);
}

/** Every character that fills its place with one thing. */
const FURNITURE: Partial<Record<string, ThingName>> = {
  ...{ S: "boxwall", M: "cashshelf", K: "cashshelf", k: "counting", r: "rope", w: "writingtable" },
  ...{ E: "desk", o: "desk", t: "lockers", P: "pillar", p: "plant" },
};

/** Furnishes it. */
export function bankRoom(unit: Unit): Room {
  const { mall, seed } = unit;
  const site = mall?.bank?.site;
  if (!site) throw new Error("Not a bank");
  const { plan, wide, deep, style } = site;
  const look = LOOKS[style];
  const rng = new Rng(seed, 9);
  const all = (what: string, flat = false) => patchesOf(plan, site, what, flat);
  const exits = bankExits(site);
  const [front] = exits as [Exit];
  const grid = new Grid(wide, deep);
  const stone = [...all("#"), ...all("="), ...all("N")];
  const bank: BankParts = {
    style,
    counters: [],
    vault: all("V"),
    doors: [],
    staff: [...all("d"), ...all("Q")],
    windows: [...all("="), ...all("N")],
    closed: [],
  };
  const room: Room = {
    kind: unit.kind,
    wide,
    deep,
    door: front.a,
    half: front.half,
    split: deep,
    inner: wide / 2,
    walls: [],
    counters: [],
    tills: [],
    things: [],
    spots: [],
    grid,
  };
  const halls: Halls = {
    stalls: [],
    lifts: [],
    exits,
    dark: [...all("x"), ...all("U")],
    things: room.things,
    outer: stone.length,
    bank,
    posts: [],
    guards: [],
  };
  room.halls = halls;

  // --- What is where ---
  const is = (line: number, column: number) => plan[line]?.[column] ?? "#";
  /** Everywhere a customer can come: from the street, not past the counter. */
  const hall = reachable(plan, "D", (c) => c === FREE || c === "e" || c === "g");
  const inHall = (line: number, column: number) => hall.has(`${line},${column}`);
  /** The four sides of a character on the drawing, as directions in the room. */
  const way = site.mirror ? 1 : -1;
  const SIDES = [
    { dl: 1, dc: 0, da: 0, db: -1 },
    { dl: -1, dc: 0, da: 0, db: 1 },
    { dl: 0, dc: 1, da: way, db: 0 },
    { dl: 0, dc: -1, da: -way, db: 0 },
  ];

  for (const p of all("GCT")) {
    const rect = { a0: p.a0, a1: p.a1, b0: p.b0, b1: p.b1 };
    room.counters.push(rect);
    if (p.what !== "T") bank.counters.push({ ...rect, glass: p.what === "G" });
  }
  for (const p of all("O")) {
    const side = SIDES.find(
      ({ dl, dc }) => is(p.line + dl, p.column + dc) === FREE && !inVault(p, dl, dc),
    );
    const { da, db } = side ?? { da: 0, db: -1 };
    const middle = { a: (p.a0 + p.a1) / 2, b: (p.b0 + p.b1) / 2 };
    bank.doors.push({ a0: p.a0, a1: p.a1, b0: p.b0, b1: p.b1, ...middle, da, db });
  }
  /** The vault lies on the side with the boxes: within four metres there is a wall of it again. */
  function inVault(p: Patch, dl: number, dc: number): boolean {
    for (let k = 1; k < 5; k++)
      if ("SM".includes(is(p.line + dl * k, p.column + dc * k))) return true;
    return false;
  }

  // The windows closest to the door are open, so nobody has to look for them.
  const windows = patchesOf(plan, site, "T", true).flatMap((p) => {
    const mid = spotOf(plan, site, p.line, p.column);
    const side = SIDES.find(({ dl, dc }) => inHall(p.line + dl, p.column + dc));
    if (!side) return [];
    const { da, db } = side;
    const pay = { a: mid.a + da * 1.1, b: mid.b + db * 1.1, da: -da, db: -db };
    const serve = { a: mid.a - da * 1.1, b: mid.b - db * 1.1, da, db };
    const far = Math.hypot(mid.a - front.a, mid.b);
    return [{ rect: { a0: p.a0, a1: p.a1, b0: p.b0, b1: p.b1 }, pay, serve, far }];
  });
  windows.sort((p, q) => p.far - q.far);
  windows.forEach(({ rect, pay, serve }, k) => {
    bank.counters.push({ ...rect, glass: isGlazed(style) });
    if (k < look.tellers) room.tills.push({ ...rect, pay, serve });
    else bank.closed.push(pay);
  });

  // Nobody burns their way to the money.
  const steel = [...bank.vault, ...bank.doors].map((r) => ({ ...plain(r), steel: true }));
  room.walls = [...stone.map(plain), ...steel, ...bank.staff.map(plain)];

  const put = (thing: ThingName, r: Rect, turn: Turn) => {
    const [, , high] = THING_SIZE[thing];
    const own = { thing, turn, high, dice: rng.next(), tone: undefined, behind: false };
    room.things.push({ ...plain(r), ...own } as Placed);
  };
  /** The way something looks that stands with its back to a wall. Free on the floor it looks at the street. */
  const awayFrom = (line: number, column: number, what: string): Turn => {
    for (const { dl, dc, da } of SIDES) {
      if (!what.includes(is(line + dl, column + dc))) continue;
      if (dl === 1) return 2;
      if (dl === -1) return 0;
      return da > 0 ? 3 : 1;
    }
    return 0;
  };
  for (const [what, thing] of Object.entries(FURNITURE)) {
    for (const p of all(what, "Eo".includes(what))) {
      const long = p.a1 - p.a0 >= p.b1 - p.b0;
      const turn = awayFrom(p.line, p.column, "SMt".includes(what) ? "V#" : "");
      // Never a long thing across its place.
      const fits = (turn % 2 === 0) === long || Math.abs(p.a1 - p.a0 - (p.b1 - p.b0)) < 0.2;
      const mid = (p.b0 + p.b1) / 2;
      // A rope is thin, and you walk right along it.
      const place = thing === "rope" ? { ...p, b0: mid - 0.2, b1: mid + 0.2 } : inset(p, 0.05);
      put(thing as ThingName, place, fits ? turn : long ? 0 : 1);
    }
  }
  for (const p of all("c", true)) {
    // Before a desk you look at who sits behind it.
    const desk = is(p.line - 1, p.column) === "E";
    const turn: Turn = desk ? 2 : is(p.line + 1, p.column) === "c" ? 2 : 0;
    const [, size] = THING_SIZE[look.seats];
    const b = turn === 2 ? p.b0 + 0.05 : p.b1 - 0.05 - size;
    put(look.seats, { a0: p.a0 + 0.05, a1: p.a1 - 0.05, b0: b, b1: b + size }, turn);
    if (desk) halls.posts?.push({ a: (p.a0 + p.a1) / 2, b: p.b1 + 1.6, da: 0, db: -1 });
    if (inHall(p.line + 1, p.column)) {
      room.spots.push({ a: (p.a0 + p.a1) / 2, b: p.b0 - 0.6, da: 0, db: desk ? 1 : -1 });
    }
  }
  for (const p of all("A", true)) {
    const turn = awayFrom(p.line, p.column, "#=");
    const [size] = THING_SIZE.atm;
    const n = Math.max(1, Math.round(p.a1 - p.a0));
    for (let k = 0; k < n; k++) {
      const mid = { a: p.a0 + ((k + 0.5) * (p.a1 - p.a0)) / n, b: (p.b0 + p.b1) / 2 };
      const [w, d] = turn % 2 === 0 ? [size, 0.5] : [0.5, size];
      const [ea, eb] = [turn === 1 ? -0.25 : turn === 3 ? 0.25 : 0, turn === 0 ? 0.25 : 0];
      const [a, b] = [mid.a + ea, mid.b + eb];
      put("atm", { a0: a - w / 2, a1: a + w / 2, b0: b - d / 2, b1: b + d / 2 }, turn);
      const [da, db] = turn === 1 ? [1, 0] : turn === 3 ? [-1, 0] : [0, turn === 0 ? -1 : 1];
      const before = { a: mid.a + da * 1.1, b: mid.b + db * 1.1, da: -da, db: -db };
      if (inHall(p.line + (turn === 0 ? 1 : 0), p.column) || turn % 2 === 1)
        room.spots.push(before);
    }
  }
  for (const p of all("g")) {
    halls.guards?.push({ a: (p.a0 + p.a1) / 2, b: (p.b0 + p.b1) / 2, da: 0, db: -1 });
  }
  for (const p of all("w")) {
    const mid = (p.b0 + p.b1) / 2;
    if (p.a1 - p.a0 > p.b1 - p.b0) {
      room.spots.push({ a: (p.a0 + p.a1) / 2, b: p.b0 - 0.6, da: 0, db: 1 });
    } else {
      const side = p.a0 > wide / 2 ? -1 : 1;
      room.spots.push({ a: side < 0 ? p.a0 - 0.6 : p.a1 + 0.6, b: mid, da: -side, db: 0 });
    }
  }
  // They wait along the ropes, and look at the windows.
  for (const p of all("r")) {
    for (let a = p.a0 + 0.6; a < p.a1; a += 1.5)
      room.spots.push({ a, b: p.b0 - 0.6, da: 0, db: 1 });
  }

  // --- Where you can walk ---
  const solid = (r: Rect) =>
    grid.fill(
      grid.col(r.a0 + 0.01),
      grid.row(r.b0 + 0.01),
      grid.col(r.a1 - 0.01) + 1,
      grid.row(r.b1 - 0.01) + 1,
      1,
    );
  for (const r of [...room.walls, ...halls.dark, ...room.counters, ...room.things]) solid(r);
  // The rest is only for who works there. They stand at their own place, and nobody else gets in.
  room.spots = room.spots.filter((p) => grid.at(grid.col(p.a), grid.row(p.b)) !== 1);
  if (room.spots.length === 0) room.spots.push({ a: front.a, b: 2.5, da: 0, db: 1 });
  return room;
}

/** Whether there is glass before the tellers. In the suburbs they only say that they do not trust you. */
const isGlazed = (style: BankStyle): boolean => style !== "distrust";
const plain = ({ a0, a1, b0, b1 }: Rect): Rect => ({ a0, a1, b0, b1 });
const inset = (r: Rect, less: number): Rect => ({
  a0: r.a0 + less,
  a1: r.a1 - less,
  b0: r.b0 + less,
  b1: r.b1 - less,
});
