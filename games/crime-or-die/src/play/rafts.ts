/**
 * Parts of a wooden pier that came fully loose from the land (feedback 305 and 306). They stay whole and float away with the wind, you
 * can stand on them, and a boat pushes them aside or breaks another piece off. The numbers come from
 * docs/crime-or-die/research/55-wind-that-turns.md. No screen.
 */
import type { Wind } from "../drive/boat";
import { type Box, collide, STEP } from "../drive/car";
import { hash, hashText, unit } from "../map/index";
import { cornersOf, isOn, type Plank, RIM } from "../traffic/planks";
import { outward } from "./afloat";
import type { Floating, Rider } from "./vessel";

const { abs, atan2, cos, exp, hypot, max, min, PI, sin } = Math;

/** Which part of the speed of the wind it goes, and how many radians to one side of it. */
const [DRIFTS, OFF] = [0.02, (5 * PI) / 180] as const;
/** How soon it goes along, and how much sooner for every metre per second that it is off: water stops something this blunt fast. */
const [TAKES, STOPS] = [0.25, 0.35] as const;
/** The fastest it turns by itself, in radians per second, and the fastest at all. */
const [TURNS, MOST_SPIN] = [0.006, 0.4] as const;
/** Kilos of a square metre, with its beams. */
const WEIGHS = 160;
/** Steps between two looks at the shore, and the most metres that it pushes one back each time. */
const [LOOKS, SHOVE] = [6, 0.3] as const;
/** The most in one town. With more of them the smallest one falls apart. */
export const MOST_RAFTS = 24;
/** Metres from its edge that a boat still counts as tied to it. */
const TIED = 1.6;

type Wet = (x: number, y: number) => boolean;
export interface Pose {
  x: number;
  y: number;
  dir: number;
}

export class Raft implements Floating {
  readonly planks = new Map<string, Plank>();
  /** The middle of it, on the pier that it came from. */
  private readonly ox: number;
  private readonly oy: number;
  /** Where that middle is now, and how far it turned since. */
  x: number;
  y: number;
  dir = 0;
  vx = 0;
  vy = 0;
  spin = 0;
  /** Kilos, and metres from its middle to its furthest corner. */
  readonly mass: number;
  readonly far: number;
  /** Its corners that nothing hangs on, on the pier that it came from. */
  private readonly rim: readonly (readonly [number, number])[];
  private readonly rolls: number;

  /** `id`: its number on the wire. `stamp`: another one for everything that it was ever made of. */
  constructor(
    readonly id: number,
    readonly stamp: number,
    all: readonly Plank[],
  ) {
    for (const p of all) this.planks.set(p.key, p);
    this.ox = all.reduce((n, p) => n + p.x, 0) / all.length;
    this.oy = all.reduce((n, p) => n + p.y, 0) / all.length;
    [this.x, this.y] = [this.ox, this.oy];
    const corners = all
      .filter((p) => p.joins.length < 4 || p.joins.some((o) => !this.planks.has(o.key)))
      .flatMap((p) => cornersOf(p));
    // Two pieces side by side share theirs.
    this.rim = corners.filter(
      ([x, y], k) => corners.findIndex(([i, j]) => hypot(i - x, j - y) < 0.4) === k,
    );
    this.far = max(...corners.map(([x, y]) => hypot(x - this.ox, y - this.oy)));
    this.rolls = unit(hash(hashText(all[0]?.key ?? ""), 3, 1, 305));
    this.mass = max(500, WEIGHS * all.reduce((n, p) => n + p.long * p.wide, 0));
  }
  get way(): number {
    return this.dir;
  }

  /** From the pier that it came from to where it is now, and back. */
  toMap(px: number, py: number): [number, number] {
    const [c, s, ex, ey] = [cos(this.dir), sin(this.dir), px - this.ox, py - this.oy];
    return [this.x + c * ex - s * ey, this.y + s * ex + c * ey];
  }
  toOwn(x: number, y: number): [number, number] {
    const [c, s, ex, ey] = [cos(this.dir), sin(this.dir), x - this.x, y - this.y];
    return [this.ox + ex * c + ey * s, this.oy + ey * c - ex * s];
  }
  /** The piece of it that lies there now. `more`: metres round it. */
  at(x: number, y: number, more = 0): Plank | null {
    if (hypot(x - this.x, y - this.y) > this.far + more) return null;
    const [px, py] = this.toOwn(x, y);
    for (const p of this.planks.values()) if (isOn(p, px, py, more)) return p;
    return null;
  }
  /** One of its pieces as something to run into. */
  boxOf(p: Plank): Box {
    const [x, y] = this.toMap(p.x, p.y);
    const [rx, ry] = [x - this.x, y - this.y];
    return {
      ...{ x, y, dir: atan2(p.dy, p.dx) + this.dir, long: p.long, wide: p.wide },
      ...{ vx: this.vx - this.spin * ry, vy: this.vy + this.spin * rx, spin: this.spin },
      mass: this.mass,
    };
  }
  /** The same planks somewhere else, as it was told or as it was saved. */
  place({ x, y, dir }: Pose): this {
    [this.x, this.y, this.dir] = [x, y, dir];
    return this;
  }
  /** Where whoever stands on it goes, now that it moved on from `was`. */
  carry(was: Pose, riders: Iterable<Rider>) {
    const now = { x: this.x, y: this.y, dir: this.dir };
    const [c, s] = [cos(now.dir - was.dir), sin(now.dir - was.dir)];
    for (const r of riders) {
      const [ex, ey] = [r.x - was.x, r.y - was.y];
      const [x, y] = [now.x + ex * c - ey * s, now.y + ex * s + ey * c];
      if (r.px !== undefined && r.py !== undefined) [r.px, r.py] = [r.px + x - r.x, r.py + y - r.y];
      [r.x, r.y] = [x, y];
      const { dx, dy } = r;
      if (dx !== undefined && dy !== undefined) [r.dx, r.dy] = [dx * c - dy * s, dx * s + dy * c];
      if (r.dir !== undefined) r.dir += now.dir - was.dir;
    }
  }

  /** One step of `dt` seconds with the wind. */
  drifts([wx, wy]: Wind, dt: number) {
    const by = this.rolls < 0.5 ? OFF : -OFF;
    const [c, s] = [cos(by) * DRIFTS, sin(by) * DRIFTS];
    const goal = [wx * c - wy * s, wx * s + wy * c] as const;
    const off = hypot(goal[0] - this.vx, goal[1] - this.vy);
    const soon = 1 - exp(-dt * (TAKES + STOPS * off));
    this.vx += (goal[0] - this.vx) * soon;
    this.vy += (goal[1] - this.vy) * soon;
    const turns = (this.rolls - 0.5) * 2 * TURNS * min(1, hypot(wx, wy) / 3);
    this.spin += (turns - this.spin) * (1 - exp(-dt * (TAKES + abs(this.spin) * 3)));
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.dir += this.spin * dt;
  }
  /** What stops it: the shore, and everything that still stands in the water. */
  bank(wet: Wet) {
    const { mass } = this;
    const turns = this.heft(mass);
    for (const [px, py] of this.rim) {
      const [x, y] = this.toMap(px, py);
      if (wet(x, y)) continue;
      const [ox, oy] = [x - this.x, y - this.y];
      const far = hypot(ox, oy) || 1;
      const [nx, ny] = outward(wet, x, y) ?? [-ox / far, -oy / far];
      let deep = 0;
      while (deep < SHOVE && !wet(x + nx * deep, y + ny * deep)) deep += 0.05;
      [this.x, this.y] = [this.x + nx * deep, this.y + ny * deep];
      const into = (this.vx - this.spin * oy) * nx + (this.vy + this.spin * ox) * ny;
      if (into < 0) this.pushed(ox, oy, nx, ny, (-1.1 * into) / this.gives(ox, oy, nx, ny, turns));
    }
  }
  /** How hard it is to turn. */
  private heft(mass: number): number {
    return (mass * (this.far * this.far + 1)) / 3;
  }
  private gives(ox: number, oy: number, nx: number, ny: number, turns: number): number {
    return 1 / this.mass + (ox * ny - oy * nx) ** 2 / turns;
  }
  /** A push of so much at a spot, counted from its middle. */
  private pushed(ox: number, oy: number, nx: number, ny: number, much: number) {
    const { mass } = this;
    this.vx += (nx * much) / mass;
    this.vy += (ny * much) / mass;
    const spin = this.spin + ((ox * ny - oy * nx) * much) / this.heft(mass);
    this.spin = max(-MOST_SPIN, min(MOST_SPIN, spin));
  }
  /** A boat runs into it, and both give way. Says how hard, in metres per second. */
  meets(b: Box): number {
    const reach = hypot(b.long, b.wide) / 2;
    if (hypot(b.x - this.x, b.y - this.y) > this.far + reach) return 0;
    const [px, py] = this.toOwn(b.x, b.y);
    let hard = 0;
    for (const p of this.planks.values()) {
      if (hypot(p.x - px, p.y - py) > reach + hypot(p.long, p.wide) / 2) continue;
      const box = this.boxOf(p);
      const was = { ...box };
      const hit = collide(b, box);
      const [mx, my] = [box.x - was.x, box.y - was.y];
      if (mx === 0 && my === 0 && hit === 0) continue;
      hard = max(hard, hit);
      [this.x, this.y] = [this.x + mx, this.y + my];
      const [jx, jy] = [(box.vx - was.vx) * this.mass, (box.vy - was.vy) * this.mass];
      const much = hypot(jx, jy);
      if (much > 0) this.pushed(was.x - this.x, was.y - this.y, jx / much, jy / much, much);
    }
    return hard;
  }
  /** Its pieces that still hang together, now that some of them are gone. */
  parts(): Plank[][] {
    const out: Plank[][] = [];
    const seen = new Set<Plank>();
    for (const first of this.planks.values()) {
      if (seen.has(first)) continue;
      const part = new Set([first]);
      for (const p of part) for (const o of p.joins) if (this.planks.has(o.key)) part.add(o);
      for (const p of part) seen.add(p);
      out.push([...part]);
    }
    return out;
  }
  /** The same planks and the same moves, for a part of it. */
  splitOff(id: number, stamp: number, part: readonly Plank[]): Raft {
    const own = new Raft(id, stamp, part);
    const [x, y] = this.toMap(own.ox, own.oy);
    const [rx, ry] = [x - this.x, y - this.y];
    own.place({ x, y, dir: this.dir });
    Object.assign(own, { vx: this.vx - this.spin * ry, vy: this.vy + this.spin * rx });
    own.spin = this.spin;
    return own;
  }
}

/** All of them in a town. */
export class Rafts {
  readonly all: Raft[] = [];
  /** The names of all pieces that ever floated away: there only the posts still stand. */
  readonly floated = new Set<string>();
  private steps = 0;
  private made = 0;
  /** Counts on with everything that comes loose or falls apart. Two bytes on the wire, and never 0. */
  stamps = 0;

  private next(): [id: number, stamp: number] {
    this.stamps = (this.stamps % 65535) + 1;
    do this.made = (this.made % 65535) + 1;
    while (this.all.some((r) => r.id === this.made));
    return [this.made, this.stamps];
  }
  /** On a page: the owner's device says that there is one, or that it is made of something else now. */
  comes(id: number, stamp: number, part: readonly Plank[], at: Pose): Raft {
    const old = this.all.find((r) => r.id === id);
    if (old) this.drop(old);
    const raft = new Raft(id, stamp, part).place(at);
    for (const p of part) this.floated.add(p.key);
    this.all.push(raft);
    return raft;
  }
  /** A part of a pier comes loose. */
  launch(part: readonly Plank[], at: Pose | null = null): Raft {
    const raft = new Raft(...this.next(), part);
    if (at) raft.place(at);
    for (const p of part) this.floated.add(p.key);
    this.all.push(raft);
    return raft;
  }
  /** The one that this piece is a part of. */
  of(key: string): Raft | null {
    return this.all.find((r) => r.planks.has(key)) ?? null;
  }
  /** The one below a spot, for who is as high as a pier. */
  under(x: number, y: number, h = 0): Raft | null {
    if (this.all.length === 0 || h > 0.6 || h < -2) return null;
    return this.all.find((r) => r.at(x, y)) ?? null;
  }
  /** The piece below a spot. */
  plankAt(x: number, y: number): { raft: Raft; plank: Plank } | null {
    for (const raft of this.all) {
      const plank = raft.at(x, y);
      if (plank) return { raft, plank };
    }
    return null;
  }
  near(x: number, y: number, far: number): boolean {
    return this.all.some((r) => hypot(r.x - x, r.y - y) < r.far + far);
  }
  /** A piece breaks off. The rest can fall apart into more of them, and those are given back. */
  loses(key: string): Raft[] {
    const raft = this.of(key);
    if (!raft) return [];
    raft.planks.delete(key);
    this.drop(raft);
    // The biggest one keeps the number, so whoever stands there hardly notices.
    const parts = raft.parts().sort((a, b) => b.length - a.length);
    return parts.map((part, k) => {
      const [id, stamp] = this.next();
      const own = raft.splitOff(k === 0 ? raft.id : id, stamp, part);
      this.all.push(own);
      return own;
    });
  }
  drop(raft: Raft) {
    const at = this.all.indexOf(raft);
    if (at >= 0) this.all.splice(at, 1);
  }
  /** That piece stands in its pier again, so it does not float around as well. */
  back(key: string) {
    this.floated.delete(key);
    const raft = this.of(key);
    if (raft) this.drop(raft);
  }

  /** One step for all of them. `wind`: what they feel at a spot. `boats`: those that steer themselves, so only the raft gives way. */
  step(wet: Wet, wind: (x: number, y: number) => Wind, boats: readonly Box[]) {
    this.steps++;
    this.all.forEach((raft, k) => {
      raft.drifts(wind(raft.x, raft.y), STEP);
      for (const b of boats) raft.meets({ ...b });
      if ((this.steps + k) % LOOKS !== 0) return;
      const others = this.all.filter(
        (o) => o !== raft && hypot(o.x - raft.x, o.y - raft.y) < o.far + raft.far + 2,
      );
      raft.bank(others.length === 0 ? wet : (x, y) => wet(x, y) && !others.some((o) => o.at(x, y)));
    });
  }
}

/** Round a boat: its ends, its corners, and along its sides. */
const EDGE = [
  ...[-1, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j] as const)),
  ...[-0.5, 0, 0.5].flatMap((i) => [-1, 1].map((j) => [i, j] as const)),
] as const;
/** Spots round it, so many metres outside of its hull. */
function roundOf(b: Box, more: number): [number, number][] {
  const [c, s] = [cos(b.dir), sin(b.dir)];
  return EDGE.map(([i, j]) => {
    const [a, d] = [i * (b.long / 2 + more * abs(i)), j * (b.wide / 2 + more * abs(j))];
    return [b.x + c * a - s * d, b.y + s * a + c * d];
  });
}
/** Whether a boat was tied to one of these pieces, and nothing else is as close. `holds`: something that still stands is there. */
export function hangsOn(b: Box, part: readonly Plank[], holds: Wet): boolean {
  let on = false;
  for (const [x, y] of roundOf(b, TIED)) {
    if (part.some((p) => isOn(p, x, y, RIM))) on = true;
    else if (holds(x, y)) return false;
  }
  return on;
}
/** Whether one of them floats against a boat that lies there. */
export const leansOn = (b: Box, raft: Raft): boolean =>
  hypot(b.x - raft.x, b.y - raft.y) < raft.far + b.long &&
  roundOf(b, 0).some(([x, y]) => raft.at(x, y) !== null);
