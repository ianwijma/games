/**
 * The people on the pavement near the camera. Everybody walks round a block, looks in a window now and
 * then, and crosses at a zebra when there is time. They jump away from a car that comes at them, run from
 * danger, and fly through the air when they are hit. They always get up again.
 */
import {
  type BlockAt,
  hash,
  inset,
  type Poly,
  Rng,
  ROAD,
  THINGS,
  unit,
  type ZoneName,
} from "../map/index";
import type { Area, Flow } from "./flow";
import { type Kind, kindFor, type Look, lookOf } from "./folk";
import { type Crossing, lightOf, type Mover } from "./junctions";
import { Line } from "./line";

/** Metres of kerb from one place for a person to the next. */
const PLACE = 11;
const MOST = 420;
const GRAVITY = 9.8;
const TICK = 0.1;
/** Metres from the kerb that people walk, one of these each. */
const LANES = [1.0, 1.6, 2.2];
const BODY = 0.35;

export type State = "walk" | "stand" | "wait" | "cross" | "dodge" | "flee" | "fly" | "lie" | "back";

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
  crossing: Crossing | null = null;
  zebra: Zebra | null = null;
  /** After a hit nobody pays for the same person for a while. */
  paid = 0;
  phoning = false;
  ring: Ring;
  constructor(
    readonly id: number,
    readonly look: Look,
    public block: BlockAt,
    readonly lane: number,
    /** Who they walk with: the leader, and which place beside or behind them. */
    readonly leader: Walker | null,
    readonly spot: number,
    ring: Ring,
  ) {
    this.ring = ring;
  }
  get kind(): Kind {
    return this.look.kind;
  }
}

const SPREAD = THINGS.find((t) => t.setting === "people")?.spread ?? {};
const crowdIn = (zone: ZoneName): number =>
  zone === "countryside" ? 0.12 : zone === "airport" ? 0.6 : (SPREAD[zone] ?? 0);

export class People {
  walkers: Walker[] = [];
  /** How hard it rains, from 0 to 1. */
  wet = 0;
  private readonly rings = new Map<string, Ring>();
  private near: BlockAt[] = [];
  private known = new Set<BlockAt>();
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
    this.known.clear();
    this.out.clear();
    this.near = [];
  }

  look(area: Area) {
    if (this.flow.walkers <= 0) {
      if (this.walkers.length > 0) this.clear();
      return;
    }
    const { finder } = this.flow;
    const blocks = [...finder.blocksIn(area.x0, area.y0, area.x1, area.y1)];
    blocks.sort((a, b) => a.island - b.island || a.block - b.block);
    this.near = blocks;
    const now = new Set(blocks);
    this.walkers = this.walkers.filter((w) => {
      if (now.has(w.block)) return true;
      this.drop(w);
      return false;
    });
    for (const b of blocks) if (!this.known.has(b)) this.populate(b, null);
    this.known = now;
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
    let shape: Poly = inset(b.shape, () => off);
    if (shape.x.length < 3) shape = b.shape;
    const line = new Line([...shape.x, shape.x[0] as number], [...shape.y, shape.y[0] as number]);
    const ring = { line, zebras: this.zebrasOf(b, line) };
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
      if (px * ux + py * uy < 0.85) spots.push(2.8);
      if (qx * ux + qy * uy < 0.85) spots.push(len - 2.8);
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
  private populate(b: BlockAt, hidden: Area | null) {
    const much = (this.flow.walkers * crowdIn(b.zone) * PLACE) / 1000;
    if (much <= 0) return;
    const ring = this.ringOf(b, 1);
    const places = Math.floor(ring.line.long / PLACE);
    for (let k = 0; k < places && this.walkers.length < MOST; k++) {
      this.enter(b, k, much, hidden);
    }
  }

  private enter(b: BlockAt, place: number, much: number, hidden: Area | null): boolean {
    const id = (b.island * 65_536 + b.block) * 256 + (place & 255);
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
    const inView = hidden && spot.x > hidden.x0 && spot.x < hidden.x1;
    if (hidden && inView && spot.y > hidden.y0 && spot.y < hidden.y1) return false;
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

  /** Those who are on the road, so cars see them. */
  mark() {
    for (const w of this.walkers) {
      if (w.state === "cross" || w.state === "lie" || w.state === "back" || w.state === "flee") {
        this.flow.crowd.add(w.x, w.y, BODY + 0.1, w);
      }
    }
  }

  step() {
    this.ticks++;
    if (this.flow.walkers <= 0) return;
    if (this.ticks % 20 === 0) this.refill();
    this.dodge();
    for (const w of this.walkers) this.move(w);
  }

  private refill() {
    const { view } = this.flow;
    for (let k = 0; k < 6 && this.near.length > 0 && this.walkers.length < MOST; k++) {
      const b = this.near[this.rng.int(this.near.length)] as BlockAt;
      const much = (this.flow.walkers * crowdIn(b.zone) * PLACE) / 1000;
      const places = Math.floor(this.ringOf(b, 1).line.long / PLACE);
      if (much > 0 && places > 0) this.enter(b, this.rng.int(places), much, view);
    }
  }

  private move(w: Walker) {
    [w.px, w.py, w.pz] = [w.x, w.y, w.z];
    w.paid = Math.max(0, w.paid - TICK);
    switch (w.state) {
      case "fly":
        return this.fly(w);
      case "lie":
        w.left -= TICK;
        if (w.left > 0) return;
        w.phoning = w.look.dice < 0.25;
        return this.calm(w);
      case "dodge":
      case "flee":
        return this.run(w);
      case "back":
        return this.goBack(w);
      case "stand":
        w.v = 0;
        w.left -= TICK;
        if (w.kind.pace > 0 && w.left <= 0) w.state = "walk";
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
    if (stops && this.rng.next() < (stops[1] * TICK) / 60) {
      w.state = "stand";
      w.left = stops[0] * (0.6 + this.rng.next() * 0.8);
      // Mostly to look in a window: away from the road.
      [w.dx, w.dy] = [-w.dy * w.way, w.dx * w.way];
      return;
    }
    for (const z of zebras) {
      const passed = (z.at - before) * (z.at - w.s) <= 0;
      if (!passed || this.rng.next() > 0.4) continue;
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
      if (light !== "red" || left < (z.line.long / 1.9) * 0.8) return;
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
    w.v = Math.max(1.9, Math.min(3, w.kind.pace));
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
    const { s, off } = w.ring.line.nearest(w.x, w.y);
    const spot = { x: 0, y: 0 };
    w.ring.line.locate(s, spot);
    w.v = 1.8;
    if (off < 0.3) {
      w.s = s;
      w.state = w.kind.pace > 0 ? "walk" : "stand";
      return;
    }
    const go = Math.min(1, (w.v * TICK) / off);
    w.steps += w.v * TICK;
    this.head(w, w.x + (spot.x - w.x) * go, w.y + (spot.y - w.y) * go);
  }

  private calm(w: Walker) {
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra, w.z, w.v] = [null, null, 0, 0];
    const here = this.flow.finder.blockAt(w.x, w.y);
    if (here && here !== w.block) this.onto(w, here);
    w.state = "back";
  }

  private run(w: Walker) {
    w.left -= TICK;
    const [x, y] = [w.x + w.vx * TICK, w.y + w.vy * TICK];
    w.v = Math.hypot(w.vx, w.vy);
    w.steps += w.v * TICK;
    this.head(w, x, y);
    if (w.left <= 0) this.calm(w);
  }

  private fly(w: Walker) {
    w.x += w.vx * TICK;
    w.y += w.vy * TICK;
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
    w.left = 2.6 + w.look.dice * 1.6;
  }

  /** A car hit them. They fly in an arc, slide on, and get up a bit later. Says whether it counts. */
  hit(w: Walker, vx: number, vy: number): boolean {
    const v = Math.hypot(vx, vy);
    if (w.state === "fly" || w.state === "lie" || v < 3) return false;
    if (w.crossing) this.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra] = [null, null];
    // Never further than about 25 metres, or they are off the screen.
    const throwIt = Math.min(0.8, 16 / v);
    w.state = "fly";
    [w.vx, w.vy, w.vz] = [vx * throwIt, vy * throwIt, Math.min(6, 0.3 * v)];
    w.z = 0.01;
    const counts = w.paid <= 0;
    w.paid = 20;
    this.alarm(w.x, w.y, 14);
    return counts;
  }

  /** Something bad happens here: whoever is close runs away, further off they look. */
  alarm(x: number, y: number, far: number) {
    for (const w of this.walkers) {
      if (w.state === "fly" || w.state === "lie" || w.state === "cross") continue;
      const [dx, dy] = [w.x - x, w.y - y];
      const d = Math.hypot(dx, dy);
      if (d > far * 1.6 || w.kind.name === "statue") continue;
      if (d > far) {
        if (w.state !== "walk") continue;
        w.state = "stand";
        w.left = 2 + w.look.dice * 2;
        [w.dx, w.dy] = [-dx / (d || 1), -dy / (d || 1)];
        continue;
      }
      const fast = 4.2 + w.look.dice * 0.8;
      // Along the pavement, the way that leads away from it.
      const { s } = w.ring.line.nearest(w.x, w.y);
      const [tx, ty] = w.ring.line.way(s);
      const on = tx * dx + ty * dy >= 0 ? 1 : -1;
      w.way = on;
      w.state = "flee";
      w.left = 1.6 + w.look.dice * 1.2;
      [w.vx, w.vy] = [tx * on * fast, ty * on * fast];
    }
  }

  /** Whoever stands in the way of something fast jumps aside. Some freeze. */
  private dodge() {
    for (const o of this.flow.others) {
      const { who: car } = o;
      if (car.v < 5) continue;
      for (const w of this.walkers) {
        if (w.state === "fly" || w.state === "lie" || w.state === "dodge") continue;
        const [dx, dy] = [w.x - o.x, w.y - o.y];
        const ahead = dx * car.dx + dy * car.dy;
        if (ahead < 0 || ahead > car.v * 1.1 + 3) continue;
        const side = dy * car.dx - dx * car.dy;
        if (Math.abs(side) > car.wide / 2 + 0.9) continue;
        // One throw per person and car, not one every step.
        const roll = unit(hash(this.seed, 40, w.id, Math.floor(this.flow.now / 3)));
        if (roll > 0.82 && !w.kind.nimble) continue;
        const to = side >= 0 ? 1 : -1;
        const fast = w.kind.nimble ? 7 : 5;
        if (w.crossing) this.flow.junctions.leave(w, w.crossing);
        [w.crossing, w.zebra] = [null, null];
        w.state = "dodge";
        w.left = 0.5;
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
