/**
 * What the police put on the road from heat 3 on: they close a bridge ahead of somebody with cars and spikes, and roll out
 * a spike strip in front of a car. One crossing always stays open (row 42). See docs/crime-or-die/police.md. No screen.
 */
import { speedOf } from "../drive/car";
import { colourOf, vehicleOf } from "../drive/vehicles";
import { hash } from "../map/num";
import { CREW, lookOf } from "../people/folk";
import { aheadOf } from "../traffic/ways";
import type { Branch } from "./branch";
import { carOf } from "./guest";
import type { Headquarters } from "./headquarters";
import { type Force, WAR } from "./law";
import { Patrol } from "./patrol";
import type { File } from "./policefile";

type Spot = { x: number; y: number };
/** Spikes across a road. Who drives over them has flat tyres. */
export interface Strip extends Spot {
  id: number;
  /** Which way they drive there. It lies square to that, `long` metres from one end to the other. */
  dir: number;
  long: number;
  /** It lies there now. Otherwise an officer still holds it at the side of the road. */
  out: boolean;
}
/** A bridge between two islands, at one of its ends. */
export interface Mouth extends Spot {
  /** Onto the bridge, and half the width of its road. */
  dx: number;
  dy: number;
  half: number;
}
interface Closed {
  mouth: Mouth;
  /** Null: nobody is close enough to see it. */
  units: Patrol[] | null;
  strip: Strip | null;
}
/** A strip in front of one car. */
interface Trap {
  file: File;
  strip: Strip;
  unit: Patrol;
  until: number;
  /** They were as close as this. */
  least: number;
}

/** Metres along a bridge from the middle of the coast road to where they stand. */
const ONTO = 40;
/** Metres from somebody to a bridge they close for them: not before their eyes, and not on the other side of the world. */
const [CLOSE, FAR] = [130, 950];
/** Within so many metres of whoever plays the cars are really there, beyond the third they are not any more. */
const [SEES, POPS, HIDES] = [230, 105, 330];
/** Metres from one car across the road to the next, and from those to the spikes. */
const [APART, BEFORE] = [5.1, 5];
/** Metres past the cars on a bridge from where they go after somebody, instead of waiting there, and how many do. */
const [PAST, FOLLOW] = [40, 2];
/** Seconds until they close another one after somebody broke through. */
const AGAIN = 30;
/** Metres ahead of a car that a strip is put, and seconds of its speed on top. */
const [AHEAD, LEAD] = [120, 1.6];
/** Metres per second from which it is worth it, and metres from where they roll it out. */
const [QUICK, ROLLS] = [9, 80];
/** The most seconds that they wait there for somebody. */
const WAITS = 26;

const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

export class Blocks implements Branch {
  readonly closed: Closed[] = [];
  private readonly traps: Trap[] = [];
  private mouths: Mouth[] | null = null;
  private made = 0;
  private next = 0;

  constructor(private readonly police: Headquarters) {}

  tick(wanted: readonly File[], force: Force) {
    const war = wanted.filter((f) => f.heat >= WAR);
    if (war.length > 0) this.closes(war, force);
    for (const c of [...this.closed]) {
      if (war.length === 0) this.opens(c);
      else this.keeps(c, war);
    }
    for (const file of war) this.lays(file, force);
    for (const t of [...this.traps]) this.springs(t);
    this.tells();
  }
  /** Nobody is wanted any more. */
  rest() {
    for (const c of [...this.closed]) this.opens(c);
    for (const t of [...this.traps]) this.packs(t);
    this.tells();
  }
  private tells() {
    const { town } = this.police;
    const all = [...this.closed.flatMap((c) => c.strip ?? []), ...this.traps.map((t) => t.strip)];
    town.systems.desk.strips.splice(0, town.systems.desk.strips.length, ...all);
    town.systems.desk.closed.splice(
      0,
      town.systems.desk.closed.length,
      ...this.closed.map((c) => c.mouth),
    );
  }

  // --- Bridges ---

  /** Both ends of every bridge between the islands. */
  get ends(): Mouth[] {
    this.mouths ??= this.police.town.flow.city.bridges.flatMap(({ line }) => {
      const n = line.length / 3;
      const back = new Float32Array(line.length);
      for (let i = 0; i < n; i++) back.set(line.subarray((n - 1 - i) * 3, (n - i) * 3), i * 3);
      return [mouthOf(line), mouthOf(back)].flatMap((m) => m ?? []);
    });
    return this.mouths;
  }
  /** The one ahead of somebody, rather than one behind them. */
  private closes(war: readonly File[], force: Force) {
    const { now } = this.police;
    if (this.closed.length >= force.closes || now < this.next) return;
    this.next = now + 2;
    const [file] = war as readonly [File, ...File[]];
    const { last } = file;
    const v = Math.hypot(last.vx, last.vy);
    const cost = (m: Mouth) => {
      const far = between(m, last);
      const on = v > 3 ? ((m.x - last.x) * last.vx + (m.y - last.y) * last.vy) / (v * far) : 0;
      return far * (1.4 - on * 0.8);
    };
    const [best] = this.ends
      .filter((m) => between(m, last) > CLOSE && between(m, last) < FAR)
      .filter((m) => !this.closed.some((c) => between(c.mouth, m) < 60))
      .sort((a, b) => cost(a) - cost(b));
    if (best) this.closed.push({ mouth: best, units: null, strip: null });
  }
  private keeps(c: Closed, war: readonly File[]) {
    const { police } = this;
    const { mouth } = c;
    const far = police.town.closest(mouth.x, mouth.y)?.far ?? Number.POSITIVE_INFINITY;
    if (war.every((f) => between(f.last, mouth) > FAR * 1.2)) {
      this.opens(c);
      return;
    }
    if (!c.units) {
      if (far < SEES && far > POPS) this.stands(c, war);
      return;
    }
    if (far > HIDES) {
      for (const u of c.units) u.vanish();
      Object.assign(c, { units: null, strip: null });
      return;
    }
    // Whoever is over the bridge already has them behind them.
    const over = war.find((f) => {
      const [x, y] = [f.who.hero.x - mouth.x, f.who.hero.y - mouth.y];
      const [on, off] = [x * mouth.dx + y * mouth.dy, y * mouth.dx - x * mouth.dy];
      return on > PAST && on < 400 && Math.abs(off) < 60;
    });
    if (over) this.opens(c, over);
    else if (c.units.every((u) => u.gone || !u.post)) this.opens(c);
  }
  /** Cars across the whole road, with spikes on the side where somebody comes from. */
  private stands(c: Closed, war: readonly File[]) {
    const { town } = this.police;
    // Whoever is on the bridge already comes from the other side, so everything looks that way.
    const { hero } = town.closest(c.mouth.x, c.mouth.y)?.guest ?? (war[0] as File).who;
    const on = (hero.x - c.mouth.x) * c.mouth.dx + (hero.y - c.mouth.y) * c.mouth.dy;
    if (on > 0) c.mouth = { ...c.mouth, dx: -c.mouth.dx, dy: -c.mouth.dy };
    const { x, y, dx, dy, half } = c.mouth;
    // Not on top of a bus: the timetable would never get it back.
    const close = town.flow.bodies.filter((b) => between(b, c.mouth) < half + 6 + b.long / 2);
    if (close.some((b) => b.service)) return;
    for (const b of close) town.flow.take(b);
    const count = Math.max(1, Math.round((half * 2) / APART));
    const dir = Math.atan2(dy, dx);
    c.units = Array.from({ length: count }, (_, k) => {
      const off = (k - (count - 1) / 2) * APART;
      const on = k % 2 ? 0.7 : 0;
      const at = { x: x - dy * off + dx * on, y: y + dx * off + dy * on };
      const lean = (k % 2 ? 1 : -1) * 0.16;
      // Behind their car, with their eyes on the road that leads here.
      const post = { x: at.x + dx * 2, y: at.y + dy * 2, dir: dir + Math.PI };
      return this.posts(at, dir + Math.PI / 2 + lean, post, war[k % war.length] as File);
    });
    const spikes = { x: x - dx * BEFORE, y: y - dy * BEFORE };
    c.strip = { id: ++this.made, ...spikes, dir, long: half * 2, out: true };
  }
  /** One patrol car that stays where it is, with an officer beside it and one at the wheel. */
  private posts(at: Spot, dir: number, post: Spot & { dir: number }, file: File): Patrol {
    const { police } = this;
    // Out of nowhere, where nobody looks.
    const vehicle = vehicleOf("patrol");
    const car = police.town.free(vehicle, colourOf(vehicle, 0.5), 0.5, at.x, at.y, dir);
    car.aboard = [0, 1].map((k) => lookOf(CREW.officer, hash(++this.made, k, 5, 91)));
    const unit = new Patrol(police);
    unit.adopt(car);
    unit.chase(file);
    unit.guard(post);
    police.units.push(unit);
    return unit;
  }
  /** The way is free again. `after`: whom they go after now. */
  private opens(c: Closed, after: File | null = null) {
    this.closed.splice(this.closed.indexOf(c), 1);
    this.next = this.police.now + (after ? AGAIN : 5);
    // Not all of them, or nobody would ever get away from there.
    const far = (u: Patrol) => (after ? between(u.spot, after.who.hero) : 0);
    const units = [...(c.units ?? [])].filter((u) => u.post).sort((a, b) => far(a) - far(b));
    for (const [k, u] of units.entries()) u.release(k < FOLLOW ? after : null);
  }

  // --- A strip in front of a car ---

  private lays(file: File, force: Force) {
    const { now, town } = this.police;
    if (now < file.strip || this.traps.some((t) => t.file === file)) return;
    const car = carOf(file.who.hero);
    if (!car || car.flat || !file.seen || speedOf(car) < QUICK) return;
    file.strip = now + 2;
    const dir = Math.atan2(car.vy, car.vx);
    const at = aheadOf(town.flow, { x: car.x, y: car.y, dir }, AHEAD + speedOf(car) * LEAD);
    if (!at || (town.closest(at.x, at.y)?.far ?? 0) < POPS) return;
    if (this.closed.some((c) => between(c.mouth, at) < 60)) return;
    file.strip = now + force.strips;
    const { dx, dy, half } = at;
    /** So many metres to the right of the middle of the road, and on along it. */
    const spot = (off: number, on = 0) => {
      return { x: at.x - dy * off + dx * on, y: at.y + dx * off + dy * on };
    };
    const way = Math.atan2(dy, dx);
    // Only over their own half: whoever sees it in time goes round it.
    const strip = { id: ++this.made, ...spot(half / 2), dir: way, long: half, out: false };
    // On the pavement, so the traffic drives on.
    const post = { ...spot(half + 0.7), dir: way + Math.PI };
    const unit = this.posts(spot(half + 1.1, 7), way, post, file);
    this.traps.push({ file, strip, unit, until: now + WAITS, least: Number.POSITIVE_INFINITY });
  }
  private springs(t: Trap) {
    const { now } = this.police;
    const { strip, unit, file } = t;
    const far = between(strip, file.who.hero);
    t.least = Math.min(t.least, far);
    if (far < ROLLS) strip.out = true;
    const passed = t.least < 30 && far > t.least + 25;
    const done = file.heat < WAR || now > t.until || passed || !carOf(file.who.hero);
    if (done || unit.gone || !unit.post) this.packs(t);
  }
  private packs(t: Trap) {
    this.traps.splice(this.traps.indexOf(t), 1);
    if (!t.unit.gone) t.unit.release(t.file.heat > 0 ? t.file : null);
  }
}

/** Where a bridge begins, and which way it goes from there. Null: it is too short to stand on. */
function mouthOf(line: Float32Array): Mouth | null {
  let left = ONTO;
  for (let i = 0; i + 5 < line.length; i += 3) {
    const [x, y, half] = [line[i], line[i + 1], line[i + 2]] as [number, number, number];
    const [ex, ey] = [(line[i + 3] as number) - x, (line[i + 4] as number) - y];
    const long = Math.hypot(ex, ey);
    if (long < left) {
      left -= long;
      continue;
    }
    const [dx, dy] = [ex / long, ey / long];
    return { x: x + dx * left, y: y + dy * left, dx, dy, half };
  }
  return null;
}
