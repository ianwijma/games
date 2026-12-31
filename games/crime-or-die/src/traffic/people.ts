/**
 * The people on the pavement near the camera. Everybody walks round a block, looks in a window now and
 * then, and crosses at a zebra when there is time. They jump away from a car that comes at them, run from
 * danger, and fly through the air when they are hit. After a soft hit they get up again. After a hard one
 * they stay down until an ambulance comes: see `rescue.ts`.
 */
import type { BlockAt } from "../map/finder";
import { hash, Rng, unit } from "../map/num";
import { inset, type Poly } from "../map/poly";
import type { ZoneName } from "../map/settings";
import { outline } from "../map/taken";
import { ROAD } from "../map/types";
import { zebraShift } from "../map/zebras";
import { ALLEY_FOLK, type Kind, kindFor, type Look, lookOf, YARD_FOLK } from "../people/folk";
import { BRAWLS, dares, reactionTo, type Trouble, temperOf, toolOf } from "../people/temper";
import { alleysOf } from "./alleys";
import { type Area, together, wider, within } from "./areas";
import type { Flow } from "./flow";
import { type Crossing, lightOf, type Mover } from "./junctions";
import { Line } from "./line";

/** Metres of kerb from one place for a person to the next. */
const PLACE = 11;
/** More than this many never walk at once. When a view holds more places, every place gets fewer. */
const MOST = 1100;
/** How many one place gives on average, because some walk together. */
const TOGETHER = 1.5;
/** Metres round the screen where people walk. Less than for cars, because there are so many more. */
const ROUND = 45;
const GRAVITY = 9.8;
const TICK = 0.1;
/** Metres from the kerb that people walk, one of these each. */
const LANES = [1.0, 1.6, 2.2, 0.7, 2.7];
const BODY = 0.35;
/** Hit with this many metres per second or more, somebody is hurt and stays down. Slower is a push. */
const HARD = 5;
/** The same for who flies into a wall. */
const CRASH = 7;
/** And for two people who run into each other. What is left of the speed of the one who flew. */
export const [CLASH, KEEPS] = [7, 0.65];

/**
 * How many seconds before it hits them somebody notices a car, by a throw from 0 to 1. More than half see it
 * well in time, three in ten only at the last moment, and the others freeze.
 */
function noticed(roll: number): number {
  if (roll < 0.55) return 0.7 + roll * 0.7;
  return Math.max(0, 0.85 - roll) * 0.7;
}

/** Metres before a car that stands still from which its horn chases them off. */
const HORN = 9;
/** Metres from the pavement to the door of a shop: over a car park that is a bit. How fast somebody walks that part. */
const [NEAR_DOOR, TO_DOOR] = [34, 1.8];

/** How fast they get off a road, in metres per second. */
function briskOf({ pace, quick = 1 }: Kind): number {
  return quick < 1 ? Math.max(1.2, Math.min(1.9, pace * 1.25)) : Math.max(1.9, Math.min(3, pace));
}

export type State =
  | "walk"
  | "stand"
  | "wait"
  | "cross"
  | "dodge"
  | "flee"
  | "fly"
  | "lie"
  | "back"
  /** Somebody hurt them, and they go after who did it. */
  | "fight"
  /** On duty: somebody else moves them. */
  | "work"
  /** Stands still and calls the police. Who keeps count of that is `play/police.ts`. */
  | "call";

/** Whoever somebody on the street is angry at. */
export interface Foe {
  readonly hero: { x: number; y: number; h: number };
  /** On their feet and in reach: nobody hits who lies there, or sits in a car or in a shop. */
  readonly fair: boolean;
  /** What they have in their hands: 0 fists, 1 something to hit with, 2 a gun or worse. */
  readonly threat: number;
  /** The car they sit in. Somebody who is angry enough goes for that (feedback 205). */
  readonly sitsIn?: Ride | null;
}
interface Spot {
  readonly x: number;
  readonly y: number;
}
/** A car, as far as somebody has to know who wants to hit it. */
export interface Ride {
  x: number;
  y: number;
  dir: number;
  long: number;
  wide: number;
  vx: number;
  vy: number;
}
/** Metres from somebody to the side of a car, and the spot on it that is closest to them. */
export function sideOf(w: Spot, b: Ride): Spot & { far: number } {
  const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
  const [dx, dy] = [w.x - b.x, w.y - b.y];
  const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));
  const [a, o] = [clamp(dx * c + dy * s, b.long / 2), clamp(dy * c - dx * s, b.wide / 2)];
  const [x, y] = [b.x + c * a - s * o, b.y + s * a + c * o];
  return { x, y, far: Math.hypot(w.x - x, w.y - y) };
}

/** In these states somebody can be in the way of a car. */
const ON_ROAD = new Set<State>(["cross", "back", "flee", "lie", "work", "fight"]);

const OFF_KERB = new Set<State>(["fly", "lie", "flee", "back", "work", "fight"]);
/** Whoever is in one of these does not go home yet. */
const BUSY = new Set<State>(["work", "call"]);
/** Metres per second somebody comes after you, and metres from where they give up. */
const [CHASES, LOSES] = [3.7, 17];
/** Metres that count as right beside it, when somebody is hit and when somebody shoots: see `reactionTo`. */
const [BESIDE, IN_IT] = [5, 11];
/** Metres per second from which nobody runs after a car any more. */
const OUTRUN = 4;
/** Metres somebody who runs for their life looks ahead along the pavement. */
const AHEAD = 1.6;
/** Metres per second somebody blind runs who has no idea where to. */
const BLINDLY = 3.4;

export interface Zebra {
  /** From one kerb straight to the other. */
  line: Line;
  /** Where that is on the ring of this block. */
  at: number;
  to: BlockAt;
}

interface Ring {
  line: Line;
  zebras: Zebra[];
}

/** The floor of a shop: see `play/floor.ts`. */
export interface Indoors {
  readonly id: number;
  /** Which floor of the building it is: 0 is the one at the street. */
  readonly level: number;
  /** Whether nothing is in the way between two spots. */
  passes(from: { x: number; y: number }, to: { x: number; y: number }): boolean;
  /** How high above the street the floor is under who stands there. Not given: it is level with the street. */
  lands?(at: { x: number; y: number; low: number }): number;
}
export class Walker implements Mover {
  /** Where on the ring, or on the zebra. */
  s = 0;
  v = 0;
  readonly long = 0.8;
  x = 0;
  y = 0;
  /** Where it was one step ago, to draw what lies in between. */
  px = 0;
  py = 0;
  z = 0;
  pz = 0;
  dx = 1;
  dy = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  state: State = "walk";
  /** Seconds until this state ends. */
  left = 0;
  /** Metres walked, for the legs. */
  steps = 0;
  /** 1 along the ring, -1 the other way. */
  way: 1 | -1 = 1;
  /** Runs away along the ring, round its corners too, and not only straight on. */
  round = false;
  crossing: Crossing | null = null;
  zebra: Zebra | null = null;
  /** After a hit nobody pays for the same person for a while. */
  paid = 0;
  /** How many blows they took, up to 100, and when the last one was. `dazed`: one landed just now. */
  bruises = 0;
  struck = Number.NEGATIVE_INFINITY;
  /** When fists knocked them out the last time: a second time in a row is worse. */
  floored = Number.NEGATIVE_INFINITY;
  dazed = false;
  /** Who hurt them, for as long as they care, and seconds before they let it be. */
  foe: Foe | null = null;
  rage = 0;
  /** How often they hit back, seconds until the next one, and when the last one was. */
  swings = 0;
  rests = 0;
  swungAt = Number.NEGATIVE_INFINITY;
  /** Does not get up without help, and since when they lie there. */
  hurt = false;
  since = 0;
  /** What threw them was only a push, so they get up again whatever they run into. */
  soft = false;
  /** How far below the street they are, as less than zero: in a storm drain. */
  low = 0;
  phoning = false;
  /** An officer at work: nothing makes them run off, and when they get up they go on. */
  duty = false;
  /** The shop an officer went into: then the walls of that room count, and not those of the building. */
  indoors: Indoors | null = null;
  /** The same for a guard of somebody else: not one of the police. */
  hired = false;
  /** On their way into a shop: where its door is, how far along the pavement, and what happens when they are in. */
  errand: { x: number; y: number; s: number; arrives: () => void } | null = null;
  /** Hangs about in an alley, or works somewhere. */
  hangs = false;
  /** Where they belong and look, and the spot close by they walk to now. `roams`: they walk about there. */
  home: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    tx: number;
    ty: number;
    roams: boolean;
  } | null = null;
  ring: Ring;
  constructor(
    readonly id: number,
    readonly look: Look,
    public block: BlockAt,
    readonly lane: number,
    /** Who they walk with: the leader, and which place beside or behind them. */
    public leader: Walker | null,
    readonly spot: number,
    ring: Ring,
  ) {
    this.ring = ring;
  }
  get kind(): Kind {
    return this.look.kind;
  }
}

/** How busy it is, compared with an ordinary street. Downtown you wade through the crowd. */
const CROWD: Record<ZoneName, number> = {
  downtown: 7,
  "leisure-coast": 4.5,
  waterfront: 2.6,
  "poor-side": 2,
  "rich-side": 1.6,
  airport: 1,
  parks: 1,
  suburbs: 0.8,
  industry: 0.4,
  countryside: 0.12,
  // There are more people at work in the gardens than on the road.
  "ultra-rich": 0.3,
};
/** How busy it is over the day: the hour, and which part of everybody is outside. */
const DAY: readonly (readonly [hour: number, part: number])[] = [
  [0, 0.2],
  [3, 0.05],
  [5, 0.08],
  [7, 0.6],
  [8.5, 1],
  [10, 0.8],
  [12.5, 1.1],
  [15, 0.9],
  [17.5, 1.15],
  [20, 0.8],
  [22, 0.4],
  [24, 0.2],
];
/** Where people go out: there it stays busy until late. */
const LATE = new Set<ZoneName>(["downtown", "leisure-coast"]);
export function outside(hour: number, zone: ZoneName): number {
  let k = 0;
  while (k < DAY.length - 2 && (DAY[k + 1]?.[0] ?? 24) <= hour) k++;
  const [[h0, p0], [h1, p1]] = [DAY[k] as [number, number], DAY[k + 1] as [number, number]];
  const part = p0 + ((p1 - p0) * (hour - h0)) / (h1 - h0);
  const late = LATE.has(zone) ? (hour > 19 ? 0.55 : hour < 4 ? 0.55 - hour * 0.12 : 0) : 0;
  return Math.max(part, late);
}

export class People {
  walkers: Walker[] = [];
  /** How hard it rains, from 0 to 1. */
  wet = 0;
  private readonly rings = new Map<string, Ring>();
  private near: BlockAt[] = [];
  /** Blocks that came near and have no people yet, with the area that had them already. See `Flow.enough`. */
  private due = new Map<BlockAt, readonly Area[]>();
  private area: readonly Area[] = [];
  /** Which part of everybody there is room for. */
  private thin = 1;
  private guests = 0;
  private readonly out = new Set<number>();
  private readonly rng: Rng;
  private readonly seed: number;
  private ticks = 0;

  constructor(private readonly flow: Flow) {
    this.seed = hash(flow.city.thingSeed, 95, 1, 1);
    this.rng = new Rng(this.seed, 96);
  }

  clear() {
    this.walkers = [];
    this.area = [];
    this.out.clear();
    this.due.clear();
    this.near = [];
  }

  /** Somebody looks at another part of the city now. */
  look() {
    if (this.flow.walkers <= 0) {
      // A city without people still has police.
      const duty = this.walkers.filter((w) => w.duty);
      if (this.walkers.length > duty.length || this.due.size > 0) this.clear();
      this.walkers = duty;
      return;
    }
    const { finder, view } = this.flow;
    const before = this.area;
    const area = wider(view, ROUND);
    this.area = area;
    const blocks = together(area, (a) => finder.blocksIn(a.x0, a.y0, a.x1, a.y1));
    blocks.sort((a, b) => a.island - b.island || a.block - b.block);
    this.near = blocks;
    this.walkers = this.walkers.filter((w) => {
      // An officer at a closed bridge stands there before anybody sees it.
      if (w.duty || within(area, w.x, w.y, 12)) return true;
      this.drop(w);
      return false;
    });
    this.thin = Math.min(1, MOST / 1.1 / Math.max(1, this.expected()));
    this.due = new Map(blocks.map((b) => [b, this.due.get(b) ?? before]));
    this.bring();
    // Whoever hangs about in the alleys, late at night too.
    const alleys = alleysOf(this.flow.city);
    for (const p of together(area, (a) => alleys.near(a.x0, a.y0, a.x1, a.y1).people)) {
      if (this.out.has(p.id) || within(before, p.x, p.y) || !within(area, p.x, p.y)) continue;
      this.settle(p, ALLEY_FOLK[p.who], false);
    }
    const { hour, works } = this.flow;
    for (const p of together(area, (a) => works.near(a.x0, a.y0, a.x1, a.y1).crew)) {
      if (this.out.has(p.id) || within(before, p.x, p.y)) continue;
      if (p.day !== (hour >= 7 && hour < 19) && (p.day || p.who === "guard")) continue;
      const w = this.settle(p, YARD_FOLK[p.who], p.who !== "lasher" && p.who !== "welder");
      if (w) w.low = p.floor;
    }
  }
  /** The blocks that came near get their people: all of them, or as many as there is time for now. */
  bring() {
    // From high up there are none. Who comes down again finds the blocks that still wait.
    if (this.flow.walkers <= 0) return;
    for (const [b, before] of this.due) {
      this.due.delete(b);
      this.populate(b, before);
      if (this.flow.enough()) return;
    }
  }
  /** Whether somebody with this number stands at their work now. */
  at(id: number): boolean {
    const w = this.walkers.find((o) => o.id === id);
    return w?.state === "stand";
  }
  /** Puts somebody where they belong. */
  private settle(
    p: { id: number; x: number; y: number; dx: number; dy: number },
    kind: Kind,
    roams: boolean,
  ): Walker | null {
    const { id, x, y, dx, dy } = p;
    const w = this.join(x, y, lookOf(kind, hash(this.seed, id, 8, 0)), id, 600);
    if (!w) return null;
    const home = { x, y, dx, dy, tx: x, ty: y, roams };
    const left = roams ? this.rng.next() * 8 : Infinity;
    Object.assign(w, { state: "stand", left, hangs: true, dx, dy, home });
    this.out.add(id);
    return w;
  }
  /** Another spot a few steps away, for who walks about at their work. */
  private stroll(w: Walker) {
    const { home, look, low } = w;
    if (!home?.roams) return;
    const far = look.item === "none" ? 2.5 : 6;
    const [x, y] = [
      home.x + (this.rng.next() * 2 - 1) * far,
      home.y + (this.rng.next() * 2 - 1) * far,
    ];
    w.left = 2 + this.rng.next() * 7;
    const { works } = this.flow;
    // Both the spot and the way there have to be free.
    const free = [0.25, 0.5, 0.75, 1].every((t) =>
      works.isClear(w.x + (x - w.x) * t, w.y + (y - w.y) * t, 0.6),
    );
    if (!free || Math.abs((this.flow.hollows.at(x, y)?.z ?? 0) - low) > 0.5) return;
    [home.tx, home.ty] = [x, y];
    w.state = "back";
  }

  /** How many people belong in the area when nobody counts them. */
  private expected(): number {
    let sum = 0;
    const spot = { x: 0, y: 0 };
    for (const b of this.near) {
      const much = this.muchOf(b) / this.thin;
      if (much <= 0) continue;
      const { line } = this.ringOf(b, 1);
      for (let s = PLACE / 2; s < line.long; s += PLACE) {
        line.locate(s, spot);
        if (within(this.area, spot.x, spot.y)) sum += much * TOGETHER;
      }
    }
    return sum;
  }
  /** How many people there are on average for one place. */
  private muchOf(b: BlockAt): number {
    const busy = CROWD[b.zone] * outside(this.flow.hour, b.zone);
    return Math.min(8, (this.flow.walkers * busy * PLACE * this.thin) / 1000);
  }

  private drop(w: Walker) {
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    this.out.delete(w.id);
  }

  private ringOf(b: BlockAt, lane: number): Ring {
    const key = `${b.island}:${b.block}:${lane}`;
    const old = this.rings.get(key);
    if (old) return old;
    const off = Math.min(LANES[lane] as number, this.flow.city.pavement * 0.8);
    // Where no streets are they walk on the path that goes round the island. It is narrow: they all keep to the middle.
    const [walk] = this.flow.city.islands[b.island]?.walks ?? [];
    let shape: Poly = walk ? outline(walk) : inset(b.shape, () => off);
    if (shape.x.length < 3) shape = b.shape;
    const line = new Line([...shape.x, shape.x[0] as number], [...shape.y, shape.y[0] as number]);
    const ring = { line, zebras: walk ? [] : this.zebrasOf(b, line) };
    this.rings.set(key, ring);
    return ring;
  }

  /** The zebras at the corners of a block, as they are painted on the road. */
  private zebrasOf(b: BlockAt, line: Line): Zebra[] {
    const { x, y, tag } = b.shape;
    const n = x.length;
    const out: Zebra[] = [];
    const edge = (i: number): [number, number, number] => {
      const j = (i + 1) % n;
      const [ex, ey] = [(x[j] as number) - (x[i] as number), (y[j] as number) - (y[i] as number)];
      const len = Math.hypot(ex, ey) || 1;
      return [ex / len, ey / len, len];
    };
    for (let i = 0; i < n; i++) {
      const road = tag[i] as number;
      if (road === ROAD.none || road === ROAD.highway) continue;
      const [ux, uy, len] = edge(i);
      if (len < 30) continue;
      const [px, py] = edge((i - 1 + n) % n);
      const [qx, qy] = edge((i + 1) % n);
      const wide = this.flow.city.widths[road] as number;
      const spots: number[] = [];
      const { city } = this.flow;
      const ground = city.islands[b.island] as (typeof city.islands)[0];
      const [first, last] = zebraShift(ground.blocks, city.widths, b.block, i);
      if (px * ux + py * uy < 0.85) spots.push(2.8 + first);
      if (qx * ux + qy * uy < 0.85) spots.push(len - 2.8 - last);
      for (const d of spots) {
        const [kx, ky] = [(x[i] as number) + ux * d, (y[i] as number) + uy * d];
        // Over the road is to the other side of the edge than the block.
        const [ox, oy] = [uy, -ux];
        const to = this.flow.finder.blockAt(kx + ox * (wide + 1.2), ky + oy * (wide + 1.2));
        if (!to || to === b) continue;
        const over = new Line(
          [kx - ox * 0.4, kx + ox * (wide + 0.4)],
          [ky - oy * 0.4, ky + oy * (wide + 0.4)],
        );
        out.push({ line: over, at: line.nearest(kx, ky).s, to });
      }
    }
    return out;
  }

  /** Everybody that belongs on a block. `hidden`: only out of this view. */
  private populate(b: BlockAt, hidden: readonly Area[]) {
    const much = this.muchOf(b);
    if (much <= 0) return;
    const ring = this.ringOf(b, 1);
    const places = Math.floor(ring.line.long / PLACE);
    for (let k = 0; k < places; k++) {
      for (let n = 0; n < much && this.walkers.length < MOST; n++) {
        this.enter(b, k, n, much - n, hidden);
      }
    }
  }

  /** Number `n` of the people of one place. */
  private enter(
    b: BlockAt,
    place: number,
    n: number,
    much: number,
    hidden: readonly Area[],
  ): boolean {
    const id = ((b.island * 65_536 + b.block) * 256 + (place & 255)) * 8 + n;
    if (this.out.has(id)) return false;
    const roll = (k: number) => unit(hash(this.seed, k, id, 0));
    if (roll(1) >= much) return false;
    const kind = kindFor(b.zone, this.flow.hour, this.wet, hash(this.seed, 2, id, 0));
    if (!kind) return false;
    const lane = Math.floor(roll(3) * LANES.length);
    const ring = this.ringOf(b, lane);
    if (ring.line.long < 30) return false;
    const spot = { x: 0, y: 0 };
    const way = roll(4) < 0.5 ? 1 : -1;
    const s = (((place + roll(5)) * PLACE) % ring.line.long) + (kind.pace > 0 ? 0 : 6);
    ring.line.locate(s % ring.line.long, spot);
    if (within(hidden, spot.x, spot.y) || !within(this.area, spot.x, spot.y)) return false;
    let leader: Walker | null = null;
    for (let k = 0; k < kind.group; k++) {
      const look = lookOf(kind, hash(this.seed, 6, id, k));
      // A tour guide is followed by tourists.
      if (kind.name === "guide" && k > 0) {
        Object.assign(look, { item: "camera", head: k % 2 ? "sunhat" : "cap", top: look.thing });
      }
      const w: Walker = new Walker(k === 0 ? id : -id * 8 - k, look, b, lane, leader, k, ring);
      w.way = way;
      w.s = s % ring.line.long;
      if (kind.pace === 0) w.state = "stand";
      [w.x, w.y, w.px, w.py] = [spot.x, spot.y, spot.x, spot.y];
      this.walkers.push(w);
      if (k === 0) leader = w;
    }
    this.out.add(id);
    return true;
  }

  /** Somebody who was not on the pavement: out of a car, or a medic. Null when no block is close. */
  join(x: number, y: number, look: Look, id = -1e12 - ++this.guests, far = 60): Walker | null {
    const block = this.blockBy(x, y, far);
    if (!block) return null;
    const lane = Math.floor(look.dice * LANES.length);
    const w = new Walker(id, look, block, lane, null, 0, this.ringOf(block, lane));
    [w.x, w.y, w.px, w.py] = [x, y, x, y];
    w.s = w.ring.line.nearest(x, y).s;
    w.state = "back";
    this.walkers.push(w);
    return w;
  }
  /**
   * Two officers on the pavement there, who walk beside each other (decision 567), the way that leads to `to`. Null: there is no
   * pavement close enough, or somebody would see them appear.
   */
  pair(x: number, y: number, looks: readonly [Look, Look], to: Spot): [Walker, Walker] | null {
    const block = this.blockBy(x, y, 30);
    const ring = block && this.ringOf(block, 1);
    if (!ring || ring.line.long < 60) return null;
    const { s } = ring.line.nearest(x, y);
    const at = { x: 0, y: 0 };
    ring.line.locate(s, at);
    if (within(this.flow.view, at.x, at.y, 6)) return null;
    const [tx, ty] = ring.line.way(s);
    const way = tx * (to.x - at.x) + ty * (to.y - at.y) >= 0 ? 1 : -1;
    const make = (look: Look, leader: Walker | null) => {
      const w = new Walker(-1e12 - ++this.guests, look, block, 1, leader, leader ? 1 : 0, ring);
      Object.assign(w, { ...at, px: at.x, py: at.y, s, way, duty: true, state: "walk" });
      this.walkers.push(w);
      return w;
    };
    const first = make(looks[0], null);
    return [first, make(looks[1], first)];
  }
  /** Whatever they do now: from here on somebody else moves them. */
  serves(w: Walker) {
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    Object.assign(w, { crossing: null, zebra: null, state: "work", v: 0, foe: null });
  }
  /** The block they are on, or the closest one that is no more than so many metres off. */
  private blockBy(x: number, y: number, far: number): BlockAt | null {
    let [block, least] = [this.flow.finder.blockAt(x, y) ?? null, Infinity];
    // Step by step further away: out at sea the closest one can be a kilometre off.
    for (let reach = Math.min(far, 250); !block; reach = Math.min(far, reach * 2)) {
      for (const b of this.flow.finder.blocksIn(x - reach, y - reach, x + reach, y + reach)) {
        const { off } = this.ringOf(b, 0).line.nearest(x, y);
        if (off < least) [block, least] = [b, off];
      }
      if (reach >= far) break;
    }
    return block;
  }
  /** Off a ship, on another island than where they got on: to the pavement there, and on with their day. */
  lands(w: Walker) {
    const block = this.blockBy(w.x, w.y, 500);
    if (block) this.onto(w, block);
  }
  /** Somebody runs out of a door there, away from what is that way behind them. See `play/callers.ts`. */
  bursts(x: number, y: number, look: Look, dx: number, dy: number, long: number): Walker | null {
    const w = this.join(x, y, look, undefined, 40);
    if (w) this.scare(w, dx, dy, 1, long);
    return w;
  }
  /** Seconds until somebody who walks here can be in that door. Null: they do not get there without crossing a road. */
  reaches({ ring: { line }, s, kind }: Walker, x: number, y: number): number | null {
    const door = line.nearest(x, y);
    if (door.off > NEAR_DOOR) return null;
    const on = Math.abs(door.s - s);
    return Math.min(on, line.long - on) / kind.pace + door.off / Math.min(TO_DOOR, briskOf(kind));
  }
  /** Where somebody turns off the pavement to that door. Null: there is no pavement close enough. */
  turnOff(x: number, y: number): { x: number; y: number } | null {
    const block = this.blockBy(x, y, 40);
    if (!block) return null;
    const { line } = this.ringOf(block, 1);
    const { s, off } = line.nearest(x, y);
    if (off > NEAR_DOOR) return null;
    const spot = { x: 0, y: 0 };
    line.locate(s, spot);
    return spot;
  }
  /**
   * Somebody comes walking along the pavement from where nobody sees them, and is in that door in so many seconds. Null: from
   * there somebody would see them appear.
   */
  comes(x: number, y: number, look: Look, seconds: number): Walker | null {
    const block = this.blockBy(x, y, 40);
    if (!block) return null;
    const lane = Math.floor(look.dice * LANES.length);
    const ring = this.ringOf(block, lane);
    const { line } = ring;
    const door = line.nearest(x, y);
    const left = seconds - door.off / Math.min(TO_DOOR, briskOf(look.kind));
    const far = look.kind.pace * (0.9 + look.dice * 0.2) * left;
    // The short way round the block, or they would arrive from the other side.
    if (door.off > NEAR_DOOR || left < 1 || far > line.long * 0.45) return null;
    const spot = { x: 0, y: 0 };
    for (const way of [1, -1] as const) {
      const s = (door.s - way * far + line.long) % line.long;
      line.locate(s, spot);
      if (within(this.flow.view, spot.x, spot.y, 4) || !within(this.area, spot.x, spot.y)) continue;
      const w = new Walker(-1e12 - ++this.guests, look, block, lane, null, 0, ring);
      [w.x, w.y, w.px, w.py] = [spot.x, spot.y, spot.x, spot.y];
      [w.s, w.way] = [s, way];
      this.walkers.push(w);
      return w;
    }
    return null;
  }
  /** They go on to that door, and in. Then nobody on the street sees them any more. */
  sends(w: Walker, x: number, y: number, arrives: () => void) {
    const { line } = w.ring;
    const { s } = line.nearest(x, y);
    w.way = (s - w.s + line.long) % line.long < line.long / 2 ? 1 : -1;
    w.errand = { x, y, s, arrives };
  }
  /** Runs a few metres that way, and then on over the pavement. */
  away(w: Walker, dx: number, dy: number, seconds: number) {
    const fast = 4 * (w.kind.quick ?? 1);
    [w.state, w.round] = ["flee", false];
    w.left = seconds;
    [w.dx, w.dy, w.vx, w.vy] = [dx, dy, dx * fast, dy * fast];
  }
  /** Stands still with a phone and looks at who it is about, until `hangUp`. */
  phones(w: Walker, about: { x: number; y: number }) {
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    const [dx, dy] = [about.x - w.x, about.y - w.y];
    const far = Math.hypot(dx, dy) || 1;
    Object.assign(w, { crossing: null, zebra: null, state: "call", v: 0 });
    [w.dx, w.dy] = [dx / far, dy / far];
  }
  /** On with their day. */
  hangUp(w: Walker) {
    this.calm(w);
  }
  leave(w: Walker) {
    this.drop(w);
    this.walkers = this.walkers.filter((o) => o !== w);
  }
  /** Back on their feet. */
  revive(w: Walker) {
    w.hurt = false;
    w.left = 0.5;
  }

  /** Those who are on the road, so cars see them. */
  mark() {
    for (const w of this.walkers) {
      if (ON_ROAD.has(w.state)) this.flow.crowd.add(w.x, w.y, BODY + 0.1, w, w.low);
    }
  }

  step() {
    this.ticks++;
    const empty = this.flow.walkers <= 0;
    if (!empty && this.ticks % 20 === 0) this.refill();
    if (!empty) this.dodge();
    for (const w of this.walkers) this.move(w);
  }

  private refill() {
    const { view } = this.flow;
    // As it gets late people go home, but never before your eyes.
    if (this.ticks % 100 === 0) {
      this.thin = Math.min(1, MOST / 1.1 / Math.max(1, this.expected()));
      let spare = this.walkers.length - this.expected() * this.thin * 1.15 - 8;
      this.walkers = this.walkers.filter((w) => {
        const stays =
          w.leader || w.hurt || w.hangs || BUSY.has(w.state) || within(view, w.x, w.y, 4);
        // Who walks a beat goes home when the police say so.
        if (spare <= 0 || stays || w.duty || w.errand || w.kind.group > 1) return true;
        spare--;
        this.drop(w);
        return false;
      });
    }
    for (let k = 0; k < 24 && this.near.length > 0 && this.walkers.length < MOST; k++) {
      const b = this.near[this.rng.int(this.near.length)] as BlockAt;
      const much = this.muchOf(b);
      const places = Math.floor(this.ringOf(b, 1).line.long / PLACE);
      if (much <= 0 || places === 0) continue;
      const n = this.rng.int(Math.ceil(much));
      this.enter(b, this.rng.int(places), n, much - n, view);
    }
  }

  private move(w: Walker) {
    [w.px, w.py, w.pz] = [w.x, w.y, w.z];
    w.paid = Math.max(0, w.paid - TICK);
    // Only who left the pavement can end up in a storm drain. Inside, the street is not what they stand on.
    if (!w.indoors && (w.low !== 0 || OFF_KERB.has(w.state))) {
      const under = this.flow.hollows.at(w.x, w.y);
      const over = w.low > -1.5 && this.flow.decks.over(w.x, w.y);
      // Who got out of a car on a highway on legs stays up there.
      const high =
        w.low > 0.1 &&
        this.flow.highways.surfaces(w.x, w.y).find((s) => Math.abs(s.z - w.low) < 1.2);
      // And who stands on the deck of a ship too.
      const deck = w.low > 1 ? (this.deckAt?.(w.x, w.y, w.low) ?? null) : null;
      const street = under && !over ? Math.min(0, under.z) : 0;
      const to = high ? high.z : (deck ?? street);
      w.low += Math.max(-0.9, Math.min(0.5, to - w.low));
    }
    switch (w.state) {
      case "fly":
        return this.fly(w);
      case "lie":
        w.left -= TICK;
        if (w.hurt || w.left > 0) return;
        if (w.duty) {
          Object.assign(w, { state: "work", foe: null, z: 0, v: 0 });
          return;
        }
        // Up again, and whoever did it is still there.
        if (w.foe && this.reacts(w)) return;
        w.phoning = w.look.dice < 0.25;
        return this.calm(w);
      case "work":
        return;
      case "call":
        w.v = 0;
        return;
      case "fight":
        // An officer who aims: that is up to the police.
        if (w.duty) return;
        return this.fight(w);
      case "dodge":
      case "flee":
        return this.run(w);
      case "back":
        return this.goBack(w);
      case "stand":
        w.v = 0;
        w.left -= TICK;
        // Whoever stares keeps looking at them.
        if (w.foe && !w.dazed) this.faces(w, w.foe.hero);
        if (w.left > 0) return;
        if (w.dazed) {
          w.dazed = false;
          if (w.duty) {
            [w.state, w.foe] = ["work", null];
            return;
          }
          // They looked at who hit them. What now depends on who they are.
          if (!w.foe || !this.reacts(w)) this.scare(w, -w.dx, -w.dy, 1);
          return;
        }
        w.foe = null;
        if (w.home) this.stroll(w);
        else if (w.kind.pace > 0) w.state = "walk";
        return;
      case "wait":
        return this.wait(w);
      case "cross":
        return this.cross(w);
      default:
        return w.leader ? this.along(w, w.leader) : this.walk(w);
    }
  }

  private walk(w: Walker) {
    const { line, zebras } = w.ring;
    const { pace, stops } = w.kind;
    w.v = pace * (0.9 + w.look.dice * 0.2);
    const before = w.s;
    w.s += w.v * w.way * TICK;
    w.steps += w.v * TICK;
    if (w.errand) {
      const on = Math.abs(w.errand.s - w.s);
      // Right before the door, so they turn to it.
      if (Math.min(on, line.long - on) < w.v * TICK + 0.05) {
        w.state = "back";
        return;
      }
    }
    if (stops && !w.errand && this.rng.next() < (stops[1] * TICK) / 60) {
      w.state = "stand";
      w.left = stops[0] * (0.6 + this.rng.next() * 0.8);
      // Mostly to look in a window: away from the road.
      [w.dx, w.dy] = [-w.dy * w.way, w.dx * w.way];
      return;
    }
    for (const z of w.errand ? [] : zebras) {
      const passed = (z.at - before) * (z.at - w.s) <= 0;
      // In a crowd fewer of them, or no car would ever get through.
      if (!passed || this.rng.next() > (CROWD[w.block.zone] > 2 ? 0.2 : 0.4)) continue;
      w.zebra = z;
      w.crossing = this.askFor(w, z);
      if (!w.crossing) continue;
      w.state = "wait";
      w.left = 25;
      return;
    }
    if (w.s < 0) w.s += line.long;
    if (w.s >= line.long) w.s -= line.long;
    const spot = { x: 0, y: 0 };
    line.locate(w.s, spot);
    this.head(w, spot.x, spot.y);
  }

  /** Goes to a spot and looks that way. */
  private head(w: Walker, x: number, y: number) {
    const [dx, dy] = [x - w.x, y - w.y];
    const far = Math.hypot(dx, dy);
    if (far > 0.02) {
      const [tx, ty] = [w.dx * 0.6 + (dx / far) * 0.4, w.dy * 0.6 + (dy / far) * 0.4];
      const len = Math.hypot(tx, ty) || 1;
      [w.dx, w.dy] = [tx / len, ty / len];
    }
    [w.x, w.y] = [x, y];
  }

  /** Beside or behind the one they walk with. */
  private along(w: Walker, leader: Walker) {
    const row = w.kind.name === "conga" || w.kind.name === "guide";
    const [back, side] = row
      ? [w.spot * 1.05, w.kind.name === "guide" ? (w.spot % 2 ? 0.5 : -0.5) : 0]
      : [w.spot === 2 ? 0.7 : 0.05, w.spot === 1 ? 0.85 : -0.45];
    const [x, y] = [
      leader.x - leader.dx * back - leader.dy * side,
      leader.y - leader.dy * back + leader.dx * side,
    ];
    if (leader.state === "fly" || leader.state === "lie") {
      w.v = 0;
      [w.dx, w.dy] = [leader.x - w.x, leader.y - w.y];
      const len = Math.hypot(w.dx, w.dy) || 1;
      [w.dx, w.dy] = [w.dx / len, w.dy / len];
      return;
    }
    const [ex, ey] = [x - w.x, y - w.y];
    const far = Math.hypot(ex, ey);
    const most = Math.max(leader.v * 1.5, 1.6) * TICK;
    const go = Math.min(1, most / (far || 1));
    w.v = leader.v;
    w.steps += Math.min(far, most);
    [w.x, w.y] = [w.x + ex * go, w.y + ey * go];
    if (leader.v > 0.1 || far > 0.6) [w.dx, w.dy] = [leader.dx, leader.dy];
  }

  private askFor(w: Walker, z: Zebra): Crossing | null {
    const [mx, my] = [
      ((z.line.x[0] as number) + (z.line.x[1] as number)) / 2,
      ((z.line.y[0] as number) + (z.line.y[1] as number)) / 2,
    ];
    for (const junction of this.flow.roads.junctionsIn(mx - 60, my - 60, mx + 60, my + 60)) {
      if ((junction.x - mx) ** 2 + (junction.y - my) ** 2 > (junction.reach + 4) ** 2) continue;
      const arm = this.flow.roads.onJunction(junction, mx, my);
      if (!arm) continue;
      const own = { from: 0, to: z.line.long, out: `walker ${w.id}` };
      return { junction, arm, line: z.line, ...own, granted: false, since: Infinity };
    }
    return null;
  }

  private wait(w: Walker) {
    const { crossing: c, zebra: z } = w;
    w.v = 0;
    w.left -= TICK;
    if (!c || !z || w.left <= 0) {
      [w.crossing, w.zebra, w.state] = [null, null, "walk"];
      return;
    }
    const [tx, ty] = z.line.way(1);
    [w.dx, w.dy] = [tx, ty];
    const now = this.flow.now;
    if (c.since === Infinity) c.since = now;
    if (c.junction.lit) {
      const { light, left } = lightOf(c.junction, c.arm.group, now);
      // Cars there have green, or will have it before you are over.
      if (light !== "red" || left < (z.line.long / briskOf(w.kind)) * 0.8) return;
    }
    // On the zebra it counts from the kerb.
    const s = w.s;
    w.s = 0;
    if (this.flow.junctions.ask(w, c, now)) {
      w.state = "cross";
      return;
    }
    w.s = s;
  }

  private cross(w: Walker) {
    const { zebra: z, crossing: c } = w;
    if (!z || !c) return this.calm(w);
    w.v = briskOf(w.kind);
    w.s += w.v * TICK;
    w.steps += w.v * TICK;
    const spot = { x: 0, y: 0 };
    z.line.locate(Math.min(w.s, z.line.long), spot);
    // From where they stood they come onto the middle of the zebra bit by bit.
    const pull = Math.min(1, w.s / 3 + 0.12);
    this.head(w, w.x + (spot.x - w.x) * pull, w.y + (spot.y - w.y) * pull);
    if (w.s < z.line.long) return;
    this.flow.junctions.leave(w, c);
    [w.crossing, w.zebra] = [null, null];
    this.onto(w, z.to);
  }

  /** Walks on round another block, from where they are. */
  private onto(w: Walker, b: BlockAt) {
    w.block = b;
    w.ring = this.ringOf(b, w.lane);
    w.s = w.ring.line.nearest(w.x, w.y).s;
    w.way = this.rng.next() < 0.5 ? 1 : -1;
    w.state = "back";
  }

  /** Straight to the pavement, and on. */
  private goBack(w: Walker) {
    const { home } = w;
    if (home) {
      const [dx, dy] = [home.tx - w.x, home.ty - w.y];
      const far = Math.hypot(dx, dy);
      w.v = far > 12 ? 2.4 : w.kind.pace * 0.75;
      if (far < 0.25) {
        [w.state, w.v, w.dx, w.dy] = ["stand", 0, home.dx, home.dy];
        w.left = home.roams ? 3 + this.rng.next() * 9 : Infinity;
        return;
      }
      const go = Math.min(1, (w.v * TICK) / far);
      w.steps += w.v * TICK;
      this.head(w, w.x + dx * go, w.y + dy * go);
      return;
    }
    if (w.errand) return this.goesIn(w, w.errand);
    const { s, off } = w.ring.line.nearest(w.x, w.y);
    const spot = { x: 0, y: 0 };
    w.ring.line.locate(s, spot);
    w.v = Math.min(1.8, briskOf(w.kind));
    if (off < 0.3) {
      w.s = s;
      w.state = w.kind.pace > 0 ? "walk" : "stand";
      return;
    }
    const go = Math.min(1, (w.v * TICK) / off);
    w.steps += w.v * TICK;
    this.head(w, w.x + (spot.x - w.x) * go, w.y + (spot.y - w.y) * go);
  }

  /** The last bit, to the door and in. */
  private goesIn(w: Walker, { x, y, arrives }: NonNullable<Walker["errand"]>) {
    const [dx, dy] = [x - w.x, y - w.y];
    const far = Math.hypot(dx, dy);
    w.v = Math.min(TO_DOOR, briskOf(w.kind));
    const move = w.v * TICK;
    if (far > move) {
      w.steps += move;
      this.head(w, w.x + (dx / far) * move, w.y + (dy / far) * move);
      return;
    }
    w.errand = null;
    this.leave(w);
    arrives();
  }

  private calm(w: Walker) {
    w.errand = null;
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra, w.z, w.v] = [null, null, 0, 0];
    const here = this.flow.finder.blockAt(w.x, w.y);
    if (here && here !== w.block) this.onto(w, here);
    w.state = "back";
  }

  // --- When somebody hurts them ---

  /** One of them hits back. Whoever keeps the town knows what that does. */
  onBlow: ((w: Walker, foe: Foe) => void) | null = null;
  /** How high the deck of a ship is that somebody stands on, who is as high as `h`. Null: there is none. */
  deckAt: ((x: number, y: number, h: number) => number | null) | null = null;
  /** Somebody gets hurt, however little. `vx, vy`: which way it came. */
  onHurt: ((w: Walker, vx: number, vy: number) => void) | null = null;
  /** Keeps somebody who walks across the street out of walls and cars. */
  keepOut: ((w: Walker) => void) | null = null;
  /** Where to go first when cars stand in between, apart from `but`. Null: straight on. */
  detour: ((w: Walker, to: Spot, but: Ride | null) => Spot | null) | null = null;

  /** Somebody gets out of their car because of this one, and goes for them or for the car they sit in. */
  provoke(w: Walker, foe: Foe) {
    const rage = 12 + w.look.dice * 6;
    Object.assign(w, { foe, state: "fight", rage, rests: 0.5, v: 0, vx: 0, vy: 0 });
  }
  /** They stare, or go after who did it. False: neither, so they run or go on with their day. */
  private reacts(w: Walker): boolean {
    const { foe } = w;
    const temper = temperOf(w.look);
    const near = foe?.fair && Math.hypot(foe.hero.x - w.x, foe.hero.y - w.y) < LOSES;
    const runs = temper === "runs" || (temper === "fights" && foe && !dares(w.look, foe.threat));
    if (!foe || !near || runs) {
      w.foe = null;
      return false;
    }
    if (temper === "stares") Object.assign(w, { state: "stand", v: 0, left: 3 + w.look.dice * 3 });
    else Object.assign(w, { state: "fight", rage: 9 + w.look.dice * 6, rests: 0.3 });
    // Somebody blind has no idea where that came from (feedback 173).
    if (temper === "fights" && toolOf(w.look) === "cane") this.anyWay(w);
    return true;
  }
  private anyWay(w: Walker) {
    const turn = this.rng.next() * Math.PI * 2;
    [w.dx, w.dy] = [Math.cos(turn), Math.sin(turn)];
  }
  /** Somebody blind: straight on as fast as they can, with the cane round and round, whoever is there. */
  private flails(w: Walker) {
    const { foe } = w;
    w.rage -= TICK;
    w.rests = Math.max(0, w.rests - TICK);
    if (!foe || w.rage <= 0) {
      w.foe = null;
      this.calm(w);
      return;
    }
    const { reach, every } = BRAWLS.cane;
    const [x, y] = [w.x, w.y];
    w.v = BLINDLY;
    [w.x, w.y] = [x + w.dx * w.v * TICK, y + w.dy * w.v * TICK];
    w.steps += w.v * TICK;
    this.keepOut?.(w);
    // Something is in the way. They only feel that, so any other way will do.
    if (Math.hypot(w.x - x, w.y - y) < w.v * TICK * 0.6) this.anyWay(w);
    if (w.rests > 0) return;
    w.rests = every * (0.85 + 0.3 * this.rng.next());
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, this.flow.now];
    const level = Math.abs(foe.hero.h - w.low) < 1;
    const far = Math.hypot(foe.hero.x - w.x, foe.hero.y - w.y);
    if (foe.fair && level && far <= reach) this.onBlow?.(w, foe);
  }
  private faces(w: Walker, { x, y }: { x: number; y: number }): number {
    const [dx, dy] = [x - w.x, y - w.y];
    const far = Math.hypot(dx, dy) || 1;
    [w.dx, w.dy] = [dx / far, dy / far];
    return far;
  }
  /** After them, until they are close enough, and then blow after blow. */
  private fight(w: Walker) {
    if (toolOf(w.look) === "cane") return this.flails(w);
    const { foe } = w;
    w.rage -= TICK;
    w.rests = Math.max(0, w.rests - TICK);
    const ride = foe?.sitsIn ?? null;
    const side = ride && sideOf(w, ride);
    const far = side ? this.faces(w, side) : foe ? this.faces(w, foe.hero) : Infinity;
    const level = foe !== null && Math.abs(foe.hero.h - w.low) < 1;
    if (!(foe?.fair || ride) || !level || w.rage <= 0 || far > LOSES) {
      w.foe = null;
      this.calm(w);
      return;
    }
    if (ride && Math.hypot(ride.vx, ride.vy) > OUTRUN) {
      // Nobody runs after a car. They shout at it, and that is over soon.
      [w.v, w.rage] = [0, w.rage - 2 * TICK];
      return;
    }
    // You took something better in your hands: most of them think again.
    if (!dares(w.look, foe.threat)) {
      const { x, y } = foe.hero;
      w.foe = null;
      this.scare(w, w.x - x, w.y - y, far);
      return;
    }
    const { reach, every, aims } = BRAWLS[toolOf(w.look)];
    // Nobody is slower than that, or they would never get there.
    const fast = CHASES * Math.max(0.55, w.kind.quick ?? 1);
    const goal = side && aims === undefined ? side : (ride ?? foe.hero);
    // Round the cars in between, and nobody shoots into one of those.
    const past = far > reach || aims !== undefined ? this.detour?.(w, goal, ride) : null;
    if (past) w.v = Math.min(fast, this.faces(w, past) / TICK);
    else w.v = far > reach * 0.85 ? Math.min(fast, (far - reach * 0.7) / TICK) : 0;
    w.x += w.dx * w.v * TICK;
    w.y += w.dy * w.v * TICK;
    w.steps += w.v * TICK;
    if (w.v > 0) this.keepOut?.(w);
    if (past || far > reach || w.rests > 0) return;
    w.rests = every * (0.85 + 0.3 * this.rng.next());
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, this.flow.now];
    this.onBlow?.(w, foe);
  }

  private run(w: Walker) {
    w.left -= TICK;
    if (w.round && w.state === "flee") this.corners(w);
    const [x, y] = [w.x + w.vx * TICK, w.y + w.vy * TICK];
    w.v = Math.hypot(w.vx, w.vy);
    w.steps += w.v * TICK;
    this.head(w, x, y);
    if (w.left <= 0) this.calm(w);
  }
  /** On along the pavement, and round the corner with it. */
  private corners(w: Walker) {
    const { line } = w.ring;
    const fast = Math.hypot(w.vx, w.vy);
    w.s = (w.s + fast * TICK * w.way + line.long) % line.long;
    const to = { x: 0, y: 0 };
    line.locate((w.s + AHEAD * w.way + line.long) % line.long, to);
    const [dx, dy] = [to.x - w.x, to.y - w.y];
    const far = Math.hypot(dx, dy);
    if (far > 0.05) [w.vx, w.vy] = [(dx / far) * fast, (dy / far) * fast];
  }

  /**
   * Moves who flies on for so many seconds, and lets them bounce off what stands there. Gives back how fast they
   * ran into it. The town knows what stands where: see `play/solid.ts`.
   */
  glide = (w: Walker, dt: number): number => {
    [w.x, w.y] = [w.x + w.vx * dt, w.y + w.vy * dt];
    return 0;
  };
  /** Somebody who flies knocks this one over: for who shows it. */
  onClash: ((o: Walker, vx: number, vy: number) => void) | null = null;
  /** Who flies into others takes them along. Hard enough, and both need an ambulance. */
  private topple(w: Walker) {
    const v = Math.hypot(w.vx, w.vy);
    if (v < 4 || w.z > 1.3) return;
    for (const o of this.walkers) {
      if (o === w || o.state === "fly" || o.state === "lie" || o.state === "work") continue;
      if (Math.abs(o.x - w.x) > 0.9 || Math.abs(o.y - w.y) > 0.9) continue;
      if (Math.abs(o.low - w.low) > 1) continue;
      const soft = w.soft || v < CLASH;
      const [vx, vy] = [w.vx, w.vy];
      this.hit(o, vx, vy, soft);
      if (!soft) w.hurt = true;
      this.onClash?.(o, vx, vy);
      // One at a time: the next step they are slower.
      [w.vx, w.vy] = [vx * KEEPS, vy * KEEPS];
      return;
    }
  }
  private fly(w: Walker) {
    // Against a wall that fast nobody gets up by themselves.
    if (this.glide(w, TICK) > CRASH && !w.soft) w.hurt = true;
    this.topple(w);
    if (w.z > 0 || w.vz > 0) {
      w.z = Math.max(0, w.z + w.vz * TICK - (GRAVITY * TICK * TICK) / 2);
      w.vz -= GRAVITY * TICK;
      return;
    }
    // Sliding over the ground until it stops.
    const v = Math.hypot(w.vx, w.vy);
    const next = Math.max(0, v - 0.7 * GRAVITY * TICK);
    w.v = next;
    [w.vx, w.vy] = v > 0 ? [(w.vx * next) / v, (w.vy * next) / v] : [0, 0];
    if (next > 0) return;
    w.state = "lie";
    w.since = this.flow.now;
    w.left = 2.6 + w.look.dice * 1.6;
  }

  /**
   * A car hit them. They fly in an arc and slide on. After a soft hit they get up a bit later, after a hard
   * one they stay down. Says whether it counts. `blow`: it was somebody, not a car. Then they fall however slow
   * it was, and this says whether they stay down.
   */
  hit(w: Walker, vx: number, vy: number, soft = false, blow: boolean | null = null): boolean {
    const v = Math.hypot(vx, vy);
    if (w.state === "fly" || w.state === "lie" || (blow === null && v < 3)) return false;
    this.onHurt?.(w, vx, vy);
    w.hurt = blow ?? (v >= HARD && !soft);
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra] = [null, null];
    // Never further than about 25 metres, or they are off the screen.
    const throwIt = Math.min(0.8, 16 / v);
    w.dazed = false;
    w.soft = soft;
    w.state = "fly";
    [w.vx, w.vy, w.vz] = [vx * throwIt, vy * throwIt, Math.min(6, 0.3 * v)];
    w.z = 0.01;
    const counts = w.paid <= 0;
    w.paid = 20;
    this.alarm(w.x, w.y, 12, 0, "blow");
    return counts;
  }

  /** A blow that does not knock them over: they stand there for a moment, and then they run. */
  stagger(w: Walker, dx: number, dy: number, seconds: number) {
    if (w.state === "fly" || w.state === "lie") return;
    this.onHurt?.(w, dx, dy);
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra] = [null, null];
    Object.assign(w, { state: "stand", left: seconds, v: 0, dazed: true });
    // A step back, and they look at who did it.
    [w.x, w.y] = [w.x + dx * 0.18, w.y + dy * 0.18];
    [w.dx, w.dy] = [-dx, -dy];
    for (const o of this.walkers) {
      if (o === w || o.dazed || o.foe || (o.state !== "walk" && o.state !== "stand")) continue;
      const [ex, ey] = [o.x - w.x, o.y - w.y];
      const far = Math.hypot(ex, ey);
      if (far < 5) this.minds(o, ex, ey, far, "blow");
    }
  }
  /** Something bad happens to somebody else, close enough to notice. What this one does then depends on who they are. */
  private minds(
    w: Walker,
    dx: number,
    dy: number,
    d: number,
    what: Trouble,
    long = 0,
    foe: Foe | null = null,
  ) {
    const near = d < (what === "blow" ? BESIDE : IN_IT);
    const does = reactionTo(w.look, what, near, foe?.fair ? foe.threat : null);
    if (does === "runs") {
      this.scare(w, dx, dy, d, long);
      return;
    }
    // Who runs already or is on the phone goes on with that.
    if (w.state !== "walk" && w.state !== "stand" && w.state !== "wait") return;
    if (does === "fights" && foe) {
      this.provoke(w, foe);
      return;
    }
    w.state = "stand";
    w.v = 0;
    w.left = does === "freezes" ? 4 + w.look.dice * 4 : 2 + w.look.dice * 2;
    [w.dx, w.dy] = [-dx / (d || 1), -dy / (d || 1)];
  }

  /** They are on fire and run, away from where it came from. */
  panic(w: Walker, dx: number, dy: number) {
    if (w.state === "fly" || w.state === "lie") return;
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra] = [null, null];
    this.scare(w, dx, dy, Math.hypot(dx, dy));
  }

  /**
   * Something bad happens here: whoever is close runs away or keeps still, and further off they look. `long`: that many seconds
   * more than usual. `foe`: who did it, for who is brave enough.
   */
  alarm(
    x: number,
    y: number,
    far: number,
    long = 0,
    what: Trouble = "blast",
    foe: Foe | null = null,
  ) {
    for (const w of this.walkers) {
      if (w.duty || w.state === "fly" || w.state === "lie" || w.state === "cross") continue;
      const [dx, dy] = [w.x - x, w.y - y];
      const d = Math.hypot(dx, dy);
      // A medic goes on with their work, until it is right beside them. When it is quiet they come back for it.
      if (w.state === "work" && d > far) continue;
      // Too angry, or still finding out what happened to them.
      if (w.state === "fight" || w.foe) continue;
      if (d > far * 1.6 || w.kind.name === "statue") continue;
      if (d > far) {
        if (w.state !== "walk" || what === "blow") continue;
        w.state = "stand";
        w.left = 2 + w.look.dice * 2;
        [w.dx, w.dy] = [-dx / (d || 1), -dy / (d || 1)];
        continue;
      }
      if (w.state === "work") {
        if (what !== "blow" || d < BESIDE) this.scare(w, dx, dy, d, long);
      } else this.minds(w, dx, dy, d, what, long, foe);
    }
  }
  /** Runs away. `dx, dy`: from what scared them to where they are, `d` metres. */
  private scare(w: Walker, dx: number, dy: number, d: number, long = 0) {
    [w.dazed, w.errand] = [false, null];
    const fast = (4.2 + w.look.dice * 0.8) * (w.kind.quick ?? 1);
    if (w.home) {
      // No pavement here: straight away from it, and back when it is over.
      this.away(w, dx / (d || 1), dy / (d || 1), 1.6 + w.look.dice * 1.2);
      return;
    }
    // Along the pavement, the way that leads away from it.
    const { s } = w.ring.line.nearest(w.x, w.y);
    const [tx, ty] = w.ring.line.way(s);
    const on = tx * dx + ty * dy >= 0 ? 1 : -1;
    [w.way, w.s, w.state] = [on, s, "flee"];
    w.left = 1.6 + w.look.dice * 1.2 + long;
    // The longer it lasts, the more corners there are.
    w.round = long > 0;
    [w.vx, w.vy] = [tx * on * fast, ty * on * fast];
  }

  /**
   * Whoever stands in the way of something fast jumps aside, if they see it in time: see `noticed`. A horn they always hear,
   * also of a car that only crawls.
   */
  private dodge() {
    for (const o of this.flow.others) {
      const { who: car } = o;
      const { horns } = car;
      if (car.v < 5 && !horns) continue;
      for (const w of this.walkers) {
        if (w.state === "fly" || w.state === "lie" || w.state === "dodge") continue;
        if (w.state === "work" || w.duty) continue;
        const [dx, dy] = [w.x - o.x, w.y - o.y];
        const ahead = dx * car.dx + dy * car.dy;
        if (ahead < 0 || ahead > car.v * 1.1 + (horns ? HORN : 3)) continue;
        const side = dy * car.dx - dx * car.dy;
        if (Math.abs(side) > o.r + 0.9) continue;
        // One throw per person and car, not one every step.
        const roll = unit(hash(this.seed, 40, w.id, Math.floor(this.flow.now / 3)));
        const { quick = 1, nimble } = w.kind;
        if (!nimble && !horns && ahead - o.r > car.v * noticed(roll) * quick) continue;
        const to = side >= 0 ? 1 : -1;
        const fast = nimble ? 7 : 5 * quick;
        if (w.crossing) this.flow.junctions.leave(w, w.crossing);
        [w.crossing, w.zebra] = [null, null];
        w.state = "dodge";
        // Until they are out of the way, and no longer than it takes to see what comes next.
        w.left = Math.max(0.5, Math.min(1, (o.r + 0.9 - Math.abs(side)) / fast));
        [w.vx, w.vy] = [-car.dy * to * fast, car.dx * to * fast];
      }
    }
  }

  /** Pushes somebody on foot out of the people around them, and them a bit aside. */
  bump(
    x: number,
    y: number,
    r: number,
    run: boolean,
  ): { x: number; y: number; bumped: Walker | null } {
    let bumped: Walker | null = null;
    for (const w of this.walkers) {
      if (w.state === "fly" || w.state === "lie") continue;
      const [dx, dy] = [w.x - x, w.y - y];
      const far = Math.hypot(dx, dy);
      const room = r + BODY;
      if (far >= room || far < 1e-4) continue;
      const [nx, ny] = [dx / far, dy / far];
      const deep = room - far;
      // Most of the push goes to them, so nobody can lock you in.
      w.x += nx * deep * 0.8;
      w.y += ny * deep * 0.8;
      x -= nx * deep * 0.2;
      y -= ny * deep * 0.2;
      bumped = w;
      if (w.state !== "walk" && w.state !== "stand" && w.state !== "back") continue;
      if (run) {
        w.state = "dodge";
        w.left = 0.35;
        [w.vx, w.vy] = [nx * 3, ny * 3];
      } else if (w.state !== "back") w.state = "back";
    }
    return { x, y, bumped };
  }
}
