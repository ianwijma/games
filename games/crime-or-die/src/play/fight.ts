/**
 * What somebody has in their hands and what they do with it: which way a blow or a shot goes, when it lands, and
 * on whom or what. What that does to the town is in `town.ts`, the weapons themselves are in `people/arms.ts`, and the
 * way of a bullet is in `shots.ts`. No screen.
 */
import { inBox, STEP, turnTo } from "../drive/car";
import { hash, unit } from "../map/num";
import {
  ARMS,
  ARMS_INSIDE,
  type Arm,
  type ArmId,
  armOf,
  type Carry,
  comesDown,
  FLOORS,
  type Gear,
  type Gun,
  inOrder,
  isThrown,
  mostFor,
  NONE,
  numberOfArm,
  START,
  sharesWith,
  takesBullets,
} from "../people/arms";
import type { Friend } from "../people/health";
import type { Company } from "../shops/company";
import type { Inside } from "../shops/inside";
import type { Piece } from "../shops/pieces";
import type { Walker } from "../traffic/walker";
import { BROAD } from "./airborne";
import { CANNON, isTank, paddingOf, trains } from "./army";
import { boxesOf } from "./boxes";
import { groupOf, nextOf, type Only, pickOf } from "./groups";
import { carOf } from "./guest";
import { APART } from "./height";
import type { End } from "./lives";
import type { Loose } from "./loose";
import type { Muzzle } from "./muzzle";
import { boxOfKerb } from "./nearby";
import { Part } from "./part";
import { type Line, lineThrough } from "./seats";
import { fuseOf, SPEED } from "./shells";
import { endOf, outOf, roundAhead, type Stop } from "./shots";
import type { Shove } from "./shove";
import { further, isAtStreet, leaves, wayOf } from "./ways";
import type { Wish, World } from "./world";

/**
 * How another player has to be for a blow to land on them. "inside" and "gown" are on their feet in a building, and
 * "station" is that on a platform or its stairs.
 */
const STANDS = new Set(["stand", "walk", "run", "climb", "help", "inside", "gown", "station"]);
/** Somebody who does not play: on the street, or in a shop by their number there. */
interface Somebody {
  x: number;
  y: number;
  h: number;
  walker?: Walker;
  person?: number;
  /** The shop they are in, when whoever hits them is not in there. */
  place?: Company;
}
/** How far to each side somebody looks for who to hit, in radians, when they do not aim. */
const AHEAD = 1.5;
/** Metres from the middle of somebody to the end of what they shoot with. */
export const MUZZLE = 0.95;
/** Seconds the camera still looks where they aimed. */
const LINGERS = 0.35;
/** Seconds a tap still counts that came before the gun was ready again. */
const LATE = 0.35;
/** The least metres that somebody throws something. */
const CLOSE_BY = 2;
/** How fast a player turns the turret of a tank, in radians per second, and seconds that a tap waits for that. */
const [TURRET, LAYS] = [2.4, 1.6];
/** The light of a shot, for so many seconds, and how many of those are kept. */
export const [FLASH, MOST_TRACES] = [0.09, 24];

/**
 * In a car: which gun comes out by itself, the first of these that they have bullets for. Everything with a `gun` that somebody can carry is
 * in here, and one that is not named comes behind these.
 */
export const OUT_FIRST: readonly ArmId[] = inOrder([
  ...(["smg", "rifle", "pistol", "revolver", "shotgun", "minigun", "flamer"] as const),
  ...(["molotov", "grenade", "fireworks", "launcher", "rocket", "sniper", "teddy"] as const),
]).flatMap(({ id, gun, mounted }) => (gun && !mounted ? [id] : []));

/** Whether a bullet stopped in somebody or in a car, and not in a wall or in nothing. */
const isSomebody = ({ walker, friend, car, person }: Stop): boolean =>
  walker !== undefined || friend !== undefined || car !== undefined || person !== undefined;

/** The way a bullet went, for who shows it. */
export interface Trace extends Muzzle {
  /** What it came out of, by its number in `ARMS`. */
  arm: number;
  far: number;
  /** The car it came out of. It drives on, and the window with it: see `outOf`. */
  car: Loose | null;
  hard: boolean;
  /** The first bullet of a shot: only that one gives light. */
  first: boolean;
  /** When it was, on the clock of the town. */
  since: number;
}

export class Fight extends Part {
  /** Whoever it is of. Its pieces in `fight/` ask it, so here it is no secret: in every other part it is `protected`. */
  declare readonly me: World;
  /** What is in their hands, by its number in `ARMS`, and what was before that. */
  armed = 0;
  private before = 1;
  /** For every weapon the bullets they have, and `NONE` when it is not theirs. Those that share have the same number. */
  private bullets: number[] = [...START];
  /** What they had in their hands last of every group: see `groups.ts`. */
  readonly last: number[] = [];
  /** The blow they deal now: since how long, which way, and with which hand. `far`: metres that they throw something. */
  blow: { t: number; dir: number; side: 1 | -1; landed: boolean; far?: number } | null = null;
  /** Goes up with every blow, up to 255 and then from 0 again: for who sees them from outside. */
  blows = 0;
  /** Which way they aim now, without shooting yet. */
  aims: number | null = null;
  /** Until when the camera looks that way, and which way. */
  private looks = { dir: 0, until: Number.NEGATIVE_INFINITY };
  /** Where the camera has to look: at what they aim at, or at the rocket they just sent off. */
  get watch(): { dir: number; reach: number } | null {
    const { looks, arm } = this;
    return looks.until > this.me.now ? { dir: looks.dir, reach: arm.reach } : null;
  }
  private look(dir: number, seconds: number) {
    this.looks = { dir, until: Math.max(this.looks.until, this.me.now + seconds) };
  }
  /** How many metres away the mouse points. Without a mouse there is no end to it. */
  private points = Number.POSITIVE_INFINITY;
  /** The last bullets that anybody shot here. */
  readonly traces: Trace[] = [];
  /** Goes up when they pull the trigger and nothing comes out. */
  clicks = 0;
  /** Seconds before they can hit again. */
  private rests = 0;
  /** Seconds that the barrels of a minigun turn already: see `Arm.spins`. */
  spun = 0;
  private rolled = 0;

  // --- What they have ---

  get arm(): Arm {
    return armOf(this.armed);
  }
  get gear(): Gear {
    return this.bullets;
  }
  has(number: number): boolean {
    return (this.bullets[number] ?? NONE) >= 0;
  }
  /** Bullets left in what they hold. Null: it needs none. */
  get left(): number | null {
    const { gun, mounted } = this.arm;
    return gun && !mounted ? (this.bullets[this.armed] ?? 0) : null;
  }
  /** How far the next shell is in the cannon, from 0 to 1. Null: that is not what they shoot with. */
  get loads(): number | null {
    return this.arm.mounted ? 1 - Math.min(1, this.rests / this.arm.every) : null;
  }
  /** What they came in with, after a reload. */
  wear(gear: Gear) {
    // Nobody carries the cannon of a tank, whatever they came in with.
    this.bullets = ARMS.map((a, n) => (a.mounted ? NONE : (gear[n] ?? NONE)));
    ARMS.forEach((_, n) => {
      if (this.has(n)) this.put(n, this.pocket(n));
    });
    if (!this.has(this.armed)) this.armed = 0;
  }
  /** The bullets they have for this weapon, also when they only have another one that uses those. */
  private pocket(number: number): number {
    return Math.max(0, ...sharesWith(number).map((n) => this.bullets[n] ?? NONE));
  }
  /** So many are left, for this weapon and for all of theirs that use the same ones. */
  private put(number: number, left: number) {
    for (const n of sharesWith(number)) if (n === number || this.has(n)) this.bullets[n] = left;
  }
  /** Their guns never run out of bullets. Only a cheat does that: see `designer/cheats.tsx`. */
  endless = false;
  never(on: boolean) {
    this.endless = on;
    if (!on) return;
    const { carry } = this.me.town;
    this.bullets = this.bullets.map((left, n) => (left < 0 ? left : mostFor(n, carry)));
  }
  /**
   * Whether they can shoot from the car they sit in: whoever rides along can, and whoever drives only when they
   * play alone (row 150). In a tank only who drives does, with the cannon.
   */
  get fromCar(): boolean {
    const { hero, friends } = this.me;
    if (isTank(carOf(hero))) return hero.car !== null;
    return hero.rides !== null || (hero.car !== null && friends.length === 0);
  }
  /** The tank they drive, or null. */
  get tank(): Loose | null {
    const { car } = this.me.hero;
    return isTank(car) ? car : null;
  }
  /** Which way somebody in a car leans out of the window with a gun, or null. */
  get leans(): number | null {
    if (!carOf(this.me.hero) || !this.ready) return null;
    return this.blow?.dir ?? this.aims ?? this.watch?.dir ?? null;
  }
  /** What they had in their hands before a gun came out by itself. */
  private kept: number | null = null;
  /** In the gown or the suit they woke up in they have only their fists, until they are outside (feedback 198). */
  get bare(): boolean {
    return this.me.gown !== null;
  }
  /**
   * Fists and a bat are of no use in a car, so there a gun comes out. On their feet again they have the bat back. The same
   * for what they had in their hands before they woke up somewhere.
   */
  private changes() {
    const { hero } = this.me;
    const { tank } = this;
    // The cannon stays where it is.
    if (!tank && this.armed === CANNON) {
      const { kept } = this;
      [this.armed, this.kept, this.blow] = [kept !== null && this.has(kept) ? kept : 0, null, null];
    }
    if (this.bare) {
      if (this.armed !== 0) [this.kept, this.armed, this.blow] = [this.armed, 0, null];
      return;
    }
    if (tank) {
      if (this.armed === CANNON) return;
      [this.kept, this.armed, this.blow] = [this.kept ?? this.armed, CANNON, null];
      this.late = { left: 0, aim: null };
      return;
    }
    if (!carOf(hero)) {
      if (this.kept !== null && this.has(this.kept)) [this.armed, this.blow] = [this.kept, null];
      this.kept = null;
      return;
    }
    if (this.arm.gun || !this.fromCar) return;
    const loaded = (n: number) => armOf(n).gun !== undefined && (this.bullets[n] ?? NONE) > 0;
    const out = [this.before, ...OUT_FIRST.map(numberOfArm)].find(loaded);
    if (out === undefined) return;
    [this.kept, this.armed, this.blow] = [this.armed, out, null];
  }
  /** Whether they could hit something from here. */
  get ready(): boolean {
    const { hero, vitals, machines, tending, climbPart, inside, aboard, between } = this.me;
    const car = carOf(hero);
    if (car) {
      const shoots = this.fromCar && this.arm.gun !== undefined;
      return shoots && car.damage < 100 && vitals.condition === "up";
    }
    // On a platform they can (feedback 200), but not in a train or a tram.
    if (hero.down > 0 || hero.z > 0 || hero.swims || aboard) return false;
    // Not in a lift or on an escalator: there they are on no floor at all.
    if (inside && (!ARMS_INSIDE || between)) return false;
    // With the lid over their head they hit nothing.
    const free = climbPart === null && !machines.run && !tending && !this.me.binned;
    return vitals.condition === "up" && free;
  }
  /** Takes something else in their hands. */
  take(number: number): boolean {
    if (!this.has(number) || number === this.armed || this.bare || this.tank) return false;
    // Out of a window they only shoot.
    if (carOf(this.me.hero) && !(this.fromCar && armOf(number).gun)) return false;
    [this.before, this.armed, this.blow, this.kept] = [this.armed, number, null, null];
    [this.winds, this.lets, this.spun] = [null, false, 0];
    this.last[groupOf(number)] = number;
    // Nobody shoots sooner by changing.
    this.rests = Math.max(this.rests, 0.2);
    return true;
  }
  /** What of all they have they can use here: see `Only`. */
  get only(): Only {
    const car = carOf(this.me.hero);
    return this.bare ? "fists" : isTank(car) ? "cannon" : car ? "guns" : null;
  }
  /** They pick a group: what they used last of it. Or the next one, when they hold something of that group already. */
  swap(group: number): boolean {
    const { armed, bullets, last, only } = this;
    const same = groupOf(armed) === group;
    const to = same ? nextOf(armed, bullets, only) : pickOf(group, bullets, last, only);
    return to !== null && this.take(to);
  }
  /**
   * Bullets for a gun, up to what they can carry. False when there is no room for a single one. A gun that is new to them
   * they get anyway.
   */
  private load(number: number): boolean {
    const { gun } = armOf(number);
    const now = this.pocket(number);
    const most = mostFor(number, this.me.town.carry);
    if (!gun || (this.has(number) && now >= most)) return false;
    this.put(number, Math.min(most, now + gun.box));
    return true;
  }
  /** Whether a box of bullets is of any use to them. */
  get needs(): boolean {
    return needsBullets(this.bullets, this.me.town.carry);
  }
  /** They get a gun, with bullets. When they had fists or a bat in their hands, it goes there. */
  give(id: ArmId): boolean {
    const number = numberOfArm(id);
    const fresh = !this.has(number);
    if (!this.load(number)) return false;
    if (fresh && !this.arm.gun) this.take(number);
    return true;
  }
  /** A box of bullets: some for every gun they have, and once for those that share. */
  refill(): boolean {
    const own = ARMS.flatMap((a, n) => (takesBullets(a.gun) && this.has(n) ? [n] : []));
    const first = own.filter((n) => own.find((o) => sharesWith(n).includes(o)) === n);
    return first.map((n) => this.load(n)).some((done) => done);
  }

  // --- Hitting ---

  /** One step of `STEP` seconds. */
  step(wish: Wish) {
    this.changes();
    const { arm } = this;
    const { hero } = this.me;
    this.rests = Math.max(0, this.rests - STEP);
    this.aims = null;
    if (!this.ready) {
      [this.blow, this.winds, this.lets, this.spun] = [null, null, false, 0];
      return;
    }
    const { tank } = this;
    if (tank) {
      this.mans(tank, wish);
      return;
    }
    const wanted = wish.aim ?? null;
    const thrown = isThrown(arm.gun);
    // A thumb is not a mouse: close by somebody is good enough. Of what they throw they see where it comes down.
    const helps = arm.gun && !thrown && !wish.exact;
    const aim = wanted !== null && helps ? this.helped(wanted) : wanted;
    if (arm.gun) this.aims = aim;
    this.points = wish.exact && wish.far !== undefined ? wish.far : Number.POSITIVE_INFINITY;
    // One thumb cannot do both: whoever drives does not shoot with the handbrake on (row 151).
    const busy = hero.car !== null && wish.hand;
    if (thrown) this.winding(busy ? { ...wish, fire: false, off: true } : wish, aim);
    else this.shooting(wish, aim, busy);
    if (this.aims !== null) this.look(this.aims, LINGERS);
    const { blow } = this;
    // They turn on while they hit or shoot, and it goes where they aim when it lands (feedback 142).
    if (blow && aim !== null && !thrown) blow.dir = aim;
    // In a car they go on looking that way for a moment, so the others see it too.
    const dir = blow?.dir ?? this.winds?.dir ?? aim ?? this.leans;
    if (dir !== null) [hero.dx, hero.dy] = [Math.cos(dir), Math.sin(dir)];
    if (!blow) return;
    if (!blow.landed && blow.t >= arm.lands) {
      blow.landed = true;
      if (!arm.gun) this.land(blow.dir);
      else if (arm.gun.shot === "bullets") this.shoot(arm, arm.gun, blow.dir);
      else if (arm.gun.shot === "flame") this.spew(blow.dir);
      else this.send(blow);
    }
    blow.t += STEP;
    if (blow.t >= Math.max(arm.every, 0.12)) this.blow = null;
  }

  /** A tap that came a bit too soon after the last shot: seconds that it still counts, and which way it was. */
  private late = { left: 0, aim: null as number | null };
  /** Hits or shoots as long as they hold the button, and once for every tap (feedback 177). */
  private shooting(wish: Wish, aim: number | null, busy: boolean) {
    const { late } = this;
    const { spins = 0 } = this.arm;
    // After a tap the barrels turn just long enough for one bullet.
    late.left = wish.tap ? Math.max(LATE, spins + STEP * 3) : Math.max(0, late.left - STEP);
    if (wish.tap) late.aim = aim;
    const wants = (wish.fire || late.left > 0) && !busy;
    this.spun = Math.max(0, Math.min(spins, this.spun + (wants ? STEP : -STEP * 1.5)));
    if (!wants || this.rests > 0) return;
    // Without anything in it, it clicks at once.
    if (this.left !== 0 && this.spun < spins) return;
    this.begin(aim ?? (wish.fire ? null : late.aim) ?? this.facing());
    late.left = 0;
  }

  /**
   * They drive a tank (feedback 230): its turret turns to where they aim, slower than anybody on foot does, and the cannon fires
   * where the barrel points. A tap waits for that. Without aiming the turret stays as it is, and a shell goes straight on.
   */
  private mans(tank: Loose, wish: Wish) {
    const wanted = wish.aim ?? null;
    const aim = wanted !== null && !wish.exact ? this.helped(wanted) : wanted;
    if (wish.tap) this.late = { left: LAYS, aim };
    else this.late.left = Math.max(0, this.late.left - STEP);
    const { late } = this;
    const to = aim ?? (late.left > 0 ? late.aim : null);
    const dir = trains(tank, to, TURRET * STEP);
    this.points = Number.POSITIVE_INFINITY;
    if (to !== null) {
      this.aims = dir;
      this.look(dir, LINGERS);
    }
    const there = to === null || Math.abs(turnTo(dir, to)) < 0.05;
    if ((wish.fire || late.left > 0) && !wish.hand && there && this.rests === 0) {
      this.begin(dir);
      late.left = 0;
    }
    const { blow } = this;
    if (!blow) return;
    if (!blow.landed) {
      blow.landed = true;
      this.send(blow);
    }
    blow.t += STEP;
    if (blow.t >= this.arm.every) this.blow = null;
  }

  /** What they hold back to throw it (feedback 176): which way it goes, and how many metres. */
  winds: { dir: number; far: number } | null = null;
  /** They let go of the button, but their arm is not ready yet. */
  private lets = false;
  /** Something to throw goes when they let go of the button. Until then they aim, and can still change their mind. */
  private winding(wish: Wish, aim: number | null) {
    if (wish.off) {
      [this.winds, this.lets] = [null, false];
      return;
    }
    if (wish.fire && this.left === 0) {
      if (this.rests === 0) this.begin(0);
      return;
    }
    if (wish.fire) {
      const dir = aim ?? this.facing();
      this.winds = { dir, far: this.throwsTo(wish, dir) };
      this.lets = false;
    } else this.lets ||= this.winds !== null;
    const { winds } = this;
    if (!winds) return;
    [this.aims, this.points] = [winds.dir, winds.far];
    if (!this.lets || this.rests > 0) return;
    this.begin(winds.dir, winds.far);
    [this.winds, this.lets] = [null, false];
  }
  /** How far it goes: to the mouse, as far as the thumb is out, or else to whoever is in front of them. */
  private throwsTo(wish: Wish, dir: number): number {
    const { reach } = this.arm;
    const { exact, far = reach, out = null } = wish;
    if (exact) return far;
    if (out !== null) return CLOSE_BY + (reach - CLOSE_BY) * out;
    const [best] = this.targets(reach)
      .filter((t) => Math.abs(turnTo(dir, t.to)) < 0.3 && t.far > CLOSE_BY)
      .sort((a, b) => a.far - b.far);
    return best?.far ?? reach * 0.6;
  }

  private begin(dir: number, far?: number) {
    const { arm } = this;
    if (this.left === 0) {
      this.clicks++;
      this.rests = 0.35;
      return;
    }
    const { left } = this;
    if (left !== null && !this.endless) this.put(this.armed, left - 1);
    this.blows = (this.blows + 1) & 255;
    // One hand after the other.
    const side = this.blows % 2 === 1 ? 1 : -1;
    this.blow = { t: 0, dir, side, landed: false, ...(far !== undefined && { far }) };
    this.rests = arm.every;
  }

  /** The other players that something can land on. Never who sits in the same car: that counts as one (row 99). */
  private get mates(): Friend[] {
    const { friends, shop, town, safe } = this.me;
    if (!town.friendlyFire || safe) return [];
    return friends.filter((f) => STANDS.has(f.state) && f.shop === shop);
  }
  /** Those and the ones on the other side of a window: for what flies (feedback 344 and 345). */
  private get rivals(): Friend[] {
    const { friends, inside, hole, hall, town } = this.me;
    const other = inside ? 0 : hall ? null : (hole?.id ?? null);
    const { mates } = this;
    if (other === null || !town.friendlyFire || this.me.safe) return mates;
    return [...mates, ...friends.filter((f) => STANDS.has(f.state) && f.shop === other)];
  }
  /** Everybody on the street whom they see through a window or the door of the shop they are in, for a gun. */
  private get outdoors(): Somebody[] {
    const { inside, flow, hero, town } = this.me;
    const { gun, reach } = this.arm;
    if (!inside || !gun || !isAtStreet(inside.unit)) return [];
    return flow.people.walkers.flatMap((walker): Somebody[] => {
      const { state, x, y, low, indoors } = walker;
      const far = Math.hypot(x - hero.x, y - hero.y);
      if (indoors || state === "fly" || state === "lie" || far > reach) return [];
      const line = { x: hero.x, y: hero.y, h: hero.h, dir: Math.atan2(y - hero.y, x - hero.x) };
      if (leaves(town.stands, inside.unit, line, far) === null) return [];
      return [{ x, y, h: low, walker }];
    });
  }
  /** Metres from their middle to where their own car ends that way. On their feet: none. */
  private rim(dir: number): number {
    const car = carOf(this.me.hero);
    return car ? endOf(car, dir) : 0;
  }
  /** Everybody on their feet who does not play: on the street, or in the shop or the station they are in. */
  private get folk(): Somebody[] {
    const { company, flow, hole } = this.me;
    const within = (place: Company, more: Pick<Somebody, "place"> = {}) =>
      place.people.flatMap((p, person): Somebody[] => {
        if (p.down > 0) return [];
        const [x, y] = place.toMap(p.a, p.b);
        return [{ x, y, h: place.heightOf(p), person, ...more }];
      });
    const onFeet = (walker: Walker): Somebody[] => {
      const { state, x, y, low } = walker;
      return state === "fly" || state === "lie" ? [] : [{ x, y, h: low, walker }];
    };
    if (company) return [...within(company), ...this.me.raiders.flatMap(onFeet)];
    const out = flow.people.walkers.flatMap(onFeet);
    return hole ? [...out, ...within(hole, { place: hole })] : out;
  }
  /** Something of theirs lands on somebody who does not play. */
  private harm(
    { walker, person, place }: Pick<Somebody, "walker" | "person" | "place">,
    much: number,
    blow: Shove,
  ) {
    const { me } = this;
    const { town } = me;
    // In a safehouse everybody is on the same side.
    if (me.safe) return;
    const company = place ?? me.company;
    // Their ragdoll wants to know what hit them.
    const { gun, swings } = this.arm;
    const cause = gun?.shot === "bullets" ? "shot" : swings ? "swing" : "blow";
    const who = walker ?? company?.people[person ?? -1];
    if (who) town.systems.ragdolls.because(who, cause);
    if (walker) {
      town.punch(walker, much, blow.vx, blow.vy, me, blow.hurts);
    } else if (company && person !== undefined) town.brawl(company, person, much, blow, me);
  }
  /** The first thing on the way of a bullet, wherever they are. `car`: the one it comes out of. */
  private way(from: Muzzle, reach: number, others: readonly Friend[], car: Loose | null): Stop {
    return wayOf(this.me, from, reach, others, car);
  }
  /** It went through these windows, so they break. */
  private smashes({ x, y }: Muzzle, dir: number, panes: readonly number[] = []) {
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    for (const far of panes) this.me.cracks(x + c * far, y + s * far, 0.2, c * 4, s * 4);
  }
  /** Something in a shop catches a blow or a bullet. Enough of it, and it breaks (feedback 204). */
  private wreck(shop: Inside, piece: Piece, much: number, vx: number, vy: number) {
    const { me } = this;
    if (much <= 0 || piece.pane || !shop.wears(piece, much)) return;
    const [x, y] = shop.toMap((piece.a0 + piece.a1) / 2, (piece.b0 + piece.b1) / 2);
    me.town.tearDown(piece.key, x, y, vx, vy, piece.kind.name, me);
    // Who guards the place comes for them (decision 562).
    if (shop === me.inside) shop.panic(shop.toRoom(x, y), "blow", me.foeIn(shop), "runs");
  }
  /** Everybody who stands on this floor, and how far away and which way that is. */
  private targets(reach: number): { far: number; to: number }[] {
    const { hero } = this.me;
    const { flying } = this.me.town.systems.helicopters;
    // Whoever aims at the helicopter with a thumb gets some help too.
    const { gun, mounted } = this.arm;
    const air = flying && !flying.falls && !this.me.company && gun && !mounted ? [flying] : [];
    const up = air.map(({ x, y }) => ({ x, y, h: hero.h }));
    const all = [...this.folk, ...this.outdoors, ...this.mates, ...up];
    return all.flatMap(({ x, y, h }) => {
      const [dx, dy] = [x - hero.x, y - hero.y];
      const [far, to] = [Math.hypot(dx, dy), Math.atan2(dy, dx)];
      return far < reach + this.rim(to) && Math.abs(h - hero.h) <= APART ? [{ far, to }] : [];
    });
  }
  /** Which way a blow goes when they do not aim: at who stands closest in front of them, or straight on. */
  private facing(): number {
    const { hero } = this.me;
    const { gun, reach } = this.arm;
    const ahead = Math.atan2(hero.dy, hero.dx);
    // Out of a car they shoot to every side.
    const wide = carOf(hero) ? Math.PI : gun ? AHEAD / 2 : AHEAD;
    // Whoever is just out of reach for a fist is worth turning to as well.
    const [best] = this.targets(gun ? reach : reach + 0.7)
      .filter((t) => Math.abs(turnTo(ahead, t.to)) <= wide)
      .sort((a, b) => a.far - b.far);
    return best?.to ?? ahead;
  }
  /** Bends to whoever is closest to where they aim, when that is only a little off. */
  private helped(aim: number): number {
    const { reach, wide } = this.arm;
    const off = (t: { to: number }) => Math.abs(turnTo(aim, t.to));
    const [best] = this.targets(reach)
      .filter((t) => off(t) < wide)
      .sort((a, b) => off(a) - off(b));
    return best?.to ?? aim;
  }

  // --- Shooting ---

  /** Where a bullet of theirs would stop now, or where a bottle would land. */
  sight(dir: number, points = this.points): Stop {
    const { hero } = this.me;
    const { x, y, h } = hero;
    const { gun } = this.arm;
    const rim = this.rim(dir);
    const reach = this.arm.reach + rim;
    // A bottle comes down where they point. Everything else goes on.
    const far = comesDown(gun) ? Math.max(CLOSE_BY + rim, Math.min(reach, points)) : reach;
    return this.way({ x, y, h, dir }, far, this.rivals, carOf(hero));
  }
  /** Where they aim a gun from, and how far it shoots. Null: they do not, or it throws something that comes down. */
  get barrel(): (Muzzle & { reach: number }) | null {
    const { aims, arm } = this;
    const { hero } = this.me;
    if (aims === null || !arm.gun || comesDown(arm.gun)) return null;
    return { x: hero.x, y: hero.y, h: hero.h, dir: aims, reach: arm.reach + this.rim(aims) };
  }
  /** How far the fire of a flamethrower goes from there. For who shows it. */
  flame(from: Muzzle, reach: number, car: Loose | null): number {
    return this.way(from, reach + (car ? endOf(car, from.dir) : 0), [], car).far;
  }
  /** Shows a bullet that somebody else shot, on this page. `car`: the one they shot it out of. */
  seen(from: Muzzle, number: number, car: Loose | null = null) {
    const { gun, reach } = armOf(number);
    if (gun?.shot !== "bullets") return;
    this.ways(from.dir, gun).forEach((dir, k) => {
      const own = { ...from, dir };
      const goes = reach + (car ? endOf(car, dir) : 0);
      this.trail(number, own, this.way(own, goes, [], car), k === 0, car);
    });
  }
  /** Which way every bullet of one shot goes. */
  private ways(dir: number, { pellets, spread }: Gun): number[] {
    return Array.from({ length: pellets }, (_, k) => {
      const roll = unit(hash(this.rolled++, 5, 11, 83)) * 2 - 1;
      // More than one goes all over the fan, never all to one side.
      const own = pellets > 1 ? ((k + 0.5) / pellets) * 2 - 1 : 0;
      return dir + (own * 0.7 + roll * (pellets > 1 ? 0.3 : 1)) * spread;
    });
  }
  private trail(
    arm: number,
    { x: fx, y: fy, h, dir }: Muzzle,
    { far, hard = false }: Stop,
    first: boolean,
    car: Loose | null = null,
  ) {
    const from = { x: fx, y: fy, h, dir };
    this.traces.push({ ...from, arm, far, hard, first, car, since: this.me.now });
    if (this.traces.length > MOST_TRACES) this.traces.shift();
    const [x, y] = [from.x + Math.cos(from.dir) * far, from.y + Math.sin(from.dir) * far];
    if (hard) this.me.mess.ping(x, y, from.h);
  }
  private shoot(arm: Arm, gun: Gun, dir: number) {
    const { me } = this;
    const { hero, town } = me;
    const { x, y, h } = hero;
    const own = carOf(hero);
    /** What every one of them has to take, together. Two bullets in one are one blow. */
    const hits = new Map<unknown, { n: number; dir: number; stop: Stop }>();
    const lines = new Map<Loose, Line[]>();
    let air = 0;
    /** Where the first one came out on the street, when they are in a shop. */
    let outside: Muzzle | null = null;
    this.ways(dir, gun).forEach((way, k) => {
      const from = { x, y, h, dir: way };
      const stop = this.way(from, arm.reach + this.rim(way), this.rivals, own);
      if (stop.out !== undefined) outside ??= further(from, stop.out + 0.5);
      const up = this.upTo(from, arm.reach);
      if (up !== null && (up < stop.far || !isSomebody(stop))) {
        // Over all that stands in the street, into the helicopter.
        this.trail(this.armed, from, { far: up }, k === 0, own);
        air++;
        return;
      }
      this.trail(this.armed, from, stop, k === 0, own);
      if (stop.glass && !me.safe) {
        const [c, s] = [Math.cos(way), Math.sin(way)];
        const wide = me.inside && stop.out === undefined ? 0.2 : 0.9;
        me.cracks(x + c * stop.far, y + s * stop.far, wide, c * 4, s * 4);
      }
      // It goes on behind these.
      this.smashes(from, way, stop.panes);
      const shop = stop.place ?? me.inside;
      if (shop) {
        const [vx, vy] = [Math.cos(way) * 4, Math.sin(way) * 4];
        const { piece, grazed = [] } = stop;
        // The last thing it skims: what they aim at on a table, and not the table before them. Or all of it.
        const low = arm.tears ? grazed : grazed.slice(0, 1);
        for (const p of piece ? [piece, ...low] : low) this.wreck(shop, p, arm.car, vx, vy);
      }
      const who = stop.walker ?? stop.friend ?? stop.person;
      const what = who ?? stop.thing ?? stop.cart ?? stop.car?.();
      if (what === undefined || what === null) return;
      if (stop.car) {
        // Whoever sits right where it goes through.
        const car = what as Loose;
        lines.set(car, [...(lines.get(car) ?? []), lineThrough(car, from)]);
      }
      const old = hits.get(what);
      if (old) old.n++;
      else hits.set(what, { n: 1, dir: way, stop });
    });
    // Before the car itself: whoever is hit does not race off any more.
    for (const [car, all] of lines) town.shootsInto(car, all, me);
    for (const [what, { n, dir: way, stop }] of hits) {
      const [vx, vy] = [Math.cos(way) * arm.push, Math.sin(way) * arm.push];
      const much = (each: number) => Math.min(100, each * n);
      const { hurts } = arm;
      if (stop.walker || stop.person !== undefined) {
        const worn = stop.walker && arm.gun?.pierces ? paddingOf(stop.walker.kind.name) : 1;
        this.harm(stop, much(arm.people) / worn, { vx, vy, hurts, burns: false });
      } else if (stop.friend) {
        town.strike(stop.friend.id, much(arm.player), vx, vy);
        town.flash("shout", stop.friend.x, stop.friend.y);
      } else if (stop.thing) town.smash(stop.thing, vx, vy, me);
      else if (stop.cart) town.trample(stop.cart, vx, vy, me);
      else town.dent(what as Parameters<typeof town.dent>[0], much(arm.car), vx, vy, me);
    }
    if (air > 0) town.systems.helicopters.hit(air * arm.car, me);
    this.bang(outside);
    me.shake = Math.max(me.shake, 0.05 + arm.push * 0.008);
  }
  /** Metres over the ground to the police helicopter, when a bullet goes that way. Null: it goes past, or there is none. */
  private upTo({ x, y, dir }: Muzzle, reach: number): number | null {
    const { flying } = this.me.town.systems.helicopters;
    if (!flying || flying.falls || this.me.company) return null;
    const far = roundAhead(flying, BROAD, x, y, Math.cos(dir), Math.sin(dir));
    return far !== null && far < reach ? far : null;
  }
  /**
   * Whoever hears it runs. In a shop or a station only those who are in there. `outside`: where it came out on the street, so
   * everybody there hears it too.
   */
  private bang(outside: Muzzle | null = null) {
    const { town, inside, company, hero, safe } = this.me;
    // Whoever works in a safehouse is used to it.
    if (safe) return;
    if (outside) {
      town.bang(outside.x, outside.y, this.me);
      this.me.booms(outside.x, outside.y);
    }
    if (company) {
      company.panic(company.toRoom(hero.x, hero.y), "shot", this.me.foeIn(company));
      town.systems.callers.loud(this.me, company.id, hero.x, hero.y);
    } else {
      town.bang(hero.x, hero.y, this.me);
      // Also who is in a shop close by, or in the one they shoot into.
      this.me.booms(hero.x, hero.y);
    }
    if (inside) this.me.offends(inside, null, true);
  }

  /** A rocket or a bottle leaves their hands. */
  private send({ dir, far: points }: { dir: number; far?: number }) {
    const { me, armed, arm } = this;
    const { x, y, h } = me.hero;
    const { far, out, panes } = this.sight(dir, points);
    // A rocket finds its own way: what drives there now can be gone when it comes. In a shop only this page
    // knows what is in the way.
    const rocket = !comesDown(arm.gun);
    const outside = out === undefined ? null : further({ x, y, h, dir }, out);
    if (outside && out !== undefined) {
      // From the window on it is something on the street.
      this.smashes({ x, y, h, dir }, dir, panes);
      me.town.launch(me, armed, outside, (rocket ? arm.reach : far) - out, true);
    } else {
      const from = outOf(carOf(me.hero), { x, y, h, dir }, far, me.hero.rides ? 1 : 0);
      me.town.launch(me, armed, from, rocket && !me.company ? arm.reach : from.far);
    }
    const thrown = isThrown(arm.gun);
    if (!thrown) this.bang(outside);
    // A bottle that burns makes no bang, but nobody in there likes it.
    else if (me.inside && !me.safe) me.offends(me.inside, null, true);
    // Until it came down, and long enough to see what it did.
    const shot = arm.gun?.shot;
    const what = shot === undefined || shot === "bullets" || shot === "flame" ? "rocket" : shot;
    this.look(dir, far / SPEED[what] + 1.1 + fuseOf(what));
    me.shake = Math.max(me.shake, rocket ? 0.3 : thrown ? 0.06 : 0.16);
  }
  /** Everything in the cone of a flamethrower burns. */
  private spew(dir: number) {
    const { me, arm } = this;
    const { hero, town, near, company } = me;
    const stop = this.sight(dir);
    // Not through a wall, but well around a lamp post.
    const among = this.among(dir, Math.min(arm.reach + this.rim(dir), stop.far + 0.8));
    const [vx, vy] = [Math.cos(dir) * arm.push, Math.sin(dir) * arm.push];
    const from = { x: hero.x, y: hero.y, h: hero.h, dir };
    const out = stop.out === undefined ? null : further(from, stop.out);
    // No window stays whole in that heat.
    this.smashes(from, dir, stop.panes);
    for (const who of among([...this.folk, ...(out ? this.outdoors : [])], (o) => o.h)) {
      const { walker } = who;
      if (walker) town.torch(walker, walker.x - hero.x, walker.y - hero.y, me);
      else this.harm(who, arm.people, { vx, vy, hurts: true, burns: true });
    }
    for (const f of among(this.rivals, (o) => o.h)) town.scald(f.id, arm.player);
    this.bang(out);
    me.shake = Math.max(me.shake, 0.04);
    const shop = stop.place ?? (out ? null : me.inside);
    // It does not break what stands there. It burns.
    if (shop) {
      const [ex, ey] = [Math.cos(dir) * stop.far, Math.sin(dir) * stop.far];
      town.kindles(hero.x + ex, hero.y + ey, hero.h, me.inside ? shop.id : 0, me);
    } else if (!company) {
      // Oil on the water in front of them.
      const reach = Math.min(arm.reach, stop.far) - 1;
      const [ex, ey] = [Math.cos(dir) * reach, Math.sin(dir) * reach];
      const oil = town.systems.oil.closest(hero.x + ex, hero.y + ey);
      const lights = oil && oil.off < 1 && oil.patch.lit < 0 && hero.h < 1.5;
      if (lights) town.kindles(hero.x + ex, hero.y + ey, hero.h, 0, me);
    }
    if (company && !out) return;
    const trees = near.kerbs.filter((k) => k.what === "tree");
    for (const k of among(trees, (o) => o.h, 0.5)) town.systems.fire.light(k);
    const car = stop.car?.();
    if (car) town.dent(car, arm.car, 0, 0, me);
  }

  /** Those that something in this direction reaches, the closest first, and no more than it can take. */
  private among(dir: number, reach: number) {
    const { arm, me } = this;
    const { hero } = me;
    /** Metres to it when the blow goes there, or null. `size`: metres from its own middle to its side. */
    const reached = (o: { x: number; y: number }, h: number, size: number): number | null => {
      if (Math.abs(h - hero.h) > APART) return null;
      const [dx, dy] = [o.x - hero.x, o.y - hero.y];
      const far = Math.hypot(dx, dy);
      if (far - size >= reach) return null;
      const wide = arm.wide + Math.atan2(size, Math.max(0.3, far));
      return Math.abs(turnTo(dir, Math.atan2(dy, dx))) < wide ? far : null;
    };
    return <T extends { x: number; y: number }>(
      all: readonly T[],
      h: (o: T) => number,
      size = 0.3,
      most = arm.most,
    ): T[] =>
      all
        .map((o) => ({ o, far: reached(o, h(o), size) }))
        .filter((o): o is { o: T; far: number } => o.far !== null)
        .sort((a, b) => a.far - b.far)
        .slice(0, most)
        .map(({ o }) => o);
  }

  // --- Fists and a bat ---

  /** The blow lands on whatever is there. */
  private land(dir: number) {
    const { arm, me } = this;
    const { town, near, company, hall } = me;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const [vx, vy] = [c * arm.push, s * arm.push];
    const among = this.among(dir, arm.reach);

    const folk = among(this.folk, (o) => o.h);
    for (const who of folk) {
      this.harm(who, arm.people, { vx, vy, hurts: arm.hurts, burns: false });
    }
    const mates = among(this.mates, (f) => f.h);
    for (const f of mates) {
      town.strike(f.id, arm.player, vx, vy);
      town.flash("shout", f.x, f.y);
    }
    let hits = folk.length + mates.length;
    // Somebody in between catches it all.
    if (hits === 0 && !company) hits += this.beats(c, s);
    // The street over their head has windows too, but not for them.
    if (hits === 0 && !hall && !me.safe) {
      const { x, y } = me.hero;
      hits += me.cracks(x + c * arm.reach * 0.7, y + s * arm.reach * 0.7, 0.55, c * 4, s * 4);
    }
    const shop = me.inside ?? (company ? null : me.hole);
    if (shop && hits === 0) {
      // What stands right before them. A bat takes more than one thing along.
      const { x, y } = me.hero;
      const at = shop.toRoom(x + c * arm.reach * 0.7, y + s * arm.reach * 0.7);
      const all = shop.piecesAt(at, 0.45).filter((p) => !p.wall);
      for (const p of all.slice(0, arm.breaks ? 2 : 1)) this.wreck(shop, p, arm.car, vx, vy);
      hits += all.length;
    }
    if (arm.breaks && !company) {
      const loose = near.kerbs.filter((k) => k.what === "loose" && !k.pole);
      const things = among(loose, (k) => k.h);
      for (const k of things) town.smash(k, vx, vy, me);
      const wood = near.panels.filter(
        ({ kind }) => !kind.heavy && !kind.solid && kind.name !== "wire",
      );
      const boards = among(wood, () => 0, 0.9, 1);
      for (const p of boards) town.tearDown(p.key, p.x, p.y, vx, vy, p.kind.name, me);
      const carts = among(near.carts, () => 0, 0.8, 1);
      for (const cart of carts) town.trample(cart, vx, vy, me);
      hits += things.length + boards.length + carts.length;
    }
    if (hits === 0) return;
    me.shake = Math.max(me.shake, arm.breaks ? 0.22 : 0.07);
    const { x, y, h } = me.hero;
    const somebody = folk.length + mates.length > 0;
    me.mess.noise(somebody ? (arm.breaks ? "whack" : "punch") : "bump", x + c, y + s, 1, h);
  }

  /** Beats the car right in front of them. How many: one, or none. */
  private beats(c: number, s: number): number {
    const { arm, me } = this;
    const { hero, town, near, flow, loose } = me;
    const [x, y] = [hero.x + c * arm.reach * 0.75, hero.y + s * arm.reach * 0.75];
    const level = (h: number) => Math.abs(h - hero.h) <= APART;
    const parked = () => {
      const k = near.kerbs.find(
        (o) =>
          o.what === "car" &&
          level(o.h) &&
          Math.abs(o.x - x) + Math.abs(o.y - y) < 16 &&
          inBox(boxOfKerb(o, town.stands.vehicleAt(o)), x, y, 0.25),
      );
      return k ? town.unpark(k) : null;
    };
    const driven = () => {
      const b = flow.bodies.find(
        (o) =>
          o.vehicle !== undefined &&
          o.kind !== "tram" &&
          level(o.h) &&
          boxesOf(o).some((box) => inBox(box, x, y, 0.25)),
      );
      return b ? town.outOfTraffic(b) : null;
    };
    const car = loose.find((o) => level(o.h) && inBox(o, x, y, 0.25)) ?? parked() ?? driven();
    if (!car) return 0;
    town.dent(car, arm.car, c * arm.push, s * arm.push, me);
    return 1;
  }

  /** Another player sets them on fire. */
  scalded(much: number) {
    const { me } = this;
    if (me.aboard || carOf(me.hero) || me.vitals.condition !== "up") return;
    me.mess.ignite(me.hero, 3);
    me.hurt(much, "friend");
  }
  /** Another player hits them, or the police do. `how`: what it is called when it is the last bit. */
  beaten(much: number, vx: number, vy: number, how: End = "friend") {
    const { me } = this;
    const { hero } = me;
    if (me.aboard || me.vitals.condition !== "up") return;
    if (carOf(hero)) {
      // Through the window: nobody falls over in there.
      me.shake = Math.max(me.shake, 0.2);
      me.hurt(much, how);
      return;
    }
    if (much >= FLOORS) {
      me.throws(how);
      // Nobody flies through the wall of a shop.
      if (!me.inside) me.knock(vx, vy);
      hero.down = 0.7;
    } else if (me.hall) me.travels?.nudge(hero, vx * 0.04, vy * 0.04);
    else if (!me.inside) [hero.x, hero.y] = [hero.x + vx * 0.04, hero.y + vy * 0.04];
    me.shake = Math.max(me.shake, 0.2);
    me.mess.flinch(hero);
    me.town.splash(hero.x, hero.y, vx * 0.4, vy * 0.4, hero.h);
    me.hurt(much, how);
  }
}

/** Whether somebody with this has a gun with room for more bullets. */
export const needsBullets = (gear: Gear, carry: Carry): boolean =>
  ARMS.some(({ gun }, n) => {
    const own = gear[n] ?? NONE;
    return takesBullets(gun) && own >= 0 && own < mostFor(n, carry);
  });
