/**
 * What somebody has in their hands and what they do with it: which way a blow or a shot goes, when it lands, and
 * on whom or what. What that does to the town is in `town.ts`, the weapons themselves are in `people/arms.ts`, and the
 * way of a bullet is in `shots.ts`. No screen.
 */
import { STEP } from "../drive/car";
import { hash, unit } from "../map/num";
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
import { BROAD } from "./airborne";
import { CANNON, isTank, paddingOf } from "./army";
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
import { CLOSE_BY, LINGERS, MOST_TRACES } from "./fight/numbers";
import { mans, shooting, winding } from "./fight/trigger";
import { groupOf, nextOf, type Only, pickOf } from "./groups";
import { carOf } from "./guest";
import type { End } from "./lives";
import type { Loose } from "./loose";
import type { Muzzle } from "./muzzle";
import { Part } from "./part";
import { type Line, lineThrough } from "./seats";
import { fuseOf, SPEED } from "./shells";
import { endOf, outOf, roundAhead, type Stop } from "./shots";
import type { Shove } from "./shove";
import { further, wayOf } from "./ways";
import type { Wish, World } from "./world";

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
      else if (arm.gun.shot === "flame") this.spew(blow.dir);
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
  private way(from: Muzzle, reach: number, others: readonly Friend[], car: Loose | null): Stop {
    return wayOf(this.me, from, reach, others, car);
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
  send({ dir, far: points }: { dir: number; far?: number }) {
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
}

/** Whether somebody with this has a gun with room for more bullets. */
export const needsBullets = (gear: Gear, carry: Carry): boolean =>
  ARMS.some(({ gun }, n) => {
    const own = gear[n] ?? NONE;
    return takesBullets(gun) && own >= 0 && own < mostFor(n, carry);
  });
