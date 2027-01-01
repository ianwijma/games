/**
 * The sailors of a container ship (feedback 339 and 340). Six to ten of them have a gun, and a few have none. They mind their own business
 * until somebody climbs on board. Then those with a gun shoot, and the others run to the far end of the ship. Whoever is dead stays
 * dead: on that ship no new ones come. When it burns everybody jumps off, over the closest side.
 *
 * They are people in the crowd, so every page sees them, and whatever hurts somebody on the street hurts them too. Only the owner's
 * device moves them. The ship of a job has guards of its own: see `hijack.ts`. No screen.
 */
import { hash, hashText, unit } from "../map/num";
import { CREW } from "../people/folk";
import type { Walker } from "../traffic/walker";
import { crosses } from "./crosses";
import { SWIMS } from "./effects";
import { type Guard, guardAt, type Minds } from "./guards";
import { carOf, type Guest } from "./guest";
import type { Loose } from "./loose";
import { isBroken, isDoomed } from "./shipwreck";
import type { Town } from "./town";
import { BOX, HOUSE, halfAt, isShip, POSTS, SHIP, type Vessel } from "./vessel";

type Spot = { x: number; y: number };
/** In metres of the ship. */
type OnDeck = { a: number; b: number };
/** Seconds of one look: that of the traffic. */
const TICK = 0.1;
/** How many have a gun, and how many have none: at least, and at most. */
export const [ARMED, PLAIN] = [
  [6, 10],
  [3, 5],
] as const;
/** The order in which the places of `POSTS` are taken: those right beside a ladder come last. */
const FIRST = [2, 3, 4, 5, 1, 7, 8, 9, 0, 6] as const;
/** Where those without a gun walk up and down, all of them on the path along the railing. */
const ROUNDS = [
  [-18, 9.6],
  [4, -9.6],
  [22, 9.6],
  [-24, -9.6],
  [16, -9.6],
] as const;
/** Metres they walk up and down there, and metres per second of a stroll, and of who runs. */
const [STROLLS, WALKS, RUNS] = [7, 1.2, 4] as const;
/** Seconds after the last one left the ship until everybody is calm again. */
const CALMS = 15;
/** Seconds after it catches fire until the first one runs to the side, and the last one. */
const [SOON, LATE] = [0.6, 9] as const;
/** Between two rows of containers you get from the middle to the side. */
const AISLES = [-31, -15.8, -1.4, 13, 29.5] as const;
/** And at both ends of the ship: behind the tower, and before the containers. */
const [STERN, BOW] = [-50, 44] as const;
/** How far the path along the railing is from the middle of the ship, and from where on somebody walks on it. */
const [PATH, ON_PATH] = [9.5, 8.6] as const;
/** Metres per second of those who come after somebody, and how close they want to be. */
const [HUNTS, CLOSE] = [2.9, 9] as const;

interface Sailor {
  /** What they are called in the list of what is gone. Empty: they came with a job. */
  key: string;
  w: Walker;
  guard: Guard | null;
  /** They come after somebody. The others with a gun stay where they are. */
  hunts: boolean;
  /** Where they belong, in metres of the ship, and which way they walk now. */
  a: number;
  b: number;
  way: 1 | -1;
  /** Until when they stand still, and when they run to the side of a ship that burns. */
  waits: number;
  goes: number;
  jumped: boolean;
}
interface Company {
  ship: Vessel;
  minds: Minds;
  all: Sailor[];
  /** Those who lie there. */
  dead: Walker[];
  /** When somebody was on board last. */
  seen: number;
}
const FRESH = { hunts: false, way: 1, waits: 0, goes: 0, jumped: false } as const;

/** Whether somebody who plays is on that ship: on its deck, or at its wheel. */
export function isAboard(ship: Vessel, { hero }: Guest): boolean {
  if (hero.car === ship.car) return true;
  return !carOf(hero) && hero.h > SHIP.deck - 1.5 && ship.holds(hero.x, hero.y, 1.5);
}
/** The same for two spots in metres of the ship. `more`: metres that somebody needs to get past a corner. */
function isOpen(ship: Vessel, from: OnDeck, to: OnDeck, more = 0): boolean {
  const { a0, a1, b0, b1 } = HOUSE;
  if (crosses({ a0: a0 - more, a1: a1 + more, b0: b0 - more, b1: b1 + more }, from, to)) {
    return false;
  }
  const [l, w] = [BOX.long / 2 + more, BOX.wide / 2 + more];
  return !ship.stacks.some(({ a, b }) =>
    crosses({ a0: a - l, a1: a + l, b0: b - w, b1: b + w }, from, to),
  );
}
/** Whether two on its deck can see each other: past the containers, and the tower. */
export function isClear(ship: Vessel, p: Spot, q: Spot): boolean {
  const [[pa, pb], [qa, qb]] = [ship.toShip(p.x, p.y), ship.toShip(q.x, q.y)];
  return isOpen(ship, { a: pa, b: pb }, { a: qa, b: qb });
}
const closestTo = (list: readonly number[], a: number): number =>
  list.reduce((p, q) => (Math.abs(q - a) < Math.abs(p - a) ? q : p));
/** The middle of the path along the railing there. */
const edgeAt = (a: number): number => Math.min(PATH, halfAt(a) - 1);

/** From somewhere on deck to the path along the railing, round the containers: the next spot to walk to. */
export function toSide(a: number, b: number): [number, number] {
  const side = b < 0 ? -1 : 1;
  const inBays = a > (AISLES[0] ?? 0) + 1 && a < (AISLES.at(-1) ?? 0) - 1;
  if (inBays && Math.abs(b) < ON_PATH) {
    const near = closestTo(AISLES, a);
    if (Math.abs(near - a) > 0.7) return [near, b];
  }
  return [a, side * edgeAt(a)];
}
/** The next spot on the way to another one on deck: along the railing, and through the gap between two rows that is closest to it. */
export function wayTo(ship: Vessel, from: OnDeck, to: OnDeck): [number, number] {
  if (isOpen(ship, from, to, 0.45)) return [to.a, to.b];
  const { a, b } = from;
  const gap = closestTo([STERN, ...AISLES, BOW], to.a);
  // In the gap: across, and from there it is straight on.
  if (Math.abs(a - gap) <= 0.7) return [gap, Math.max(-edgeAt(gap), Math.min(edgeAt(gap), to.b))];
  const [sa, sb] = toSide(a, b);
  if (Math.hypot(sa - a, sb - b) > 0.8) return [sa, sb];
  return [gap, (b < 0 ? -1 : 1) * edgeAt(gap)];
}

export class Crews {
  private readonly ships = new Map<Loose, Company>();
  private rolls = 0;
  constructor(private readonly town: Town) {}

  /** Those who are still on their feet on that ship: with a gun, and without. */
  on(ship: Loose): { armed: Walker[]; plain: Walker[] } {
    const all = (this.ships.get(ship)?.all ?? []).filter((s) => !s.w.hurt && !s.jumped);
    const [armed, plain] = [all.filter((s) => s.guard), all.filter((s) => !s.guard)];
    return { armed: armed.map((s) => s.w), plain: plain.map((s) => s.w) };
  }

  /** Once in every step of the traffic. */
  tick() {
    const { town, ships } = this;
    for (const ship of town.ships.all) {
      const car = ship.car as Loose;
      if (!isShip(car) || ships.has(car) || isDoomed(car)) continue;
      const minds = { calm: true, told: true };
      const own: Company = { ship, minds, all: [], dead: [], seen: -CALMS };
      ships.set(car, own);
      if (!town.systems.jobs.keeps(car)) this.comes(own);
    }
    for (const [car, own] of ships) {
      const isGone = !town.loose.includes(car) || isBroken(car);
      if (isGone || (town.systems.jobs.keeps(car) && !isDoomed(car))) {
        for (const { w, jumped } of own.all) if (!jumped) town.flow.people.leave(w);
        for (const w of own.dead) town.flow.people.leave(w);
        [own.all, own.dead] = [own.all.filter((s) => s.jumped), []];
      }
      this.look(own, isGone);
      if (isGone && own.all.length === 0) ships.delete(car);
    }
  }
  private dice = (): number => unit(hash(this.rolls++, 31, 7, 339));

  /** Everybody who is still alive on this ship comes on deck. */
  private comes(own: Company) {
    const { town } = this;
    const { ship } = own;
    const id = (ship.car as Loose).from;
    const roll = (n: number) => unit(hash(hashText(id), n, 9, 339));
    const between = ([least, most]: readonly [number, number], n: number) =>
      least + Math.floor(roll(n) * (most - least + 1));
    const [armed, plain] = [between(ARMED, 1), between(PLAIN, 2)];
    for (let k = 0; k < armed + plain; k++) {
      const key = `crew:${id}:${k}`;
      if (town.stands.taken.has(key)) continue;
      const post = k < armed ? POSTS[FIRST[k] ?? 0] : ROUNDS[k - armed];
      if (!post) continue;
      const [a, b, way = 0] = post;
      const [x, y] = ship.toMap(a, b);
      const more = { low: SHIP.deck, minds: own.minds, faces: ship.car.dir + way, far: 6000 };
      const kind = k < armed ? CREW.deckguard : CREW.sailor;
      const guard = guardAt(town, { x, y }, { x, y }, Math.floor(roll(k + 10) * 1e6), {
        ...more,
        kind,
      });
      if (!guard) continue;
      const isArmed = k < armed;
      const own_ = { guard: isArmed ? guard : null, hunts: isArmed && k % 2 === 1 };
      own.all.push({ ...FRESH, key, w: guard.w, a, b, ...own_ });
    }
  }
  /** On a ship that was lost there is a new crew. */
  renews(from: string, { x, y }: Spot) {
    const { stands } = this.town;
    for (const key of [...stands.taken]) {
      if (key.startsWith(`crew:${from}:`)) stands.gone(`back:${key}`, x, y);
    }
  }
  /** Those who guard it for a job do not stay on a ship that burns either. */
  abandons(ship: Vessel, people: readonly Walker[]) {
    const own = this.ships.get(ship.car as Loose);
    if (!own) return;
    for (const w of people) {
      if (own.all.some((s) => s.w === w)) continue;
      own.all.push({ ...FRESH, key: "", w, guard: null, a: 0, b: 0 });
    }
  }

  private look(own: Company, isGone: boolean) {
    const { town } = this;
    const { people } = town.flow;
    const { ship, minds } = own;
    const car = ship.car as Loose;
    own.all = own.all.filter((s) => {
      const { w, key, jumped } = s;
      if (jumped) return this.falls(s);
      if (!w.hurt && people.walkers.includes(w)) return true;
      if (key) town.stands.take(key, w.x, w.y);
      if (w.hurt) own.dead.push(w);
      return false;
    });
    if (isGone) return;
    const guests = town.guests.filter((g) => isAboard(ship, g));
    if (guests.length > 0) own.seen = town.now;
    minds.calm = town.now - own.seen > CALMS;
    if (isDoomed(car)) {
      for (const s of own.all) if (!s.jumped) this.abandon(s, own);
      return;
    }
    const busy = new Map<Guest, number>();
    const clear = (p: Spot, q: Spot) => isClear(ship, p, q);
    for (const s of own.all) {
      if (!s.guard) {
        this.strolls(s, own, guests);
        continue;
      }
      const comes = s.hunts && !minds.calm && this.hunts(s, ship, guests, clear);
      if (comes) continue;
      const [x, y] = ship.toMap(s.a, s.b);
      // Whoever came after somebody stays there until it is over.
      s.guard.post = s.hunts && !minds.calm ? { x: s.w.x, y: s.w.y } : { x, y };
      s.guard.tick(town, guests, busy, TICK, this.dice, clear);
    }
  }
  /** Closer to somebody who is on board, until they can shoot. False when they are close enough. */
  private hunts(
    s: Sailor,
    ship: Vessel,
    guests: readonly Guest[],
    clear: (p: Spot, q: Spot) => boolean,
  ): boolean {
    const { w } = s;
    const far = ({ hero }: Guest) => Math.hypot(hero.x - w.x, hero.y - w.y);
    const [near] = guests.filter((g) => !g.helpless).sort((p, q) => far(p) - far(q));
    if (!near || (far(near) < CLOSE && clear(w, near.hero))) return false;
    if (!this.canWalk(s)) return true;
    const [a, b] = ship.toShip(near.hero.x, near.hero.y);
    this.walks(s, ship, a, b, HUNTS);
    return true;
  }
  /** On their feet, and nobody just hit them. */
  private canWalk({ w }: Sailor): boolean {
    if (w.dazed || w.state === "fly" || w.state === "lie") return false;
    w.state = "work";
    return true;
  }
  /** Those without a gun: up and down along the railing, or as far away as they can get. */
  private strolls(s: Sailor, { ship, minds }: Company, guests: readonly Guest[]) {
    const { town } = this;
    if (!this.canWalk(s)) return;
    if (!minds.calm) {
      const [a, b] = ship.toShip(s.w.x, s.w.y);
      const [near] = guests
        .map(({ hero }) => ship.toShip(hero.x, hero.y)[0])
        .sort((p, q) => Math.abs(p - a) - Math.abs(q - a));
      const bow = near === undefined ? a > 0 : near < 0;
      const side = b < 0 ? -1 : 1;
      this.walks(s, ship, bow ? BOW : STERN, side * (bow ? 6.8 : 8.6), RUNS);
      return;
    }
    if (town.now < s.waits) {
      s.w.v = 0;
      return;
    }
    if (!this.walks(s, ship, s.a + s.way * STROLLS, s.b, WALKS)) return;
    [s.way, s.waits] = [s.way > 0 ? -1 : 1, town.now + 2 + this.dice() * 6];
  }
  /** One step on the way to a spot on deck. True once they are there. */
  private walks({ w }: Sailor, ship: Vessel, a1: number, b1: number, fast: number): boolean {
    const [a, b] = ship.toShip(w.x, w.y);
    const [ga, gb] = wayTo(ship, { a, b }, { a: a1, b: b1 });
    const [da, db] = [ga - a, gb - b];
    const far = Math.hypot(da, db);
    if (far < 0.25) {
      w.v = 0;
      return Math.hypot(a1 - a, b1 - b) < 0.3;
    }
    const step = Math.min(far, fast * TICK);
    const [x, y] = ship.toMap(a + (da / far) * step, b + (db / far) * step);
    const [ex, ey] = ship.toMap(a + da, b + db);
    const len = Math.hypot(ex - w.x, ey - w.y) || 1;
    [w.dx, w.dy, w.v] = [(ex - w.x) / len, (ey - w.y) / len, step / TICK];
    [w.x, w.y, w.steps] = [x, y, w.steps + step];
    return false;
  }

  // --- A ship that burns ---

  /** To the closest side, and over it. */
  private abandon(s: Sailor, { ship }: Company) {
    const { town } = this;
    if (s.goes === 0) s.goes = town.now + SOON + this.dice() * (LATE - SOON);
    if (!this.canWalk(s)) return;
    if (town.now < s.goes) {
      s.w.v = 0;
      return;
    }
    const { w } = s;
    const [a, b] = ship.toShip(w.x, w.y);
    const [sa, sb] = toSide(a, b);
    if (Math.hypot(sa - a, sb - b) > 0.5 && Math.abs(b) < Math.abs(sb)) {
      this.walks(s, ship, sa, sb, RUNS);
      return;
    }
    const side = b < 0 ? -1 : 1;
    const { dir, vx, vy } = ship.car;
    const [dx, dy] = [-Math.sin(dir) * side, Math.cos(dir) * side];
    // Running, and not flying: whoever flies was hit by something, and bleeds.
    Object.assign(w, { state: "flee", round: false, left: 9, z: 0.01, vz: 2.8, dx, dy });
    [w.vx, w.vy] = [dx * 4.2 + vx * 0.4, dy * 4.2 + vy * 0.4];
    s.jumped = true;
  }
  /** On their way down. False once they are in the water, and swim away. */
  private falls({ w }: Sailor): boolean {
    const { town } = this;
    const { people } = town.flow;
    if (!people.walkers.includes(w)) return false;
    // Somebody hit them on their way: then they fly by themselves.
    if (w.state === "flee") [w.z, w.vz] = [Math.max(0, w.z + w.vz * TICK), w.vz - 9.8 * TICK];
    if (w.low > 0.6) return true;
    if (town.ground.wet(w.x, w.y)) {
      town.flash("plunge", w.x, w.y, SWIMS + w.look.dice);
      people.leave(w);
      return false;
    }
    // Onto a quay: they get up there, and walk off.
    [w.duty, w.hired] = [false, false];
    return false;
  }
}
