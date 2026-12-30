/**
 * Who is in a shop: they look at things, queue up, pay and make room for you. How they come in, leave again and get away when
 * something happens is in `comings.ts`. No screen.
 */
import { hashText, Rng } from "../map/index";
import { type Company, shopId } from "../play/company";
import { GUN } from "../play/law";
import { type Square, squaresOf } from "../play/squares";
import { FOLK, type Look, lookOf } from "../traffic/folk";
import type { Trouble } from "../traffic/temper";
import type { Crew } from "./civic";
import {
  Comings,
  type Fright,
  forget,
  type Haste,
  type Leaver,
  LOUD,
  type Place,
  type Scare,
} from "./comings";
import { LIES, type Pose } from "./duty";
import { type Lock, lockKey } from "./hotel";
import { type Point, type Rect, type Room, type Side, type Stand, WALL } from "./layout";
import { type Lift, stallAt } from "./mall";
import { type Foe, type Nerve, Nerves } from "./nerves";
import { ashKey, BLOWN, blownKey, frontKey, liftKey, type Piece, piecesOf, shutIn } from "./pieces";
import { tastingsOf } from "./samples";
import { ARM, type Duty, isHunter, newDuty, Shift, sendAfter } from "./shift";
import { onMapOf, type Unit } from "./units";
import { lookAt, PLACES } from "./visits";

export interface Person extends Point {
  da: number;
  db: number;
  /** Metres per second, and metres walked. */
  v: number;
  steps: number;
  look: Look;
  staff: boolean;
  /** For who works here: where they belong when nothing is wrong. */
  post: Stand | null;
  /** They lie there for good: see `HURT`. */
  hurt: boolean;
  /** Where they go now, and how long they still stand still. */
  path: Point[];
  goal: Stand;
  wait: number;
  /** Seconds they still lie on the floor, and how fast they slide over it. */
  down: number;
  va: number;
  vb: number;
  /** Seconds they still run, and seconds they still burn. */
  rush: number;
  burns: number;
  /** Seconds they still have both hands in the air, because somebody points a gun at them. */
  up?: number;
  /** Only in a building where people work: their round, and what they do now. */
  duty?: Duty;
  pose?: Pose | "cower";
  /** For a customer: which of the places for one is theirs. */
  place?: Place;
  /** They are not in here now: they come later, or went outside. Then their spot says nothing. */
  gone?: boolean;
  /** The door they are on their way out of, and how. */
  exit?: { door: number; haste: Haste } | undefined;
  /** Seconds they still hide, from when they are where they hide. */
  hides?: number | undefined;
  /** Something scared them just now, and seconds until they run. */
  scare?: Fright | undefined;
  /** When who works here comes back in, or who wants to leave tries that again. */
  back?: number | undefined;
  /** Something bad happened, and they do something else than run: see `nerves.ts`. */
  nerve?: Nerve | undefined;
  /** Who hit them, for when they are on their feet again. */
  grudge?: Foe | null | undefined;
  /** They guard this place. */
  guard?: "casino" | "bank";
  /** They cannot leave their place: behind a table, or at the stove. */
  stays?: boolean;
}

/** How a door of a hotel room came open: they paid for it, or they are not supposed to be in there. */
export type Opened = "key" | "picked" | "kicked";

const [PACE, SPACE] = [1.25, 0.72];
/** Metres per second of who runs for their life. */
const FLEES = 4.2;
/**
 * Seconds on the floor after a punch. After something worse they stay there (feedback 136): no ambulance comes in here,
 * so after five minutes they are gone, and somebody else comes in through the door.
 */
export const [DAZED, HURT] = [5, 300];
/** Metres from which an officer in a station sees what somebody does. */
const NOTICES = 14;
/** Metres that those who go after the same one keep between them, and from which who has a round minds a blow. */
const [ELBOWS, BESIDE] = [0.75, 7];
/** Whoever has no hours at all only comes when somebody calls. */
const isReserve = ({ crew }: Duty): boolean => crew.when?.length === 0;
/** Metres from who stands at a till to who works there. */
const CLERK = 4.5;

export class Inside implements Company {
  /**
   * On every device number so much is the same one of who works here, or the same place for a customer. Who is there now comes
   * from the clock, so that is the same too. Whoever is `gone` is not in here.
   */
  readonly people: Person[] = [];
  readonly comings: Comings;
  readonly nerves: Nerves;
  /** In a safehouse: what the cars in the garage take of it now. */
  cars: readonly Rect[] = [];
  /** This shop, or this floor, as a number: the same on every device. Never 0, because that is the street. */
  readonly id: number;
  readonly rng: Rng;
  private readonly shift: Shift;
  constructor(
    readonly unit: Unit,
    readonly room: Room,
    /** Everything in the city that is broken or gone, by name: see `Stands.taken`. */
    private readonly taken: ReadonlySet<string> = new Set(),
  ) {
    this.id = shopId(hashText(unit.key));
    this.rng = new Rng(unit.seed, 5);
    this.shift = new Shift(room, unit.mall?.civic?.site.what === "hospital");
    this.comings = new Comings(this);
    this.nerves = new Nerves(this);
    const { kind } = unit;
    const { rng } = this;
    const count = ([lo, hi]: readonly [number, number]) => lo + rng.int(hi - lo + 1);
    const staff = room.halls ? room.tills.length : count(kind.staff);
    for (let k = 0; k < staff; k++) {
      const till = room.tills[k % room.tills.length];
      if (!till) break;
      const goal = k < room.tills.length ? till.serve : this.browse();
      this.add(goal, till.of ?? unit);
    }
    for (const p of room.halls?.posts ?? []) this.add(p, unit);
    for (const { serve } of tastingsOf(room)) {
      const p = this.add(serve, unit);
      p.look.head = "chef";
      p.stays = true;
    }
    for (const g of room.halls?.guards ?? []) this.add(g, unit).guard = "bank";
    for (const c of room.belt?.cooks ?? []) this.add(c, unit).stays = true;
    for (const d of room.tables?.dealers ?? []) this.add(d, unit).stays = true;
    for (const p of room.tables?.players ?? []) this.add(p, null, true);
    for (const { room: own, unit: shop, flip, rect } of room.halls?.stalls ?? []) {
      for (const c of own.belt?.cooks ?? []) {
        const s = flip ? -1 : 1;
        const [a, b] = flip ? [rect.a1, rect.b1] : [rect.a0, rect.b0];
        this.add({ a: a + s * c.a, b: b + s * c.b, da: s * c.da, db: s * c.db }, shop).stays = true;
      }
    }
    for (const c of room.halls?.crew ?? []) this.employ(c);
    for (let k = Math.ceil(count(kind.guests) * PLACES); k > 0; k--) this.add(this.browse(), null);
    for (const g of room.tables?.guards ?? []) this.add(g, unit).guard = "casino";
    // Always the same dark uniform with a cap, whatever the place looks like.
    for (const { guard, look } of this.people) {
      if (guard) Object.assign(look, { top: [44, 48, 72], legs: [30, 32, 48], head: "patrolcap" });
    }
  }

  /** Somebody with a round of their own. */
  private employ(crew: Crew) {
    const at = crew.round.at(0);
    const { a, b, da, db } = at;
    const well = { down: 0, va: 0, vb: 0, rush: 0, burns: 0, hurt: false };
    const job = { staff: true, post: null, path: [], wait: 0, goal: { a, b, da, db } };
    const look = crew.look(0);
    this.people.push({ a, b, da, db, v: 0, steps: 0, look, ...job, ...well, duty: newDuty(crew) });
  }

  private places = 0;
  /** `sits`: a customer who stays at a table. */
  private add(goal: Stand, works: Unit | null, sits = false): Person {
    const { rng } = this;
    const staff = works !== null;
    const plain = FOLK.filter((k) => k.item === "none" && !k.runs && k.group === 1 && !k.rain);
    const kind = plain[rng.int(plain.length)] as (typeof plain)[number];
    const slot = this.places;
    const { seed } = this.unit;
    const look = staff ? lookOf(kind, seed + this.people.length * 7919) : lookAt(seed, slot, 0);
    const place = { slot, sits: sits ? goal : null, trip: Number.NaN, over: Number.NaN };
    if (!staff) this.places++;
    if (works) {
      // The colours of the shop, so you see who works there.
      const [board, letters] = works.kind.colours;
      look.top = [...(board[0] + board[1] + board[2] < 150 ? letters : board)];
      look.legs = [52, 50, 66];
    }
    const wait = staff ? Number.POSITIVE_INFINITY : 1 + rng.next() * 8;
    const well = { down: 0, va: 0, vb: 0, rush: 0, burns: 0, hurt: false };
    const job = { staff, post: staff ? goal : null, ...(!staff && { place }) };
    const p: Person = { ...goal, v: 0, steps: 0, look, path: [], goal, wait, ...job, ...well };
    this.people.push(p);
    return p;
  }

  // --- When somebody gets violent ---

  /** Number so much goes down, pushed this way. `hurts`: for longer. `foe`: who did that. */
  floor(n: number, vx: number, vy: number, hurts: boolean, burns: boolean, foe: Foe | null = null) {
    const p = this.people[n];
    if (!p || p.down > 0 || p.gone) return;
    const { ux, uy } = this.unit;
    // They slide as far as on the street, but nobody flies through a shop.
    const [va, vb] = [(vx * ux + vy * uy) * 0.8, (vy * ux - vx * uy) * 0.8];
    const down = hurts ? HURT : DAZED;
    forget(p);
    Object.assign(p, { down, hurt: hurts, va, vb, v: 0, path: [], rush: 0, grudge: foe });
    if (burns) p.burns = 5;
    // Who stands beside them sees that.
    this.panic(p, hurts ? "kill" : "blow", foe);
  }
  /** Number so much went down when nobody looked in here, and lies there for so many seconds more. */
  lay(n: number, seconds: number) {
    const p = this.people[n];
    if (!p || p.down > 0) return;
    // By the clock of this page they left already.
    if (p.gone) Object.assign(p, { ...this.browse(), gone: false });
    forget(p);
    Object.assign(p, { down: seconds, hurt: true, v: 0, path: [], rush: 0 });
  }
  /** A blow that leaves them standing: they turn to who did it, and what they do then depends on who they are. */
  stagger(n: number, vx: number, vy: number, foe: Foe | null = null) {
    const p = this.people[n];
    if (!p || p.down > 0 || p.gone) return;
    const { ux, uy } = this.unit;
    const v = Math.hypot(vx, vy) || 1;
    [p.da, p.db] = [-(vx * ux + vy * uy) / v, -(vy * ux - vx * uy) / v];
    this.panic(p, "blow", foe);
    if (hasDuty(p)) return this.shift.hit(p);
    if (!this.nerves.hit(p, foe)) return;
    // Out they go, and not past who did it.
    forget(p);
    this.comings.hurries(p, { a: p.a + p.da, b: p.b + p.db }, 0.5);
  }
  /**
   * Something bad happens there, or it burns. From a fire everybody runs. Of anything else only who is close enough notices it,
   * and not everybody runs then: see `nerves.ts`. `foe`: who did it. `haste`: whether one of them tells the police once they are
   * outside.
   */
  panic(
    at: Point,
    what: Trouble | "fire" = "shot",
    foe: Foe | null = null,
    haste: Haste = "calls",
  ) {
    const scare = { at: { a: at.a, b: at.b }, what, foe, haste };
    this.comings.scares(scare);
    this.hear(scare, at);
    if (what === "blow") this.nerves.calls(at);
  }
  /** `who`: it happens to this one, so that is not about somebody else. */
  private hear(scare: Scare, who: Point | null = null) {
    const { at, what, foe, haste } = scare;
    for (const p of this.people) {
      if (p.down > 0 || p === who || p.gone || p.up) continue;
      if (hasDuty(p)) {
        // In a hospital a blow is for who stands beside it, and a bang for everybody.
        const beside = !at || Math.hypot(p.a - at.a, p.b - at.b) < BESIDE;
        if (LOUD.has(what) || beside) this.shift.startle(p, at ?? p, what === "fire");
        continue;
      }
      const busy = p.rush > 0 || p.hides !== undefined || p.exit !== undefined;
      const all = what === "fire" || !at;
      if (all || this.nerves.runsFrom(p, { what, at, foe, haste }, busy)) {
        this.comings.startles(p, scare);
      }
    }
  }
  /** Who went out of a door since somebody asked last. */
  leavers(): Leaver[] {
    const out = this.comings.left.splice(0);
    // Visitors of a hospital, who have a round. From another floor they only got to the stairs.
    for (const p of this.shift.ran.splice(0)) {
      const { from } = p.duty.crew;
      if (from.b > 0) continue;
      const { doors } = this.comings;
      const off = doors.map((d) => Math.hypot(d.a - from.a, d.b - from.b));
      const door = off.indexOf(Math.min(...off));
      const { turn } = p.duty;
      out.push({ who: -1 - this.people.indexOf(p), trip: turn, door, haste: "calls" });
    }
    return out;
  }
  /**
   * How somebody walks there, round everything and through the doors. Also not through a window that is broken, which only
   * whoever plays does. Null: they cannot get there.
   */
  way(from: Point, to: Point): Point[] | null {
    return this.room.grid.path(from, to, (p, q) => !this.walled(p, q, true));
  }
  /** They turn a bit more to where they should look. */
  turns(p: Person, { da, db }: Stand, dt: number) {
    turn(p, da, db, dt);
  }

  // --- A hold-up: see `play/holdups.ts` ---

  /** Who works at the till that somebody stands at, on their feet. Null: nobody does now. */
  clerkAt(at: Point): Person | null {
    let [best, least] = [null as Person | null, CLERK];
    for (const p of this.people) {
      if (!p.post || p.down > 0) continue;
      const far = Math.hypot(p.a - at.a, p.b - at.b);
      if (far < least) [best, least] = [p, far];
    }
    return best;
  }
  /** Somebody points a gun at them: both hands in the air for so many seconds, and everybody else runs. */
  handsUp(p: Person, at: Point, seconds: number, foe: Foe | null = null) {
    const far = Math.hypot(at.a - p.a, at.b - p.b) || 1;
    const looks = { da: (at.a - p.a) / far, db: (at.b - p.b) / far };
    forget(p);
    Object.assign(p, { up: seconds, rush: 0, v: 0, path: [], ...looks });
    // Who has the gun before their nose calls the police already.
    this.panic(at, "gun", foe, "runs");
  }

  // --- In a station ---

  /** Whether nothing but glass and furniture stands between two spots. */
  sees(p: Point, q: Point): boolean {
    return !this.walled(p, q, false);
  }
  /** Whether a wall stands between two spots. `glass`: or a window. */
  private walled(p: Point, q: Point, glass: boolean): boolean {
    const [da, db] = [q.a - p.a, q.b - p.b];
    return this.room.walls.some((w) => {
      if (w.glass !== undefined && !glass) return false;
      let [from, to] = [0, 1];
      for (const [at, way, lo, hi] of [
        [p.a, da, w.a0, w.a1],
        [p.b, db, w.b0, w.b1],
      ] as const) {
        if (Math.abs(way) < 1e-6) {
          if (at < lo || at > hi) return false;
          continue;
        }
        const [one, two] = [(lo - at) / way, (hi - at) / way];
        from = Math.max(from, Math.min(one, two));
        to = Math.min(to, Math.max(one, two));
      }
      return from <= to;
    });
  }
  /**
   * Somebody who plays does something wrong here, or is wanted already. Every officer who sees it goes after them, and of a
   * `loud` thing everybody on this floor hears. How many that are.
   */
  alert(at: Point, loud = false): number {
    let count = 0;
    for (const p of this.people) {
      if (!hasDuty(p) || !p.duty.here || p.down > 0 || !isHunter(p.duty.crew)) continue;
      const far = Math.hypot(p.a - at.a, p.b - at.b);
      if (LIES.has(p.pose) || (!loud && (far > NOTICES || !this.sees(p, at)))) continue;
      sendAfter(p.duty);
      count++;
    }
    return count;
  }
  /** One of them holds on to who stands there. */
  holdsOn(at: Point): boolean {
    return this.people.some(
      (p) =>
        hasDuty(p) &&
        p.duty.hunts > 0 &&
        p.duty.hold <= 0 &&
        p.down <= 0 &&
        Math.hypot(p.a - at.a, p.b - at.b) < ARM,
    );
  }
  /**
   * One step of `dt` seconds in which those who go after somebody shoot at them, as on the street (feedback 197): no more
   * than `many` at the same time. Which of them shoot now.
   */
  shoots(at: Point, dt: number, many: number): Person[] {
    this.shift.range = GUN.keeps;
    const now: Person[] = [];
    let busy = 0;
    // Whoever has a gun out already goes on.
    const all = this.people.filter(hasDuty).sort((p, q) => q.duty.aims - p.duty.aims);
    for (const p of all) {
      const { duty } = p;
      const free = duty.hunts > 0 && duty.hold <= 0 && p.down <= 0 && busy < many;
      if (!free || Math.hypot(p.a - at.a, p.b - at.b) > GUN.far || !this.sees(p, at)) {
        duty.aims = 0;
        continue;
      }
      busy++;
      [duty.aims, duty.shot] = [duty.aims + dt, duty.shot - dt];
      if (duty.aims < GUN.draws || duty.shot > 0) continue;
      duty.shot = GUN.every * (0.8 + this.rng.next() * 0.5);
      now.push(p);
    }
    return now;
  }
  /** Nobody shoots any more. */
  lowers() {
    if (this.shift.range === 0) return;
    this.shift.range = 0;
    for (const { duty } of this.people) if (duty) duty.aims = 0;
  }
  /** Back to work, everybody. */
  calm() {
    this.lowers();
    for (const p of this.people) if (p.duty) p.duty.hunts = 0;
  }

  // --- The guards of a hospital: see `play/security.ts` ---

  private get security(): (Person & { duty: Duty })[] {
    return this.people.filter(hasDuty).filter((p) => p.duty.crew.who === "guard" && p.duty.here);
  }
  /** How many guards of this floor are on their feet, and how many are not. */
  get guards(): { up: number; down: number } {
    const all = this.security;
    const down = all.filter((p) => p.down > 0).length;
    return { up: all.length - down, down };
  }
  /**
   * One step of `dt` seconds in which those who go after somebody hit them. Who does now, one at a time. Not `free`: nobody
   * does yet.
   */
  strikes(at: Point, dt: number, reach: number, every: number, free: boolean): Person | null {
    let now: Person | null = null;
    for (const p of this.people.filter(hasDuty)) {
      const { duty } = p;
      duty.swung += dt;
      duty.shot = Math.max(0, duty.shot - dt);
      if (!free || now || duty.shot > 0 || duty.hunts <= 0 || duty.hold > 0 || p.down > 0) continue;
      if (Math.hypot(p.a - at.a, p.b - at.b) > reach || !this.sees(p, at)) continue;
      [duty.shot, duty.swung] = [every * (0.9 + this.rng.next() * 0.4), 0];
      now = p;
    }
    return now;
  }
  /** One more comes in, by the stairs or the door, and knows where to go. */
  callsHelp() {
    const next = this.people.filter(hasDuty).find(({ duty }) => isReserve(duty) && !duty.called);
    if (!next) return;
    next.duty.called = true;
    sendAfter(next.duty);
  }
  /** Those who go after somebody do not stand in each other. */
  private apart() {
    const all = this.people.filter((p) => p.duty && p.duty.hunts > 0 && p.down <= 0);
    const { grid } = this.room;
    all.forEach((p, n) => {
      for (const q of all.slice(0, n)) {
        const [da, db] = [p.a - q.a, p.b - q.b];
        const far = Math.hypot(da, db);
        if (far >= ELBOWS) continue;
        // Whoever stands on the same spot goes to the side that is theirs.
        const [ua, ub] = far > 0.01 ? [da / far, db / far] : [Math.cos(n), Math.sin(n)];
        const by = Math.min(0.06, ELBOWS - far);
        const [a, b] = [p.a + ua * by, p.b + ub * by];
        if (grid.at(grid.col(a), grid.row(b)) !== 1) [p.a, p.b] = [a, b];
      }
    });
  }
  /** It is over. Who came to help goes home, and the others go on with their round. */
  dismiss() {
    this.calm();
    for (const p of this.people) if (p.duty) p.duty.called = false;
  }

  /** Whoever lies there slides on a bit, and gets up when it is time. */
  private lies(p: Person, dt: number) {
    p.down = Math.max(0, p.down - dt);
    const v = Math.hypot(p.va, p.vb);
    if (v > 0) {
      const next = Math.max(0, v - 7 * dt);
      const { grid } = this.room;
      const [a, b] = [p.a + p.va * dt, p.b + p.vb * dt];
      const free = grid.at(grid.col(a), grid.row(b)) !== 1;
      if (free) [p.a, p.b] = [a, b];
      const keep = free ? next / v : 0;
      [p.va, p.vb] = [p.va * keep, p.vb * keep];
    }
    if (p.down > 0) return;
    if (hasDuty(p)) return p.hurt ? this.shift.replace(p) : this.shift.up(p);
    // Not the same one: somebody else comes in, and has not seen a thing.
    if (p.hurt) return this.comings.replaces(p);
    // Up again. And then they hit back, stare at who did it, or are gone as fast as they can.
    Object.assign(p, { va: 0, vb: 0, wait: 0 });
    const { grudge = null } = p;
    p.grudge = null;
    if (this.nerves.hit(p, grudge)) this.comings.hurries(p);
  }

  browse(): Stand {
    const { spots } = this.room;
    const pick = () => spots[this.rng.int(Math.max(1, spots.length))];
    let to = pick();
    // One at a time in a toilet.
    const isTaken = (s: Stand | undefined) => s?.uses && this.people.some((p) => p.goal === s);
    for (let k = 0; k < 6 && isTaken(to); k++) to = pick();
    // All of them? Then they wait somewhere else.
    if (isTaken(to)) to = spots.find((s) => !isTaken(s));
    return to ?? { a: this.room.door, b: 2, da: 0, db: 1 };
  }
  /** Whether somebody stands before the toilet they came for, and where that is. */
  relief({ a, b, da, db, v, down, rush, goal }: Person): Point | null {
    const { uses } = goal;
    if (!uses || v > 0.1 || down > 0 || rush > 0) return null;
    if (Math.hypot(a - goal.a, b - goal.b) > 0.2) return null;
    // First they turn to it, or they would miss.
    const [ea, eb] = [uses.a - a, uses.b - b];
    return ea * da + eb * db > 0.96 * Math.hypot(ea, eb) ? uses : null;
  }

  /**
   * One step of so many seconds. The hero is somebody they walk round, if they are here. `now` and `hour`: the clock of
   * the game and the hour of its day, for who has a round to walk.
   */
  step(dt: number, hero: Point | null, now = 0, hour = 12) {
    const { rng, room, shift, comings } = this;
    if (room.halls?.crew) shift.begin(now, hour, this.people);
    const scare = comings.begin(dt, now, hour, hero);
    if (scare) this.hear(scare);
    this.nerves.tick(dt);
    for (const p of this.people) {
      p.burns = Math.max(0, p.burns - dt);
      if (p.down > 0) {
        p.up = 0;
        this.lies(p, dt);
        continue;
      }
      if (p.up) {
        p.up = Math.max(0, p.up - dt);
        // Then they get out of there too.
        if (p.up === 0) this.comings.hurries(p, { a: p.a + p.da * 2, b: p.b + p.db * 2 });
        continue;
      }
      if (hasDuty(p)) {
        p.rush = Math.max(0, p.rush - dt);
        shift.step(p, dt, now, hour, hero);
        continue;
      }
      p.rush = Math.max(0, p.rush - dt);
      if (this.nerves.step(p, dt)) continue;
      if (comings.step(p, dt)) continue;
      if (p.path.length === 0) {
        p.v = 0;
        p.wait -= dt;
        // Whoever was just hit keeps looking at who did it.
        if (p.rush === 0) turn(p, p.goal.da, p.goal.db, dt);
        if (p.wait > 0) continue;
        if (p.post && p.rush === 0) {
          // It is quiet again: back to work, and there they stay.
          const there = Math.hypot(p.a - p.post.a, p.b - p.post.b) < 0.4;
          p.goal = p.post;
          // A way ends in front of a counter. The last bit goes round it, to their own place.
          const way = there
            ? []
            : (this.way(p, p.post) ?? (this.walled(p, p.post, true) ? [] : [p]));
          p.path = way.length > 0 ? [...way, p.post] : [];
          p.wait = there ? Number.POSITIVE_INFINITY : 3;
          continue;
        }
        const till = room.tills[rng.int(room.tills.length)];
        p.goal = rng.next() < 0.2 && till ? till.pay : this.browse();
        p.path = this.way(p, p.goal) ?? [];
        // A way ends before the door of a toilet, so there is one more step.
        if (p.goal.uses && p.path.length > 0) p.path.push({ a: p.goal.a, b: p.goal.b });
        p.wait = 3 + rng.next() * 9;
        continue;
      }
      const next = p.path[0] as Point;
      const [da, db] = [next.a - p.a, next.b - p.b];
      const far = Math.hypot(da, db);
      if (far < 0.12) {
        p.path.shift();
        continue;
      }
      const ahead = (q: Point) => {
        const [ea, eb] = [q.a - p.a, q.b - p.b];
        const near = Math.hypot(ea, eb);
        return near < SPACE && ea * da + eb * db > 0.4 * near * far;
      };
      const runs = p.rush > 0;
      const inWay = (q: Person) => q !== p && q.down <= 0 && ahead(q);
      const blocked = !runs && (this.people.some(inWay) || (hero && ahead(hero)));
      // Nobody waits for ever: after a moment they squeeze past.
      p.wait = blocked ? p.wait - dt : Math.max(3, p.wait);
      const goal = blocked && p.wait > 0 ? 0 : runs ? FLEES : PACE;
      p.v += Math.max(-6 * dt, Math.min((runs ? 14 : 4) * dt, goal - p.v));
      const move = Math.min(far, p.v * dt);
      p.a += (da / far) * move;
      p.b += (db / far) * move;
      p.steps += move;
      turn(p, da / far, db / far, dt);
    }
    this.apart();
  }

  /** The hero, pushed out of the walls, of what stands there and of everybody inside. */
  push(p: Point, r: number): Point {
    let { a, b } = p;
    // Out of one thing may be into the next, so it goes on until nothing pushes any more.
    for (let k = 0; k < 3; k++) {
      const was = { a, b };
      for (const w of this.shut) [a, b] = outOf(w.a0, w.a1, w.b0, w.b1, a, b, r);
      for (const w of this.cars) [a, b] = outOf(w.a0, w.a1, w.b0, w.b1, a, b, r);
      for (const w of this.pieces) {
        if (w.a0 > a + 1 || w.a1 < a - 1 || w.b0 > b + 1 || w.b1 < b - 1) continue;
        if (w.lock && this.isOpen(w.lock)) continue;
        // Over a rope they step.
        if (w.rope) continue;
        const { less } = w;
        [a, b] = outOf(w.a0 + less, w.a1 - less, w.b0 + less, w.b1 - less, a, b, r);
      }
      if (a === was.a && b === was.b) break;
    }
    for (const q of this.people) {
      const far = Math.hypot(a - q.a, b - q.b);
      // You step over who lies there.
      if (far > 0.55 || far === 0 || q.down > 0) continue;
      const [da, db] = [(q.a - a) / far, (q.b - b) / far];
      this.giveWay(q, da, db);
      // They moved, so how far away they were says nothing any more: on the same spot that threw somebody out of the city.
      [a, b] = [q.a - da * 0.55, q.b - db * 0.55];
    }
    return { a, b };
  }

  /** Those who work here and stopped to look at somebody. */
  private readonly staring = new Set<Person>();
  /** Who works close by looks at somebody they do not trust: at 1 the closest, and at 2 everybody around them. 0: no more. */
  stares(nerves: 0 | 1 | 2, at: Point) {
    if (nerves === 0 && this.staring.size === 0) return;
    const far = (p: Person) => Math.hypot(p.a - at.a, p.b - at.b);
    const all = nerves === 0 ? [] : this.people.filter((p) => p.post && p.down <= 0 && far(p) < 7);
    const now = new Set(all.sort((p, q) => far(p) - far(q)).slice(0, nerves === 1 ? 1 : 6));
    for (const p of this.staring) {
      if (now.has(p)) continue;
      this.staring.delete(p);
      if (p.post) p.goal = p.post;
    }
    for (const p of now) {
      const own = far(p) || 1;
      const { a, b } = p.post as Stand;
      p.goal = { a, b, da: (at.a - p.a) / own, db: (at.b - p.b) / own };
      this.staring.add(p);
    }
  }

  /** Somebody who plays sits here, and looks that way. Whoever sat there gets up and looks for something else. */
  clear({ a, b, da, db }: Stand) {
    for (const p of this.people) {
      if (p.staff || hasDuty(p) || p.down > 0 || Math.hypot(p.a - a, p.b - b) > 0.5) continue;
      // A step back, or they would stand there until there is room.
      const back = { a: a - da * 0.75, b: b - db * 0.75 };
      Object.assign(p, back, { wait: 0, path: [], goal: this.browse() });
    }
  }

  /** Somebody who is walked into steps back, or aside when there is something behind them. */
  private giveWay(q: Person, da: number, db: number) {
    if (q.staff) return;
    const { grid } = this.room;
    for (const turn of [0, 0.9, -0.9, 1.5, -1.5]) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const [ua, ub] = [da * c - db * s, db * c + da * s];
      // With a bit of room behind their back, or they end up in a shelf.
      if (grid.at(grid.col(q.a + ua * 0.4), grid.row(q.b + ub * 0.4)) === 1) continue;
      [q.a, q.b] = [q.a + ua * 0.07, q.b + ub * 0.07];
      return;
    }
  }

  // --- What breaks (feedback 187, 188, 204 and 209) ---

  private all: readonly Piece[] | null = null;
  private left: readonly Piece[] = [];
  /** What is broken here, in the order of the room. */
  private lost: readonly Piece[] = [];
  /** Holes in the outside. */
  private gaps: readonly Piece[] = [];
  private known = -1;
  private fresh: Piece[] = [];
  /** Looks again when anything in the city broke, or is whole again. */
  private look() {
    if (this.known === this.taken.size) return;
    this.all ??= piecesOf(this.unit, this.room);
    const gone = this.all.filter((p) => this.taken.has(p.key));
    if (this.known >= 0) {
      const before = new Set(this.lost);
      this.fresh.push(...gone.filter((p) => !before.has(p)));
    }
    this.known = this.taken.size;
    this.squares ??= squaresOf(this.unit, this.room);
    const black = this.squares.filter((s) => this.taken.has(s.key));
    if (black.length !== this.burnt.length) this.burnt = black;
    if (gone.length === this.lost.length && this.left.length > 0) return;
    this.lost = gone;
    this.left = gone.length > 0 ? this.all.filter((p) => !this.taken.has(p.key)) : this.all;
    this.gaps = gone.filter((p) => p.outer);
  }
  private squares: readonly Square[] | null = null;
  private burnt: readonly Square[] = [];
  /** The floor that burns or burned, square by square (feedback 224). */
  get scorched(): readonly Square[] {
    this.look();
    return this.burnt;
  }
  private closed: readonly Rect[] | null = null;
  /** Storerooms that nobody gets into. They never break. */
  get shut(): readonly Rect[] {
    this.closed ??= shutIn(this.room);
    return this.closed;
  }
  /** All that can break here, and still stands. */
  get pieces(): readonly Piece[] {
    this.look();
    return this.left;
  }
  get broken(): readonly Piece[] {
    this.look();
    return this.lost;
  }
  /** Whether something that is gone burned. */
  isAsh = (p: Piece): boolean => this.taken.has(ashKey(p.key));
  /** An explosion on the street blew the glass of the windows in: for so many metres it lies on the floor. 0: none did. */
  get strewn(): number {
    for (let m = BLOWN; m > 0; m--) if (this.taken.has(blownKey(this.unit, m))) return m;
    return 0;
  }
  /** What broke here since somebody asked last. */
  news(): Piece[] {
    this.look();
    return this.fresh.splice(0).filter((p) => !this.isUp(p));
  }
  /** Whether this is a piece of a big door that somebody opened: then it is gone, and nothing broke. */
  isUp = (p: Piece): boolean => p.gate === true && this.taken.has(liftKey(this.unit));
  /** Somebody drove into it, so it is open to the street: see docs/crime-or-die/driving-in.md. */
  get open(): boolean {
    return this.taken.has(frontKey(this.unit));
  }
  private readonly worn = new Map<Piece, number>();
  /** A weapon lands on it: whether it breaks now. What it took before counts too. */
  wears(p: Piece, much: number): boolean {
    const worn = (this.worn.get(p) ?? 0) + much;
    this.worn.set(p, worn);
    return worn >= p.takes;
  }
  /** What still stands within so many metres of a spot, the closest first. */
  piecesAt({ a, b }: Point, reach: number): Piece[] {
    const far = (p: Piece) =>
      Math.hypot(
        a - Math.max(p.a0 + p.less, Math.min(p.a1 - p.less, a)),
        b - Math.max(p.b0 + p.less, Math.min(p.b1 - p.less, b)),
      );
    return this.pieces.filter((p) => far(p) < reach).sort((p, q) => far(p) - far(q));
  }

  /** What a pane of a shop window is called, the same on every device. */
  paneKey(w: Side): string {
    return `glass:${this.unit.key}:${w.glass}`;
  }
  /** A pane that is gone. You walk, shoot and look through it. */
  isBroken(w: Side): boolean {
    return w.glass !== undefined && this.taken.has(this.paneKey(w));
  }
  /** The panes that still stand within so many metres of a spot, and where on them that is. */
  panesNear(p: Point, reach: number): { pane: Side; at: Point }[] {
    return this.room.walls.flatMap((pane) => {
      if (pane.glass === undefined || this.isBroken(pane)) return [];
      const a = Math.max(pane.a0, Math.min(pane.a1, p.a));
      const b = Math.max(pane.b0, Math.min(pane.b1, p.b));
      return Math.hypot(p.a - a, p.b - b) < reach ? [{ pane, at: { a, b } }] : [];
    });
  }

  /** Doors of a hotel that somebody has the key of, or that they broke open themselves, by the number of the room. */
  readonly opened = new Map<number, Opened>();
  isOpen(l: Lock): boolean {
    return l.open || this.opened.has(l.number) || this.taken.has(lockKey(this.unit, l.number));
  }
  /** The locked door somebody walks into. */
  lockAt(p: Point, da: number, db: number): Lock | null {
    for (const l of this.room.halls?.locks ?? []) {
      if (this.isOpen(l)) continue;
      const { before: at } = l;
      const [ea, eb] = [p.a - at.a, p.b - at.b];
      const near = ea * at.da + eb * at.db;
      if (Math.abs(ea) < 0.7 && near > 0 && near < 0.8 && da * at.da + db * at.db > 0.6) return l;
    }
    return null;
  }
  inCabin(p: Point): boolean {
    const c = this.room.halls?.cabin;
    return c !== undefined && p.a > c.a0 && p.a < c.a1 && p.b > c.b0 && p.b < c.b1;
  }

  /** The shop whose till somebody stands at, or null when they cannot pay from there. */
  tillAt(p: Point): Unit | null {
    const till = this.room.tills.find((t) => Math.hypot(t.pay.a - p.a, t.pay.b - p.b) < 1.8);
    return till ? (till.of ?? this.unit) : null;
  }
  /** The rack somebody stands at that they can take from. */
  rackAt(p: Point): Unit | null {
    const near = ({ rect: r }: { rect: Rect }) =>
      Math.hypot(
        p.a - Math.max(r.a0, Math.min(r.a1, p.a)),
        p.b - Math.max(r.b0, Math.min(r.b1, p.b)),
      ) < 1.1;
    return this.room.halls?.racks?.find(near)?.unit ?? null;
  }
  /** What the room is called they are in. Null: it has no name, or this is a shop. */
  placeAt(p: Point): string | null {
    return this.room.halls?.placeAt?.(p) ?? null;
  }
  /** The shop somebody is in: in a mall one of its shops, or the mall itself when they are in the hall. */
  shopAt(p: Point): Unit {
    return stallAt(this.room, p) ?? this.unit;
  }
  /** The escalator somebody steps on, when they walk this way. */
  liftAt(p: Point, da: number, db: number): Lift | null {
    const lifts = this.room.halls?.lifts ?? [];
    return (
      lifts.find(
        (l) => Math.abs(p.a - l.a) < 0.75 && Math.abs(p.b - l.b) < 1 && da * l.da + db * l.db > 0.5,
      ) ?? null
    );
  }

  /** From the map to the shop, and back. */
  toRoom(x: number, y: number): Point {
    const { unit: u } = this;
    const [dx, dy] = [x - u.x, y - u.y];
    return { a: dx * u.ux + dy * u.uy, b: dy * u.ux - dx * u.uy };
  }
  toMap(a: number, b: number): [number, number] {
    return onMapOf(this.unit, a, b);
  }
  /** Whether a spot on the map lies in this shop or on this floor. */
  covers(x: number, y: number): boolean {
    const { a, b } = this.toRoom(x, y);
    const { wide, deep } = this.room;
    return a > 0 && a < wide && b > 0 && b < deep;
  }
  heightOf(): number {
    return 0;
  }
  /** A direction in the shop, on the map. */
  wayOnMap(da: number, db: number): [number, number] {
    const { ux, uy } = this.unit;
    return [da * ux - db * uy, da * uy + db * ux];
  }

  /** In the shop, or in its doorway: there the walls of the building do not count. */
  holds(p: Point): boolean {
    const { wide, deep, door, half, halls } = this.room;
    if (this.gap(p)) return true;
    if (halls) {
      if (this.doorway(p) !== null) return true;
      // The shops along the front of a hotel have doors of their own.
      if (halls.others?.some((r) => p.a > r.a0 && p.a < r.a1 && p.b > r.b0 && p.b < r.b1)) {
        return false;
      }
      return p.b > WALL && p.b < deep - WALL && p.a > WALL && p.a < wide - WALL;
    }
    if (p.b > WALL && p.b < deep && p.a > 0 && p.a < wide) return true;
    return p.b > -1.4 && p.b <= WALL && Math.abs(p.a - door) < half - 0.1;
  }
  /** Whether somebody is in a hole in the outside: a broken window or wall. On the street side, as far as before a door. */
  private gap(p: Point): boolean {
    const { wide, deep } = this.room;
    this.look();
    return this.gaps.some((w) => {
      const flat = w.a1 - w.a0 > w.b1 - w.b0;
      // Of a window the posts still stand.
      const post = w.pane ? 0.3 : 0;
      const along = flat
        ? p.a > w.a0 + post && p.a < w.a1 - post
        : p.b > w.b0 + post && p.b < w.b1 - post;
      if (!along) return false;
      const [at, most, low] = flat ? [p.b, deep, w.b0 < 1] : [p.a, wide, w.a0 < 1];
      return low ? at > -1.4 && at <= WALL : at >= most - WALL && at < most + 1.4;
    });
  }
  isInDoor = (p: Point): boolean => this.doorway(p) !== null;
  /** For who stands in a door to the outside: how many metres out of it they are. Null: they are in none. */
  private doorway(p: Point): number | null {
    for (const e of this.room.halls?.exits ?? []) {
      const [ea, eb] = [p.a - e.a, p.b - e.b];
      const out = ea * e.da + eb * e.db;
      if (out <= -WALL - 0.1 || out >= 1.4) continue;
      if (Math.abs(ea * e.db - eb * e.da) < e.half - 0.1) return out;
    }
    return null;
  }
  /** How many metres over the doorstep somebody is. Below zero they are still outside. */
  within(p: Point): number {
    const { wide, deep, halls } = this.room;
    // Not every door is in the outermost wall.
    const out = halls?.others ? this.doorway(p) : null;
    if (out !== null) return -out;
    // Out of a shop also through a broken window at the side, or through a hole at the back.
    return Math.min(p.a, wide - p.a, p.b, deep - p.b);
  }
}

const hasDuty = (p: Person): p is Person & { duty: Duty } => p.duty !== undefined;

function turn(p: Person, da: number, db: number, dt: number) {
  const k = 1 - Math.exp(-dt * 9);
  let [a, b] = [p.da + (da - p.da) * k, p.db + (db - p.db) * k];
  const len = Math.hypot(a, b);
  // Right about: round one side instead of through the middle.
  if (len < 0.1) [a, b] = [-p.db, p.da];
  const l = Math.hypot(a, b) || 1;
  [p.da, p.db] = [a / l, b / l];
}

/** A round body out of a rectangle, the shortest way. */
function outOf(
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  a: number,
  b: number,
  r: number,
): [number, number] {
  const [ca, cb] = [Math.max(a0, Math.min(a1, a)), Math.max(b0, Math.min(b1, b))];
  const [da, db] = [a - ca, b - cb];
  const far = Math.hypot(da, db);
  if (far >= r) return [a, b];
  if (far > 0) return [ca + (da / far) * r, cb + (db / far) * r];
  // Its middle is inside: out through the closest side.
  const sides = [a - a0, a1 - a, b - b0, b1 - b];
  const least = Math.min(...sides);
  if (least === sides[0]) return [a0 - r, b];
  if (least === sides[1]) return [a1 + r, b];
  if (least === sides[2]) return [a, b0 - r];
  return [a, b1 + r];
}
