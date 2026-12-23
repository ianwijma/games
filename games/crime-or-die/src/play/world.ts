/**
 * Somebody who walks and drives through a finished city: what they bump into, which car they take, and
 * what happens when it goes wrong. No screen and no dice of its own, so a host could run it. It works on
 * top of the traffic: a car that is hit or taken leaves the traffic and becomes a real one with weight.
 */
import {
  type Box,
  type Car,
  collide,
  collideTrailer,
  couples,
  drive,
  driveOf,
  HANDS_OFF,
  type Help,
  hang,
  harm,
  inBox,
  parked,
  STEP,
  type Steering,
  speedOf,
  type Trailer,
  turnTo,
} from "../drive/car";
import {
  boxPaint,
  colourOf,
  HITCH,
  type Rgb,
  TRUCKS,
  type Vehicle,
  vehicleOf,
} from "../drive/vehicles";
import {
  BUILDING_STRIDE,
  type City,
  DESIGNS,
  type House,
  holds,
  measure,
  type Poly,
  SPOT,
  SPOT_STRIDE,
  Stream,
  type System,
  THINGS,
  type Totals,
  thingsOnBlock,
  ZONE_LABELS,
  ZONES,
  type ZoneName,
} from "../map/index";
import { type Cart, cartSize } from "../shops/carts";
import { doorsOf, levelsOf, roomOf, towerOf } from "../shops/floors";
import { isOutOfPlace, mayBeOutOfPlace } from "../shops/fronts";
import { Inside } from "../shops/inside";
import type { Goods } from "../shops/kinds";
import { doorOf, WALL } from "../shops/layout";
import { LIFT, type Lift } from "../shops/mall";
import { sortOf } from "../shops/sorts";
import { onMapOf, type Unit, unitsOf } from "../shops/units";
import { ALLEY_ROUND, alleysOf } from "../traffic/alleys";
import type { Blaze, Jet } from "../traffic/brigade";
import { type FenceKind, type Fences, fencesOf, panelKey } from "../traffic/fences";
import { Body, type Flow } from "../traffic/flow";
import { type Look, lookOf, YARD_FOLK } from "../traffic/folk";
import type { Walker } from "../traffic/people";
import { Piers } from "../traffic/piers";
import { BODY_OF, planesAt } from "../traffic/planes";
import type { Rounder } from "../traffic/rounds";
import type { Hauler } from "../traffic/works";
import { type Dealer, Dealers, type Pad } from "./dealers";
import { type Garage, type Garages, garagesOf } from "./garages";
import { APART, EARTH_RAMP, Floors, type Ramp, TRUCK_RAMP } from "./height";
import { lowers, Machines } from "./machines";
import { Mess } from "./mess";
import { farmer, ridersOf } from "./riders";
import type { Whereabouts } from "./signpost";
import { type Choice, type Departure, Travels, type Vehicles } from "./travel";

/** Which car stands on a parking place: the drawer knows, because it painted it there. */
export type ParkedLook = (zone: ZoneName, dice: number) => { vehicle: Vehicle; colour: Rgb };

export interface Loose extends Car {
  colour: Rgb;
  dice: number;
  /** Seconds until it explodes, once it burns. */
  fuse: number;
  /** Seconds since somebody sat in it. */
  idle: number;
  /** Who still sits in it, and seconds until the next one gets out. */
  aboard: Look[];
  next: number;
  /** The first one of them is the driver. */
  driven: boolean;
  /** Something close by is about to explode. */
  scared: boolean;
  /** Whoever drove it jumped out, so nobody brakes. */
  wild: boolean;
  /** Metres above the street, or below it, and metres per second up. */
  h: number;
  vh: number;
  /** A wreck that was hosed down. */
  doused: boolean;
  /** For a digger: how far its arm is turned while it swings, in radians. */
  arm?: number | undefined;
}
/** A trailer that nobody pulls. */
export interface Dropped extends Trailer {
  dice: number;
  /** The lorry that dropped it is still close by, so it does not click on again at once. */
  near: boolean;
}

export interface Hero {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Metres per second, and metres walked. */
  v: number;
  steps: number;
  car: Loose | null;
  swims: boolean;
  /** Seconds they still lie on the ground. */
  down: number;
  /** How high the ground is where they are: 0 is the street, a storm drain lies below it. */
  h: number;
  /** Above that ground, when something threw them. */
  z: number;
  vz: number;
  vx: number;
  vy: number;
  /** Thrown out of a car or off a bike: head first with waving arms, instead of over and over. */
  flails: boolean;
}

export interface Wish extends Steering {
  run: boolean;
  /** The special thing of what they drive, such as a water cannon. */
  special?: boolean;
}
/** Something that burns: a tree, or what is left of a car. */
interface Fire extends Blaze {
  tree: Kerb | null;
  car: Loose | null;
}

export interface Effect {
  kind: "blast" | "smoke" | "money" | "glass" | "shout";
  x: number;
  y: number;
  /** When it began, in seconds. */
  since: number;
  size: number;
  /** How high the ground is there. */
  h?: number;
}

/** A small thing on the kerb: a parked car, a tree or something that breaks. */
interface Kerb {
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
/** One panel of a fence. */
interface Panel extends Box {
  key: string;
  kind: FenceKind;
}
/** A wall that stands on ground of its own. Without a height it goes for everybody. */
interface Wall extends Box {
  h?: number;
  /** In a car park building: see `GarageWall`. */
  low?: boolean;
  bar?: boolean;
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
  [SPOT.fueltruck]: [8.4, 2.1],
  [SPOT.container]: [12, 2.5],
  [SPOT.dumpster]: [2.2, 1.4],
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
  [SPOT.column]: [1.5, 1.5],
};

const [WALK, RUN, SWIM] = [4, 7, 1.7];
/** A thumb stick pushed all the way runs. A key is always all the way, so there it takes Shift. */
const runs = (wish: Wish): boolean => wish.run || wish.push > 0.97;
/** From this speed on, in metres per second, something that drives throws you away. */
const HIT = 2.5;
/** Faster than this nobody steps out of a car: they jump, and roll over the ground. */
const JUMP = 4;
/** Metres the water of a fire engine reaches. */
const CANNON = 19;
/** Metres per second a bike can go sideways before it slips away under you. */
const SLIP = 12;
/** From this speed on, straight at it, a car goes through the wall of an upper floor. */
const THROUGH = 9;
const BODY = 0.35;
/** Metres round the hero where walls and parked cars are looked at. */
const CLOSE = 34;
const MOST_LOOSE = 24;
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
const TOW = vehicleOf("goliard");
const TRACTOR = vehicleOf("clodhopper");
/** From how far a shop is furnished, and how many stay so. */
const [NEAR_DOOR, MOST_SHOPS] = [24, 16];
/** Seconds against a locked door before it gives way. */
const KICK = 0.8;
/** The building of a floor, without the number of the floor. */
const hotelKey = (floor: string) => floor.slice(0, floor.lastIndexOf(":"));
/** What you have in your pocket when you begin. */
const POCKET = 250;
/** Seconds a coffee works. */
const AWAKE = 60;

export class World {
  readonly hero: Hero;
  readonly loose: Loose[] = [];
  readonly trailers: Dropped[] = [];
  readonly effects: Effect[] = [];
  /** Small things that are gone: the drawer leaves them out. Grows with every hit. */
  readonly taken = new Set<string>();
  /** Spots where something was taken since the drawer last looked. */
  readonly changed: { x: number; y: number }[] = [];
  readonly help: Help = { corners: true, street: null };
  /** How much grip the weather leaves: 1 when it is dry. */
  grip = 1;
  now = 0;
  /** Blood, fire and wreckage. */
  readonly mess = new Mess();
  /** The time on the clock of the trams and trains. Who shows the world sets it. */
  time = 0;
  /** Going by public transport. `travels.now` says where, when they do. */
  readonly travels: Travels | null;
  score = POCKET;
  /** The shop they are in, and those close by that are ready. */
  inside: Inside | null = null;
  readonly shops = new Map<string, Inside>();
  /** What they bought. Some of it can be seen or felt at once, the rest is carried along. */
  readonly bag: string[] = [];
  readonly style = { top: null as Rgb | null, hair: null as Rgb | null, shoes: 1, awake: 0 };
  private last: Loose | null = null;
  private readonly units = new Map<House, Unit[]>();
  private doors: Unit[] = [];
  shake = 0;
  private readonly city: City;
  private readonly totals: Totals;
  private readonly walls = new Map<House, Wall[]>();
  private readonly kerbs = new Map<string, Kerb[]>();
  private readonly spots = new Map<string, Kerb[]>();
  /** Where somebody looked already whether the things before the shops fit those. */
  private readonly sorted = new Set<string>();
  private readonly piers: Piers;
  private readonly floors: Floors;
  readonly garages: Garages;
  /** The car park building they are in now. */
  get garage(): Garage | null {
    const { x, y } = this.hero;
    return this.inside || this.travels?.now ? null : this.garages.at(x, y);
  }
  private readonly fences: Fences;
  /** Cranes they work themselves, and what a forklift carries. */
  readonly machines: Machines;
  readonly dealers: Dealers;
  private readonly shores: { poly: Poly; box: [number, number, number, number] }[];
  private readonly rivers: { stream: Stream; box: [number, number, number, number] }[];
  /** The walls and small things near the hero, looked up again when they moved on. */
  private near = {
    x: Infinity,
    y: Infinity,
    walls: [] as Wall[],
    kerbs: [] as Kerb[],
    carts: [] as Cart[],
    panels: [] as Panel[],
    rails: [] as Box[],
  };
  private readonly shadow = new Body(-1e9, "car", 4.5, 1.9, 0);

  constructor(
    readonly flow: Flow,
    x: number,
    y: number,
    private readonly look: ParkedLook,
    /** The dice of a thing with a place of its own, by its number. */
    private readonly diceOf: (spot: number) => number = () => 0.5,
    /** Whoever runs the trams, trains and buses. Without them nobody can travel. */
    vehicles: Vehicles | null = null,
  ) {
    this.city = flow.city;
    this.piers = new Piers(flow.city);
    this.garages = garagesOf(flow.city, flow.finder);
    this.floors = new Floors(flow.hollows, flow.decks, this.garages, flow.highways);
    this.fences = fencesOf(flow.city);
    this.machines = new Machines({
      works: flow.works,
      time: () => flow.time,
      loose: () => this.loose,
      free: (px, py, h) => this.liftable(px, py, h),
      ground: (px, py) => this.floors.at(px, py, 0.5)?.z ?? 0,
    });
    this.dealers = new Dealers(flow.city, flow.works, () => flow.time);
    this.travels = vehicles && new Travels(flow.city, vehicles);
    this.totals = measure(this.city.islands);
    const boxOf = (xy: ArrayLike<number>, stride: number) => {
      const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i + 1 < xy.length; i += stride) {
        const [px, py] = [xy[i] as number, xy[i + 1] as number];
        [b[0], b[1]] = [Math.min(b[0], px), Math.min(b[1], py)];
        [b[2], b[3]] = [Math.max(b[2], px), Math.max(b[3], py)];
      }
      return b;
    };
    this.shores = this.city.islands.map(({ shore }) => {
      const poly: Poly = { x: [], y: [], tag: [] };
      for (let i = 0; i < shore.length; i += 2) {
        poly.x.push(shore[i] as number);
        poly.y.push(shore[i + 1] as number);
      }
      return { poly, box: boxOf(shore, 2) };
    });
    this.rivers = this.city.islands.flatMap(({ waters }) =>
      waters
        .filter((w) => w.kind === "river")
        .map((w) => ({ stream: new Stream(w), box: boxOf(w.line, 7) })),
    );
    this.findVehicles();
    this.clearWays();
    const spot = this.standing(x, y);
    this.hero = {
      ...spot,
      dx: 1,
      dy: 0,
      v: 0,
      steps: 0,
      car: null,
      swims: false,
      down: 0,
      h: 0,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      flails: false,
    };
  }

  /** A free spot on the pavement close to where somebody looks. */
  private standing(x: number, y: number): { x: number; y: number } {
    let [best, least] = [{ x, y }, Infinity];
    for (const b of this.flow.finder.blocksIn(x - 90, y - 90, x + 90, y + 90)) {
      const { x: px, y: py } = b.shape;
      for (let i = 0; i < px.length; i++) {
        const j = (i + 1) % px.length;
        const [ax, ay] = [px[i] as number, py[i] as number];
        const [ex, ey] = [(px[j] as number) - ax, (py[j] as number) - ay];
        const len = Math.hypot(ex, ey) || 1;
        const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (len * len)));
        const [qx, qy] = [ax + ex * t - (ey / len) * 1.3, ay + ey * t + (ex / len) * 1.3];
        const d = Math.hypot(qx - x, qy - y);
        if (d < least) [best, least] = [{ x: qx, y: qy }, d];
      }
    }
    return best;
  }

  /** Heaps of earth to jump off. */
  private readonly heaps: Ramp[] = [];
  /** Every ramp close by. Those on trucks move. */
  private rampsNear(x: number, y: number): Ramp[] {
    const out = this.heaps.filter((r) => Math.abs(r.x - x) + Math.abs(r.y - y) < 60);
    for (const b of this.flow.bodies) {
      if (b.vehicle?.name !== "ramptruck" || Math.abs(b.x - x) + Math.abs(b.y - y) > 60) continue;
      out.push({ x: b.x, y: b.y, dx: b.dx, dy: b.dy, ...TRUCK_RAMP });
    }
    for (const c of this.loose) {
      if (c.vehicle.name !== "ramptruck") continue;
      out.push({ x: c.x, y: c.y, dx: Math.cos(c.dir), dy: Math.sin(c.dir), ...TRUCK_RAMP });
    }
    return out;
  }

  /** Trucks, tractors and buses that stand on places of their own. */
  private findVehicles() {
    /** The same throw as in `draw/props.ts`. */
    const truck = (dice: number) => TRUCKS[Math.floor(((dice * 613 * 5) % 1) * TRUCKS.length)];
    const names: Partial<Record<number, (dice: number) => string | undefined>> = {
      [SPOT.tractor]: () => "clodhopper",
      [SPOT.bus]: () => "citybus",
      [SPOT.schoolbus]: () => "cheesewagon",
      [SPOT.ambulance]: () => "ambulance",
      [SPOT.truck]: truck,
      [SPOT.digger]: () => "moleclaw",
      // An ordinary car, as in the car parks of the suburbs.
      [SPOT.car]: () => undefined,
    };
    this.city.islands.forEach((island, n) => {
      for (let s = 0; s < island.spotKind.length; s++) {
        const kind = island.spotKind[s] as number;
        const name = names[kind];
        const block = BLOCKS[kind];
        const trunk = TRUNK_SPOT[kind];
        const round = trunk ?? ROUND_SPOT[kind];
        const at = (k: number) => island.spots[s * SPOT_STRIDE + k] as number;
        if (kind === SPOT.dirtramp) {
          this.heaps.push({ x: at(0), y: at(1), dx: at(2), dy: at(3), ...EARTH_RAMP });
        }
        // What stands on a roof is out of reach.
        if ((!name && !block && !round) || at(4) > 0.5) continue;
        const key = `${Math.floor(at(0) / 60)},${Math.floor(at(1) / 60)}`;
        const dice = this.diceOf(s);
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
          h: Math.min(0, at(4)),
          made: MADE_SPOT[kind],
          front: mayBeOutOfPlace(kind) ? kind : undefined,
          // As many on top of each other as in `draw/props.ts`.
          box: kind === SPOT.container ? (dice < 0.5 ? 1 : dice < 0.86 ? 2 : 3) : undefined,
        };
        const list = this.spots.get(key);
        if (list) list.push(own);
        else this.spots.set(key, [own]);
      }
    });
  }

  // --- What stands where ---

  /** The walls of a building: every part of it that touches the ground. */
  private wallsOf(h: House): Wall[] {
    const old = this.walls.get(h);
    if (old) return old;
    const garage = this.garages.of(h);
    if (garage) {
      const own = garage.walls();
      this.walls.set(h, own);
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
    this.walls.set(h, made);
    return made;
  }

  /** Parked cars, trees and small things along the kerb of the blocks around. */
  private kerbsNear(x: number, y: number): Kerb[] {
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

  private lookRound(x: number, y: number) {
    if (Math.hypot(x - this.near.x, y - this.near.y) < 9) return;
    const walls: Wall[] = [];
    this.doors = [];
    for (const h of this.flow.finder.housesIn(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
      walls.push(...this.wallsOf(h));
      let units = this.units.get(h);
      if (units === undefined) {
        units = doorsOf(this.city, h);
        this.units.set(h, units);
      }
      this.doors.push(...units);
    }
    const kerbs = this.kerbsNear(x, y).filter((k) => {
      if (k.what !== "loose" || !this.inDoorway(k.x, k.y)) return true;
      // Whoever opens this shop puts the table away that stands before the door.
      this.taken.add(k.key);
      this.changed.push({ x: k.x, y: k.y });
      return false;
    });
    const still = { vx: 0, vy: 0, spin: 0, mass: 0 };
    for (const { x: bx, y: by, dx, dy, size, h } of kerbs) {
      if (!size) continue;
      const [long, wide] = size;
      // A fountain is round: three boxes over each other, turned.
      for (let k = 0; k < (long === FOUNTAIN ? 3 : 1); k++) {
        const dir = Math.atan2(dy, dx) + (k * Math.PI) / 3;
        walls.push({ x: bx, y: by, dir, long, wide, ...still, h });
      }
    }
    for (const w of this.flow.highways.wallsNear(x, y, CLOSE)) walls.push({ ...w, ...still });
    const { carts: all } = this.flow;
    const carts = all
      .near(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)
      .filter((c) => !all.smashed.has(c.key));
    const [panels, rails] = [this.panelsNear(x, y), this.railsNear(x, y)];
    this.near = { x, y, walls, kerbs, carts, panels, rails };
  }

  /** The panels of fences close by that still stand. Never before the door of a shop. */
  private panelsNear(x: number, y: number): Panel[] {
    const out: Panel[] = [];
    for (const f of this.fences.near(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
      const [step, dir] = [f.long / f.count, Math.atan2(f.dy, f.dx)];
      for (let k = 0; k < f.count; k++) {
        const at = (k + 0.5) * step;
        const [px, py] = [f.x + f.dx * at, f.y + f.dy * at];
        if (Math.abs(px - x) > CLOSE || Math.abs(py - y) > CLOSE) continue;
        const key = panelKey(f, k);
        if (this.taken.has(key)) continue;
        if (this.inDoorway(px, py)) {
          this.taken.add(key);
          this.changed.push({ x: px, y: py });
          continue;
        }
        const size = { long: step, wide: f.kind.half * 2, mass: 0 };
        out.push({ key, kind: f.kind, x: px, y: py, dir, ...size, vx: 0, vy: 0, spin: 0 });
      }
    }
    return out;
  }

  /** Through the low wall of an upper floor, and down. Only at speed. */
  private over(car: Loose, w: Wall): boolean {
    const probe = { ...car };
    collide(probe, w);
    if (probe.x === car.x && probe.y === car.y) return false;
    // A moment later it is still in the wall it broke.
    if (this.now - this.broke < 0.8) return true;
    const into = Math.abs(car.vy * Math.cos(w.dir) - car.vx * Math.sin(w.dir));
    if (into < THROUGH) return false;
    this.broke = this.now;
    this.mess.floor = car.h;
    this.mess.shatter(car.x, car.y, car.vx, car.vy, "wall");
    this.mess.floor = this.hero.h;
    [car.vx, car.vy] = [car.vx * 0.82, car.vy * 0.82];
    car.damage = Math.min(84, car.damage + 9);
    this.shake = Math.max(this.shake, 0.3);
    return true;
  }
  private broke = -9;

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
        this.taken.add(k.key);
        this.changed.push({ x: k.x, y: k.y });
      }
      for (const p of this.panelsNear(x, y)) {
        if (!onWay(p.x, p.y, 1)) continue;
        this.taken.add(p.key);
        this.changed.push({ x: p.x, y: p.y });
      }
    }
  }

  /** A car against the fences. Fast enough it goes through, and otherwise it stops there. */
  private ram(car: Loose, hurt: (hard: number, other: number) => void) {
    for (const p of [...this.near.panels]) {
      if (Math.abs(p.x - car.x) + Math.abs(p.y - car.y) > car.long + p.long + 2) continue;
      // Jumping, it can pass over a low one. Down in a storm drain it passes below.
      if (car.h > p.kind.high - 0.2 || car.h < -1) continue;
      const probe = { ...car };
      collide(probe, p);
      if (probe.x === car.x && probe.y === car.y) continue;
      const into = Math.abs(car.vy * Math.cos(p.dir) - car.vx * Math.sin(p.dir));
      const { breaks, heavy, keeps } = p.kind;
      const big = car.mass > 5000;
      if ((heavy && !big) || into < (big ? breaks / 2 : breaks)) {
        hurt(collide(car, p), 0);
        continue;
      }
      this.taken.add(p.key);
      this.changed.push({ x: p.x, y: p.y });
      this.near.panels = this.near.panels.filter((o) => o !== p);
      const keep = big ? Math.sqrt(keeps) : keeps;
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
      car.damage = Math.min(84, car.damage + (big ? 0.3 : (1 - keeps) * 8));
      if (car === this.hero.car) this.hardest = Math.max(this.hardest, (1 - keeps) * 14);
      this.mess.shatter(p.x, p.y, car.vx, car.vy, p.kind.name);
      this.shake = Math.min(0.35, this.shake + 0.1);
    }
  }

  /** Over a fence on foot: from where to where, and since how long. */
  private climbing: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    kind: FenceKind;
    t: number;
  } | null = null;
  /** Walks against a fence: it stops them. Over it they only go when they ask for it: `climbOver`. */
  private fenced(x: number, y: number): [number, number] {
    let [px, py] = [x, y];
    for (const p of this.panelsAt(x, y)) [px, py] = pushOut(p, px, py, BODY * 0.8);
    return [px, py];
  }
  private panelsAt(x: number, y: number): Panel[] {
    if (Math.abs(this.hero.h) > 1) return [];
    return this.near.panels.filter((p) => Math.abs(p.x - x) + Math.abs(p.y - y) <= p.long + 3);
  }
  /** The fence right before them that they can climb, and which way over it. */
  private fenceAhead(): { panel: Panel; nx: number; ny: number } | null {
    const { hero, inside, climbing, travels } = this;
    if (hero.car || inside || climbing || travels?.now || hero.swims) return null;
    if (hero.down > 0 || hero.z > 0 || this.machines.run) return null;
    for (const panel of this.panelsAt(hero.x, hero.y)) {
      if (panel.kind.climb === 0) continue;
      const [qx, qy] = pushOut(panel, hero.x, hero.y, BODY * 0.8 + 0.45);
      if (qx === hero.x && qy === hero.y) continue;
      // They have to look at it, not walk along it.
      const [nx, ny] = [-Math.sin(panel.dir), Math.cos(panel.dir)];
      const at = hero.dx * nx + hero.dy * ny;
      const side = (hero.x - panel.x) * nx + (hero.y - panel.y) * ny;
      if (Math.abs(at) < 0.5 || at * side > 0) continue;
      return { panel, nx: nx * Math.sign(at), ny: ny * Math.sign(at) };
    }
    return null;
  }
  canClimb(): boolean {
    return this.fenceAhead() !== null;
  }
  /** Starts to climb over the fence before them. */
  climbOver(): boolean {
    const ahead = this.fenceAhead();
    if (!ahead) return false;
    const { hero } = this;
    const { panel, nx, ny } = ahead;
    const side = Math.abs((hero.x - panel.x) * nx + (hero.y - panel.y) * ny);
    // Just as far behind it as somebody stands before it.
    const far = side + panel.wide / 2 + BODY + 0.35;
    [hero.dx, hero.dy] = [nx, ny];
    this.climbing = {
      x: hero.x,
      y: hero.y,
      dx: nx * far,
      dy: ny * far,
      kind: panel.kind,
      t: 0,
    };
    return true;
  }
  /** How far over a fence they are, from 0 to 1, or null when they do not climb. */
  get climbPart(): number | null {
    return this.climbing ? Math.min(1, this.climbing.t) : null;
  }

  private climb() {
    const { climbing: c, hero } = this;
    if (!c) return;
    c.t += STEP / c.kind.climb;
    const t = Math.min(1, c.t);
    // Up, over the top, and down on the other side.
    const on = t < 0.55 ? 0.1 * (t / 0.55) : t < 0.75 ? 0.1 + ((t - 0.55) / 0.2) * 0.8 : 0.9;
    hero.x = c.x + c.dx * (t >= 1 ? 1 : on);
    hero.y = c.y + c.dy * (t >= 1 ? 1 : on);
    hero.v = 0;
    hero.steps += STEP * 3;
    this.above = c.kind.high * (t < 0.55 ? t / 0.55 : t < 0.75 ? 1 : (1 - t) * 4);
    if (t < 1) return;
    if (c.kind.sharp) this.mess.splash(hero.x, hero.y, hero.dx * 2, hero.dy * 2);
    [this.climbing, this.above] = [null, 0];
  }
  /** How high on a fence they are, in metres. */
  above = 0;

  /** Whether a spot lies on the carpet before the door of a shop. */
  private inDoorway(x: number, y: number): boolean {
    return this.doors.some((u) => {
      if (u.mall) return false;
      const [dx, dy] = [x - u.x, y - u.y];
      const b = dy * u.ux - dx * u.uy;
      if (b > 0.5 || b < -3.4) return false;
      const { door, half } = doorOf(u.kind, u.wide, u.seed);
      return Math.abs(dx * u.ux + dy * u.uy - door) < half + 0.3;
    });
  }

  /** The railings of the bridges close by. They stop a car, but not somebody in the water below. */
  private railsNear(x: number, y: number): Box[] {
    const thick = 1.4;
    return this.flow.decks.near(x, y, CLOSE).flatMap((d) => {
      const [from, to] = d.rail;
      if (to - from < 0.5) return [];
      const dir = Math.atan2(d.dy, d.dx);
      return [-1, 1].map((side): Box => {
        const off = side * (d.half + thick / 2);
        const along = (from + to) / 2 + off * d.skew;
        return {
          x: d.x + d.dx * along - d.dy * off,
          y: d.y + d.dy * along + d.dx * off,
          dir,
          long: to - from,
          wide: thick,
          vx: 0,
          vy: 0,
          spin: 0,
          mass: 0,
        };
      });
    });
  }

  // --- Shops ---

  /** Furnishes the closest shop that is not ready yet. One at a time, so no picture waits for it. */
  private openShops() {
    const { x, y } = this.hero;
    let [best, least] = [null as Unit | null, NEAR_DOOR];
    for (const u of this.doors) {
      if (this.shops.has(u.key)) continue;
      const far = doorTo(u, x, y);
      if (far < least) [best, least] = [u, far];
    }
    if (!best) return;
    if (this.shops.size >= MOST_SHOPS) {
      // Only for one that is really closer, or two of them would keep on taking turns.
      const away = [...this.shops.values()]
        .filter((s) => s !== this.inside)
        .sort((a, b) => doorTo(b.unit, x, y) - doorTo(a.unit, x, y))[0];
      if (!away || doorTo(away.unit, x, y) < least + 4) return;
      this.shops.delete(away.unit.key);
    }
    this.furnish(best);
  }
  private furnish(unit: Unit): Inside {
    const inside = new Inside(unit, roomOf(unit));
    for (const [key, how] of this.keys) {
      const [floor, number] = key.split("#");
      if (floor === unit.key) inside.opened.set(Number(number), how);
    }
    this.shops.set(unit.key, inside);
    return inside;
  }

  private shopAt(x: number, y: number): Inside | null {
    const { inside } = this;
    // The floors of a mall lie above each other: you stay on yours.
    if (inside?.holds(inside.toRoom(x, y))) return inside;
    for (const s of this.shops.values()) {
      if (!s.unit.mall?.level && s.holds(s.toRoom(x, y))) return s;
    }
    return null;
  }

  // --- Hotels ---

  /** Rooms they rented or broke into: the floor and the number, for as long as they play. */
  private readonly keys = new Map<string, "key" | "kicked">();
  /** The room they rented last. */
  private rented: { house: string; floor: number; number: number } | null = null;
  /** How long they have been pushing against a locked door. */
  private kick = 0;

  /** A free room of the hotel they stand in, on any floor. */
  private rent(): boolean {
    const { mall, key } = this.inside?.unit ?? {};
    if (!mall?.hotel || !key) return false;
    const floors = levelsOf(mall);
    const rooms = floors.flatMap((u, floor) =>
      (roomOf(u).halls?.locks ?? [])
        .filter((l) => !l.open && !this.keys.has(`${u.key}#${l.number}`))
        .map((l) => ({ floor, number: l.number, key: u.key })),
    );
    const one = rooms[Math.floor((Math.sin(this.now * 37.1) * 0.5 + 0.5) * rooms.length * 0.999)];
    if (!one) return false;
    this.unlock(one.key, one.number, "key");
    this.rented = { house: hotelKey(key), floor: one.floor, number: one.number };
    return true;
  }
  private unlock(floor: string, number: number, how: "key" | "kicked") {
    this.keys.set(`${floor}#${number}`, how);
    this.shops.get(floor)?.opened.set(number, how);
  }
  /** Whoever keeps walking against a locked door kicks it in. */
  private force(shop: Inside, da: number, db: number) {
    const { hero } = this;
    const lock = shop.lockAt(shop.toRoom(hero.x, hero.y), da, db);
    this.kick = lock ? this.kick + STEP : 0;
    if (!lock || this.kick < KICK) return;
    this.kick = 0;
    this.unlock(shop.unit.key, lock.number, "kicked");
    this.shake = Math.max(this.shake, 0.35);
  }

  /** In the lift: to which floor, and how long the ride takes already. */
  private hoist: { from: Inside; next: Inside; t: number; long: number } | null = null;
  private floorsHere(): Goods[] {
    const { mall } = this.inside?.unit ?? {};
    if (!mall) return [];
    return Array.from({ length: mall.levels }, (_, k) => k)
      .filter((k) => k !== mall.level)
      .map((k) => ({ name: k === 0 ? "Lobby" : `Floor ${k + 1}`, price: 0, does: "floor" }));
  }
  private goTo(name: string) {
    const from = this.inside;
    const mall = from?.unit.mall;
    if (!from || !mall || this.hoist) return;
    const to = name === "Lobby" ? 0 : Number(name.slice(6)) - 1;
    const unit = levelsOf(mall)[to];
    if (!unit) return;
    const next = this.shops.get(unit.key) ?? this.furnish(unit);
    this.hoist = { from, next, t: 0, long: Math.min(4, 1.2 + Math.abs(to - mall.level) * 0.5) };
  }
  private hoisted() {
    const { hoist: on, hero } = this;
    if (!on) return;
    on.t += STEP;
    hero.v = 0;
    this.inside = on.t < on.long / 2 ? on.from : on.next;
    if (on.t >= on.long) this.hoist = null;
  }

  // --- Malls ---

  /** By escalator or stairs to another floor. */
  private ride(from: Inside, lift: Lift) {
    const { mall } = from.unit;
    const unit = mall && levelsOf(mall)[lift.to];
    if (!unit) return;
    const next = this.shops.get(unit.key) ?? this.furnish(unit);
    // From where they are, and from there to the middle of the steps.
    const p = from.toRoom(this.hero.x, this.hero.y);
    const d = (p.a - lift.a) * lift.da;
    this.lifting = { from, next, lift, d, back: d - 0.05, off: p.b - lift.b };
  }
  /** On an escalator: how many metres along it, how far from its middle, and between which floors. */
  private lifting: {
    from: Inside;
    next: Inside;
    lift: Lift;
    d: number;
    /** Who walks back to here is off it again. */
    back: number;
    off: number;
  } | null = null;

  /** The steps carry them. They can walk along with it, or back. */
  private carry(wish: Wish) {
    const { lifting: on, hero } = this;
    if (!on) return;
    const { lift, from, next } = on;
    const long = Math.abs(lift.out.a - lift.a);
    const [dx, dy] = from.wayOnMap(lift.da, lift.db);
    const [ax, ay, push] = this.towards(wish);
    const own = push * (runs(wish) ? RUN : WALK) * (ax * dx + ay * dy) * (lift.stairs ? 0.75 : 0.6);
    on.d += ((lift.stairs ? 0 : 1.5) + own) * STEP;
    hero.v = Math.abs(own);
    hero.steps += hero.v * STEP;
    [hero.dx, hero.dy] = own < -0.5 ? [-dx, -dy] : [dx, dy];
    // Halfway the one floor makes place for the other.
    this.inside = on.d < long / 2 ? from : next;
    const a = lift.a + lift.da * Math.min(long, on.d);
    on.off *= Math.exp(-STEP * 3);
    [hero.x, hero.y] = from.toMap(a, lift.b + on.off);
    if (on.d <= on.back || on.d >= long) this.lifting = null;
  }
  /** On an escalator: how high above the floor they are, and how much light is left between two floors. */
  get between(): { up: number; light: number } | null {
    const { lifting: on, hoist } = this;
    if (hoist) return { up: 0, light: Math.min(1, 0.1 + Math.abs(hoist.t / hoist.long - 0.5) * 3) };
    if (!on) return null;
    const part = Math.max(0, on.d / Math.abs(on.lift.out.a - on.lift.a));
    const way = on.lift.to > (on.from.unit.mall?.level ?? 0) ? 1 : -1;
    const up = way * LIFT.high * (part < 0.5 ? part : part - 1);
    return { up: Math.max(0, up), light: Math.min(1, 0.12 + Math.abs(part - 0.5) * 3.2) };
  }
  private everyMall: Unit[] | null = null;
  /** The ground floor of every mall and hotel of the city. */
  private get towers(): Unit[] {
    this.everyMall ??= [...this.flow.finder.everyHouse()].flatMap((h) => {
      const tower = towerOf(this.city, h);
      return tower ? levelsOf(tower).slice(0, 1) : [];
    });
    return this.everyMall;
  }
  get malls(): Unit[] {
    return this.towers.filter((u) => !u.mall?.hotel);
  }
  /** One of every kind of hotel: the closest. */
  get hotels(): Unit[] {
    const { x, y } = this.hero;
    const far = (u: Unit) => Math.hypot(u.x - x, u.y - y);
    const best = new Map<string, Unit>();
    for (const u of this.towers) {
      if (!u.mall?.hotel || u === this.inside?.unit) continue;
      const other = best.get(u.title.name);
      if (!other || far(u) < far(other)) best.set(u.title.name, u);
    }
    return [...best.values()].sort((p, q) => p.title.name.localeCompare(q.title.name));
  }
  /** Puts them before the front door of a mall or hotel. */
  visitMall(key: string): boolean {
    const { hero } = this;
    const unit = this.towers.find((u) => u.key === key);
    const door = unit && roomOf(unit).halls?.exits[0];
    if (!unit || !door) return false;
    if (this.travels) this.travels.now = null;
    this.inside = null;
    const [x, y] = onMapOf(unit, door.a, door.b - 4);
    Object.assign(hero, { x, y, dx: -unit.uy, dy: unit.ux, v: 0, car: null });
    return true;
  }
  /** Where they are, for the label that says so. */
  whereabouts(): Whereabouts {
    const { inside, hero } = this;
    const unit = inside?.shopAt(inside.toRoom(hero.x, hero.y));
    const place = unit && this.place();
    const area = this.flow.finder.areaAt(hero.x, hero.y);
    return {
      shop: place ? { ...place, sort: sortOf(unit) } : null,
      area: area && { ...area, zone: ZONE_LABELS[area.zone] },
      hidden: Boolean(this.travels?.now),
    };
  }
  /** What the shop or cart is called where they are. */
  place(): { name: string; slogan: string } | null {
    const { inside, hero, rented } = this;
    if (inside) {
      const { title, key, mall } = inside.shopAt(inside.toRoom(hero.x, hero.y));
      if (!mall?.hotel || !rented || rented.house !== hotelKey(key)) return title;
      const floor = rented.floor === mall.level ? "this floor" : `floor ${rented.floor + 1}`;
      return { name: title.name, slogan: `Your room is ${rented.number}, on ${floor}` };
    }
    return this.cart()?.vendor ?? null;
  }

  /** Every shop of the city, worked out when somebody asks for the first time. */
  private everyShop: Unit[] | null = null;
  get open(): Unit[] {
    this.everyShop ??= [...this.flow.finder.everyHouse()].flatMap((h) => unitsOf(this.city, h));
    return this.everyShop;
  }
  /** Puts them before the door of the closest shop of a kind. Again gives the next one. */
  visit(kind: string): Unit | null {
    const { hero } = this;
    const here = this.inside?.unit;
    const [unit] = this.open
      .filter((u) => u.kind.id === kind && u !== here && doorTo(u, hero.x, hero.y) > 6)
      .sort((a, b) => doorTo(a, hero.x, hero.y) - doorTo(b, hero.x, hero.y));
    if (!unit) return null;
    if (this.travels) this.travels.now = null;
    const { door } = doorOf(unit.kind, unit.wide, unit.seed);
    hero.car = null;
    this.inside = null;
    Object.assign(hero, {
      x: unit.x + door * unit.ux + 2 * unit.uy,
      y: unit.y + door * unit.uy - 2 * unit.ux,
      dx: -unit.uy,
      dy: unit.ux,
      v: 0,
    });
    return unit;
  }

  /** The food cart they stand at. */
  cart(): Cart | null {
    const { hero } = this;
    if (hero.car || hero.down > 0 || hero.swims || this.inside || this.travels?.now) return null;
    for (const c of this.near.carts) {
      const [long, wide] = cartSize(c.vendor);
      const [ex, ey] = [hero.x - c.x, hero.y - c.y];
      const a = Math.abs(ex * c.dx + ey * c.dy) - long / 2;
      const b = Math.abs(ey * c.dx - ex * c.dy) - wide / 2;
      if (Math.max(a, b) < 1.5) return c;
    }
    return null;
  }
  /** Puts them before the closest cart of a kind. */
  visitCart(id: string): boolean {
    const { hero } = this;
    const c = this.flow.carts.closest(id, hero.x, hero.y);
    if (!c) return false;
    if (this.travels) this.travels.now = null;
    this.inside = null;
    const off = cartSize(c.vendor)[1] / 2 + 0.9;
    const [x, y] = [c.x - c.dy * off, c.y + c.dx * off];
    Object.assign(hero, { x, y, dx: c.dy, dy: -c.dx, v: 0, car: null });
    return true;
  }

  /** What they can buy from here. */
  offer(): { shop: string; slogan: string; goods: readonly Goods[] } | null {
    const { inside, hero } = this;
    const { vendor } = this.cart() ?? {};
    if (vendor) return { shop: vendor.name, slogan: vendor.slogan, goods: vendor.goods };
    if (this.hoist) return null;
    if (inside?.inCabin(inside.toRoom(hero.x, hero.y))) {
      return { shop: "Lift", slogan: "Where to?", goods: this.floorsHere() };
    }
    const shop = inside?.tillAt(inside.toRoom(hero.x, hero.y));
    if (!shop) return null;
    const { title, kind } = shop;
    return { shop: title.name, slogan: title.slogan, goods: kind.goods };
  }

  /** Buys number so much of the shop they are in. False when they cannot pay for it. */
  buy(index: number): boolean {
    const wanted = this.offer()?.goods[index];
    if (!wanted || wanted.price > this.score) return false;
    if (wanted.does === "floor") {
      this.goTo(wanted.name);
      return true;
    }
    if (wanted.does === "room" && !this.rent()) return false;
    this.score -= wanted.price;
    const { style, hero } = this;
    // Another look every time: the dice are the clock.
    const roll = (k: number) =>
      Math.floor((Math.sin(this.now * 91.7 + k * 12.9) * 0.5 + 0.5) * 215) + 30;
    if (wanted.does === "clothes") style.top = [roll(1), roll(2), roll(3)];
    else if (wanted.does === "hair") style.hair = [roll(4), roll(5), roll(6)];
    else if (wanted.does === "shoes") style.shoes = 1.12;
    else if (wanted.does === "coffee") style.awake = this.now + AWAKE;
    else if (wanted.does === "repair") {
      const { last } = this;
      if (last && last.damage < 100) Object.assign(last, { damage: 0, fuse: Infinity });
    }
    if (wanted.does === "bag" || wanted.does === "snack") this.bag.push(wanted.name);
    this.effects.push({ kind: "money", x: hero.x, y: hero.y, since: this.now, size: 1 });
    return true;
  }

  /** What lies under a spot: how much grip it gives, how much it slows down, and whether it is water. */
  ground(
    x: number,
    y: number,
    /** Somebody who swims is below the bridges. Everybody else is on them. */
    below = false,
    h = 0,
  ): { grip: number; drag: number; water: boolean } {
    const road = { grip: 1, drag: 0, water: false };
    if (h > 0.1 && this.flow.highways.carries(x, y, h)) return road;
    const block = this.flow.finder.blockAt(x, y);
    if (block) {
      const soft = block.zone === "parks" || block.zone === "countryside";
      return soft ? { grip: 0.6, drag: 1.6, water: false } : road;
    }
    const deck = this.flow.decks.over(x, y) !== null;
    if (deck && !below) return road;
    const built = deck ? null : this.piers.at(x, y);
    if (built !== null) return { grip: 1, drag: 0, water: !built };
    if (!deck && this.onRoad(x, y)) return road;
    if (this.flow.hollows.at(x, y)) return { grip: 0.9, drag: 0.4, water: false };
    for (const { stream, box } of this.rivers) {
      if (x < box[0] - 90 || x > box[2] + 90 || y < box[1] - 90 || y > box[3] + 90) continue;
      const { line } = stream.water;
      for (let i = 0; i + 6 < line.length; i += 7) {
        const d = Math.hypot((line[i] as number) - x, (line[i + 1] as number) - y);
        if (d < (line[i + 2] as number)) return { grip: 1, drag: 0, water: true };
      }
    }
    const land = this.shores.some(
      ({ poly, box }) => x > box[0] && x < box[2] && y > box[1] && y < box[3] && holds(poly, x, y),
    );
    // Between the city and the sea it is mostly sand and grass.
    return land ? { grip: 0.55, drag: 2.5, water: false } : { grip: 1, drag: 0, water: true };
  }

  private onRoad(x: number, y: number): boolean {
    const near = this.flow.roads.stretchesIn(x - 60, y - 60, x + 60, y + 60);
    return near.some((s) => s.line.nearest(x, y).off < s.half + 1.5);
  }

  /** The way the street runs, to line a car up with. */
  private street(car: Loose): number | null {
    let [best, least] = [null as number | null, 14];
    const high = car.h > 0.1 ? this.flow.highways.way(car.x, car.y, car.h) : null;
    if (high !== null) return Math.cos(car.dir - high) >= 0 ? high : high + Math.PI;
    if (Math.abs(car.h) >= 1) return null;
    for (const s of this.flow.roads.stretchesIn(car.x - 40, car.y - 40, car.x + 40, car.y + 40)) {
      if (s.deck) continue;
      const { s: at, off } = s.line.nearest(car.x, car.y);
      if (off > Math.min(least, s.half) || at < 14 || at > s.line.long - 14) continue;
      const [dx, dy] = s.line.way(at);
      const dir = Math.atan2(dy, dx);
      least = off;
      best = Math.cos(car.dir - dir) >= 0 ? dir : dir + Math.PI;
    }
    return best;
  }

  // --- Cars that come loose ---

  private free(vehicle: Vehicle, colour: Rgb, dice: number, x: number, y: number, dir: number) {
    const car: Loose = Object.assign(parked(vehicle, x, y, dir), {
      colour,
      dice,
      fuse: Infinity,
      idle: 0,
      aboard: [] as Look[],
      next: 0.9,
      driven: true,
      scared: false,
      wild: false,
      h: 0,
      vh: 0,
      doused: false,
    });
    this.loose.push(car);
    if (this.loose.length > MOST_LOOSE) {
      const { x: hx, y: hy, car: own } = this.hero;
      const far = this.loose
        .filter((c) => c !== own && Math.hypot(c.x - hx, c.y - hy) > 70)
        .sort((a, b) => b.idle - a.idle)[0];
      if (far) this.loose.splice(this.loose.indexOf(far), 1);
    }
    return car;
  }

  /** A parked car that is hit or taken. */
  private unpark(k: Kerb): Loose {
    this.take(k);
    const { vehicle, colour } = k.name
      ? {
          vehicle: vehicleOf(k.name),
          // The same throw as in `draw/props.ts`.
          colour: colourOf(vehicleOf(k.name), (k.dice * 613 * 7) % 1),
        }
      : this.look(k.zone, k.dice);
    const car = this.free(vehicle, colour, k.dice, k.x, k.y, Math.atan2(k.dy, k.dx));
    car.h = k.h;
    return car;
  }

  private take(k: Kerb) {
    this.taken.add(k.key);
    this.changed.push({ x: k.x, y: k.y });
    this.near.kerbs = this.near.kerbs.filter((o) => o !== k);
  }

  /** A car or a bus out of the traffic. */
  private outOfTraffic(b: Body): Loose | null {
    const { vehicle } = b;
    if (!vehicle) return null;
    this.flow.take(b);
    const dir = Math.atan2(b.dy, b.dx);
    const back = b.trailer ? b.long / 2 - vehicle.long / 2 : 0;
    const car = this.free(vehicle, b.colour, b.dice, b.x + b.dx * back, b.y + b.dy * back, dir);
    [car.vx, car.vy, car.h] = [b.dx * b.v, b.dy * b.v, b.h];
    if (b.trailer) hang(car, b.trailer, dir);
    // The medics of an ambulance can be out already.
    if (!this.flow.rescue.isOut(b)) {
      const zone = this.flow.finder.zoneAt(b.x, b.y) ?? "suburbs";
      car.aboard = ridersOf(b, zone, this.flow.hour);
    }
    return car;
  }

  // --- Who sits in them ---

  /** The next one gets out and runs off: the driver on the left, everybody else on the right. */
  private letOut(car: Loose, danger: boolean): Walker | null {
    const { x: hx, y: hy } = this.hero;
    const driver = car.driven;
    const look = car.aboard.shift();
    if (!look) return null;
    car.driven = false;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const long = car.long > 9 ? car.long * 0.36 : driver ? 0.3 : -0.5;
    const first = driver ? -1 : car.long > 9 || car.aboard.length % 2 === 0 ? 1 : -1;
    for (const side of [first, -first]) {
      const off = side * (car.wide / 2 + 0.55);
      const [x, y] = [car.x + c * long - s * off, car.y + s * long + c * off];
      if (this.wallsAt(car.h).some((w) => !w.bar && inBox(w, x, y, BODY))) continue;
      const w = this.flow.people.join(x, y, look);
      if (!w) return null;
      w.low = this.flow.highways.carries(x, y, car.h) ? car.h : Math.min(0, car.h);
      // Away from the door, and a bit away from whoever pulled them out.
      const far = Math.hypot(x - hx, y - hy) || 1;
      const [ax, ay] = [-s * side + ((x - hx) / far) * 0.4, c * side + ((y - hy) / far) * 0.4];
      const back = danger ? 0.5 * Math.sign(long || 1) : 0;
      const [ux, uy] = [ax + c * back, ay + s * back];
      const len = Math.hypot(ux, uy) || 1;
      this.flow.people.away(w, ux / len, uy / len, danger ? 2.6 : 0.7);
      // Its medics turn round again for whoever lies there.
      if (car.vehicle.name === "ambulance") this.flow.rescue.enlist(w, car);
      return w;
    }
    return null;
  }

  /** Everybody wants out of a car that was stolen, hit or burns, but nobody jumps while it drives. */
  private empties(car: Loose) {
    if (car.aboard.length === 0) return;
    const burns = car.scared || car.fuse !== Infinity;
    if (speedOf(car) > (burns ? 3 : 1.4)) return;
    car.next -= STEP;
    if (car.next > 0) return;
    // Some are too scared to move.
    if (burns && car.aboard.length === 1 && car.dice < 0.3) return;
    this.letOut(car, burns);
    car.next = burns ? 0.3 : car.long > 9 ? 0.5 : 0.7;
  }

  /** Something here is about to explode. Whoever stands in traffic close by leaves the car and runs. */
  private flee(car: Loose) {
    const { flow } = this;
    flow.people.alarm(car.x, car.y, 13);
    car.next = 0.2;
    for (const b of [...flow.bodies]) {
      const far = Math.hypot(b.x - car.x, b.y - car.y, b.h - car.h);
      if (!b.vehicle || b.v > 2.5 || b.stop !== null || far > 12 || b.dice < 0.2) continue;
      const other = this.outOfTraffic(b);
      if (!other) continue;
      other.next = 0.2 + b.dice * 0.8;
      other.scared = true;
    }
  }

  /** Puts them on the airport, beside the stand where a plane leaves or lands next. */
  visitAirport(): boolean {
    const { x, y } = this.hero;
    const far = (f: { ax: number; ay: number }) => Math.hypot(f.ax - x, f.ay - y);
    const [field] = this.city.islands.flatMap((i) => i.airfields).sort((a, b) => far(a) - far(b));
    const gate = field?.gates[0];
    if (!field || !gate) return false;
    if (this.travels) this.travels.now = null;
    this.inside = null;
    const [back, aside] = field.small ? [4, 9] : [16, 25];
    Object.assign(this.hero, {
      x: gate.x - gate.dx * back - gate.dy * aside,
      y: gate.y - gate.dy * back + gate.dx * aside,
      dx: gate.dy,
      dy: -gate.dx,
      v: 0,
      car: null,
      h: 0,
    });
    return true;
  }
  /** Puts them in a car at the foot of the closest way up to a highway on legs. */
  visitHighway(): boolean {
    const { x, y } = this.hero;
    const feet = this.city.islands.flatMap(({ viaducts }) =>
      viaducts.flatMap(({ ramps }) =>
        ramps.flatMap((r) => {
          if (r.off) return [];
          // The path runs along the deck. Who drives the other way begins at its end.
          const at = (k: number) => {
            const i = r.way > 0 ? k * 3 : r.path.length - 3 - k * 3;
            return [r.path[i] as number, r.path[i + 1] as number] as const;
          };
          const [[ax, ay], [bx, by]] = [at(0), at(3)];
          return [{ x: ax, y: ay, dir: Math.atan2(by - ay, bx - ax) }];
        }),
      ),
    );
    const far = (f: { x: number; y: number }) => Math.hypot(f.x - x, f.y - y);
    const [foot] = feet.sort((a, b) => far(a) - far(b));
    if (!foot) return false;
    if (this.travels) this.travels.now = null;
    this.inside = null;
    const vehicle = vehicleOf("merrow");
    const car = this.free(vehicle, [214, 70, 58], 0.4, foot.x, foot.y, foot.dir);
    car.driven = false;
    const [dx, dy] = [Math.cos(foot.dir), Math.sin(foot.dir)];
    Object.assign(this.hero, { x: foot.x, y: foot.y, dx, dy, v: 0, car, h: 0, z: 0 });
    return true;
  }
  /** The bodies of planes on the ground close by that come and go, and how fast they move. */
  private planes(x: number, y: number): Box[] {
    return planesAt(this.city, this.flow.time, [x - 40, y - 40, x + 40, y + 40])
      .filter((p) => p.z < 2)
      .map((p) => {
        const [long, wide] = p.small ? BODY_OF.small : BODY_OF.big;
        const [vx, vy] = [p.dx * p.v, p.dy * p.v];
        const dir = Math.atan2(p.dy, p.dx);
        return { x: p.x, y: p.y, dir, long, wide, vx, vy, spin: 0, mass: 0 };
      });
  }
  /** Tractors at work close by. */
  private tractors(x: number, y: number): Rounder[] {
    const all = this.flow.rounds.at(this.flow.time, x - 15, y - 15, x + 15, y + 15);
    return all.filter((r) => r.tractor);
  }
  /** A tractor somebody takes or runs into. The machine behind it stays in the field. */
  private offField(r: Rounder): Loose {
    this.flow.rounds.take(r);
    const car = this.free(
      TRACTOR,
      colourOf(TRACTOR, r.dice),
      r.dice,
      r.x,
      r.y,
      Math.atan2(r.dy, r.dx),
    );
    [car.vx, car.vy] = [r.dx * r.v, r.dy * r.v];
    car.aboard = [farmer(r.dice)];
    return car;
  }

  /** Tractors and forklifts that go round in a yard close by. */
  private haulers(x: number, y: number): Hauler[] {
    const { works, time } = this.flow;
    return works.haulers(time, x - 22, y - 22, x + 22, y + 22);
  }
  private outOfYard(h: Hauler): Loose {
    this.flow.works.taken.set(h.id, this.flow.time);
    const v = vehicleOf(h.vehicle);
    const dir = Math.atan2(h.dy, h.dx);
    const car = this.free(v, colourOf(v, h.dice), h.dice, h.x, h.y, dir);
    [car.vx, car.vy, car.h] = [h.dx * h.v, h.dy * h.v, h.h];
    if (h.trailer?.load != null) hang(car, "container", Math.atan2(h.trailer.dy, h.trailer.dx));
    car.aboard = [lookOf(YARD_FOLK.checker, Math.floor(h.dice * 1e6))];
    return car;
  }

  // --- Working a machine ---

  /** What a hook or a fork finds at a spot, `h` metres up: it comes loose there. */
  private liftable(x: number, y: number, h: number): Loose | null {
    for (const k of this.near.kerbs) {
      if (Math.abs(k.x - x) + Math.abs(k.y - y) > 16) continue;
      if (k.what === "car") {
        const v = k.name ? vehicleOf(k.name) : this.look(k.zone, k.dice).vehicle;
        if (inBox(this.boxOfKerb(k, v), x, y, 0.3) && touches(k.h + v.high, h)) {
          return this.unpark(k);
        }
      } else if (k.box) {
        const pile = vehicleOf(`steelbox${k.box}`);
        if (inBox(this.boxOfKerb(k, pile), x, y, 0.3) && touches(pile.high, h)) {
          return this.unstack(k);
        }
      }
    }
    if (h > 4) return null;
    for (const b of this.flow.bodies) {
      if (!b.vehicle || b.kind === "tram" || Math.abs(b.x - x) + Math.abs(b.y - y) > 16) continue;
      if (b.h > 1) continue;
      if (boxesOf(b).some((box) => inBox(box, x, y, 0.3))) return this.outOfTraffic(b);
    }
    return null;
  }
  /** Containers that stood still until now. What lies below the top one stays behind. */
  private unstack(k: Kerb): Loose {
    this.take(k);
    this.near.walls = this.near.walls.filter((w) => Math.hypot(w.x - k.x, w.y - k.y) > 0.1);
    return this.offPile(k.box ?? 1, k.dice, k.x, k.y, Math.atan2(k.dy, k.dx));
  }
  private offPile(levels: number, dice: number, x: number, y: number, dir: number): Loose {
    const add = (n: number, paint: number) => {
      const box = this.free(vehicleOf(`steelbox${n}`), boxPaint(dice, paint), dice, x, y, dir);
      box.driven = false;
      return box;
    };
    if (levels > 1) add(levels - 1, 1);
    const top = add(1, levels);
    top.h = (levels - 1) * 2.6;
    return top;
  }

  /** Something heavy that comes down on whatever is below it. */
  private crush(car: Loose, hard: number) {
    const box = { ...car, long: car.long + 0.4, wide: car.wide + 0.4 };
    for (const w of this.flow.people.walkers) {
      if (!inBox(box, w.x, w.y, 0.2) || Math.abs(w.low - car.h) > APART) continue;
      const [dx, dy] = [w.x - car.x, w.y - car.y];
      const far = Math.hypot(dx, dy) || 1;
      this.flow.people.hit(w, (dx / far) * 12, (dy / far) * 12);
      this.mess.splash(w.x, w.y, dx, dy);
    }
    for (const b of [...this.flow.bodies]) {
      if (Math.abs(b.h - car.h) > 4) continue;
      if (b.vehicle && b.kind !== "tram" && boxesOf(b).some((o) => overlap(box, o))) {
        this.outOfTraffic(b);
      }
    }
    for (const k of [...this.near.kerbs]) {
      if (!inBox(box, k.x, k.y, 0.5)) continue;
      if (k.what === "car") this.unpark(k);
      else if (k.what === "loose") {
        this.take(k);
        this.mess.shatter(k.x, k.y, 1, 1, k.made ?? "metal");
      }
    }
    for (const o of this.loose) {
      if (o === car || Math.abs(o.h - car.h) > 4 || !overlap(box, o)) continue;
      o.damage = Math.min(100, o.damage + (hard * car.mass) / (o.mass * 0.35 + 400));
    }
    const { hero } = this;
    if (!hero.car && !this.inside && inBox(box, hero.x, hero.y, 0.3)) this.runOver(car, 6, 3);
    this.effects.push({ kind: "glass", x: car.x, y: car.y, since: this.now, size: 1 });
    this.flow.people.alarm(car.x, car.y, 14);
    const spot = this.focus();
    const close = 1 - Math.min(1, Math.hypot(spot.x - car.x, spot.y - car.y) / 60);
    this.shake = Math.max(this.shake, Math.min(0.6, (hard * car.mass * close) / 90000));
  }

  /** Where the camera has to look: at who plays, or at the hook of the crane they work. */
  focus(): { x: number; y: number; vx: number; vy: number } {
    const { hero, machines } = this;
    const { run } = machines;
    if (run) {
      const [x, y] = machines.spot();
      return { x, y, vx: run.vx, vy: run.vy };
    }
    const { x, y, car, dx, dy, v } = hero;
    return car ? { x, y, vx: car.vx, vy: car.vy } : { x, y, vx: dx * v, vy: dy * v };
  }

  private wasSpecial = false;
  /** The button for what a machine does, once for every push. */
  private act(wish: Wish) {
    const { machines, hero } = this;
    const pushed = wish.special === true && !this.wasSpecial;
    this.wasSpecial = wish.special === true;
    if (machines.run) {
      if (pushed) machines.letGo();
      return;
    }
    if (!hero.car) {
      machines.letGo();
      return;
    }
    if (pushed && machines.liftOf(hero.car)) machines.lift(hero.car);
    machines.follow(hero.car);
    if (hero.car.vehicle.name === "moleclaw") this.swing(hero.car, pushed);
  }

  /** The arm of a digger goes round once and takes along whatever stands there. */
  private swing(car: Loose, pushed: boolean) {
    if (car.arm === undefined) {
      if (!pushed || car.damage >= 100) return;
      car.arm = 0;
    }
    const before = car.arm;
    car.arm += 4.6 * STEP;
    if (car.arm >= Math.PI * 2) {
      car.arm = undefined;
      return;
    }
    const spot = (turn: number, out: number) => {
      const [c, s] = [Math.cos(car.dir + turn), Math.sin(car.dir + turn)];
      return { x: car.x + c * out, y: car.y + s * out, vx: -s * 13, vy: c * 13 };
    };
    // Every tenth of a turn is close enough for something as wide as a bucket.
    if (Math.floor(before * 5) === Math.floor(car.arm * 5)) return;
    for (const out of [3.2, 5]) {
      const { x, y, vx, vy } = spot(car.arm, out);
      for (const w of this.flow.people.walkers) {
        if (Math.hypot(w.x - x, w.y - y) > 1.3 || Math.abs(w.low - car.h) > APART) continue;
        if (this.flow.people.hit(w, vx, vy)) this.mess.splash(w.x, w.y, vx, vy);
      }
      for (const k of [...this.near.kerbs]) {
        const far = Math.hypot(k.x - x, k.y - y);
        if (far > 3.4 || Math.abs(k.h - car.h) > APART) continue;
        if (k.what === "car") this.unpark(k);
        else if (k.what === "loose" && far < 1.5) {
          this.take(k);
          if (k.pole) this.mess.topple(k.x, k.y, vx, vy);
          else this.mess.shatter(k.x, k.y, vx, vy, k.made ?? "metal");
        }
      }
      for (const b of [...this.flow.bodies]) {
        if (Math.abs(b.h - car.h) > APART) continue;
        if (b.vehicle && b.kind !== "tram" && Math.hypot(b.x - x, b.y - y) < b.long / 2 + 1) {
          this.outOfTraffic(b);
        }
      }
      for (const o of this.loose) {
        if (o === car || Math.abs(o.h - car.h) > APART || !inBox(o, x, y, 0.8)) continue;
        const push = Math.min(0.8, 1500 / o.mass);
        [o.vx, o.vy] = [o.vx + vx * push, o.vy + vy * push];
        o.spin += push * 2;
        o.damage = Math.min(100, o.damage + 14 * push);
        this.effects.push({ kind: "glass", x, y, since: this.now, size: 1 });
        this.shake = Math.max(this.shake, 0.16);
      }
    }
  }

  // --- Getting in and out ---

  /** The crane they can climb into from here. */
  crane(): ReturnType<Machines["near"]> {
    const { x, y, car, down, z } = this.hero;
    if (car || down > 0 || z > 0 || this.inside || this.travels?.now) return null;
    return this.machines.run ? null : this.machines.near(x, y);
  }
  /** What they could get into from here. */
  within(): { label: string; get: () => Loose | null } | null {
    const { x, y, car, down, z } = this.hero;
    if (car || down > 0 || z > 0 || this.inside || this.travels?.now) return null;
    if (this.machines.run) return null;
    let [best, least] = [null as { label: string; get: () => Loose | null } | null, 1.9];
    const try_ = (b: Box, label: string, get: () => Loose | null) => {
      const [dx, dy, c, s] = [x - b.x, y - b.y, Math.cos(b.dir), Math.sin(b.dir)];
      const out = Math.hypot(
        Math.max(0, Math.abs(dx * c + dy * s) - b.long / 2),
        Math.max(0, Math.abs(dy * c - dx * s) - b.wide / 2),
      );
      if (out < least) [best, least] = [{ label, get }, out];
    };
    const { h } = this.hero;
    for (const c of this.loose) {
      if (Machines.isBox(c) || this.dealers.has(c)) continue;
      if (c.damage < 100 && Math.abs(c.h - h) < APART) try_(c, c.vehicle.label, () => c);
    }
    for (const r of this.tractors(x, y)) {
      try_(boxOfTractor(r), TRACTOR.label, () => this.offField(r));
    }
    for (const r of this.haulers(x, y)) {
      if (Math.abs(r.h - h) > APART) continue;
      try_(boxesOfHauler(r)[0] as Box, vehicleOf(r.vehicle).label, () => this.outOfYard(r));
    }
    for (const k of this.near.kerbs) {
      if (k.what !== "car" || Math.abs(k.h - h) > APART) continue;
      const v = k.name ? vehicleOf(k.name) : this.look(k.zone, k.dice).vehicle;
      try_(this.boxOfKerb(k, v), v.label, () => this.unpark(k));
    }
    for (const b of this.flow.bodies) {
      if (!b.vehicle || b.v > 5 || Math.abs(b.x - x) + Math.abs(b.y - y) > 30) continue;
      if (Math.abs(b.h - h) > APART) continue;
      const v = b.vehicle;
      for (const box of boxesOf(b)) try_(box, v.label, () => this.outOfTraffic(b));
    }
    return best;
  }

  private boxOfKerb(k: Kerb, v: Vehicle): Box {
    const dir = Math.atan2(k.dy, k.dx);
    const still = { vx: 0, vy: 0, spin: 0, mass: 1500 };
    return { x: k.x, y: k.y, dir, long: v.long, wide: v.wide, ...still };
  }

  /** Gets into the car next to them, or out of the one they are in. */
  use(): boolean {
    const { hero, machines } = this;
    if (machines.run) {
      machines.stop();
      return true;
    }
    if (hero.car) return this.getOut();
    // At a stop the same key gets you on or off.
    const [first] = this.choices();
    if (first && (this.travels?.now || !this.within())) {
      first.act();
      return true;
    }
    const near = this.within();
    const crane = near ? null : this.crane();
    if (crane) {
      machines.start(crane.machine);
      [hero.v, hero.dx, hero.dy] = [0, crane.machine.dx, crane.machine.dy];
      return true;
    }
    const car = near?.get();
    if (!car) return false;
    // Whoever drove it is pulled out. The others get out by themselves, unless you drive off.
    if (car.driven) this.letOut(car, false);
    car.driven = false;
    hero.car = car;
    this.last = car;
    [car.idle, car.wild] = [0, false];
    // Who sees that runs off.
    this.flow.people.alarm(car.x, car.y, 7);
    return true;
  }

  private getOut(): boolean {
    const { hero } = this;
    const { car } = hero;
    if (!car) return false;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const v = speedOf(car);
    // On the side of the driver, or the other side when there is a wall.
    for (const side of [-1, 1]) {
      const off = side * (car.wide / 2 + 0.6);
      const [x, y] = [car.x - s * off, car.y + c * off];
      if (this.wallsAt(car.h).some((w) => !w.bar && inBox(w, x, y, BODY))) continue;
      Object.assign(hero, { x, y, car: null, dx: c, dy: s, v: 0, h: car.h });
      if (v > JUMP) {
        // Out of a car that drives: over the ground beside it, while the car goes on without them.
        const keep = Math.min(0.85, 15 / v);
        const [vx, vy] = [car.vx * keep - s * side * 3, car.vy * keep + c * side * 3];
        Object.assign(hero, { vx, vy, vz: 1.6, z: 0.05, down: 0.5 + Math.min(0.9, v * 0.05) });
        hero.flails = false;
        if (v > 7) this.mess.splash(x, y, vx, vy);
        this.shake = Math.max(this.shake, Math.min(0.6, v / 30));
        car.wild = true;
      }
      return true;
    }
    return false;
  }

  // --- Buyers in the harbour ---

  private isHeld = (c: Loose): boolean => this.machines.has(c) || this.dealers.has(c);

  /** Who would buy the car they sit in, on whose mat they stand still: the price, or why not. */
  sale(): { pad: Pad; price: number | null; label: string } | null {
    const { car } = this.hero;
    if (!car || speedOf(car) > 1 || this.dealers.now) return null;
    const pad = this.dealers.at(car);
    if (!pad) return null;
    const offer = this.dealers.offer(pad, car);
    if ("no" in offer) return { pad, price: null, label: offer.no };
    const verb = pad.what === "press" ? "Crush it" : pad.what === "export" ? "Ship it" : "Sell it";
    return { pad, price: offer.price, label: `${verb} for $${offer.price.toLocaleString("en")}` };
  }
  sell(): boolean {
    const { hero } = this;
    const { car } = hero;
    const sale = this.sale();
    if (!car || !sale || sale.price === null) return false;
    if (!this.getOut()) return false;
    // Who still sat in it gets out too.
    while (car.aboard.length > 0) this.letOut(car, true);
    this.dealers.start(sale.pad, car);
    this.score += sale.price;
    this.effects.push({ kind: "money", x: hero.x, y: hero.y, since: this.now, size: 2 });
    return true;
  }
  private trade() {
    const { now: deal } = this.dealers;
    if (!deal || !this.dealers.step(STEP)) return;
    const n = this.loose.indexOf(deal.car);
    if (n >= 0) this.loose.splice(n, 1);
    if (this.last === deal.car) this.last = null;
    if (deal.pad.what === "press") {
      const { x, y } = deal.pad;
      this.effects.push({ kind: "glass", x, y, since: this.now, size: 2 });
      if (Math.hypot(this.hero.x - x, this.hero.y - y) < 25) this.shake = 0.4;
    }
  }
  /** Puts them on foot beside the closest buyer of a kind, with something to sell close by. */
  visitDealer(what: Dealer): boolean {
    const { hero } = this;
    const far = (p: Pad) => Math.hypot(p.x - hero.x, p.y - hero.y);
    const [pad] = this.dealers.all
      .filter((p) => p.what === what && far(p) > 25)
      .sort((p, q) => far(p) - far(q));
    if (!pad) return false;
    if (this.travels) this.travels.now = null;
    this.inside = null;
    const [x, y] = [pad.x - pad.dx * 9, pad.y - pad.dy * 9];
    Object.assign(hero, { x, y, dx: pad.dx, dy: pad.dy, v: 0, car: null });
    return true;
  }

  // --- Trailers ---

  /** Leaves the trailer behind. Only when they stand still. */
  drop(): boolean {
    const { car } = this.hero;
    if (!car?.trailer || speedOf(car) > 2) return false;
    this.trailers.push({ ...car.trailer, vx: 0, vy: 0, spin: 0, dice: car.dice, near: true });
    car.trailer = null;
    return true;
  }

  private pickUp(car: Loose) {
    if (car.trailer || car.vehicle !== TOW) return;
    for (const t of this.trailers) {
      const far = Math.hypot(
        car.x - Math.cos(car.dir) * HITCH.behind - t.x - Math.cos(t.dir) * HITCH.middle,
        car.y - Math.sin(car.dir) * HITCH.behind - t.y - Math.sin(t.dir) * HITCH.middle,
      );
      if (far > 3) t.near = false;
      if (t.near || !couples(car, t)) continue;
      this.trailers.splice(this.trailers.indexOf(t), 1);
      hang(car, t.kind, t.dir);
      return;
    }
  }

  /** The bare back of a lorry fits under the front of a trailer. */
  private fits(car: Loose, t: Box): boolean {
    if (car.trailer || car.vehicle !== TOW) return false;
    const [dx, dy] = [car.x - t.x, car.y - t.y];
    const side = Math.abs(dy * Math.cos(t.dir) - dx * Math.sin(t.dir));
    return (
      Math.abs(turnTo(car.dir, t.dir)) < 0.7 && side < 1.6 && this.trailers.includes(t as Dropped)
    );
  }

  // --- Every step ---

  private was = { x: 0, y: 0 };

  /** One step of `STEP` seconds. */
  step(wish: Wish) {
    const { hero } = this;
    this.now += STEP;
    this.shake *= Math.exp(-STEP * 12);
    const spot = this.focus();
    this.lookRound(spot.x, spot.y);
    this.floors.ramps = this.rampsNear(hero.x, hero.y);
    // Indoors the floor is that of the street, and who was sent somewhere else begins there again.
    const sent = Math.hypot(hero.x - this.was.x, hero.y - this.was.y) > 6;
    if (this.inside || this.travels?.now || sent) hero.h = 0;
    this.was = { x: hero.x, y: hero.y };
    this.mess.floor = hero.h;
    this.openShops();
    if (hero.car || this.travels?.now) this.inside = null;
    // Somebody sent them elsewhere.
    if (!this.inside) [this.lifting, this.hoist] = [null, null];
    if (sent || hero.car || hero.z > 0) [this.climbing, this.above] = [null, 0];
    this.inside?.step(STEP, this.inside.toRoom(hero.x, hero.y));
    if (this.machines.run && (sent || hero.down > 0 || hero.z > 0)) this.machines.stop();
    if (hero.car) {
      this.steer(hero.car, wish);
    } else if (this.machines.run) {
      const [ax, ay, push] = this.towards(wish);
      this.machines.step(ax, ay, push, lowers(wish));
    } else if (this.hoist) this.hoisted();
    else if (this.lifting) this.carry(wish);
    else if (this.climbing && hero.down <= 0 && hero.z <= 0) this.climb();
    else if (hero.z > 0 || hero.vz > 0 || hero.down > 0) this.tumble();
    // On a platform or on board nothing on the street can touch them.
    else if (!this.travel(wish)) this.walk(wish);
    this.act(wish);
    this.trade();
    for (const c of [...this.loose]) if (c !== hero.car && !this.isHeld(c)) this.roll(c);
    for (const t of this.trailers) this.slide(t, 5);
    for (const c of [...this.loose]) {
      this.burn(c);
      this.empties(c);
    }
    this.jet = null;
    const cannon = hero.car?.vehicle.name === "fire-engine" ? hero.car : null;
    if (wish.special && cannon && cannon.damage < 100) this.spray(cannon);
    this.blaze();
    this.dirty();
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i] as Effect;
      if (this.now - e.since > (e.kind === "blast" ? 9 : 1.6)) this.effects.splice(i, 1);
    }
    this.tell();
  }

  /** Blood under who lies there, and on the wheels that drive through it. Water puts a fire out. */
  private dirty() {
    const { mess, hero, flow } = this;
    mess.step(STEP);
    if (hero.swims) mess.fires.delete(hero);
    const onStreet = !this.inside && !this.travels?.now && !hero.car;
    if (hero.down <= 0) mess.gotUp(hero);
    else if (onStreet && hero.z <= 0 && hero.vx === 0 && hero.vy === 0) {
      mess.rests(hero, hero.x, hero.y);
    }
    for (const w of flow.people.walkers) {
      if (w.state === "lie") mess.rests(w, w.x, w.y);
      else if (w.state !== "fly") mess.gotUp(w);
    }
    if (mess.stains.length === 0) return;
    for (const c of this.loose) {
      const v = speedOf(c);
      if (v > 1) mess.tread(c, c.x, c.y, c.vx / v, c.vy / v, c.long, c.wide / 2 - 0.25);
    }
    for (const b of flow.bodies) {
      const close = Math.abs(b.x - hero.x) + Math.abs(b.y - hero.y) < 70 && b.h < 1;
      if (b.v > 1 && close) mess.tread(b, b.x, b.y, b.dx, b.dy, b.long, b.wide / 2 - 0.25);
    }
  }

  /** Lets the traffic and the people see what they have to stay away from. */
  private tell() {
    const { flow, shadow, hero } = this;
    const list: Flow["others"] = [];
    const put = (b: Box, who: Body, h = 0) => {
      const r = b.wide / 2;
      const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
      const parts = Math.max(1, Math.ceil((b.long - 2 * r) / 1.8));
      for (let k = 0; k <= parts; k++) {
        const a = -b.long / 2 + r + ((b.long - 2 * r) * k) / parts;
        list.push({ x: b.x + c * a, y: b.y + s * a, r, who, h });
      }
    };
    const { highways } = flow;
    for (const c of this.loose) {
      // On a ramp or down in a storm drain nobody on the street minds them.
      if (Math.abs(c.h) > 0.25 && !highways.carries(c.x, c.y, c.h)) continue;
      const who = c === hero.car ? shadow : new Body(-2e9, "car", c.long, c.wide, 0);
      const v = speedOf(c);
      who.v = v;
      [who.dx, who.dy] = v > 1 ? [c.vx / v, c.vy / v] : [Math.cos(c.dir), Math.sin(c.dir)];
      put(c, who, c.h);
      if (c.trailer) put(c.trailer, who, c.h);
    }
    for (const t of this.trailers) put(t, new Body(-2e9, "car", t.long, t.wide, 0));
    // Drivers brake for them, but no harder than a car can. In the air nobody can do a thing.
    const stands = Math.abs(hero.h) < 0.25 || highways.carries(hero.x, hero.y, hero.h);
    const onRoad = hero.z <= 0 && stands;
    if (!hero.car && onRoad && !this.inside && !this.travels?.now) {
      const who = new Body(-2e9, "car", 0.7, 0.7, 0);
      [who.dx, who.dy, who.v] = [hero.dx, hero.dy, Math.min(4, hero.v)];
      list.push({ x: hero.x, y: hero.y, r: 0.4, who, h: hero.h });
    }
    flow.others = list;
  }

  /** Where somebody on foot wants to go, and how eagerly from 0 to 1. */
  private towards(wish: Wish): [ax: number, ay: number, push: number] {
    if (wish.push > 0) return [Math.cos(wish.toward), Math.sin(wish.toward), wish.push];
    // On foot the keys go up, down, left and right on the screen.
    const [ax, ay] = [wish.turn, wish.brake - wish.gas];
    const len = Math.hypot(ax, ay);
    return len > 0 ? [ax / len, ay / len, Math.min(1, len)] : [0, 0, 0];
  }

  // --- Public transport ---

  private travel(wish: Wish): boolean {
    const { travels, hero } = this;
    if (!travels?.now) return false;
    const [ax, ay, push] = this.towards(wish);
    const v = push * (runs(wish) ? RUN : WALK);
    hero.steps += v * STEP;
    const goes = travels.step(hero, { ax, ay, v }, STEP, this.time);
    const { hit } = travels;
    if (hit) this.fling(hit.ux, hit.uy, hit.v, hit.side);
    return goes;
  }
  /** What the sign says at the stop, the stairs or the platform they stand at. */
  board(): { name: string; list: Departure[] } | null {
    const { hero, travels } = this;
    return hero.car || this.inside ? null : (travels?.board(hero, this.time) ?? null);
  }
  /** Get on, get off, go down to the platform and up again. */
  choices(): Choice[] {
    const { hero, travels } = this;
    if (!travels || hero.car || this.inside || hero.down > 0 || hero.swims) return [];
    return travels.choices(hero, this.time);
  }
  /** Puts them at the closest stop of a tram, a bus, the metro or the elevated train. */
  visitStop(system: System): boolean {
    const { hero, travels } = this;
    const to = travels?.closest(system, hero.x, hero.y);
    if (!travels || !to) return false;
    travels.now = null;
    this.inside = null;
    Object.assign(hero, { ...to, car: null, v: 0 });
    return true;
  }

  private walk(wish: Wish) {
    const { hero } = this;
    const [ax, ay, push] = this.towards(wish);
    const below = hero.swims || hero.h < -APART;
    const { water } = this.inside ? { water: false } : this.ground(hero.x, hero.y, below, hero.h);
    hero.swims = water;
    if (water) hero.h *= 0.9;
    const quick = this.style.shoes * (this.now < this.style.awake ? 1.12 : 1);
    const goal = push * (water ? SWIM : runs(wish) ? RUN * quick : WALK);
    hero.v += Math.max(-28 * STEP, Math.min(22 * STEP, goal - hero.v));
    if (push > 0) {
      const turn = turnTo(Math.atan2(hero.dy, hero.dx), Math.atan2(ay, ax));
      const dir = Math.atan2(hero.dy, hero.dx) + turn * (1 - Math.exp(-STEP * 16));
      [hero.dx, hero.dy] = [Math.cos(dir), Math.sin(dir)];
    }
    let [x, y] = [
      hero.x + (push > 0 ? ax : hero.dx) * hero.v * STEP,
      hero.y + (push > 0 ? ay : hero.dy) * hero.v * STEP,
    ];
    hero.steps += hero.v * STEP;
    const shop = this.shopAt(x, y);
    if (shop) {
      // In a shop only its own walls count, and those of the building do not.
      const p = shop.push(shop.toRoom(x, y), 0.3);
      [hero.x, hero.y] = shop.toMap(p.a, p.b);
      const over = shop.within(p);
      const stays = this.inside === shop && over > -0.5;
      this.inside = over > WALL || stays ? shop : null;
      const { ux, uy } = shop.unit;
      const lift = push > 0 ? shop.liftAt(p, ax * ux + ay * uy, ay * ux - ax * uy) : null;
      if (lift && this.inside) this.ride(shop, lift);
      if (push > 0.3) this.force(shop, ax * ux + ay * uy, ay * ux - ax * uy);
      else this.kick = 0;
      return;
    }
    this.inside = null;
    if (water) {
      // Down there nobody bumps into who is on the bridge.
      for (const b of this.near.walls) [x, y] = pushOut(b, x, y, BODY);
      [hero.x, hero.y] = [x, y];
      return;
    }
    const onStreet = Math.abs(hero.h) < APART;
    const met = onStreet ? this.flow.people.bump(x, y, BODY, hero.v > 5.5) : { x, y, bumped: null };
    [x, y] = [met.x, met.y];
    if (met.bumped && hero.v > 5.5) {
      hero.v = 3;
      if (!this.effects.some((e) => e.kind === "shout" && this.now - e.since < 1)) {
        this.effects.push({ kind: "shout", x, y, since: this.now, size: 1 });
      }
    }
    // Out of every wall and every car, twice for corners.
    for (let k = 0; k < 2; k++) {
      for (const b of this.around(x, y)) [x, y] = pushOut(b, x, y, BODY);
      for (const t of this.near.kerbs) {
        if (!t.round || Math.abs(t.h - hero.h) > APART) continue;
        const far = Math.hypot(x - t.x, y - t.y);
        const room = t.round + BODY;
        if (far < room && far > 0) {
          [x, y] = [t.x + ((x - t.x) / far) * room, t.y + ((y - t.y) / far) * room];
        }
      }
    }
    const { travels } = this;
    // Round the railing of a stairwell, and by the open end down the stairs.
    if (travels?.blocks(x, y)) {
      if (!travels.blocks(x, hero.y)) y = hero.y;
      else if (!travels.blocks(hero.x, y)) x = hero.x;
      else if (!travels.blocks(hero.x, hero.y)) [x, y] = [hero.x, hero.y];
    }
    [x, y] = this.fenced(x, y);
    const f = this.floors.at(x, y, hero.h);
    // Nobody walks up a wall. On a steep side they climb, slowly.
    if (!f) {
      hero.v = 0;
      return;
    }
    const steep = Math.hypot(f.gx, f.gy);
    if (steep > 0.3) {
      const less = 1 / (1 + steep * 0.8);
      [x, y] = [hero.x + (x - hero.x) * less, hero.y + (y - hero.y) * less];
    }
    [hero.x, hero.y] = [x, y];
    const drop = hero.h - f.z;
    hero.h = f.z;
    if (drop > 0.6) {
      // Over the edge.
      const [vx, vy] = [hero.dx * hero.v, hero.dy * hero.v];
      Object.assign(hero, { z: drop, vz: 0, vx, vy, down: 0 });
      return;
    }
    if (travels?.enter(hero)) return;
    // Somebody drives into them.
    for (const c of this.loose) {
      if (Math.abs(c.h - hero.h) < APART && inBox(c, x, y, 0.4)) this.runOver(c, c.vx, c.vy);
    }
    for (const p of this.planes(x, y)) if (inBox(p, x, y, 0.4)) this.runOver(p, p.vx, p.vy);
    for (const b of this.flow.bodies) {
      if (Math.abs(b.h - hero.h) > APART) continue;
      if (b.v < HIT || Math.abs(b.x - x) + Math.abs(b.y - y) > b.long + 3) continue;
      const box = boxesOf(b).find((o) => inBox(o, x, y, 0.45));
      if (box) this.runOver(box, b.dx * b.v, b.dy * b.v);
    }
  }

  /** Something that drives touches them. Along its side nothing happens, in front of it they fly. */
  private runOver(b: Box, vx: number, vy: number) {
    const { hero } = this;
    const v = Math.hypot(vx, vy);
    if (v < HIT || hero.down > 0) return;
    const [dx, dy] = [hero.x - b.x, hero.y - b.y];
    const [ux, uy] = [vx / v, vy / v];
    const [ahead, side] = [dx * ux + dy * uy, dy * ux - dx * uy];
    if (ahead < b.long / 2 - 0.6) return;
    this.fling(ux, uy, v, side);
  }

  /** Over the ground and out of the way, further when it came faster. */
  private fling(ux: number, uy: number, v: number, side: number) {
    const { hero } = this;
    const push = Math.min(15, 5 + v * 0.75);
    const off = (Math.sign(side) || 1) * push * 0.35;
    this.knock(ux * push - uy * off, uy * push + ux * off);
    if (!this.travels?.now) this.mess.splash(hero.x, hero.y, hero.vx, hero.vy);
    hero.vz = Math.min(6.5, 2.5 + v * 0.3);
    this.shake = Math.max(this.shake, Math.min(1, v / 14));
    const { x, y } = hero;
    this.effects.push({ kind: "shout", x, y, since: this.now, size: 1 });
  }

  private knock(vx: number, vy: number) {
    const { hero } = this;
    const v = Math.hypot(vx, vy);
    const keep = Math.min(0.8, 14 / v);
    Object.assign(hero, {
      vx: vx * keep,
      vy: vy * keep,
      vz: Math.min(6, v * 0.3),
      z: 0.05,
      down: 1.4,
      flails: false,
    });
  }

  private tumble() {
    const { hero } = this;
    if (this.travels?.now) {
      const up = this.travels.fly(hero, hero.vx * STEP, hero.vy * STEP);
      if (up === null) [hero.vx, hero.vy] = [-hero.vx * 0.3, -hero.vy * 0.3];
      // Over a higher floor they are that much closer to it.
      else hero.z = Math.max(0, hero.z - up);
    } else {
      const from = { x: hero.x, y: hero.y };
      [hero.x, hero.y] = [hero.x + hero.vx * STEP, hero.y + hero.vy * STEP];
      this.bounce();
      const high = hero.h + hero.z;
      const f = this.floors.at(hero.x, hero.y, high);
      if (f) [hero.h, hero.z] = [f.z, Math.max(0, high - f.z)];
      else {
        // Against the side of whatever stands there.
        Object.assign(hero, from, { vx: -hero.vx * 0.3, vy: -hero.vy * 0.3 });
      }
    }
    if (hero.z > 0 || hero.vz > 0) {
      hero.z = Math.max(0, hero.z + hero.vz * STEP);
      hero.vz -= 9.8 * STEP;
      if (hero.z === 0 && hero.vz < -7 && !this.travels?.now) {
        // A long way down.
        hero.down = Math.max(hero.down, 1.2);
        this.mess.splash(hero.x, hero.y, hero.vx, hero.vy);
        this.shake = Math.max(this.shake, 0.4);
      }
      return;
    }
    hero.vz = 0;
    const v = Math.hypot(hero.vx, hero.vy);
    const next = Math.max(0, v - 7 * STEP);
    if (v > 0) [hero.vx, hero.vy] = [(hero.vx * next) / v, (hero.vy * next) / v];
    // Rolling on, they leave a trail.
    if (next > 2 && !this.travels?.now) this.mess.smear(hero.x, hero.y, hero.vx, hero.vy);
    if (next === 0) hero.down -= STEP;
    hero.v = 0;
  }

  /** Who flies does not go through things: off walls, cars, trees and poles, and over other people. */
  private bounce() {
    const { hero, near } = this;
    const speed = Math.hypot(hero.vx, hero.vy);
    if (speed < 0.5) return;
    const { x, y } = hero;
    let [px, py] = [x, y];
    for (const b of this.around(px, py)) {
      // High in the air they pass over a car, but never over a house.
      const low = hero.z < 1.5 || near.walls.includes(b);
      if (low) [px, py] = pushOut(b, px, py, BODY);
    }
    for (const p of near.panels) {
      if (hero.h + hero.z < p.kind.high && hero.h > -1) [px, py] = pushOut(p, px, py, BODY);
    }
    for (const t of near.kerbs) {
      if (!t.round || Math.abs(t.h - hero.h) > APART) continue;
      const room = BODY + t.round;
      const far = Math.hypot(px - t.x, py - t.y);
      if (far >= room || far === 0) continue;
      [px, py] = [t.x + ((px - t.x) / far) * room, t.y + ((py - t.y) / far) * room];
    }
    const [ex, ey] = [px - x, py - y];
    const deep = Math.hypot(ex, ey);
    if (deep > 1e-4) {
      [hero.x, hero.y] = [px, py];
      const [nx, ny] = [ex / deep, ey / deep];
      const into = hero.vx * nx + hero.vy * ny;
      if (into < 0) {
        hero.vx -= 1.45 * into * nx;
        hero.vy -= 1.45 * into * ny;
        if (into < -5) {
          if (!this.travels?.now) this.mess.splash(px, py, hero.vx, hero.vy);
          this.shake = Math.min(0.5, this.shake + 0.15);
          this.effects.push({ kind: "shout", x: px, y: py, since: this.now, size: 1 });
        }
      }
    }
    if (Math.abs(hero.h + hero.z) > 1.6 || speed < 3) return;
    for (const w of this.flow.people.walkers) {
      if (Math.hypot(w.x - hero.x, w.y - hero.y) > 0.9) continue;
      // They go down too, and take some of the speed.
      const before = w.state;
      this.flow.people.hit(w, hero.vx, hero.vy, true);
      if (w.state === before) continue;
      this.mess.splash(w.x, w.y, hero.vx, hero.vy);
      if (this.mess.burns(hero)) this.mess.ignite(w, 3);
      [hero.vx, hero.vy] = [hero.vx * 0.8, hero.vy * 0.8];
    }
  }

  /** Every box somebody on foot can stand against. */
  private around(x: number, y: number): Box[] {
    const { h } = this.hero;
    const onStreet = Math.abs(h) < APART;
    const out: Box[] = this.wallsAt(h).filter(
      (w) => !w.bar && Math.abs(w.x - x) + Math.abs(w.y - y) < w.long + w.wide + 2,
    );
    for (const k of this.near.kerbs) {
      if (k.what !== "car" || Math.abs(k.x - x) + Math.abs(k.y - y) > 16) continue;
      if (Math.abs(k.h - h) > APART) continue;
      const v = k.name ? vehicleOf(k.name) : this.look(k.zone, k.dice).vehicle;
      out.push(this.boxOfKerb(k, v));
    }
    for (const c of this.loose) {
      if (Math.abs(c.h - h) > APART || this.onRampOf(c, x, y, h)) continue;
      out.push(c, ...(c.trailer ? [c.trailer] : []));
    }
    for (const r of this.haulers(x, y)) {
      if (Math.abs(r.h - h) < APART) out.push(...boxesOfHauler(r));
    }
    for (const b of this.flow.bodies) {
      if (Math.abs(b.x - x) + Math.abs(b.y - y) > b.long + 6) continue;
      if (Math.abs(b.h - h) > APART) continue;
      if (!this.onRampOf(b, x, y, h)) out.push(...boxesOf(b));
    }
    if (!onStreet) return out;
    out.push(...this.near.carts.map(boxOfCart));
    out.push(...this.trailers, ...this.tractors(x, y).map(boxOfTractor), ...this.planes(x, y));
    return out;
  }

  /** The walls that stand at this height, and the railings of bridges for who is on them. */
  private wallsAt(h: number): Wall[] {
    const own = this.near.walls.filter((w) => w.h === undefined || Math.abs(w.h - h) < APART);
    return Math.abs(h) < 1 ? [...own, ...this.near.rails] : own;
  }

  /** Whether somebody comes up the ramp of a truck, or stands on it already. Then the truck is no wall. */
  private onRampOf(o: Loose | Body, x: number, y: number, h: number): boolean {
    if (o.vehicle?.name !== "ramptruck") return false;
    const [dx, dy] = "dir" in o ? [Math.cos(o.dir), Math.sin(o.dir)] : [o.dx, o.dy];
    const [ex, ey] = [x - o.x, y - o.y];
    const [a, b] = [ex * dx + ey * dy, ey * dx - ex * dy];
    if (h > 0.2) return a < TRUCK_RAMP.a1 + 3.5;
    return a < TRUCK_RAMP.a0 + 1.5 && Math.abs(b) < TRUCK_RAMP.half - 0.3;
  }

  private steer(car: Loose, wish: Wish) {
    const wreck = car.damage >= 100;
    const under = this.ground(car.x, car.y, car.h < -APART, car.h);
    if (under.water) return this.sink(car);
    this.help.street = this.street(car);
    const rough = driveOf(car) && ["offroad", "pickup", "tractor"].includes(car.vehicle.drive);
    const grip = under.grip * this.grip;
    const drag = under.drag * (rough ? 0.4 : 1);
    const from = { x: car.x, y: car.y };
    if (this.floors.flies(car)) {
      // In the air no wheel does a thing.
      car.x += car.vx * STEP;
      car.y += car.vy * STEP;
      car.dir += car.spin * STEP;
    } else drive(car, wreck ? HANDS_OFF : wish, grip, drag, this.help);
    this.land(car, from.x, from.y);
    car.idle = 0;
    [this.hero.x, this.hero.y, this.hero.h] = [car.x, car.y, car.h];
    [this.hero.dx, this.hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
    const [vx, vy] = [car.vx, car.vy];
    this.hardest = 0;
    this.crash(car);
    this.pickUp(car);
    this.holdOn(car, vx, vy);
  }
  /** Follows the ground, falls and comes down. The springs take most of a landing. */
  private land(car: Loose, fx: number, fy: number) {
    const hard = this.floors.settle(car, fx, fy);
    if (car.trailer) Object.assign(car.trailer, { h: car.h });
    if (hard < 5) return;
    if (hard > 6 && car !== this.hero.car) this.crush(car, hard);
    // From as high as a crane nothing drives on.
    const deep = hard > 9 ? (hard - 9) ** 1.5 * 5 : 0;
    car.damage = Math.min(100, car.damage + harm(hard * 0.8, car.mass, 0) * 0.5 + deep);
    if (car === this.hero.car) this.shake = Math.max(this.shake, Math.min(0.5, hard * 0.03));
  }

  /** The hardest blow to the own car in this step, in metres per second. */
  private hardest = 0;

  /** Too hard a blow throws them over the bonnet. Off a bike it takes a bit less, and a wild slide does it. */
  private holdOn(car: Loose, vx: number, vy: number) {
    const { hero, hardest } = this;
    if (hero.car !== car) return;
    const bike = car.vehicle.family === "bike";
    const slip = Math.abs(vy * Math.cos(car.dir) - vx * Math.sin(car.dir));
    const lost = Math.hypot(vx - car.vx, vy - car.vy);
    const chance = (hardest - (bike ? 9 : 12)) / (bike ? 14 : 16);
    const dice = Math.abs(Math.sin(this.now * 77.7 + car.dice * 40));
    if (chance <= dice * 0.9 && !(bike && slip > SLIP)) return;
    const v = Math.hypot(vx, vy);
    if (v < 3) return;
    const keep = Math.min(0.75, 15 / v);
    Object.assign(hero, { car: null, v: 0, x: car.x, y: car.y, dx: vx / v, dy: vy / v });
    Object.assign(hero, { vx: vx * keep, vy: vy * keep });
    const blow = Math.max(hardest, lost) > 2.2;
    Object.assign(hero, {
      z: blow ? 1.6 : 0.4,
      vz: blow ? Math.min(5, 1.5 + v * 0.14) : 0.5,
      down: 1.4,
      flails: true,
    });
    car.wild = speedOf(car) > 3;
    this.mess.splash(car.x, car.y, vx * 0.5, vy * 0.5);
    this.shake = Math.max(this.shake, 0.5);
    this.effects.push({ kind: "shout", x: car.x, y: car.y, since: this.now, size: 1 });
  }

  /** Everything one moving car runs into. */
  private crash(car: Loose) {
    const v = speedOf(car);
    const hurt = (hard: number, other: number) => {
      if (car === this.hero.car) this.hardest = Math.max(this.hardest, hard);
      if (hard < 2) return;
      car.damage = Math.min(100, car.damage + harm(hard, car.mass, other));
      if (car === this.hero.car) this.shake = Math.min(0.35, this.shake + hard * 0.018);
      if (hard > 6)
        this.effects.push({ kind: "glass", x: car.x, y: car.y, since: this.now, size: 1 });
    };
    for (const w of this.wallsAt(car.h)) {
      if (w.bar && car.vehicle.high < 2.75) continue;
      if (w.low && this.over(car, w)) continue;
      hurt(collide(car, w), 0);
      if (car.trailer) hurt(collideTrailer(car, w) * 0.5, 0);
    }
    for (const c of [...this.near.carts]) {
      if (v < 2 || !inBox(car, c.x, c.y, 0.9)) continue;
      // Lunch is over.
      this.flow.carts.smashed.add(c.key);
      this.near.carts = this.near.carts.filter((o) => o !== c);
      for (const what of ["wood", "metal", "bags"]) {
        this.mess.shatter(c.x, c.y, car.vx, car.vy, what);
      }
      this.effects.push({ kind: "shout", x: c.x, y: c.y, since: this.now, size: 1 });
      this.shake = Math.min(0.35, this.shake + 0.12);
      const keep = car.mass > 5000 ? 0.97 : 0.85;
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
    }
    for (const k of [...this.near.kerbs]) {
      if (Math.abs(k.x - car.x) + Math.abs(k.y - car.y) > car.long + 7) continue;
      if (Math.abs(k.h - car.h) > APART) continue;
      if (k.what === "car") {
        const vehicle = k.name ? vehicleOf(k.name) : this.look(k.zone, k.dice).vehicle;
        const box = this.boxOfKerb(k, vehicle);
        const probe = { ...car };
        if (collide(probe, box) === 0) continue;
        const other = this.unpark(k);
        this.meet(car, other, hurt);
        continue;
      }
      // A block is one of the walls.
      if (k.what === "block") continue;
      if (!inBox(car, k.x, k.y, k.what === "tree" ? 0.3 : 0.15)) continue;
      if (k.what === "tree") {
        const trunk = {
          x: k.x,
          y: k.y,
          dir: 0,
          vx: 0,
          vy: 0,
          spin: 0,
          long: 0.7,
          wide: 0.7,
          mass: 0,
        };
        hurt(collide(car, trunk), 0);
      } else if (v > 2) {
        // It breaks, and costs a bit of speed. A lamp falls over.
        this.take(k);
        if (k.pole) this.mess.topple(k.x, k.y, car.vx, car.vy);
        else this.mess.shatter(k.x, k.y, car.vx, car.vy, k.made ?? "metal");
        const keep = car.mass > 5000 ? 0.985 : 0.93;
        [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
      }
    }
    this.ram(car, hurt);
    for (const o of [...this.loose]) {
      if (o !== car && !this.isHeld(o)) this.meet(car, o, hurt);
    }
    for (const r of this.haulers(car.x, car.y)) {
      if (Math.abs(r.h - car.h) > APART) continue;
      if (boxesOfHauler(r).some((b) => collide({ ...car }, b) > 0)) this.outOfYard(r);
    }
    for (const b of [...this.flow.bodies]) {
      // Over it or under it nothing touches.
      if (Math.abs(b.h - car.h) > APART) continue;
      if (Math.abs(b.x - car.x) + Math.abs(b.y - car.y) > (b.long + car.long) * 0.8 + 4) continue;
      if (this.onRampOf(b, car.x, car.y, car.h)) continue;
      const boxes = boxesOf(b);
      const touches = boxes.some((box) => {
        const own = { ...car };
        return collide(own, { ...box }) > 0 || (own.x !== car.x && b.kind !== "tram");
      });
      if (!touches) continue;
      if (b.kind === "tram") {
        // A tram never gives way: it pushes you along.
        for (const box of boxes) hurt(collide(car, { ...box, mass: 0 }), 0);
        continue;
      }
      const other = this.outOfTraffic(b);
      if (other) this.meet(car, other, hurt);
    }
    // What follows is all at street level.
    if (Math.abs(car.h) > APART) return;
    for (const r of this.tractors(car.x, car.y)) {
      if (collide({ ...car }, boxOfTractor(r)) > 0) this.offField(r);
    }
    for (const p of this.planes(car.x, car.y)) hurt(collide(car, p), 0);
    for (const t of this.trailers) {
      if (this.fits(car, t)) continue;
      hurt(collide(car, t), t.mass);
      if (car.trailer) collideTrailer(car, t);
    }
    if (v < 3) return;
    for (const w of this.flow.people.walkers) {
      if (Math.abs(w.x - car.x) + Math.abs(w.y - car.y) > car.long + 2) continue;
      const boxes = car.trailer ? [car, car.trailer] : [car];
      if (!boxes.some((b) => inBox(b, w.x, w.y, 0.3))) continue;
      const stood = w.state !== "fly" && w.state !== "lie";
      const counts = this.flow.people.hit(w, car.vx, car.vy);
      if (stood && w.state === "fly") this.mess.splash(w.x, w.y, car.vx, car.vy);
      if (!counts) continue;
      const keep = car.mass / (car.mass + 75);
      [car.vx, car.vy] = [car.vx * keep, car.vy * keep];
      this.earn(25, w.x, w.y);
    }
  }

  private earn(much: number, x: number, y: number) {
    this.score += much;
    this.effects.push({ kind: "money", x, y, since: this.now, size: much });
  }

  private meet(a: Loose, b: Loose, hurt: (hard: number, other: number) => void) {
    if (Math.abs(a.h - b.h) > APART) return;
    if (this.onRampOf(b, a.x, a.y, a.h) || this.onRampOf(a, b.x, b.y, b.h)) return;
    let hard = collide(a, b);
    if (a.trailer) hard = Math.max(hard, collideTrailer(a, b));
    if (b.trailer) hard = Math.max(hard, collide(a, b.trailer));
    if (hard <= 0) return;
    hurt(hard, b.mass);
    if (b.vehicle.family === "bike" && hard > 2) {
      // Whoever rides it falls off.
      const w = this.letOut(b, false);
      if (w) {
        this.flow.people.hit(w, a.vx * 0.9 + b.vx * 0.3, a.vy * 0.9 + b.vy * 0.3);
        this.mess.splash(w.x, w.y, a.vx, a.vy);
      }
    }
    const before = b.damage;
    b.damage = Math.min(100, b.damage + harm(hard, b.mass, a.mass));
    if (a === this.hero.car && b.damage - before > 4) {
      this.earn(Math.round((b.damage - before) * 3), b.x, b.y);
    }
  }

  /** A car nobody sits in: it rolls out, and slides when it was pushed sideways. */
  private roll(car: Loose) {
    car.idle += STEP;
    const { x: hx, y: hy } = this.focus();
    if (Math.hypot(car.x - hx, car.y - hy) > 260 && car.idle > 20) {
      this.loose.splice(this.loose.indexOf(car), 1);
      return;
    }
    const flies = this.floors.flies(car);
    // What falls straight down stands still too, until it lands.
    const falls = car.vh < -0.5;
    if (!flies && !falls && speedOf(car) < 0.05 && Math.abs(car.spin) < 0.02) {
      [car.vx, car.vy, car.spin] = [0, 0, 0];
      return;
    }
    const from = { x: car.x, y: car.y };
    this.slide(car, flies ? 0 : 7);
    if (car.trailer) drive(car, HANDS_OFF, 1);
    this.land(car, from.x, from.y);
    if (car.wild && speedOf(car) < 3) car.wild = false;
    if (Math.hypot(car.x - hx, car.y - hy) < CLOSE) {
      // With nobody at the wheel it runs into everything.
      if (car.wild) this.crash(car);
      for (const w of this.wallsAt(car.h)) {
        car.damage = Math.min(100, car.damage + harm(collide(car, w), car.mass, 0));
      }
      for (const o of this.loose) {
        if (o === car || o === this.hero.car || this.isHeld(o)) continue;
        // What comes down from high up lands on it, instead of pushing it aside.
        if (car.vh < -5 || o.vh < -5) continue;
        if (Math.abs(o.h - car.h) < APART) collide(car, o);
      }
    }
    if (this.ground(car.x, car.y, car.h < -APART, car.h).water) this.sink(car);
  }

  /** Friction of something that lies or stands on its tyres. */
  private slide(b: Box, slow: number) {
    const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
    let [u, v] = [b.vx * c + b.vy * s, b.vy * c - b.vx * s];
    const less = (much: number, by: number) =>
      Math.abs(much) < by ? 0 : much - Math.sign(much) * by;
    u = less(u, slow * 0.5 * STEP);
    v = less(v, slow * 2 * this.grip * STEP);
    [b.vx, b.vy] = [u * c - v * s, u * s + v * c];
    b.spin = less(b.spin * Math.exp(-1.6 * STEP), 1.5 * STEP);
    b.x += b.vx * STEP;
    b.y += b.vy * STEP;
    b.dir += b.spin * STEP;
  }

  private sink(car: Loose) {
    if (car === this.hero.car) {
      Object.assign(this.hero, { car: null, x: car.x, y: car.y, v: 1, swims: true });
    }
    const i = this.loose.indexOf(car);
    if (i >= 0) this.loose.splice(i, 1);
  }

  private burn(car: Loose) {
    // Steel does not burn.
    if (Machines.isBox(car)) car.damage = 0;
    if (car.damage < 85) return;
    if (car.fuse === Infinity) {
      car.fuse = car.damage >= 100 ? 2.5 : 6;
      this.flee(car);
    }
    if (car.fuse < -1) return;
    car.fuse -= STEP;
    if (car.damage >= 100 && car.fuse > 2.5) car.fuse = 2.5;
    if (car.fuse <= 0) this.explode(car);
  }

  // --- Fire and water ---

  readonly fires: Fire[] = [];
  /** The water of their own cannon, when they shoot with it. */
  jet: Jet | null = null;

  /** A tree or a wreck begins to burn. */
  private kindle(tree: Kerb | null, car: Loose | null) {
    const at = tree ?? car;
    if (!at || this.fires.some((f) => f.tree === at || f.car === at)) return;
    const own = tree
      ? { high: 4.4, size: 2.6, left: 45, water: 4 }
      : { high: 0.8, size: 1.4, left: 150, water: 3 };
    this.fires.push({ x: at.x, y: at.y, h: at.h, since: this.flow.now, tree, car, ...own });
    if (this.fires.length > 30) this.fires.shift();
  }

  private blaze() {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i] as Fire;
      f.left -= STEP;
      if (f.car) [f.x, f.y, f.h] = [f.car.x, f.car.y, f.car.h];
      const gone = f.car !== null && !this.loose.includes(f.car);
      if (f.water > 0 && f.left > 0 && !gone) continue;
      if (f.car) f.car.doused = true;
      // Nobody came in time: only a black spot is left of the tree.
      else if (f.tree && f.water > 0) this.take(f.tree);
      this.fires.splice(i, 1);
    }
    this.flow.blazes = this.fires;
  }

  /** The cannon of a fire engine: straight ahead, and everything in the way gets it. */
  private spray(car: Loose) {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const from = { x: car.x + c * 1.5, y: car.y + s * 1.5 };
    this.jet = { ...from, tx: from.x + c * CANNON, ty: from.y + s * CANNON };
    const inJet = (x: number, y: number, more: number) => {
      const [dx, dy] = [x - from.x, y - from.y];
      const a = dx * c + dy * s;
      return a > 2 && a < CANNON + 1 && Math.abs(dy * c - dx * s) < 0.6 + a * 0.05 + more;
    };
    for (const w of this.flow.people.walkers) {
      if (!inJet(w.x, w.y, 0.3)) continue;
      this.mess.fires.delete(w);
      // It throws them over, but nobody needs an ambulance for that.
      this.flow.people.hit(w, c * 11, s * 11, true);
    }
    for (const o of this.loose) {
      if (o === car || Math.abs(o.h - car.h) > APART || !inJet(o.x, o.y, o.wide / 2)) continue;
      const push = (9000 / o.mass) * STEP;
      [o.vx, o.vy] = [o.vx + c * push, o.vy + s * push];
      // In time: it does not explode any more.
      if (o.damage < 100 && o.fuse !== Infinity) [o.damage, o.fuse] = [80, Infinity];
    }
    for (const f of this.fires) if (inJet(f.x, f.y, f.size / 2)) f.water -= STEP * 2;
  }

  /** What the vehicle they are in can do besides driving. */
  special(): string | null {
    const { car } = this.hero;
    if (this.machines.run) return this.machines.holds ? "Let go" : null;
    if (!car) return null;
    const { name } = car.vehicle;
    if (name === "fire-engine") return "Water";
    return name === "moleclaw" ? "Swing" : this.machines.liftOf(car);
  }

  /** Bang. A tank full of fuel reaches three times as far as a car. */
  private explode(car: Loose) {
    const tank = car.trailer?.kind === "tank" || car.vehicle.name === "wingfeeder";
    // The bigger it is, the further it reaches: a motorbike 5 m, a car 9, a bus 18, a lorry more.
    const long = car.long + (car.trailer ? car.trailer.long * 0.6 : 0);
    const reach = 1.6 + 0.72 * long;
    const [wrecks, pushes] = tank ? [18, 26] : [reach, reach * 1.75];
    car.damage = 100;
    car.fuse = -2;
    this.kindle(null, car);
    const at = car.trailer && tank ? car.trailer : car;
    const { x, y } = at;
    this.effects.push({ kind: "blast", x, y, since: this.now, size: pushes, h: car.h });
    this.mess.floor = car.h;
    this.mess.wreckage(x, y, pushes);
    this.mess.floor = this.hero.h;
    if (tank) car.trailer = null;
    const { hero } = this;
    const away = (px: number, py: number): [number, number, number] => {
      const [dx, dy] = [px - x, py - y];
      const far = Math.hypot(dx, dy) || 1;
      return [dx / far, dy / far, far];
    };
    if (hero.car === car) Object.assign(hero, { car: null, x: car.x + 1.5, y: car.y + 1.5 });
    if (!hero.car && !this.travels?.now) {
      const [nx, ny, far] = away(hero.x, hero.y);
      if (far < pushes) {
        this.knock(nx * (18 - (far / pushes) * 10), ny * (18 - (far / pushes) * 10));
        this.mess.ignite(hero, 5);
      }
    }
    // Parked cars and those in traffic come loose first, then all of them fly.
    for (const k of [...this.near.kerbs]) {
      const [nx, ny, far] = away(k.x, k.y);
      if (far > pushes) continue;
      if (k.what === "car") this.unpark(k);
      else if (k.what === "tree") {
        if (far < wrecks * 1.3) this.kindle(k, null);
      } else if (k.what === "loose") {
        this.take(k);
        if (k.pole) this.mess.topple(k.x, k.y, nx, ny);
      }
    }
    for (const b of [...this.flow.bodies]) {
      if (Math.abs(b.h - car.h) > 4) continue;
      if (away(b.x, b.y)[2] < pushes && b.vehicle) this.outOfTraffic(b);
    }
    for (const c of this.loose) {
      if (c === car) continue;
      const [nx, ny, far] = away(c.x, c.y);
      if (far > pushes) continue;
      const force = ((1 - far / pushes) * 16 * 1500) / c.mass + 1;
      c.vx += nx * force;
      c.vy += ny * force;
      c.spin += (c.dice - 0.5) * 6;
      if (far < wrecks) {
        c.damage = 100;
        // One after the other, so you see it roll on.
        c.fuse = Math.min(c.fuse, 0.4 + far / 40 + c.dice * 0.6);
      } else c.damage = Math.min(84, c.damage + 30);
    }
    // Whoever was still in there comes out burning, each to another side.
    const stayed = car.aboard.splice(0).slice(0, 7);
    stayed.forEach((look, k) => {
      const turn = car.dir + 1.2 + (k * 6.28) / stayed.length;
      this.flow.people.join(car.x + Math.cos(turn) * 1.4, car.y + Math.sin(turn) * 1.4, look);
    });
    for (const w of this.flow.people.walkers) {
      const [nx, ny, far] = away(w.x, w.y);
      if (far >= pushes) continue;
      this.flow.people.hit(w, nx * 16, ny * 16);
      if (w.state === "fly") this.mess.ignite(w, 5.5);
    }
    this.flow.people.alarm(x, y, pushes * 2.4);
    this.shake = Math.min(0.9, this.shake + pushes / 24);
    this.earn(tank ? 1000 : 350, x, y);
  }
}

const boxOfTractor = (r: Rounder): Box => ({
  x: r.x,
  y: r.y,
  dir: Math.atan2(r.dy, r.dx),
  vx: 0,
  vy: 0,
  spin: 0,
  long: TRACTOR.long,
  wide: TRACTOR.wide,
  mass: 5000,
});

/** Whether two boxes lie over each other. Five spots along each are close enough. */
const overlap = (a: Box, b: Box): boolean =>
  [
    [a, b],
    [b, a],
  ].some(([p, q]) => {
    const [o, i] = [p, q] as [Box, Box];
    const [c, s] = [Math.cos(i.dir), Math.sin(i.dir)];
    return [-0.45, -0.22, 0, 0.22, 0.45].some((t) =>
      inBox(o, i.x + c * t * i.long, i.y + s * t * i.long, i.wide * 0.35),
    );
  });

/** Whether a hook at a height is about at the top of something. */
const touches = (top: number, h: number) => h < top + 0.8;

/** A yard vehicle, and its trailer. */
function boxesOfHauler(h: Hauler): Box[] {
  const { long, wide } = vehicleOf(h.vehicle);
  const still = { vx: 0, vy: 0, spin: 0 };
  const own = { x: h.x, y: h.y, dir: Math.atan2(h.dy, h.dx), ...still, long, wide, mass: 6000 };
  const t = h.trailer;
  if (!t) return [own];
  const dir = Math.atan2(t.dy, t.dx);
  return [own, { x: t.x, y: t.y, dir, ...still, long: 12.2, wide: 2.5, mass: 9000 }];
}

/** Metres from a spot to the front of a shop. */
function doorTo(u: Unit, x: number, y: number): number {
  const [dx, dy] = [x - u.x, y - u.y];
  const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
  const beside = a - Math.max(0, Math.min(u.wide, a));
  // A mall has doors on every side.
  return Math.hypot(beside, u.mall ? b - Math.max(0, Math.min(u.deep, b)) : b);
}

/** The name of a small thing, the same for the drawer. */
export const keyOf = (kind: number, x: number, y: number): string =>
  `${kind}:${x.toFixed(1)}:${y.toFixed(1)}`;

/** One body of the traffic as boxes, one per car of a tram. */
export function boxesOf(b: Body): Box[] {
  const parts = b.kind === "tram" ? 3 : b.trailer ? 2 : 1;
  const spot = { x: 0, y: 0 };
  return Array.from({ length: parts }, (_, k): Box => {
    const long = b.long / parts;
    const s = b.s - b.long / 2 + (k + 0.5) * long;
    b.locate(s - long * 0.3, spot);
    const [px, py] = [spot.x, spot.y];
    b.locate(s + long * 0.3, spot);
    const dir = Math.atan2(spot.y - py, spot.x - px);
    const [vx, vy] = [Math.cos(dir) * b.v, Math.sin(dir) * b.v];
    const [x, y] = [(px + spot.x) / 2, (py + spot.y) / 2];
    return { x, y, dir, vx, vy, spin: 0, long, wide: b.wide, mass: 1500 * parts };
  });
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

const boxOfCart = (c: Cart): Box => {
  const [long, wide] = cartSize(c.vendor);
  const dir = Math.atan2(c.dy, c.dx);
  return { x: c.x, y: c.y, dir, long, wide, vx: 0, vy: 0, spin: 0, mass: 0 };
};

export { BUILDING_STRIDE, ZONES };
