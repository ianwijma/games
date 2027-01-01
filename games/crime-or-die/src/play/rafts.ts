/**
 * Wooden piers that break, and the parts of them that came fully loose from the land (feedback 305 and 306). A piece breaks with what stands
 * on it. What nothing holds to the land any more stays whole and floats away with the wind, you can stand on it, and a boat pushes it aside
 * or breaks another piece off. The numbers come from docs/crime-or-die/research/55-wind-that-turns.md. How a pier is cut in pieces is in
 * `traffic/planks.ts`. No screen.
 */
import type { Wind } from "../drive/boat";
import { type Box, collide, STEP, speedOf } from "../drive/car";
import { LEE } from "../drive/drift";
import { isBoat } from "../drive/vehicles";
import { hash, hashText, unit } from "../map/num";
import { cornersOf, isOn, type Plank, RIM } from "../traffic/planks";
import { boxOfRound, outward } from "./afloat";
import { SWIMS } from "./effects";
import type { Guest } from "./guest";
import type { Loose } from "./loose";
import { boxOfKerb } from "./nearby";
import type { Town } from "./town";
import { clamp, SMASHED } from "./town/rubble";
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
/** Metres per second from which a boat breaks a pier: slower it only bumps against it, however heavy it is. */
const PLOUGHS = 2.2;

type Spot = { x: number; y: number };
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

/**
 * All of them in a town, and how a pier breaks.
 *
 * A page replaces `splinter`, `hangsLoose` and `comesOff`. So the rules in here ask for those by way of the town, as everybody else does.
 */
export class Rafts {
  readonly all: Raft[] = [];
  /** The names of all pieces that ever floated away: there only the posts still stand. */
  readonly floated = new Set<string>();
  private steps = 0;
  private made = 0;
  /** Counts on with everything that comes loose or falls apart. Two bytes on the wire, and never 0. */
  stamps = 0;
  /** What of a pier stays whatever happens: a hatch to a safehouse, and where somebody buys boats. */
  sturdy: readonly Spot[] | null = null;
  /** Those of this step, and where each was before it. */
  readonly rafted: { raft: Raft; was: Pose }[] = [];

  constructor(protected readonly town: Town) {}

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
    return this.all.some((r) => Math.hypot(r.x - x, r.y - y) < r.far + far);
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

  /** They all move on. `wind`: what they feel at a spot. `boats`: those that steer themselves, so only the raft gives way. */
  drift(wet: Wet, wind: (x: number, y: number) => Wind, boats: readonly Box[]) {
    this.steps++;
    this.all.forEach((raft, k) => {
      raft.drifts(wind(raft.x, raft.y), STEP);
      for (const b of boats) raft.meets({ ...b });
      if ((this.steps + k) % LOOKS !== 0) return;
      const others = this.all.filter(
        (o) => o !== raft && Math.hypot(o.x - raft.x, o.y - raft.y) < o.far + raft.far + 2,
      );
      raft.bank(others.length === 0 ? wet : (x, y) => wet(x, y) && !others.some((o) => o.at(x, y)));
    });
  }

  // --- How a pier breaks (row 469) ---

  isSturdy(p: Plank): boolean {
    const { town } = this;
    this.sturdy ??= [
      ...town.waterDoors,
      ...town.dealers.all.flatMap((d) => (d.what === "dock" && d.foot ? [d.foot] : [])),
    ];
    return this.sturdy.some((o) => isOn(p, o.x, o.y, 1.4));
  }
  /** A piece of a pier breaks, with what stands on it. Whoever stands there falls in the water. */
  splinter(p: Plank, vx: number, vy: number, by: Guest | null) {
    const { town } = this;
    const { stands, flow } = town;
    const { x, y, key } = p;
    if (stands.taken.has(key)) {
      const raft = this.of(key);
      if (!raft) return;
      // It floats somewhere else by now.
      const [mx, my] = raft.toMap(x, y);
      town.rubble(by, "pier", SMASHED.pier, mx, my);
      town.show({ kind: "shatter", x: mx, y: my, h: 0, vx, vy, made: "boards" });
      town.flash("plunge", mx, my);
      town.systems.rafts.comesOff(key);
      return;
    }
    town.rubble(by, "pier", SMASHED.pier, x, y);
    stands.take(key, x, y);
    town.show({ kind: "shatter", x, y, h: 0, vx, vy, made: "boards" });
    town.flash("plunge", x, y);
    for (const k of stands.kerbsNear(x, y)) {
      if (k.what !== "car" && !stands.taken.has(k.key) && isOn(p, k.x, k.y)) {
        stands.take(k.key, k.x, k.y);
      }
    }
    for (const w of [...flow.people.walkers]) {
      if (Math.abs(w.low) > 1 || !isOn(p, w.x, w.y)) continue;
      flow.people.leave(w);
      town.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
    }
    town.systems.rafts.hangsLoose(p);
  }
  /** What nothing holds to the land any more floats away (feedback 305). Only the device of the owner says so. */
  hangsLoose(p: Plank) {
    for (const part of this.town.ground.planks.loosenedBy(p)) {
      // What stays whatever happens stands on posts that hold the rest too.
      if (!part.some((o) => this.isSturdy(o))) this.castsOff(part);
    }
  }
  private castsOff(part: readonly Plank[]) {
    const { town } = this;
    const { stands, flow, ground } = town;
    this.launch(part);
    for (const { key, x, y } of part) stands.take(key, x, y);
    for (const p of part) {
      // The jolt throws over what stands on it.
      for (const k of stands.kerbsNear(p.x, p.y)) {
        if (k.what === "car" || stands.taken.has(k.key) || !isOn(p, k.x, k.y)) continue;
        stands.take(k.key, k.x, k.y);
        if (k.pole) town.show({ kind: "topple", x: k.x, y: k.y, h: k.h, vx: 1, vy: 1 });
      }
    }
    // And who walks there jumps off.
    for (const w of [...flow.people.walkers]) {
      if (Math.abs(w.low) > 1 || w.state === "lie" || !part.some((p) => isOn(p, w.x, w.y)))
        continue;
      flow.people.leave(w);
      town.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
    }
    // The boats that were tied to it float freely now (feedback 306).
    const holds = (x: number, y: number) => !ground.wet(x, y);
    const isNear = ({ x, y }: Spot) => this.near(x, y, 60);
    for (const k of stands.moored) {
      if (stands.taken.has(k.key) || !isNear(k)) continue;
      if (hangsOn(boxOfKerb(k, stands.vehicleAt(k)), part, holds)) town.unpark(k);
    }
    for (const c of town.loose) {
      if (c.moor?.rope === 0 && isNear(c) && hangsOn(c, part, holds)) town.slips(c);
    }
    while (this.all.length > MOST_RAFTS) {
      const [least] = [...this.all].sort((a, b) => a.planks.size - b.planks.size);
      if (!least) break;
      const { x, y } = least;
      town.show({ kind: "shatter", x, y, h: 0, vx: 0, vy: 0, made: "boards" });
      this.drop(least);
    }
  }
  /** A piece breaks off one that floats. What is left can be two of them. */
  comesOff(key: string) {
    this.loses(key);
  }
  /** One step for the parts of piers that float, with all that lies on them. */
  step() {
    const { town, rafted } = this;
    const { stands, sea, ground } = town;
    if (this.all.length === 0) return;
    rafted.length = 0;
    for (const raft of this.all) {
      rafted.push({ raft, was: { x: raft.x, y: raft.y, dir: raft.dir } });
    }
    const riders = rafted.map(({ raft }) => this.liesOn(raft));
    // Those that somebody steers say themselves where they are.
    const steered: Box[] = town.loose.filter((c) => isBoat(c) && town.driverOf(c));
    // And those on their round never give way.
    for (const { x, y, far } of this.all) {
      const reach = far + 20;
      const { rounds, time } = town.flow;
      for (const r of rounds.at(time, x - reach, y - reach, x + reach, y + reach)) {
        if (r.boat) steered.push(boxOfRound(r));
      }
    }
    this.drift(ground.wet, (x, y) => sea.windAt(x, y, LEE), steered);
    rafted.forEach(({ raft, was }, k) => {
      raft.carry(was, riders[k] ?? []);
    });
    // About once a second: against a boat at a pier, and then that one is loose too.
    if (town.now % 1 >= STEP) return;
    for (const k of stands.moored) {
      if (stands.taken.has(k.key) || !this.near(k.x, k.y, 40)) continue;
      const box = boxOfKerb(k, stands.vehicleAt(k));
      if (this.all.some((r) => leansOn(box, r))) town.unpark(k);
    }
  }
  /** What goes along with one because it lies there. Whoever plays does that on their own page: see `World.carried`. */
  private liesOn(raft: Raft): Rider[] {
    const { town } = this;
    const { mess, supplies, shells, flow } = town;
    const on = (o: Spot, h: number) => Math.abs(h) < 0.6 && raft.at(o.x, o.y) !== null;
    const cars = town.loose.filter((c) => !isBoat(c) && !town.driverOf(c) && on(c, c.h));
    return [
      ...[...mess.stains, ...shells.pools, ...supplies.all].filter((o) => on(o, o.h)),
      ...flow.people.walkers.filter((w) => on(w, w.low)),
      ...cars,
    ];
  }
  /** A boat goes through the pieces it hits, when it is heavy and fast enough. Those that hold stop it, as a quay does. */
  ploughs(car: Loose, driver: Guest) {
    const { town } = this;
    const { planks } = town.ground;
    const tonnes = car.mass / 1000;
    if (speedOf(car) < PLOUGHS) return;
    const adrift = this.near(car.x, car.y, car.long / 2 + 2);
    if (!adrift && planks.near(car.x, car.y, car.long / 2 + 2).length === 0) return;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const [rows, cols] = [Math.ceil(car.long / 1.4), Math.ceil(car.wide / 1.2)];
    for (let i = 0; i <= rows; i++) {
      const a = 0.5 - i / rows;
      // Its bow is narrow.
      const half = a > 0.2 ? 0.5 - (a - 0.2) * 1.3 : 0.5;
      for (let j = 0; j <= cols; j++) {
        const [along, side] = [a * car.long, (j / cols - 0.5) * 2 * half * car.wide];
        // A metre further: what is dry is known by the metre, so the pier would stop it before it hits the pier.
        const v = speedOf(car);
        const on = Math.max(1.2 / Math.max(v, 1), STEP * 2);
        const x = car.x + c * along - s * side + car.vx * on;
        const y = car.y + s * along + c * side + car.vy * on;
        const floats = adrift ? this.plankAt(x, y) : null;
        const p = floats?.plank ?? planks.at(x, y);
        // One that floats gives way, and that takes a part of the blow.
        const gives = floats ? floats.raft.mass / (floats.raft.mass + car.mass) : 1;
        const energy = 0.5 * tonnes * v * v * gives;
        if (!p || p.holds > energy || v < PLOUGHS) continue;
        if (!floats && (planks.isAshore(p) || this.isSturdy(p))) continue;
        town.systems.rafts.splinter(p, car.vx * 0.5, car.vy * 0.5, driver);
        const part = p.holds / energy;
        const keeps = 1 - clamp(0.45 / (tonnes + 3) + part * 0.3, 0.005, 0.4);
        [car.vx, car.vy] = [car.vx * keeps, car.vy * keeps];
        car.damage = Math.min(100, car.damage + clamp(part * 10 + 8 / (tonnes + 2), 0.1, 12));
        driver.shake = Math.min(0.35, driver.shake + 0.1);
      }
    }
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
