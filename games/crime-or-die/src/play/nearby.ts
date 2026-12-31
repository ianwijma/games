/**
 * What stands in the city: walls, parked cars, trees, small things on the street, fences and railings.
 * `Stands` knows it for the whole city and remembers what is gone. `Nearby` is what stands round one spot,
 * looked up again when that spot moves on. Everybody who plays has one. No screen.
 */
import type { Box } from "../drive/car";
import type { FenceKind } from "../drive/fencekind";
import { DEAR, mooredBy, type Rgb, TRUCKS, type Vehicle, vehicleOf } from "../drive/vehicles";
import { baysOf, isOffBeach } from "../map/beaches";
import { DESIGNS } from "../map/designs";
import type { Finder, House } from "../map/finder";
import { bulkOf, FENCE, type Flotsam, flotsamOf } from "../map/flotsam";
import { berthDice, mooringsOf } from "../map/moorings";
import { hashText } from "../map/num";
import { isBuiltOver } from "../map/quays";
import type { ZoneName } from "../map/settings";
import { measure, THINGS, type Totals, thingsOnBlock } from "../map/things";
import { type City, SPOT, SPOT_STRIDE } from "../map/types";
import type { Cart } from "../shops/carts";
import { shopId } from "../shops/company";
import { densOf } from "../shops/den";
import { doorsOf, levelsOf, roomOf } from "../shops/floors";
import { isOutOfPlace, mayBeOutOfPlace } from "../shops/fronts";
import { type Garage, type Garages, garagesOf } from "../shops/garages";
import { doorOf } from "../shops/layout";
import { floorIn, frontKey, homeOf, minus, type Piece, piecesOf } from "../shops/pieces";
import type { Room } from "../shops/room";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { ALLEY_ROUND, alleysOf } from "../traffic/alleys";
import { FENCES, type Fences, fencesOf, panelKey } from "../traffic/fences";
import type { Flow } from "../traffic/flow";
import { BODY_OF } from "../traffic/planes";
import { AFLOAT } from "./afloat";
import { type Bite, biteOf, blocksOf, holeOf } from "./bites";
import { APART, EARTH_RAMP, type Ramp } from "./height";

/** Which car stands on a parking place: the drawer knows, because it painted it there. */
export type ParkedLook = (zone: ZoneName, dice: number) => { vehicle: Vehicle; colour: Rgb };

/** A small thing on the kerb: a parked car, a tree or something that breaks. */
export interface Kerb {
  key: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  dice: number;
  zone: ZoneName;
  what: "car" | "tree" | "loose" | "block";
  /** A street lamp. */
  pole?: boolean;
  /** Metres from its middle that you cannot get through on foot. */
  round?: number | undefined;
  /** For a vehicle on a place of its own: which one. */
  name?: string | undefined;
  /** For a block: how long and how wide. */
  size?: readonly [number, number] | undefined;
  /** How high it stands: below zero on the floor of a storm drain. */
  h: number;
  /** What it is made of, for the pieces that fly when a car drives through it. */
  made?: string | undefined;
  /** For containers: how many stand on top of each other. */
  box?: number | undefined;
  /** For what can stand before a shop it does not fit: its number in `SPOT`. */
  front?: number | undefined;
}
/** By the setting that counts them on the street, and by their name on a place of their own. */
const MADE: Record<string, string> = {
  benches: "wood",
  planters: "plants",
  "trash-bags": "bags",
};
const MADE_SPOT: Partial<Record<number, string>> = {
  [SPOT.terrace]: "wood",
  [SPOT.table]: "wood",
  [SPOT.bench]: "wood",
  [SPOT.pallet]: "wood",
  [SPOT.crate]: "wood",
  [SPOT.spool]: "wood",
  [SPOT.stall]: "wood",
  [SPOT.fruit]: "plants",
  [SPOT.planter]: "plants",
  [SPOT.rack]: "bags",
  [SPOT.wheelie]: "bags",
  [SPOT.trash]: "bags",
};
/** One panel of a fence. `piece`: it belongs to a building that is open to the street, or stands in there. */
export interface Panel extends Box {
  key: string;
  kind: FenceKind;
  piece?: boolean;
}
/** A wall that stands on ground of its own. Without a height it goes for everybody. */
export interface Wall extends Box {
  h?: number;
  /** In a car park building: see `GarageWall`. */
  low?: boolean;
  bar?: boolean;
  /** What is left of a wall of an open building. For a car that is a panel, because it can break. */
  piece?: boolean;
}
/**
 * Small things you walk round, by the setting that counts them on the street and by their name on a place
 * of their own: metres from the middle. A bench or a chair is not here, because you can sit on it. Of a
 * table with chairs only the table counts.
 */
const ROUND: Record<string, number> = {
  "street-trees": 0.35,
  "street-lamps": 0.14,
  bins: 0.32,
  "fire-hydrants": 0.28,
  "phone-booths": 0.58,
  mailboxes: 0.38,
  planters: 0.8,
};
const ROUND_SPOT: Partial<Record<number, number>> = {
  [SPOT.terrace]: 0.48,
  [SPOT.table]: 0.6,
  [SPOT.planter]: 0.8,
  [SPOT.icecream]: 0.85,
  [SPOT.rack]: 0.65,
  [SPOT.fruit]: 0.8,
  [SPOT.barrel]: 0.42,
  [SPOT.pallet]: 0.6,
  [SPOT.crate]: 0.65,
  [SPOT.wheelie]: 0.4,
  [SPOT.parasol]: 0.1,
  [SPOT.bollard]: 0.22,
  [SPOT.cone]: 0.15,
  [SPOT.spool]: 0.7,
  [SPOT.tyres]: 0.6,
  [SPOT.stall]: 1.2,
  [SPOT.lamp]: 0.14,
  [SPOT.cactus]: 0.34,
  [SPOT.deadtree]: 0.2,
};
/** The same, but these stop a car too. */
const TRUNK_SPOT: Partial<Record<number, number>> = {
  [SPOT.tree]: 0.35,
  [SPOT.palm]: 0.3,
  [SPOT.fruittree]: 0.3,
  [SPOT.acacia]: 0.35,
  [SPOT.gum]: 0.35,
  [SPOT.pine]: 0.32,
};
/** Metres from one side of the basin of a fountain to the other. */
const FOUNTAIN = 9.4;
/** Big things on lots that nobody drives through: how long and how wide they are. */
const BLOCKS: Partial<Record<number, readonly [number, number]>> = {
  // Of a plane only the body: you walk and drive below the wings.
  [SPOT.jet]: BODY_OF.big,
  [SPOT.propplane]: BODY_OF.small,
  [SPOT.heli]: [4.4, 2.2],
  [SPOT.container]: [12, 2.5],
  [SPOT.dumpster]: [2.2, 1.4],
  // Only the booth between the lanes: the bars go up for everybody.
  [SPOT.guardpost]: [3.4, 1.5],
  [SPOT.widepost]: [3.4, 1.5],
  [SPOT.wreck]: [4, 2],
  [SPOT.tank]: [10.5, 10.5],
  [SPOT.silo]: [4.4, 4.4],
  [SPOT.pump]: [1.4, 1],
  [SPOT.fountain]: [FOUNTAIN, FOUNTAIN / 2],
  [SPOT.statue]: [3.2, 3.2],
  [SPOT.kiosk]: [4.8, 3.2],
  [SPOT.shed]: [3, 2.2],
  [SPOT.lifeguard]: [2.4, 2.4],
  [SPOT.turbine]: [2.2, 2.2],
  [SPOT.termite]: [1.5, 1.5],
  [SPOT.oilpump]: [5.6, 1.4],
  [SPOT.logs]: [6.8, 3.1],
  [SPOT.redrock]: [3, 3],
  [SPOT.boulder]: [1.8, 1.8],
  [SPOT.carstop]: [1.6, 0.8],
  [SPOT.column]: [1.5, 1.5],
  // In a harbour of `map/quays.ts`, as `draw/props-quays.ts` draws them.
  ...{ [SPOT.icehouse]: [26, 14], [SPOT.netshed]: [18, 12], [SPOT.drystack]: [20, 40] },
  ...{ [SPOT.boatstand]: [8, 3], [SPOT.racetrailer]: [5.6, 2.2], [SPOT.davit]: [1.6, 1.6] },
  // Of the club house only the house: you walk on its deck.
  ...{ [SPOT.clubdeck]: [9.6, 20], [SPOT.racestand]: [13, 44], [SPOT.startlights]: [0.4, 0.4] },
};
/** What gives way when a car hits it, by its setting. */
const BREAKS = new Set([
  "street-lamps",
  "bins",
  "benches",
  "fire-hydrants",
  "phone-booths",
  "mailboxes",
  "planters",
  "trash-bags",
]);
/** Metres round a spot where walls and parked cars are looked at. */
export const CLOSE = 34;
const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
/** Metres: what of a building is thinner than this is a part of the wall beside it. */
export const STRIP = 1.3;
/** Shops whose furniture is kept ready. */
const MOST_ROOMS = 48;

/** A fishing net that dries between posts. */
const NET: FenceKind = { ...FENCES.wire, breaks: 3, keeps: 0.95, climb: 1.2 };
/** Puts something in the square of 60 metres it stands in. */
function intoCell<T extends { x: number; y: number }>(cells: Map<string, T[]>, one: T) {
  const key = `${Math.floor(one.x / 60)},${Math.floor(one.y / 60)}`;
  const list = cells.get(key);
  if (list) list.push(one);
  else cells.set(key, [one]);
}

/** The name of a small thing, the same for the drawer. */
export const keyOf = (kind: number, x: number, y: number): string =>
  `${kind}:${x.toFixed(1)}:${y.toFixed(1)}`;

/** A parked car as a box. */
export function boxOfKerb(k: Kerb, v: Vehicle): Box {
  const dir = Math.atan2(k.dy, k.dx);
  return { x: k.x, y: k.y, dir, long: v.long, wide: v.wide, vx: 0, vy: 0, spin: 0, mass: 1500 };
}

/** Somebody on foot out of a box, the shortest way. */
export function pushOut(b: Box, x: number, y: number, r: number): [number, number] {
  const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
  const [dx, dy] = [x - b.x, y - b.y];
  const [a, d] = [dx * c + dy * s, dy * c - dx * s];
  const [oa, od] = [b.long / 2 + r - Math.abs(a), b.wide / 2 + r - Math.abs(d)];
  if (oa <= 0 || od <= 0) return [x, y];
  const [ma, md] = oa < od ? [(Math.sign(a) || 1) * oa, 0] : [0, (Math.sign(d) || 1) * od];
  return [x + ma * c - md * s, y + ma * s + md * c];
}

/** All that has a place of its own in a city. */
interface Places {
  totals: Totals;
  spots: ReadonlyMap<string, readonly Kerb[]>;
  slats: ReadonlyMap<string, readonly Panel[]>;
  moored: readonly Kerb[];
  heaps: readonly Ramp[];
}
/** By the dice it was made with. It follows from the city alone, so every town of that city begins with the same. */
const places = new WeakMap<City, Map<(spot: number) => number, Places>>();
const HALF = () => 0.5;

export class Stands {
  /** Small things that are gone: the drawer leaves them out. Grows with every hit. */
  readonly taken = new Set<string>();
  /** Spots where something was taken since the drawer last looked. */
  readonly changed: { x: number; y: number }[] = [];
  /** Hears of everything that goes, and where it stood. */
  took: ((key: string, x: number, y: number) => void) | null = null;
  /** Hears of every piece of a pier that breaks, or is whole again. */
  onPier: ((key: string, gone: boolean) => void) | null = null;
  readonly garages: Garages;
  readonly fences: Fences;
  /** Heaps of earth to jump off. */
  readonly heaps: readonly Ramp[];
  /** The boats at the piers, also those that somebody took. */
  readonly moored: readonly Kerb[];
  /** What stands on the deck of ships. It moves along with them: see `ships.ts`. */
  floating: readonly Wall[] = [];
  /** What has a place of its own, by the square of 60 metres it stands in. */
  readonly spots: Map<string, readonly Kerb[]>;
  private readonly city: City;
  private readonly totals: Totals;
  /** By the name of the building: see `idOf`. */
  private readonly walls = new Map<string, Wall[]>();
  private readonly kerbs = new Map<string, Kerb[]>();
  private readonly units = new Map<House, Unit[]>();
  /** Buildings somebody drove into, and the rooms in there with all that can break. */
  private readonly opened = new Set<string>();
  private readonly rooms = new Map<string, { room: Room; pieces: Piece[] }>();
  /** Where somebody looked already whether the things before the shops fit those. */
  private readonly sorted = new Set<string>();
  private readonly watched = new Set<Nearby>();

  constructor(
    readonly flow: Flow,
    readonly look: ParkedLook,
    /** The dice of a thing with a place of its own, by its number. */
    diceOf: (spot: number) => number = HALF,
  ) {
    this.city = flow.city;
    this.garages = garagesOf(flow.city, flow.finder);
    this.fences = fencesOf(flow.city);
    const known = places.get(this.city) ?? new Map<(spot: number) => number, Places>();
    places.set(this.city, known);
    const own = known.get(diceOf) ?? Stands.findPlaces(this.city, flow.finder, diceOf);
    known.set(diceOf, own);
    this.totals = own.totals;
    this.heaps = own.heaps;
    this.moored = own.moored;
    this.slats = own.slats;
    // Squares are sorted out one by one when somebody comes close: see `kerbsNear`.
    this.spots = new Map(own.spots);
    this.clearWays();
  }

  /** What stands round a spot that moves. `leave` when nobody needs it any more. */
  watch(): Nearby {
    const near = new Nearby(this);
    this.watched.add(near);
    return near;
  }
  leave(near: Nearby) {
    this.watched.delete(near);
  }

  /** Something is gone: hit, taken or burned down. */
  take(key: string, x: number, y: number) {
    if (this.taken.has(key)) return;
    this.taken.add(key);
    if (key.startsWith("pier:")) this.onPier?.(key, true);
    // What burns inside of a building, or closes for the day, changes nothing on the street. And a pier is drawn as it is now.
    // A sailor who is dead was never on the map.
    else if (!/^(?:char|ash|blown|shut|lock|loot|crew):/.test(key)) this.changed.push({ x, y });
    this.rebuild(key);
    for (const near of this.watched) near.drop(key);
    this.took?.(key, x, y);
  }
  /** Somebody drove through a food cart. What is left of it stays there. */
  smashCart(key: string, x: number, y: number) {
    const { smashed } = this.flow.carts;
    if (smashed.has(key)) return;
    smashed.add(key);
    for (const near of this.watched) near.carts = near.carts.filter((c) => c.key !== key);
    this.took?.(`cart:${key}`, x, y);
  }
  /** Something went on another device: the same, by the name `took` gave it there. */
  gone(name: string, x: number, y: number) {
    const [kind, key] = split(name);
    const { rounds, works, ferries } = this.flow;
    if (kind === "ferry") {
      if (ferries.taken.has(Number(key))) return;
      ferries.taken.add(Number(key));
      this.took?.(name, x, y);
    } else if (kind === "back") {
      this.bringBack(key, x, y);
      this.took?.(name, x, y);
    } else if (kind === "cart") this.smashCart(key, x, y);
    else if (kind === "field" && !rounds.taken.has(key)) {
      rounds.taken.add(key);
      this.took?.(name, x, y);
    } else if (kind === "yard" && !works.taken.has(key)) {
      works.taken.set(key, this.flow.time);
      this.took?.(name, x, y);
    } else if (kind !== "field" && kind !== "yard") this.take(name, x, y);
  }
  /** It is not gone after all: the owner's device went on from a save of before that. */
  bringBack(name: string, x: number, y: number) {
    const [kind, key] = split(name);
    // That something came back is no thing of its own.
    if (kind === "back") return;
    if (kind === "ferry") this.flow.ferries.taken.delete(Number(key));
    else if (kind === "cart") this.flow.carts.smashed.delete(key);
    else if (kind === "field") this.flow.rounds.taken.delete(key);
    else if (kind === "yard") this.flow.works.taken.delete(key);
    else if (this.taken.delete(name)) {
      if (kind === "pier") this.onPier?.(name, false);
      this.changed.push({ x, y });
      this.rebuild(name);
    }
    // Everybody looks round again.
    for (const near of this.watched) near.x = Infinity;
  }
  /** Something of a building broke, or is whole again: its walls are others now. */
  private rebuild(name: string) {
    const home = homeOf(name);
    if (!home) return;
    if (name.startsWith("bite:")) {
      const own = this.bitten.get(home) ?? new Set<string>();
      if (this.taken.has(name)) own.add(name);
      else own.delete(name);
      this.bitten.set(home, own);
      this.walls.delete(home);
      for (const near of this.watched) near.x = Infinity;
      return;
    }
    if (name.startsWith("front:")) this.opened.add(home);
    // Of a closed building only the glass can break, and that was never in the way of a car.
    if (!this.opened.has(home)) return;
    this.walls.delete(home);
    for (const near of this.watched) near.x = Infinity;
  }

  /** Which car a parked one is. */
  vehicleAt(k: Kerb): Vehicle {
    return k.name ? vehicleOf(k.name) : this.look(k.zone, k.dice).vehicle;
  }

  /** Trucks, tractors and buses that stand on places of their own, and all else that does. */
  private static findPlaces(city: City, finder: Finder, diceOf: (spot: number) => number): Places {
    const spots = new Map<string, Kerb[]>();
    const slats = new Map<string, Panel[]>();
    const moored: Kerb[] = [];
    const heaps: Ramp[] = [];
    /** The same throw as in `draw/props.ts`. */
    const oneOf = (list: readonly string[]) => (dice: number) =>
      list[Math.floor(((dice * 613 * 5) % 1) * list.length)];
    const truck = oneOf(TRUCKS);
    const names: Partial<Record<number, (dice: number) => string | undefined>> = {
      [SPOT.tractor]: () => "clodhopper",
      [SPOT.bus]: () => "citybus",
      [SPOT.schoolbus]: () => "cheesewagon",
      [SPOT.ambulance]: () => "ambulance",
      [SPOT.truck]: truck,
      [SPOT.digger]: () => "moleclaw",
      [SPOT.fueltruck]: () => "wingfeeder",
      [SPOT.petroltruck]: () => "slosher",
      [SPOT.golfcart]: () => "fairway-robbery",
      [SPOT.dearcar]: oneOf(DEAR),
      // An ordinary car, as in the car parks of the suburbs.
      [SPOT.car]: () => undefined,
      [SPOT.boat]: (dice) => mooredBy((dice * 613 * 5) % 1),
    };
    city.islands.forEach((island, n) => {
      for (let s = 0; s < island.spotKind.length; s++) {
        const kind = island.spotKind[s] as number;
        const name = names[kind];
        const block = BLOCKS[kind];
        const trunk = TRUNK_SPOT[kind];
        const round = trunk ?? ROUND_SPOT[kind];
        const at = (k: number) => island.spots[s * SPOT_STRIDE + k] as number;
        if ((block || round) && isOffBeach(city, kind, at(0), at(1))) continue;
        if ((name || block || round) && isBuiltOver(city, n, s)) continue;
        if (kind === SPOT.dirtramp) {
          heaps.push({ x: at(0), y: at(1), dx: at(2), dy: at(3), ...EARTH_RAMP });
        }
        // What stands on a roof is out of reach.
        if ((!name && !block && !round) || at(4) > 0.5) continue;
        // One on a pond in a park has nowhere to go: that is only there to look at.
        if (kind === SPOT.boat && finder.blockAt(at(0), at(1))) continue;
        const dice = kind === SPOT.boat ? berthDice(0, s) : diceOf(s);
        const own: Kerb = {
          key: `spot:${n}:${s}`,
          x: at(0),
          y: at(1),
          dx: at(2),
          dy: at(3),
          dice,
          zone: "suburbs",
          what: block ? "block" : trunk ? "tree" : round ? "loose" : "car",
          round,
          pole: kind === SPOT.lamp,
          name: name?.(dice),
          size: block,
          h: kind === SPOT.boat ? AFLOAT : Math.min(0, at(4)),
          made: MADE_SPOT[kind],
          front: mayBeOutOfPlace(kind) ? kind : undefined,
          // As many on top of each other as in `draw/props.ts`.
          box: kind === SPOT.container ? (dice < 0.5 ? 1 : dice < 0.86 ? 2 : 3) : undefined,
        };
        intoCell(spots, own);
        if (kind === SPOT.boat) moored.push(own);
      }
    });
    for (const bay of baysOf(city)) {
      for (const f of flotsamOf(city, bay)) Stands.washUp(f, spots, slats);
    }
    for (const m of mooringsOf(city)) {
      const own: Kerb = { ...m, zone: "suburbs", what: "car", h: AFLOAT };
      intoCell(spots, own);
      moored.push(own);
    }
    return { totals: measure(city.islands), spots, slats, moored, heaps };
  }
  /** Fences in the dunes and nets between posts, by the square of 60 metres they stand in. */
  private readonly slats: Places["slats"];
  /** What lies on a beach without towels: a hut stops everything, a fence breaks, and grass is only there to look at. */
  private static washUp(f: Flotsam, spots: Map<string, Kerb[]>, slats: Map<string, Panel[]>) {
    const { key, x, y, dx, dy, dice, what } = f;
    if (what === "fence" || what === "net") {
      const kind = what === "net" ? NET : FENCES.picket;
      const size = { long: FENCE, wide: kind.half * 2 };
      intoCell(slats, { key, kind, x, y, dir: Math.atan2(dy, dx), ...size, ...STILL });
      return;
    }
    const size = bulkOf(f);
    if (!size && what !== "pots") return;
    const more = size ? { what: "block" as const, size } : { what: "loose" as const, round: 0.8 };
    intoCell(spots, { key, x, y, dx, dy, dice, zone: "suburbs", h: 0, made: "wood", ...more });
  }

  /** The way into every car park building: nothing may stand on it, or nobody gets in. */
  private clearWays() {
    for (const g of this.garages.all) {
      const [x, y] = g.toMap(g.door[0] + 3, -5);
      const onWay = (px: number, py: number, more: number) => {
        const [a, b] = g.toPlan(px, py);
        return a > g.door[0] - more && a < g.door[1] + more && b > -11 && b < 1;
      };
      for (const k of this.kerbsNear(x, y)) {
        const more = k.what === "car" ? 1.6 : 0.6;
        if (k.key.startsWith("garage:") || !onWay(k.x, k.y, more)) continue;
        this.take(k.key, k.x, k.y);
      }
    }
  }

  /** Takes away what stands on a straight way for a car: so many metres behind a spot, and before it. */
  clearWay(at: { x: number; y: number; dx: number; dy: number }, behind: number, before: number) {
    for (const k of this.kerbsNear(at.x, at.y)) {
      const [ex, ey] = [k.x - at.x, k.y - at.y];
      const a = ex * at.dx + ey * at.dy;
      const b = Math.abs(ey * at.dx - ex * at.dy);
      // A parked car reaches further than its middle.
      const more = k.what === "car" ? 2.4 : 0.5;
      if (a > -behind - more && a < before + more && b < 2.4 + more) this.take(k.key, k.x, k.y);
    }
  }

  /** The walls of a building: every part of it that touches the ground. */
  wallsOf(h: House): Wall[] {
    const home = idOf(h);
    const old = this.walls.get(home);
    if (old) return old;
    const garage = this.garages.of(h);
    if (garage) {
      const own = garage.walls();
      this.walls.set(home, own);
      return own;
    }
    const { buildingKind } = this.city.islands[h.island] as City["islands"][0];
    const parts = DESIGNS[buildingKind[h.index] as number]?.parts ?? [];
    const dir = Math.atan2(h.uy, h.ux);
    const made = parts.flatMap((p): Box[] => {
      if (p.z0 > 0.01 || p.low || (p.from && h.height < p.from)) return [];
      const u = ((p.x0 + p.x1) / 2 - 0.5) * h.width;
      const v = ((p.y0 + p.y1) / 2 - 0.5) * h.depth;
      const [x, y] = [h.x + u * h.ux - v * h.uy, h.y + u * h.uy + v * h.ux];
      const [long, wide] = [(p.x1 - p.x0) * h.width, (p.y1 - p.y0) * h.depth];
      return [{ x, y, dir, vx: 0, vy: 0, spin: 0, long, wide, mass: 0 }];
    });
    const solid = this.bitten.has(home) ? this.without(h, made) : made;
    const own = this.opened.has(home) ? this.hollow(h, solid) : solid;
    this.walls.set(home, own);
    return own;
  }

  // --- Bites out of buildings that nobody can walk into: see `bites.ts` ---

  private readonly bitten = new Map<string, Set<string>>();
  private readonly blocks = new Map<string, ReturnType<typeof blocksOf>>();
  /** The parts of a building that touch the ground. */
  blocksOf(h: House): ReturnType<typeof blocksOf> {
    let own = this.blocks.get(idOf(h));
    if (!own) {
      own = blocksOf(this.city, h);
      this.blocks.set(idOf(h), own);
    }
    return own;
  }
  /** Its walls without the bites. */
  private without(h: House, solid: readonly Box[]): Box[] {
    const blocks = this.blocksOf(h);
    const names = [...(this.bitten.get(idOf(h)) ?? [])];
    const holes = names.flatMap((name) => holeOf(blocks, name) ?? []);
    const whole = solid.map(({ x, y, long, wide }): Rect => {
      const [dx, dy] = [x - h.x, y - h.y];
      const [a, b] = [dx * h.ux + dy * h.uy, dy * h.ux - dx * h.uy];
      return { a0: a - long / 2, a1: a + long / 2, b0: b - wide / 2, b1: b + wide / 2 };
    });
    const dir = Math.atan2(h.uy, h.ux);
    return minus(whole, holes).map(({ a0, a1, b0, b1 }): Box => {
      const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
      const at = { x: h.x + a * h.ux - b * h.uy, y: h.y + a * h.uy + b * h.ux };
      return { ...at, dir, long: a1 - a0, wide: b1 - b0, ...STILL };
    });
  }
  private readonly shown = new Map<string, Bite | null>();
  /** The bites within so many metres, the closest first: for who shows them. */
  bitesNear(x: number, y: number, reach: number): Bite[] {
    if (this.bitten.size === 0) return [];
    const out: Bite[] = [];
    for (const h of this.flow.finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
      for (const name of this.bitten.get(idOf(h)) ?? []) {
        if (!this.shown.has(name)) this.shown.set(name, biteOf(h, this.blocksOf(h), name));
        const bite = this.shown.get(name);
        if (bite) out.push(bite);
      }
    }
    const far = (b: Bite) => Math.hypot(b.x - x, b.y - y);
    return out.sort((a, b) => far(a) - far(b));
  }
  /** The shops of a building with a door on the street. */
  unitsOf(h: House): Unit[] {
    let units = this.units.get(h);
    if (units === undefined) {
      units = doorsOf(this.city, h);
      this.units.set(h, units);
    }
    return units;
  }

  // --- Buildings somebody drove into: see docs/crime-or-die/driving-in.md ---

  /** Somebody drove into this shop, so it is a part of the street now. */
  isOpen(u: Unit): boolean {
    return this.taken.has(frontKey(u));
  }
  /** Whether it burns anywhere in this building, or did. Every device knows that. */
  isScorched(h: House): boolean {
    const own = [`char:${idOf(h)}:`, `char:mall:${idOf(h)}:`];
    for (const name of this.taken) if (own.some((o) => name.startsWith(o))) return true;
    return false;
  }
  /** The shop or the floor with this number (`Company.id`), close to a spot. */
  unitOf(shop: number, x: number, y: number, reach = 2): Unit | null {
    const [x0, y0, x1, y1] = [x - reach, y - reach, x + reach, y + reach];
    for (const h of this.flow.finder.housesIn(x0, y0, x1, y1)) {
      for (const u of this.unitsOf(h)) {
        const own = (u.mall ? levelsOf(u.mall) : [u]).find((f) => shopId(hashText(f.key)) === shop);
        if (own) return own;
      }
    }
    // A safehouse goes on far beyond its building.
    return densOf(this.city).find((u) => shopId(hashText(u.key)) === shop) ?? null;
  }
  private dens: ReadonlySet<number> | null = null;
  /** Whether this is a safehouse: they can shoot in there, but nothing breaks or burns and nobody gets hurt (feedback 227). */
  isDen(shop: number): boolean {
    this.dens ??= new Set(densOf(this.city).map((u) => shopId(hashText(u.key))));
    return this.dens.has(shop);
  }
  /** Whether this shop is open to the street, and no more than so many metres from a spot. */
  isOpenAt(shop: number, x: number, y: number, more: number): boolean {
    const own = this.opened.size > 0 ? this.unitOf(shop, x, y, more) : null;
    return own !== null && this.isOpen(own);
  }
  /** The shop that somebody drove into and that this spot lies in, or at most so many metres from. */
  openAt(x: number, y: number, more = 0): Unit | null {
    if (this.opened.size === 0) return null;
    const by = 1 + more;
    let [best, least] = [null as Unit | null, more + 1e-6];
    for (const h of this.flow.finder.housesIn(x - by, y - by, x + by, y + by)) {
      if (!this.opened.has(idOf(h))) continue;
      for (const u of this.unitsOf(h)) {
        if (!this.isOpen(u)) continue;
        const off = offUnit(u, x, y);
        if (off < least) [best, least] = [u, off];
      }
    }
    return best;
  }
  /** The shops with a door on the street that have something within so many metres of a spot. */
  unitsNear(x: number, y: number, reach: number): Unit[] {
    const near: Unit[] = [];
    for (const h of this.flow.finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
      for (const u of this.unitsOf(h)) if (offUnit(u, x, y) < reach) near.push(u);
    }
    return near;
  }
  private readonly wounds = new Map<string, { size: number; broken: Piece[] }>();
  /** The shops within so many metres that somebody drove into, and all that is broken there: for who shows them from afar. */
  openNear(x: number, y: number, reach: number): { unit: Unit; broken: readonly Piece[] }[] {
    if (this.opened.size === 0) return [];
    const out: { unit: Unit; broken: readonly Piece[] }[] = [];
    for (const h of this.flow.finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
      if (!this.opened.has(idOf(h))) continue;
      for (const unit of this.unitsOf(h)) {
        if (!this.isOpen(unit)) continue;
        let own = this.wounds.get(unit.key);
        if (!own || own.size !== this.taken.size) {
          const broken = this.roomIn(unit).pieces.filter((p) => this.taken.has(p.key));
          own = { size: this.taken.size, broken };
          this.wounds.set(unit.key, own);
        }
        out.push({ unit, broken: own.broken });
      }
    }
    return out;
  }
  /** What is in it, and all pieces of it that can break. */
  roomIn(u: Unit): { room: Room; pieces: Piece[] } {
    let own = this.rooms.get(u.key);
    if (!own) {
      const room = roomOf(u);
      own = { room, pieces: piecesOf(u, room) };
      // The ones somebody was at longest ago go first, or a long game would remember every shop of the city.
      if (this.rooms.size >= MOST_ROOMS) {
        for (const key of [...this.rooms.keys()].slice(0, MOST_ROOMS / 2)) this.rooms.delete(key);
      }
      this.rooms.set(u.key, own);
    }
    return own;
  }
  private boxOf(u: Unit, { a0, a1, b0, b1 }: Rect): Box {
    const [x, y] = onMapOf(u, (a0 + a1) / 2, (b0 + b1) / 2);
    const flat = a1 - a0 >= b1 - b0;
    const dir = Math.atan2(u.uy, u.ux) + (flat ? 0 : Math.PI / 2);
    const [long, wide] = flat ? [a1 - a0, b1 - b0] : [b1 - b0, a1 - a0];
    return { x, y, dir, long, wide, ...STILL };
  }
  /** The walls of a building without the floors of its open shops, and what is left of the walls round those. */
  private hollow(h: House, solid: readonly Box[]): Wall[] {
    const open = this.unitsOf(h).filter((u) => this.isOpen(u));
    const local = (x: number, y: number) => {
      const [dx, dy] = [x - h.x, y - h.y];
      return [dx * h.ux + dy * h.uy, dy * h.ux - dx * h.uy] as const;
    };
    const whole = solid.map(({ x, y, long, wide }): Rect => {
      const [a, b] = local(x, y);
      return { a0: a - long / 2, a1: a + long / 2, b0: b - wide / 2, b1: b + wide / 2 };
    });
    const floors = open.flatMap((u) =>
      floorIn(this.roomIn(u).room).map((r): Rect => {
        const [p, q] = [local(...onMapOf(u, r.a0, r.b0)), local(...onMapOf(u, r.a1, r.b1))];
        return {
          ...{ a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]) },
          ...{ b0: Math.min(p[1], q[1]), b1: Math.max(p[1], q[1]) },
        };
      }),
    );
    const dir = Math.atan2(h.uy, h.ux);
    // A strip between a shop and the next one, or the side of the building, is as thick as the wall: that is a piece of its own.
    const thick = minus(whole, floors).filter((r) => Math.min(r.a1 - r.a0, r.b1 - r.b0) > STRIP);
    const rest = thick.map(({ a0, a1, b0, b1 }): Wall => {
      const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
      const at = { x: h.x + a * h.ux - b * h.uy, y: h.y + a * h.uy + b * h.ux };
      return { ...at, dir, long: a1 - a0, wide: b1 - b0, ...STILL };
    });
    for (const u of open) {
      for (const p of this.roomIn(u).pieces) {
        if (p.wall && !this.taken.has(p.key)) rest.push({ ...this.boxOf(u, p), piece: true });
      }
    }
    return rest;
  }
  /** What still stands in the open shops round a spot, and of their walls. */
  private piecesNear(x: number, y: number): Panel[] {
    const out: Panel[] = [];
    if (this.opened.size === 0) return out;
    for (const h of this.flow.finder.housesIn(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
      if (!this.opened.has(idOf(h))) continue;
      for (const u of this.unitsOf(h)) {
        if (!this.isOpen(u)) continue;
        for (const p of this.roomIn(u).pieces) {
          if (this.taken.has(p.key)) continue;
          const { a0, a1, b0, b1, less, key, kind } = p;
          const r = { a0: a0 + less, a1: a1 - less, b0: b0 + less, b1: b1 - less };
          const box = this.boxOf(u, r);
          if (Math.abs(box.x - x) > CLOSE || Math.abs(box.y - y) > CLOSE) continue;
          out.push({ ...box, key, kind, piece: true });
        }
      }
    }
    return out;
  }

  /** Every pile of containers within so many metres that still stands there. */
  pilesNear(x: number, y: number, reach: number): Kerb[] {
    const out: Kerb[] = [];
    for (let i = Math.floor((x - reach) / 60); i <= Math.floor((x + reach) / 60); i++) {
      for (let j = Math.floor((y - reach) / 60); j <= Math.floor((y + reach) / 60); j++) {
        for (const k of this.spots.get(`${i},${j}`) ?? []) {
          if (k.box && !this.taken.has(k.key) && Math.hypot(k.x - x, k.y - y) < reach) out.push(k);
        }
      }
    }
    return out;
  }

  /** Parked cars, trees and small things along the kerb of the blocks around. */
  kerbsNear(x: number, y: number): Kerb[] {
    const out: Kerb[] = [];
    for (const b of this.flow.finder.blocksIn(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
      const key = `${b.island}:${b.block}`;
      let list = this.kerbs.get(key);
      if (!list) {
        list = [];
        const own = list;
        thingsOnBlock(this.city, this.totals, b.island, b.block, (kind, px, py, dx, dy, dice) => {
          const setting = THINGS[kind]?.setting ?? "";
          const what =
            setting === "parked-cars" ? "car" : setting === "street-trees" ? "tree" : "loose";
          if (what === "loose" && !BREAKS.has(setting)) return;
          const pole = setting === "street-lamps";
          const at = { key: keyOf(kind, px, py), x: px, y: py, dx, dy };
          const more = { round: ROUND[setting], h: 0, made: MADE[setting] };
          own.push({ ...at, dice, zone: b.zone, what, pole, ...more });
        });
        this.kerbs.set(key, list);
      }
      out.push(...list);
    }
    for (let i = Math.floor((x - CLOSE) / 60); i <= Math.floor((x + CLOSE) / 60); i++) {
      for (let j = Math.floor((y - CLOSE) / 60); j <= Math.floor((y + CLOSE) / 60); j++) {
        const key = `${i},${j}`;
        let list = this.spots.get(key);
        if (!list) continue;
        if (!this.sorted.has(key)) {
          // Tables before a shop that sells none are not there.
          list = list.filter((k) => !k.front || !isOutOfPlace(this.city, k.front, k.x, k.y));
          this.spots.set(key, list);
          this.sorted.add(key);
        }
        out.push(...list);
      }
    }
    const { items } = alleysOf(this.city).near(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE);
    for (const i of items) {
      const round = ALLEY_ROUND[i.what];
      if (!round) continue;
      const made = i.what === "crates" ? "wood" : i.what === "bins" ? "bags" : "metal";
      const at = { key: i.key, x: i.x, y: i.y, dx: i.dx, dy: i.dy, dice: i.dice, zone: i.zone };
      out.push({ ...at, what: "loose", round, h: 0, made });
    }
    for (const g of this.garages.all) {
      if (Math.hypot(g.house.x - x, g.house.y - y) > g.house.width + CLOSE) continue;
      out.push(...this.parkedIn(g));
    }
    return out.filter((k) => !this.taken.has(k.key) && Math.hypot(k.x - x, k.y - y) < CLOSE);
  }

  /** The cars in a car park building, on all of its floors. */
  private parkedIn(g: Garage): Kerb[] {
    let own = this.kerbs.get(g.key);
    if (!own) {
      own = g.bays.map((b): Kerb => {
        const [x, y] = g.toMap(b.a, b.b);
        const s = b.inward ? 1 : -1;
        const [dx, dy] = [-g.house.uy * s, g.house.ux * s];
        const h = b.floor * g.storey;
        return { key: b.key, x, y, dx, dy, dice: b.dice, zone: g.zone, what: "car", h };
      });
      this.kerbs.set(g.key, own);
    }
    return own;
  }

  /** The panels of fences close by that still stand. */
  panelsNear(x: number, y: number): Panel[] {
    const out: Panel[] = [];
    for (const f of this.fences.near(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
      const [step, dir] = [f.long / f.count, Math.atan2(f.dy, f.dx)];
      const open = this.fences.open(f);
      for (let k = 0; k < f.count; k++) {
        if (open.has(k)) continue;
        const at = (k + 0.5) * step;
        const [px, py] = [f.x + f.dx * at, f.y + f.dy * at];
        if (Math.abs(px - x) > CLOSE || Math.abs(py - y) > CLOSE) continue;
        const key = panelKey(f, k);
        if (this.taken.has(key)) continue;
        const size = { long: step, wide: f.kind.half * 2 };
        out.push({ key, kind: f.kind, x: px, y: py, dir, ...size, ...STILL });
      }
    }
    for (let i = Math.floor((x - CLOSE) / 60); i <= Math.floor((x + CLOSE) / 60); i++) {
      for (let j = Math.floor((y - CLOSE) / 60); j <= Math.floor((y + CLOSE) / 60); j++) {
        for (const p of this.slats.get(`${i},${j}`) ?? []) {
          const near = Math.abs(p.x - x) <= CLOSE && Math.abs(p.y - y) <= CLOSE;
          if (near && !this.taken.has(p.key)) out.push(p);
        }
      }
    }
    return [...out, ...this.piecesNear(x, y)];
  }
}

/** The name of a building, as `homeOf` gives it. */
const idOf = (h: House): string => `${h.island}:${h.index}`;
/** A name such as `cart:sand:0:3` in what it is and the rest. */
const split = (name: string): [string, string] => {
  const at = name.indexOf(":");
  return [name.slice(0, at), name.slice(at + 1)];
};

/** Metres from a spot to a shop: 0 in there. */
function offUnit(u: Unit, x: number, y: number): number {
  const { a, b } = inUnit(u, x, y);
  return Math.hypot(Math.max(0, -a, a - u.wide), Math.max(0, -b, b - u.deep));
}
/** Whether a spot lies on the carpet before the door of a shop. */
function inDoorway(doors: readonly Unit[], x: number, y: number): boolean {
  return doors.some((u) => {
    if (u.mall) return false;
    const [dx, dy] = [x - u.x, y - u.y];
    const b = dy * u.ux - dx * u.uy;
    if (b > 0.5 || b < -3.4) return false;
    const { door, half } = doorOf(u.kind, u.wide, u.seed);
    return Math.abs(dx * u.ux + dy * u.uy - door) < half + 0.3;
  });
}

export class Nearby {
  x = Infinity;
  y = Infinity;
  walls: Wall[] = [];
  kerbs: Kerb[] = [];
  carts: Cart[] = [];
  panels: Panel[] = [];
  /** The railings of the bridges close by. They stop a car, but not somebody in the water below. */
  rails: Box[] = [];
  /** The buildings close by, and the shops with a door there. */
  houses: House[] = [];
  doors: Unit[] = [];
  constructor(private readonly stands: Stands) {}

  /** Looks round again when the spot moved on. */
  look(x: number, y: number) {
    if (Math.hypot(x - this.x, y - this.y) < 9) return;
    const { stands } = this;
    const { flow } = stands;
    const walls: Wall[] = [];
    this.doors = [];
    this.houses = [...flow.finder.housesIn(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)];
    for (const h of this.houses) {
      walls.push(...stands.wallsOf(h));
      this.doors.push(...stands.unitsOf(h));
    }
    const kerbs = stands.kerbsNear(x, y).filter((k) => {
      if (k.what !== "loose" || !inDoorway(this.doors, k.x, k.y)) return true;
      // Whoever opens this shop puts the table away that stands before the door.
      stands.take(k.key, k.x, k.y);
      return false;
    });
    for (const { x: bx, y: by, dx, dy, size, h } of kerbs) {
      if (!size) continue;
      const [long, wide] = size;
      // A fountain is round: three boxes over each other, turned.
      for (let k = 0; k < (long === FOUNTAIN ? 3 : 1); k++) {
        const dir = Math.atan2(dy, dx) + (k * Math.PI) / 3;
        walls.push({ x: bx, y: by, dir, long, wide, ...STILL, h });
      }
    }
    for (const w of flow.highways.wallsNear(x, y, CLOSE)) walls.push({ ...w, ...STILL });
    this.carts = flow.carts
      .near(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)
      .filter((c) => !flow.carts.smashed.has(c.key));
    this.panels = stands.panelsNear(x, y);
    this.rails = this.railsNear(x, y);
    [this.x, this.y, this.walls, this.kerbs] = [x, y, walls, kerbs];
  }

  /** Something here is gone. */
  drop(key: string) {
    const gone = this.kerbs.find((k) => k.key === key);
    if (gone) this.kerbs = this.kerbs.filter((k) => k !== gone);
    // Containers are walls too.
    if (gone?.size) {
      this.walls = this.walls.filter((w) => Math.hypot(w.x - gone.x, w.y - gone.y) > 0.1);
    }
    if (this.panels.some((p) => p.key === key)) {
      this.panels = this.panels.filter((p) => p.key !== key);
    }
  }

  /** The walls that stand at this height, and the railings of bridges for who is on them. */
  wallsAt(h: number): Wall[] {
    const own = this.walls.filter((w) => w.h === undefined || Math.abs(w.h - h) < APART);
    if (Math.abs(h) < 1) return [...own, ...this.rails];
    const decks = this.stands.floating;
    if (decks.length === 0) return own;
    // A ship sails on under who stands still, so this is not remembered.
    return [...own, ...decks.filter((w) => Math.abs((w.h ?? 0) - h) < APART)];
  }

  private railsNear(x: number, y: number): Box[] {
    const thick = 1.4;
    return this.stands.flow.decks.near(x, y, CLOSE).flatMap((d) => {
      const [from, to] = d.rail;
      if (to - from < 0.5) return [];
      const dir = Math.atan2(d.dy, d.dx);
      return [-1, 1].map((side): Box => {
        const off = side * (d.half + thick / 2);
        const along = (from + to) / 2 + off * d.skew;
        const [bx, by] = [d.x + d.dx * along - d.dy * off, d.y + d.dy * along + d.dx * off];
        return { x: bx, y: by, dir, long: to - from, wide: thick, ...STILL };
      });
    });
  }
}
