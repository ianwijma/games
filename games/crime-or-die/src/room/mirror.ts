/**
 * The town on a player's page. The owner's device works it out (`city.ts`); this one follows what comes in.
 * But what the player touches moves at once: a car they hit flies off here first, and a moment later the
 * version of the owner's device takes over. What they did goes there as reports. No screen.
 */
import type { Watched } from "../casino/eyes";
import type { TableView } from "../casino/table";
import { knocked } from "../drive/boat";
import { type Moor, ROPE } from "../drive/drift";
import { crashTips, tiltOf } from "../drive/heft";
import { isBoat, seatsIn } from "../drive/vehicles";
import { hashText } from "../map/num";
import { heightAt } from "../map/terrain";
import { ashore } from "../play/afloat";
import { isTank, paddingOf } from "../play/army";
import type { Sits } from "../play/casinos";
import type { Flying } from "../play/chopper";
import type { Pad } from "../play/dealers";
import type { Drop } from "../play/drop";
import { lastsFor, SWIMS } from "../play/effects";
import { DEALS, type Deal } from "../play/garage";
import { carOf, type Guest, type Hero } from "../play/guest";
import { DOES, type Does, type JobSight } from "../play/jobsight";
import type { Kerb, ParkedLook } from "../play/kerb";
import type { Strength } from "../play/law";
import { ENDS, type End, type Stats } from "../play/lives";
import type { Loose } from "../play/loose";
import type { Line as ShotLine } from "../play/seats";
import type { Shove } from "../play/shove";
import { Town } from "../play/town";
import { UPS } from "../play/upgrades";
import type { World } from "../play/world";
import type { Cart } from "../shops/carts";
import { HASTES, type Leaver } from "../shops/comings";
import { type Company, shopId } from "../shops/company";
import type { Inside } from "../shops/inside";
import { homeOf } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import type { UpId } from "../shops/upids";
import type { Hauler } from "../traffic/atwork";
import type { Body } from "../traffic/body";
import type { Jet } from "../traffic/brigade";
import type { Plank } from "../traffic/planks";
import type { Rounder } from "../traffic/rounds";
import type { Walker } from "../traffic/walker";
import { happened } from "./happenings";
import type { Gone } from "./head";
import { type Followed, followed, hearsCar, nothing, PUSH, passesOn, rolls } from "./mirror/cars";
import { CasinoOnPage } from "./mirror/casino";
import { FindsOnPage } from "./mirror/finds";
import { type MirrorFlow, Shown } from "./mirror/flow";
import { HearingOnPage } from "./mirror/hearing";
import { HelicopterOnPage } from "./mirror/helicopter";
import { JobOnPage } from "./mirror/jobs";
import { OilOnPage } from "./mirror/oil";
import { RaftsOnPage } from "./mirror/rafts";
import { StreetOnPage } from "./mirror/street";
import { TrafficOnPage } from "./mirror/traffic";
import { BREAKS, FOLLOWS, NIGHTS, type PageSystems, PICTURES, pageSystemsOf } from "./pagesystems";
import { hears } from "./parts";
import type { Took } from "./saved";
import {
  type Controls,
  MOST_LINES,
  MOST_REPORTS,
  NEUTRAL,
  type Near,
  type Pose,
  packControls,
  type Report,
  soundOfCar,
  type TownEvent,
} from "./wire";

/** Seconds something the player touched moves by itself. */
const OWN = 0.45;
/** The same for a car that another player drives, and from how hard a blow on, in metres per second. */
const [REELS, RAMS] = [0.5, 1.5];
/** Only when a blow changes its speed by this part or more. */
const THROWN = 0.35;
/** Seconds after which it has to show again what the other player really does with it, such as braking. */
const LONGEST = 1.5;
/** Seconds in which a blow between two players counts once, on whichever page it was seen first. */
const ONE_BLOW = 0.8;
/** Seconds until a blow that another page told about can be seen here too. */
const IN_SIGHT = 0.6;

/**
 * Whoever drives a car that is not the player's. What stands round them only their own page knows, so here that is nothing.
 * A boat that somebody just jumped out of asks for it.
 */
const STRANGER: Guest = {
  hero: { x: 0, y: 0 } as Hero,
  near: {
    ...{ doors: [], houses: [], walls: [], kerbs: [], carts: [], panels: [], rails: [] },
    wallsAt: () => [],
  } as never,
  away: false,
  shake: 0,
  focus: () => ({ x: Number.POSITIVE_INFINITY, y: 0 }),
  holds: () => false,
  struck() {},
  blasted() {},
  quake() {},
  mugged() {},
  glimpse() {},
  fair: false,
  threat: 0,
  shop: 0,
  bumped() {},
  earned() {},
  takes: () => false,
};

export class Mirror extends Town {
  /** Who plays on this page. */
  me: World | null = null;
  /** What it heard of the oil on the sea. */
  readonly oils: OilOnPage = new OilOnPage(this);
  /** Where the loose parts of piers are in the town. */
  readonly jetties: RaftsOnPage = new RaftsOnPage(this);
  /** The helicopter that is close by. */
  readonly chopper: HelicopterOnPage = new HelicopterOnPage(this);
  /** The job that they are in. */
  readonly work: JobOnPage = new JobOnPage(this);
  /** Where they play, and who watches them there. */
  readonly gambling: CasinoOnPage = new CasinoOnPage(this);
  /** What lies about, and what they picked up of that. */
  readonly finds: FindsOnPage = new FindsOnPage(this);
  /** What drives by itself, and who walks on the street. */
  readonly traffic: TrafficOnPage = new TrafficOnPage(this);
  readonly street: StreetOnPage = new StreetOnPage(this);
  declare readonly flow: MirrorFlow;
  declare readonly systems: PageSystems;
  /**
   * What is known of every loose car: see `mirror/cars.ts`. These, and some others that are not private, are for what is in `mirror/`: see
   * `AnyPage` there.
   */
  readonly cars = new Map<Loose, Followed>();
  readonly byId = new Map<number, Loose>();
  /** Moments of the messages that came in, the newest last. */
  private readonly heard: number[] = [];
  /** The moment of the last picture. */
  shownAt = Number.NaN;

  /** What the owner's device did not confirm yet, and the number of the first of those. */
  private readonly reports: Report[] = [];
  private first = 1;
  /** The report that put them in their car, the one that got them out, and the last one about money. */
  private boarded = 0;
  private outed = 0;
  paid = 0;
  /** The last report about a seat beside somebody who drives. */
  private joined = 0;
  /** How often somebody helped them up, and how often they were brought to a station, as far as this page knows. */
  private helped = 0;
  private jails = 0;
  /** The car they drove after the last step, and the one they sat in beside the driver. */
  wheel: Loose | null = null;
  private beside: Loose | null = null;

  constructor(flow: MirrorFlow, look: ParkedLook, diceOf?: (spot: number) => number) {
    super(flow, look, diceOf);
    flow.follow = (now) => this.place(now);
    this.stands.took = (name, x, y) => this.names.set(name, { x, y, epoch: this.epoch });
  }
  protected override makesSystems(): PageSystems {
    return pageSystemsOf(this);
  }

  // --- The small things that are gone ---

  /** Goes up when the owner's device goes on from a save. */
  epoch = 0;
  /** What is gone here, and in which epoch that was heard as news. Below zero: it is in the list. */
  readonly names = new Map<string, { x: number; y: number; epoch: number }>();
  /** The list that came in last, how far it is handled, and whether what is not in it came back. */
  private list: Gone["list"] = [];
  private handled = 0;
  private settled = false;

  /** The list of what is gone, as far as it came in. */
  missed({ list, whole }: Pick<Gone, "list" | "whole">) {
    if (list !== this.list) [this.list, this.handled, this.settled] = [list, 0, false];
    for (; this.handled < list.length; this.handled++) {
      const [name, x, y] = list[this.handled] as Took;
      this.stands.gone(name, x, y);
      this.names.set(name, { x, y, epoch: -1 });
    }
    if (!whole || this.settled) return;
    this.settled = true;
    const all = new Set(list.map(([name]) => name));
    for (const [name, { x, y, epoch }] of this.names) {
      // News of this epoch can be younger than the list.
      if (epoch === this.epoch || all.has(name)) continue;
      this.names.delete(name);
      this.stands.bringBack(name, x, y);
    }
  }

  // --- What goes up ---

  send(r: Report): number {
    this.reports.push(r);
    // The owner's device is not there. What happened long ago does not matter any more.
    if (this.reports.length > MOST_REPORTS) {
      this.reports.shift();
      this.first++;
    }
    return this.first + this.reports.length - 1;
  }
  /** What a car is called on the owner's device. */
  refTo(car: Loose): string {
    const id = this.numberOf(car);
    return id > 0 ? `c:${id}` : car.from;
  }
  numberOf(car: Loose): number {
    return this.cars.get(car)?.id ?? 0;
  }

  /** Where the player is and what they did, for the owner's device. */
  controls(see: [number, number]): Controls {
    const { me } = this;
    if (!me) return { ...NEUTRAL, see, n: this.first, r: [...this.reports] };
    const { hero, shop } = me;
    const { car } = hero;
    const state = poseOf(me);
    const level = me.travels?.level;
    const { terrain } = this.flow.city;
    const pose: Pose = {
      x: hero.x,
      y: hero.y,
      // On a platform or a train: how high that lies above the street, or below it.
      h: level ? level.high - heightAt(terrain, hero.x, hero.y) : hero.h,
      z: hero.z + me.above,
      dir: Math.atan2(hero.dy, hero.dx),
      v: hero.v,
      state,
      shop,
      burns: this.mess.burns(hero),
      sprays: me.jet !== null,
      helmet: me.helmet,
      health: me.vitals.health,
      armour: me.vitals.armour,
      left: me.vitals.left,
      arm: me.fight.armed,
      blows: me.fight.blows,
      sound: car ? soundOfCar(me.horn, me.radio) : 0,
    };
    const t = car?.trailer;
    const wheels = car && {
      ref: this.refTo(car),
      x: car.x,
      y: car.y,
      dir: car.dir % (Math.PI * 200),
      vx: car.vx,
      vy: car.vy,
      spin: car.spin,
      h: car.h,
      vh: car.vh,
      steer: car.steer,
      braking: car.braking,
      burst: car.burst === true,
      dim: car.dim === true,
      damage: Math.min(100, car.damage),
      mends: car.mends & 255,
      tilt: tiltOf(car),
      arm: car.arm ?? null,
      trailer: t ? { x: t.x, y: t.y, dir: t.dir % (Math.PI * 200) } : null,
    };
    // As long as it is not known which town listens, the numbers can be wrong. Then they wait here.
    const r = this.fresh ? [] : this.reports;
    // Before the town said what they had, this page would only take it away from them.
    const g = this.arrives ? null : me.fight.gear;
    const own = { p: pose, w: wheels, k: this.systems.docks.rig(me), g, want: false };
    // On a ferry it has to say when they were there: a tenth of a second later that is three metres further.
    const { ships } = this;
    const moment = ships.ferryUnder(car ?? hero) ? { at: ships.clock ?? this.flow.time } : {};
    return packControls({ ...own, ...moment, see, n: this.first, r });
  }

  // --- What comes in ---

  /** What is close now, `t` seconds on the clock of the city. Who takes in what, and in which order: `HEARS` in `parts.ts`. */
  hear(t: number, near: Near) {
    this.heard.push(t);
    if (this.heard.length > 8) this.heard.shift();
    hears(this, near, new HearingOnPage(this, near, t));
  }

  // What the page itself does with it, in that order.

  /** The first message of a page that is new, or after a break in the connection. */
  begins(near: Near) {
    if (!this.fresh) return;
    const { me } = this;
    this.fresh = false;
    // After a short break in the connection the numbers still fit, and what waits here still has to get
    // there. An owner's device that began again from a save counts from the start, and what waits is about
    // a town that is not there any more.
    if (near.ack < this.first - 1) {
      this.reports.length = 0;
      [this.first, this.boarded, this.outed, this.paid] = [near.ack + 1, 0, 0, 0];
      [this.joined, this.gambling.sat] = [0, 0];
      this.finds.grabbed.clear();
      // That they got into this one never arrived, and it has no number to ask for.
      const own = me?.hero.car;
      if (own && this.cars.get(own)?.id === 0) this.stepOut(own, near);
    }
    // A reload does not make anybody better.
    if (this.arrives) me?.comeBack(near.health, near.armour, near.gear);
    this.returns = this.arrives;
    this.arrives = false;
    [this.helped, this.jails] = [near.helped, near.jails];
  }
  /** What happened to them, which of their reports the town knows by now, and their money. */
  hearsPlayer(near: Pick<Near, "ack" | "money" | "helped" | "jails" | "car" | "along">) {
    const { me } = this;
    if (near.jails !== this.jails) {
      this.jails = near.jails;
      me?.jailed();
    }
    if (near.helped !== this.helped) {
      this.helped = near.helped;
      me?.getUp();
    }
    this.renumber(near.ack);
    if (near.car === 0 && near.along === 0) this.returns = false;
    while (this.reports.length > 0 && this.first <= near.ack) {
      this.reports.shift();
      this.first++;
    }
    if (me && near.ack >= this.paid) me.score = near.money;
  }
  /** The car they got into has a number now, when they took it loose themselves. */
  getsNumber(near: Near) {
    const own = this.me?.hero.car;
    const f = own && this.cars.get(own);
    if (!own || f?.id !== 0 || near.ack < this.boarded || near.car <= 0) return;
    const other = this.byId.get(near.car);
    if (other) this.remove(other);
    f.id = near.car;
    this.byId.set(near.car, own);
  }
  hearsCars(cars: Near["cars"], t: number) {
    for (const c of cars) hearsCar(this, t, c);
  }
  /** Whether they sit where the town has them: at the wheel, or beside who drives. */
  sits(near: Near) {
    this.whose(near);
    this.seated(near);
  }

  /**
   * The town counted further than this page did. The page is new and goes on from the one before it, or old
   * reports reached a town that just began again. It takes what waits here for old news, so that gets the
   * numbers after those.
   *
   * **A feature that keeps the number of a report stands here and in `begins` by its name,** and not in a list. With one list for both,
   * `gambling.sat` would get a new number too. It does not today, and that is a mistake (#420). Whoever repairs that can make the list.
   */
  private renumber(ack: number) {
    if (ack < this.first + this.reports.length) return;
    const more = ack + 1 - this.first;
    const later = (n: number) => (n >= this.first ? n + more : n);
    [this.boarded, this.outed, this.paid, this.joined] = [
      later(this.boarded),
      later(this.outed),
      later(this.paid),
      later(this.joined),
    ];
    const { grabbed } = this.finds;
    for (const [id, when] of grabbed) grabbed.set(id, later(when));
    this.first += more;
  }

  /** Nothing came in yet. */
  private fresh = true;
  /** This page is new, so it does not know yet whether they sit in a car. */
  private arrives = true;
  /** After a reload they still sit in the car they were in, as soon as its looks are here. */
  private returns = false;
  /** The owner's device begins again, or this page was away: what is known here does not count any more. Of what: `BREAKS`. */
  forget() {
    this.fresh = true;
    this.heard.length = 0;
    this.shownAt = Number.NaN;
    for (const go of BREAKS) go(this);
    const { car: drives, rides } = this.me?.hero ?? {};
    const own = [drives, rides, this.me?.machines.holds].filter((c) => !!c);
    for (const car of [...this.loose]) if (!own.includes(car)) this.remove(car);
    this.byId.clear();
    // Their numbers stay: after a short break in the connection it is still the same car there, and also after
    // a save in which they sat in it. If not, then `whose` or `seated` gets them out, and `docks` lets go of a
    // load. A car that somebody else drives does not move by itself.
    for (const car of own) {
      const id = this.cars.get(car)?.id ?? 0;
      const until = car === rides ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
      this.cars.set(car, { ...followed(this.shownAt, until), id });
      if (id > 0) this.byId.set(id, car);
    }
  }

  /**
   * Another day: overnight the owner's device repaired the city, and has a new town in it. Everything that was
   * loose here goes, and everything that was gone is back. Whoever plays has to be out of their car already.
   * What else is about yesterday: `NIGHTS`.
   */
  dawn() {
    [this.wheel, this.beside] = [null, null];
    // What was not told yet is about yesterday. The numbers go on, because the owner's device goes on counting.
    this.first += this.reports.length;
    this.reports.length = 0;
    this.forget();
    for (const [name, { x, y }] of this.names) this.stands.bringBack(name, x, y);
    this.names.clear();
    for (const go of NIGHTS) go(this);
  }

  /** Whether the car they drive is theirs on the owner's device too. */
  private whose(near: Near) {
    const { me } = this;
    if (!me) return;
    const { car } = me.hero;
    if (!car) {
      const own = this.byId.get(near.car);
      if (!own) return;
      if (this.returns) {
        this.returns = false;
        me.hero.car = own;
        this.wheel = own;
        (this.cars.get(own) as Followed).own = Number.POSITIVE_INFINITY;
      } else if (!this.wheel && near.ack >= this.outed) {
        // They got out after the save that the owner's device went on from, or that report was lost.
        this.leave(own);
      }
      return;
    }
    const f = this.cars.get(car);
    if (near.ack < this.boarded || (near.car > 0 && near.car === f?.id)) return;
    // Its looks did not come in yet, so its number is not known here.
    if (near.car > 0 && f?.id === 0) return;
    // Somebody else was first, it is a wreck now, or the owner's device began again without it.
    this.stepOut(car, near);
  }
  /** Whether they sit beside the same driver on the owner's device too. */
  private seated(near: Near) {
    const { me } = this;
    if (near.law.cuffs && me) {
      // Caught: the owner's device put them in the back of that car, whatever they were doing here.
      const own = this.byId.get(near.along);
      if (own && me.hero.rides !== own) me.cuffed(own);
      if (own) this.beside = own;
      return;
    }
    if (!me || near.ack < this.joined) return;
    const { hero } = me;
    if (hero.rides) {
      if (near.along > 0 && near.along === this.cars.get(hero.rides)?.id) return;
      // It was full, the driver sold it, or the owner's device began again without them in it.
      const { x, y, wide } = hero.rides;
      this.beside = null;
      Object.assign(hero, { rides: null, x: x + wide / 2 + 0.6, y });
      return;
    }
    const there = this.byId.get(near.along);
    if (!there || hero.car) return;
    if (this.returns) {
      this.returns = false;
      hero.rides = there;
      this.beside = there;
      // That they got out was lost, or came after the save that the owner's device went on from.
    } else this.joined = this.send(["off"]);
  }
  /** They do not sit in this car after all: they stand beside where it is here. */
  private stepOut(car: Loose, near: Near) {
    const f = this.cars.get(car);
    this.wheel = null;
    if (this.me) Object.assign(this.me.hero, { car: null, x: car.x + 1.5, y: car.y + 1.5 });
    if (f && f.id > 0 && near.cars.some((c) => c.id === f.id)) this.hand(f, 0);
    else this.remove(car);
  }

  // --- What happened: see `happenings.ts` ---

  happened(e: TownEvent, myself: string | null) {
    return happened(this, e, myself);
  }

  // --- Where everything is, for one picture ---

  /** Everything that was in the last message before this moment. The rest is gone. Who, and in which order: `PICTURES`. */
  private place(now: number) {
    const passed = Number.isNaN(this.shownAt) ? 0 : Math.min(0.1, Math.max(0, now - this.shownAt));
    this.shownAt = now;
    let known = Number.NEGATIVE_INFINITY;
    for (const t of this.heard) if (t <= now) known = t;
    for (const go of PICTURES) go(this, now, passed, known);
  }
  /** The loose cars: see `mirror/cars.ts`. */
  slides(now: number, known: number) {
    for (const [car, f] of [...this.cars]) rolls(this, car, f, now, known);
  }

  // --- What the player does: here at once, and as a report to the owner's device ---

  /** The loose car with this number in the town. */
  override numbered(id: number): Loose | null {
    return this.byId.get(id) ?? null;
  }
  /** What a loose car was before, as a hash of its name in the town. 0: nothing, or not known. */
  wasOf(car: Loose): number {
    return (car.from ? hashText(car.from) : this.cars.get(car)?.was) ?? 0;
  }
  /** From now on it moves by itself for so many seconds. */
  hand(f: Pick<Followed, "own">, seconds: number) {
    f.own = this.shownAt + seconds;
  }
  /** The same for a feature, that knows the car and not what is known of it: see `pagetown.ts`. */
  goesAlone(car: Loose, seconds: number) {
    const f = this.cars.get(car);
    if (!f) return;
    f.held = false;
    this.hand(f, seconds);
  }

  override free(...args: Parameters<Town["free"]>): Loose {
    const car = super.free(...args);
    this.cars.set(car, followed(this.shownAt, this.shownAt + OWN));
    return car;
  }
  /** One that the owner's device told of: that does not move by itself. */
  puts(...args: Parameters<Town["free"]>): Loose {
    return super.free(...args);
  }
  override remove(car: Loose) {
    super.remove(car);
    const f = this.cars.get(car);
    if (f) this.byId.delete(f.id);
    this.cars.delete(car);
  }
  override driverOf(car: Loose): Guest | null {
    if (this.me?.hero.car === car) return this.me;
    const f = this.cars.get(car);
    return f && f.driver !== null ? STRANGER : null;
  }
  /** Only their own. That of a friend is put on its spot once in a picture, and goes along with the deck in every step of it. */
  override tellsWhere(car: Loose): boolean {
    return this.me?.hero.car === car;
  }
  override hasPassenger(car: Loose): boolean {
    return super.hasPassenger(car) || (this.cars.get(car)?.along ?? 0) > 0;
  }
  override hasSeat(car: Loose): boolean {
    const { driver = null, along = 0, police = null } = this.cars.get(car) ?? {};
    // Through the hatch of a tank they get in anyway.
    if (police && !isTank(car)) return false;
    if (this.work.locked > 0 && this.cars.get(car)?.id === this.work.locked) return false;
    return along + (driver === null ? 0 : 1) < seatsIn(car.vehicle);
  }
  override crewed(car: Loose): boolean {
    return (this.cars.get(car)?.police ?? null) !== null;
  }
  override hasSiren(car: Loose): boolean {
    return this.cars.get(car)?.police === "on";
  }
  override holdsOthers(car: Loose, than: Guest): boolean {
    if (carOf(than.hero) === car) return false;
    const { driver = null, along = 0 } = this.cars.get(car) ?? {};
    return driver !== null || along > 0;
  }
  override rideAlong(who: Guest, car: Loose) {
    this.returns = false;
    super.rideAlong(who, car);
    this.beside = car;
    this.joined = this.send(["along", this.refTo(car)]);
  }
  override isHeld(car: Loose): boolean {
    return super.isHeld(car) || (this.cars.get(car)?.held ?? false);
  }
  override refOf(b: Body): string {
    return `b:${b.id}`;
  }
  override unpark(k: Kerb): Loose {
    this.send(["pull", k.key]);
    return super.unpark(k);
  }
  /** Not with a "pull": then the wind would take it along. */
  override boards(k: Kerb): Loose {
    this.send(["boards", k.key]);
    const boat = super.unpark(k);
    boat.moor = { x: boat.x, y: boat.y, rope: 0 };
    return boat;
  }
  override unstack(k: Kerb): Loose {
    this.send(["pull", k.key]);
    return super.unstack(k);
  }
  override outOfTraffic(b: Body): Loose | null {
    // A lorry with a trailer is measured from the middle of the whole, as in the real traffic.
    const car = super.outOfTraffic(b);
    if (car) {
      this.send(["pull", car.from]);
      // Who sits in it, only the owner's device knows.
      car.aboard = [];
    }
    return car;
  }
  /** How much it took so far, only the owner's device knows. */
  override batter(b: Body, much: number) {
    if (much > 0) this.send(["batter", this.refOf(b), much]);
  }
  override offField(r: Rounder): Loose {
    this.send(["pull", `field:${r.id}`]);
    const car = super.offField(r);
    car.aboard = [];
    return car;
  }
  override offRound(r: Rounder): Loose {
    this.send(["pull", `field:${r.id}`]);
    const car = super.offRound(r);
    // Who steers it, only the owner's device knows.
    car.aboard = [];
    this.ships.letGo(car);
    return car;
  }
  override offLine(n: number): Loose {
    this.send(["pull", `ferry:${n}`]);
    const car = super.offLine(n);
    car.aboard = [];
    return car;
  }
  override cameFrom(car: Loose, name: string): boolean {
    return super.cameFrom(car, name) || this.wasOf(car) === hashText(name);
  }
  override outOfYard(h: Hauler): Loose {
    this.send(["pull", `yard:${h.id}`]);
    const car = super.outOfYard(h);
    car.aboard = [];
    return car;
  }
  override letOut(): null {
    return null;
  }
  override board(who: Guest, car: Loose) {
    this.returns = false;
    this.boarded = this.send(["in", this.refTo(car)]);
    // Nobody tells this page what it did itself, so it shows here at once who jumps off a boat.
    this.allJump(car);
    if (isBoat(car) && car.driven && !this.crewed(car)) {
      const { x, y, dry } = ashore(car, this.ground, () => true);
      if (!dry) this.flash("plunge", x, y, SWIMS + car.dice);
    }
    [car.idle, car.wild, car.by, car.driven] = [0, false, who, false];
    this.wheel = car;
  }
  override meet(a: Loose, b: Loose, hurt: (hard: number, other: number) => void) {
    const { x, y, dir, vx, vy, spin } = a;
    const other = { x: b.x, y: b.y, dir: b.dir, vx: b.vx, vy: b.vy, spin: b.spin };
    let hard = 0;
    super.meet(a, b, (much, other) => {
      hard = much;
      hurt(much, other);
    });
    const f = this.cars.get(b);
    if (hard <= 0 || !f || this.me?.hero.car !== a) return;
    if (f.driver !== null) {
      // They felt this blow already, when the other page said so. Here it only comes into sight now, and all it
      // still does is keep the two apart.
      const known = this.now - f.warned < IN_SIGHT;
      if (hard >= RAMS && known) Object.assign(a, { vx, vy, spin });
      // What another player drives also reels for a moment. Otherwise it would drive on right through them, until
      // the news comes that it was hit.
      if (hard >= RAMS && !known) f.rammed = this.now;
      // As long as they touch it keeps what it got. Back at the speed it had, it would get the same push twice.
      // A lorry hardly feels it. It drives on, so here it goes on following whoever drives it.
      const thrown = Math.hypot(b.vx - other.vx, b.vy - other.vy);
      const reels = f.own > this.shownAt;
      if (!reels) f.reeled = this.now;
      const light = reels || thrown > THROWN * Math.hypot(other.vx, other.vy);
      if (light && this.now - f.reeled < LONGEST) this.hand(f, REELS);
      // They are the one who is pushed. What that does to the other, the other page says. A real blow is always
      // news, whoever pushed until now.
      if (this.now - f.told < ONE_BLOW && (known || hard < RAMS)) return;
      const { give } = f;
      give.dvx += b.vx - other.vx;
      give.dvy += b.vy - other.vy;
      give.dspin += b.spin - other.spin;
      give.hard = Math.max(give.hard, hard);
      if (hard >= 3) passesOn(this, b, f);
      return;
    }
    this.hand(f, OWN);
    const again = this.now - f.pushed;
    if (again < PUSH && hard < 3) return;
    f.pushed = this.now;
    const turned = (d: number) => d % (Math.PI * 200);
    const { x: ox, y: oy, vx: ovx, vy: ovy, spin: ospin } = other;
    this.send([
      ...(["hit", this.refTo(b), x, y, turned(dir), vx, vy, spin] as const),
      // This page is a bit behind the town, so there the other one is further on already. The town does it over
      // with both where they were here, at that moment.
      ...([this.shownAt, ox, oy, turned(other.dir), ovx, ovy, ospin] as const),
    ]);
  }
  override reels(car: Loose): boolean {
    const f = this.cars.get(car);
    return f !== undefined && f.driver !== null && f.own > this.shownAt;
  }
  /** On the page of another player they were hit. When they did not feel it here, they do now. */
  felt({ car, dvx, dvy, dspin, hard }: Extract<TownEvent, { k: "ram" }>) {
    const { me } = this;
    const own = me?.hero.car;
    const other = this.byId.get(car);
    const f = other && this.cars.get(other);
    if (!me || !own || !f || this.now - f.rammed < ONE_BLOW) return;
    // Only a real blow, so not every piece of a long push.
    if (hard >= RAMS) f.warned = this.now;
    f.told = this.now;
    f.give = nothing();
    Object.assign(own, { vx: own.vx + dvx, vy: own.vy + dvy, spin: own.spin + dspin });
    crashTips(own, dvx, dvy);
    if (own.float && isBoat(other)) knocked(own.float, hard, other.mass / (own.mass + other.mass));
    me.rammed(hard);
  }
  override runDown(
    w: Walker,
    vx: number,
    vy: number,
    by: Guest | null,
    blow: boolean | null = null,
  ): boolean {
    const counts = super.runDown(w, vx, vy, by, blow);
    if (w.state === "fly" && w instanceof Shown && w.own < this.shownAt) {
      this.send(["run", w.id, vx, vy, blow]);
      w.own = this.shownAt + 1;
    }
    return counts;
  }
  override knockDown(w: Walker, vx: number, vy: number, soft: boolean): boolean {
    const fell = super.knockDown(w, vx, vy, soft);
    if (fell && w instanceof Shown) {
      this.send(["push", w.id, vx, vy, soft]);
      w.own = this.shownAt + 1;
    }
    return fell;
  }
  /** One that knocks somebody over does so at once. How many smaller ones they had, only the town knows. */
  override punch(
    w: Walker,
    much: number,
    vx: number,
    vy: number,
    by: Guest | null,
    hurts: boolean,
  ): boolean {
    if (w.state === "fly" || w.state === "lie") return false;
    if (much * paddingOf(w.kind.name) >= 100) {
      this.runDown(w, vx, vy, by, hurts);
      return true;
    }
    this.send(["punch", w.id, much, vx, vy, hurts]);
    this.unleash(w, vx, vy);
    this.nick(w.x, w.y, vx, vy, w.low);
    return false;
  }
  override dent(car: Loose, much: number, vx: number, vy: number, by: Guest | null) {
    if (this.spares(car, by)) return;
    super.dent(car, much, vx, vy, by);
    this.send(["dent", this.refTo(car), much, vx, vy]);
  }
  /** Who sits in a car only the town knows. The line is seen from the car, because that drove on in the meantime. */
  override shootsInto(car: Loose, lines: readonly ShotLine[], by: Guest | null) {
    if (this.spares(car, by)) return;
    const all = lines.slice(0, MOST_LINES).flatMap(({ a, b, way }) => [a, b, way]);
    this.send(["seat", this.refTo(car), all.map((v) => Math.round(v * 100) / 100)]);
  }
  /** The town counts the shots of everybody, and lets people run. */
  override bang() {}
  /** One that floors them does so at once. How many smaller ones they had, only the town knows. */
  override brawl(place: Company, n: number, much: number, blow: Shove, by: Guest) {
    const p = place.people[n];
    if (!p || p.down > 0) return;
    by.offends?.(place, n);
    const { vx, vy, hurts, burns } = blow;
    this.send(["inside", place.id, n, much, vx, vy, hurts, burns, p.look.kind.name]);
    this.brawled(place, n, much >= 100, blow, by.foeIn?.(place));
  }
  /** Only this page knows that, and only the town can let them walk on over the street. */
  override leaves(_by: Guest, place: Inside, { door, who, trip, haste }: Leaver) {
    const which = Number.isFinite(trip) ? trip : 0;
    this.send(["leaves", place.id, door, who, which, HASTES.indexOf(haste)]);
  }
  /** What this page set on fire a moment ago. Once is enough for the town. */
  private readonly lit = new Map<unknown, number>();
  private once(what: unknown): boolean {
    if ((this.lit.get(what) ?? Number.NEGATIVE_INFINITY) > this.now - 2) return false;
    if (this.lit.size > 60) this.lit.clear();
    this.lit.set(what, this.now);
    return true;
  }
  override torch(w: Walker, dx: number, dy: number, _by: Guest | null) {
    if (!this.once(w)) return;
    this.mess.ignite(w, 0.6);
    this.send(["torch", w.id, dx, dy]);
  }
  override light(tree: Kerb) {
    if (this.once(tree.key)) this.send(["light", tree.key]);
  }
  private kindled = Number.NEGATIVE_INFINITY;
  override kindles(x: number, y: number) {
    // A flamethrower does that ten times a second.
    if (this.now - this.kindled < 0.25) return;
    this.kindled = this.now;
    this.send(["kindle", x, y]);
  }
  override scald(friend: string, much: number) {
    this.send(["scald", friend, much]);
  }
  override strike(friend: string, much: number, vx: number, vy: number) {
    this.send(["strike", friend, much, vx, vy]);
  }
  override shove(car: Loose, vx: number, vy: number, by: Guest | null) {
    super.shove(car, vx, vy, by);
    this.send(["shove", this.refTo(car), vx, vy]);
    const f = this.cars.get(car);
    if (f) this.hand(f, OWN);
  }
  override smash(k: Kerb, vx: number, vy: number) {
    super.smash(k, vx, vy);
    this.send(["smash", k.key, vx, vy]);
  }
  override trample(c: Cart, vx: number, vy: number) {
    super.trample(c, vx, vy);
    this.send(["cart", c.key, vx, vy]);
  }
  override tearDown(key: string, x: number, y: number, vx: number, vy: number, made: string) {
    super.tearDown(key, x, y, vx, vy, made);
    // Where the shop windows and the walls of a closed building are, the owner's device does not look.
    if (homeOf(key)) this.send(["glass", key, x, y, vx, vy]);
    else this.send(["panel", key, vx, vy]);
  }
  override splinter(p: Plank, vx: number, vy: number, by: Guest | null) {
    if (this.stands.taken.has(p.key) && !this.rafts.of(p.key)) return;
    super.splinter(p, vx, vy, by);
    this.send(["panel", p.key, vx, vy]);
  }
  /** What nothing holds to the land any more, and what falls apart in two, the owner's device says. */
  override hangsLoose() {}
  override comesOff(key: string) {
    this.rafts.of(key)?.planks.delete(key);
  }
  /** A wreck that goes down does that here as well, all of them in `step`. When it is gone the owner's device says. */
  override goesUnder() {}
  /** What is in it the owner's device says. */
  override unboxes(_by: Guest, box: Loose) {
    if (this.once(`box:${this.refTo(box)}`)) this.send(["unbox", this.refTo(box)]);
  }
  /** What is below a car that comes down from a crane, the owner's device says. */
  override crush() {}
  override uncouple(car: Loose): boolean {
    if (!car.trailer || Math.hypot(car.vx, car.vy) > 2) return false;
    this.send(["drop"]);
    car.trailer = null;
    return true;
  }
  override couple(car: Loose) {
    const before = [...this.trailers];
    super.couple(car);
    const taken = before.find((t) => !this.trailers.includes(t));
    if (taken) this.send(["hook", taken.id]);
  }
  override sell(car: Loose, pad: Pad): number | null {
    const price = super.sell(car, pad);
    if (price !== null) this.paid = this.send(["sell"]);
    return price;
  }
  /** It is off the ground at once. How much is on the truck now the owner's device says. */
  override loadsUp(_by: Guest, k: Kerb, car: Loose): boolean {
    if (!this.once(k.key)) return false;
    this.stands.take(k.key, k.x, k.y);
    this.send(["stock", k.key, this.refTo(car)]);
    return true;
  }
  override unloads(car: Loose, pad: Pad): number | null {
    const price = super.unloads(car, pad);
    if (price !== null) this.paid = this.send(["sell"]);
    return price;
  }
  /** The hoses of the fire brigade, on the floor this player looks at. */
  lines: Near["hoses"] = [];
  override hosesFor(): Near["hoses"] {
    return this.lines;
  }
  /** Only the town says who has flat tyres. */
  override spikes() {}

  override get flying(): Flying | null {
    return this.chopper.air;
  }
  override hitAir(much: number) {
    if (this.chopper.air) this.flash("glass", this.chopper.air.x, this.chopper.air.y);
    this.send(["air", Math.min(100, much)]);
  }
  override mend(car: Loose) {
    super.mend(car);
    this.send(["mend", this.refTo(car)]);
  }
  override pay(price: number) {
    this.paid = this.send(["pay", Math.min(1e7, Math.round(price))]);
  }
  override spends(price: number) {
    this.send(["spend", Math.min(1e7, Math.round(price))]);
  }
  override betters(id: UpId, step: number): boolean {
    this.send(["better", UPS.indexOf(id), step]);
    return true;
  }
  override deals(place: number, { what, stock }: Deal) {
    this.send(["garage", place, DEALS.indexOf(what), stock]);
  }
  override lose(much: number) {
    this.paid = this.send(["lose", Math.min(1e7, Math.round(much))]);
  }
  /** The bill of that life comes back a moment later. */
  override ends(how: End) {
    this.send(["end", ENDS.indexOf(how)]);
  }
  /** What they did in all their lives, as it was when they asked last. Null: they did not, or it is on its way. */
  stats: Stats | null = null;
  asksStats() {
    this.send(["stats"]);
  }
  override deposit() {
    this.paid = this.send(["bank"]);
  }
  override get bags(): Near["bags"] {
    return this.finds.sacks;
  }
  override leaveBag(_who: Guest, _much: number, x: number, y: number, lost = false) {
    this.paid = this.send(["bag", x, y, lost]);
  }
  /** What is in it the town says a moment later. */
  override grab(_who: Guest, bag: Drop) {
    const { all } = this.supplies;
    all.splice(0, all.length, ...all.filter((d) => d !== bag));
    this.finds.grabbed.set(bag.id, this.send(["grab", bag.id]));
  }
  override rob(friend: string) {
    this.send(["rob", friend]);
  }
  override yields() {
    this.send(["yield"]);
  }
  /** How strong the police of this world are. The page says so: here nobody thinks about them. */
  strength: Strength = "off";
  override forces(): Strength {
    return this.strength;
  }
  override suspects(_who: Guest, heat: number) {
    this.send(["wanted", heat]);
  }
  override caught() {
    this.send(["caught"]);
  }
  override respray(car: Loose, colour: Loose["colour"]) {
    super.respray(car, colour);
    this.send(["paint", this.refTo(car), colour]);
  }

  // --- A job for the whole group: see `mirror/jobs.ts` ---

  override jobOf(): JobSight | null {
    return this.work.job;
  }
  override jobDoes(_by: Guest, what: Does, on = true) {
    this.send(["job", DOES.indexOf(what), on]);
    // At once in their own hands. Whether that is so the owner's device says a moment later.
    if (this.work.job && what !== "work") {
      this.work.job = { ...this.work.job, carries: what === "take", can: "none" };
    }
  }

  // --- How a boat is held ---

  override moors(who: Guest, car: Loose, moor: Moor | null) {
    super.moors(who, car, moor);
    this.send(["moor", this.refTo(car), moor?.rope ?? -1, car.x, car.y]);
    // The news of now still says how it was.
    this.heldAt.set(car, this.now);
  }
  /** When this page itself tied a boat up or let it go. */
  private readonly heldAt = new WeakMap<Loose, number>();
  /** The town says how a boat is held. Where its anchor lies is about where the boat is now. */
  holds(car: Loose, how: "tie" | "anchor" | null) {
    if (this.now - (this.heldAt.get(car) ?? Number.NEGATIVE_INFINITY) < 2) return;
    if (how === null) car.moor = null;
    else car.moor ??= { x: car.x, y: car.y, rope: how === "tie" ? 0 : ROPE };
  }

  /** The owner's device opens it, and says so to everybody. */
  override liftGate(_by: Guest | null, unit: Unit) {
    this.send(["gate", shopId(hashText(unit.key))]);
  }
  override holdsUp(_by: Guest, floor: Unit, stall: number) {
    this.send(["holdup", shopId(hashText(floor.key)), stall]);
  }
  override letsTillGo(_by: Guest, part: number) {
    this.send(["till", Math.round(Math.min(1, part) * 100)]);
  }
  override opensRoom(_by: Guest, floor: Unit, number: number, kicked: boolean) {
    this.send(["door", shopId(hashText(floor.key)), number, kicked]);
  }
  override searchesRoom(_by: Guest, floor: Unit, number: number) {
    this.send(["search", shopId(hashText(floor.key)), number]);
  }

  // --- In a casino: see `mirror/casino.ts` ---

  override sitDown(_by: Guest, { place, stool }: Sits) {
    this.gambling.table = null;
    this.gambling.sat = this.send(["sit", this.me?.shop ?? 0, place.n, stool]);
  }
  override standUp() {
    this.gambling.table = null;
    this.paid = this.send(["rise"]);
  }
  /** The owner's device draws what comes of it. Here the money goes at once. */
  override bets(_by: Guest, what: number, much: number) {
    this.me?.spends(much);
    this.paid = this.send(["bet", what, much]);
  }
  override throwsDice(_by: Guest, n: number, hand: readonly number[]) {
    this.send(["dice", n, hand]);
  }
  override tableOf(): TableView | null {
    return this.gambling.table;
  }
  override watched(): Watched | null {
    return this.gambling.eyes;
  }
  override barred(): readonly number[] {
    return this.gambling.shutFor;
  }
  override cough() {
    this.send(["cough"]);
    // It takes a moment until that comes back, and nobody coughs twice.
    if (this.gambling.eyes) this.gambling.eyes = { ...this.gambling.eyes, told: true };
  }
  override helpUp(friend: string) {
    this.send(["help", friend]);
  }
  override dress(...[top, hair, legs]: Parameters<Town["dress"]>) {
    this.send(["look", top, hair, legs]);
  }
  override spray(car: Loose): Jet {
    return this.jetOf(car);
  }
  /** The money itself comes from the owner's device. Here it only flies up. */
  override earn(_who: Guest | null, much: number, x: number, y: number) {
    this.flash("money", x, y, much);
  }
  /** How much it is the owner's device says: only there is a combo. See `gain` in `wire/events.ts`. */
  override harms(_who: Guest | null, _hits: unknown, x: number, y: number) {
    this.flash("money", x, y);
  }
  override jumped(_by: Guest, seconds: number) {
    this.send(["jump", Math.min(100, Math.round(seconds * 10))]);
  }

  /** One step for what moves by itself here: see `pagesystems.ts`. All the rest is placed once for every picture. */
  override step() {
    for (const go of FOLLOWS) go(this);
  }
  /** Whether they are still in the car that they drove after the last step. */
  leftWheel() {
    const car = this.me?.hero.car ?? null;
    if (this.wheel && this.wheel !== car) this.left(this.wheel);
    this.wheel = car;
  }
  /** The same for the seat beside somebody who drives. */
  leftSeat() {
    const { car = null, rides = null } = this.me?.hero ?? {};
    // Taking the wheel is a report of its own.
    if (this.beside && !rides && this.beside !== car) this.joined = this.send(["off"]);
    this.beside = rides;
  }
  /** What moves by itself here for a moment, until it slides into what the owner's device says. */
  rollsOn() {
    const car = this.me?.hero.car ?? null;
    for (const [c, f] of [...this.cars]) {
      if (c !== car && f.own > this.shownAt && !this.isHeld(c)) this.roll(c);
    }
  }
  /** What was to be seen for a moment is over. */
  fades() {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      if (e && this.now - e.since > lastsFor(e)) this.effects.splice(i, 1);
    }
  }
  /** They are not in this car any more: from here on the owner's device lets it roll out. */
  private left(car: Loose) {
    this.leave(car);
    // What it runs into without a driver is for the owner's device to say.
    car.wild = false;
    const f = this.cars.get(car);
    if (f) this.hand(f, OWN);
  }
  /** Says that nobody drives it any more, and how it is now. */
  private leave(car: Loose) {
    const { x, y, dir, vx, vy, spin, h, damage, wild } = car;
    const at = [x, y, dir % (Math.PI * 200), vx, vy, spin] as const;
    this.outed = this.send(["out", ...at, h, Math.min(100, damage), wild]);
  }
}

/** What somebody looks like from outside. */
export function poseOf(w: World): Pose["state"] {
  const { hero, travels } = w;
  if (hero.car) return "drive";
  if (hero.rides) return "along";
  if (w.machines.run) return "crane";
  // While they still fly they cannot be helped.
  const moves = hero.z > 0 || hero.vz > 0 || Math.hypot(hero.vx, hero.vy) > 2;
  if (w.vitals.condition === "down" && !moves) return "down";
  if (w.arrested && !moves) return "caught";
  if (travels?.now) return travels.now.kind;
  if (w.tending) return "help";
  if (w.inBed) return w.gown === "suit" ? "bunk" : "bed";
  if (w.seat) return w.seat.place.stands ? "bets" : "plays";
  if (w.inside) return w.gown ?? (w.hauls ? "hauls" : "inside");
  if (w.binned) return "bin";
  if (w.climbPart !== null) return "climb";
  const { z, vz, down, vx, vy, flails, v, swims } = hero;
  if (z > 0 || vz > 0 || (down > 0 && Math.hypot(vx, vy) > 2)) return flails ? "flail" : "fly";
  if (down > 0) return "lie";
  if (swims) return "swim";
  if (w.hauls) return "hauls";
  return v > 5.5 ? "run" : v > 0.2 ? "walk" : "stand";
}
