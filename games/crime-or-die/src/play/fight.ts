/**
 * What somebody has in their hands, and a step of who fights: **the order of it is in here, and all that they remember.** What they do with it is
 * in `fight/`, by subject: when a blow or a shot begins (`trigger.ts`), who is there to hit (`around.ts`), what a bullet does (`shooting.ts`), what
 * flies out of their hands (`sending.ts`), what a blow lands on (`hitting.ts`), and their bullets (`bullets.ts`). Those pieces ask each other by
 * way of this class. What it does to the town is in `town.ts`, the weapons themselves are in `people/arms.ts`, and the way of a bullet is in
 * `shots.ts`. No screen.
 */
import { STEP } from "../drive/car";
import {
  ARMS,
  ARMS_INSIDE,
  type Arm,
  type ArmId,
  armOf,
  type Carry,
  comesDown,
  type Gear,
  type Gun,
  inOrder,
  isThrown,
  mostFor,
  NONE,
  numberOfArm,
  START,
  takesBullets,
} from "../people/arms";
import type { Friend } from "../people/health";
import type { Inside } from "../shops/inside";
import type { Piece } from "../shops/pieces";
import { CANNON, isTank } from "./army";
import {
  facing,
  folk,
  helped,
  mates,
  outdoors,
  rim,
  rivals,
  type Somebody,
  targets,
} from "./fight/around";
import { give, never, put, refill, wear } from "./fight/bullets";
import { among, beaten, harm, land, scalded, smashes, wreck } from "./fight/hitting";
import { CLOSE_BY, LINGERS } from "./fight/numbers";
import { send, spew } from "./fight/sending";
import { bang, seen, shoot, upTo } from "./fight/shooting";
import { mans, shooting, winding } from "./fight/trigger";
import { groupOf, nextOf, type Only, pickOf } from "./groups";
import { carOf } from "./guest";
import type { End } from "./lives";
import type { Loose } from "./loose";
import type { Muzzle } from "./muzzle";
import { Part } from "./part";
import { endOf, type Stop } from "./shots";
import type { Shove } from "./shove";
import { wayOf } from "./ways";
import type { Wish } from "./wish";
import type { World } from "./world";

/**
 * In a car: which gun comes out by itself, the first of these that they have bullets for. Everything with a `gun` that somebody can carry is
 * in here, and one that is not named comes behind these.
 */
export const OUT_FIRST: readonly ArmId[] = inOrder([
  ...(["smg", "rifle", "pistol", "revolver", "shotgun", "minigun", "flamer"] as const),
  ...(["molotov", "grenade", "fireworks", "launcher", "rocket", "sniper", "teddy"] as const),
]).flatMap(({ id, gun, mounted }) => (gun && !mounted ? [id] : []));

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
  bullets: number[] = [...START];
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
  look(dir: number, seconds: number) {
    this.looks = { dir, until: Math.max(this.looks.until, this.me.now + seconds) };
  }
  /** How many metres away the mouse points. Without a mouse there is no end to it. */
  points = Number.POSITIVE_INFINITY;
  /** The last bullets that anybody shot here. */
  readonly traces: Trace[] = [];
  /** Goes up when they pull the trigger and nothing comes out. */
  clicks = 0;
  /** Seconds before they can hit again. */
  rests = 0;
  /** Seconds that the barrels of a minigun turn already: see `Arm.spins`. */
  spun = 0;
  rolled = 0;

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

  // --- Bullets: see `fight/bullets.ts` ---

  wear(gear: Gear) {
    return wear(this, gear);
  }
  put(number: number, left: number) {
    return put(this, number, left);
  }
  never(on: boolean) {
    return never(this, on);
  }
  give(id: ArmId): boolean {
    return give(this, id);
  }
  refill(): boolean {
    return refill(this);
  }
  /** Their guns never run out of bullets. Only a cheat does that: see `designer/cheats.tsx`. */
  endless = false;

  // --- What is in their hands ---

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
  /** Whether a box of bullets is of any use to them. */
  get needs(): boolean {
    return needsBullets(this.bullets, this.me.town.carry);
  }

  // --- A step ---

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
      mans(this, tank, wish);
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
    if (thrown) winding(this, busy ? { ...wish, fire: false, off: true } : wish, aim);
    else shooting(this, wish, aim, busy);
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
      if (!arm.gun) land(this, blow.dir);
      else if (arm.gun.shot === "bullets") this.shoot(arm, arm.gun, blow.dir);
      else if (arm.gun.shot === "flame") spew(this, blow.dir);
      else this.send(blow);
    }
    blow.t += STEP;
    if (blow.t >= Math.max(arm.every, 0.12)) this.blow = null;
  }

  /** A tap that came a bit too soon after the last shot: seconds that it still counts, and which way it was. */
  late = { left: 0, aim: null as number | null };

  // --- The button: see `fight/trigger.ts` ---

  /** What they hold back to throw it (feedback 176): which way it goes, and how many metres. */
  winds: { dir: number; far: number } | null = null;
  /** They let go of the button, but their arm is not ready yet. */
  lets = false;

  // --- Who is there, and whom they mean: see `fight/around.ts` ---

  get mates(): Friend[] {
    return mates(this);
  }
  get rivals(): Friend[] {
    return rivals(this);
  }
  get outdoors(): Somebody[] {
    return outdoors(this);
  }
  rim(dir: number): number {
    return rim(this, dir);
  }
  get folk(): Somebody[] {
    return folk(this);
  }
  targets(reach: number): { far: number; to: number }[] {
    return targets(this, reach);
  }
  facing(): number {
    return facing(this);
  }
  helped(aim: number): number {
    return helped(this, aim);
  }

  // --- What it lands on: see `fight/hitting.ts` ---

  harm(who: Pick<Somebody, "walker" | "person" | "place">, much: number, blow: Shove) {
    return harm(this, who, much, blow);
  }
  smashes(from: Muzzle, dir: number, panes: readonly number[] = []) {
    return smashes(this, from, dir, panes);
  }
  wreck(shop: Inside, piece: Piece, much: number, vx: number, vy: number) {
    return wreck(this, shop, piece, much, vx, vy);
  }
  among(dir: number, reach: number) {
    return among(this, dir, reach);
  }
  scalded(much: number) {
    return scalded(this, much);
  }
  beaten(much: number, vx: number, vy: number, how: End = "friend") {
    return beaten(this, much, vx, vy, how);
  }
  /** The first thing on the way of a bullet, wherever they are. `car`: the one it comes out of. */
  way(from: Muzzle, reach: number, others: readonly Friend[], car: Loose | null): Stop {
    return wayOf(this.me, from, reach, others, car);
  }

  // --- Where they aim ---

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

  // --- Bullets on their way: see `fight/shooting.ts` ---

  seen(from: Muzzle, number: number, car: Loose | null = null) {
    return seen(this, from, number, car);
  }
  shoot(arm: Arm, gun: Gun, dir: number) {
    return shoot(this, arm, gun, dir);
  }
  upTo(from: Muzzle, reach: number): number | null {
    return upTo(this, from, reach);
  }
  bang(outside: Muzzle | null = null) {
    return bang(this, outside);
  }

  // --- What flies out of their hands, and a flame: see `fight/sending.ts` ---

  send(blow: { dir: number; far?: number }) {
    return send(this, blow);
  }
}

/** Whether somebody with this has a gun with room for more bullets. */
export const needsBullets = (gear: Gear, carry: Carry): boolean =>
  ARMS.some(({ gun }, n) => {
    const own = gear[n] ?? NONE;
    return takesBullets(gun) && own >= 0 && own < mostFor(n, carry);
  });
