/**
 * Somebody who walks and drives through a town: how they move, what they bump into, which car they take and
 * what happens when it goes wrong. Everything that is not theirs alone is in `town.ts`, and the shops they go
 * into in `indoors.ts`. No screen and no dice of its own.
 */
import {
  type Box,
  drive,
  driveOf,
  HANDS_OFF,
  type Help,
  inBox,
  STEP,
  type Steering,
  speedOf,
  turnTo,
} from "../drive/car";
import { ROPE } from "../drive/drift";
import type { FenceKind } from "../drive/fencekind";
import { hasHeft } from "../drive/heft";
import { isBoat, isSki, ON_ROUND, TRAMCAR, vehicleOf } from "../drive/vehicles";
import { hash, hashText, unit } from "../map/num";
import type { System } from "../map/types";
import { ARMS, armOf, type Gear, isThrown, numberOfArm, threatOf } from "../people/arms";
import {
  BARBED,
  BESIDE,
  BURNS,
  DROWNS,
  type Friend,
  FULL,
  HELP_WINDOW,
  OWN_BLAST,
  PAIN,
  painOf,
  painOfBlast,
} from "../people/health";
import { type Company, isHall } from "../shops/company";
import { isAtHatch, upFrom } from "../shops/den";
import type { Find } from "../shops/finds";
import type { Garage, Garages } from "../shops/garages";
import type { Inside, Person } from "../shops/inside";
import { GUN } from "../shops/lawconsts";
import { type Point, WALL } from "../shops/layout";
import type { Foe } from "../shops/nerves";
import { onMapOf, type Unit } from "../shops/units";
import type { Jet } from "../traffic/brigade";
import type { Vehicles } from "../traffic/departures";
import { CRAFT, type Sailing } from "../traffic/ferries";
import type { Flow } from "../traffic/flow";
import { CLASH, KEEPS, type Walker } from "../traffic/people";
import { ashore, boxOfRound, LEAPS } from "./afloat";
import { isTank } from "./army";
import { Hideout } from "./bins";
import { boxesOf, boxesOfHauler, boxOfCart, boxOfTractor, onRampOf, TRACTOR } from "./boxes";
import { CHAINS, type Gain } from "./combo";
import type { Concourse } from "./concourse";
import type { Mark } from "./course";
import type { Dealer, Pad } from "./dealers";
import { aimsOff, drivesOff, feltOf, swayAt } from "./drink";
import type { Effect, Fire } from "./effects";
import { ferrySign } from "./ferrysign";
import { Fight } from "./fight";
import { placeOf } from "./garage";
import { carOf, type Guest, type Hero } from "./guest";
import { APART } from "./height";
import { ALONE, HELPED, hasTill, isShut, stallOf, tillOf } from "./holdups";
import { type Before, Indoors } from "./indoors";
import type { JobSight } from "./jobsight";
import { chanceOf, FORCES, HOLD, RUNS, SLIPS, WAR } from "./law";
import type { End, Past } from "./lives";
import type { Dropped, Loose } from "./loose";
import { lowers, Machines } from "./machines";
import { type Mess, UNDER } from "./mess";
import { boxOfKerb, type Kerb, type Panel, type ParkedLook, pushOut } from "./nearby";
import type { RaceAsk, RaceSight } from "./races";
import { HELMET, type Safety, safetyOf } from "./safety";
import { Scuffles } from "./scuffles";
import { Security } from "./security";
import { POOL_HURTS } from "./shells";
import type { Way } from "./ships";
import type { Muzzle } from "./shots";
import { BODY, HIT } from "./shove";
import { UNDER as DEEP, fellIn, isUnder } from "./sinking";
import { AT_HAND, bedOf, hasRoom, stockOf, TRUCK_NEAR } from "./stock";
import { type Drop, FIRST_AID, isWeapon } from "./supplies";
import { Town } from "./town";
import { isStanding, trainAt } from "./tracks";
import { type Board, type Choice, Travels } from "./travel";
import { BOOST, gripOf, Tank, WILD } from "./tuning";
import { aidOf, showsFrom } from "./upgrades";
import {
  type Floating,
  HELM,
  helmOf,
  isShip,
  LADDER,
  lookoutOf,
  SHIP,
  type Vessel,
} from "./vessel";
import { FROM_BOAT, STEPS_ON, type WaterDoor } from "./waterdoor";
import { further, isAtStreet, leaves } from "./ways";

export { boxesOf } from "./boxes";
export type { Effect } from "./effects";
export type { Hero } from "./guest";
export type { Dropped, Loose } from "./loose";
export { keyOf, type ParkedLook } from "./nearby";

export interface Wish extends Steering {
  run: boolean;
  /** The special thing of what they drive, such as a water cannon. */
  special?: boolean;
  /** They lean on the horn. */
  horn?: boolean;
  /** Helps up the friend beside them, for as long as it is held. */
  help?: boolean;
  /** Hits with what they have in their hands, and which way. Null: at whatever is in front of them. */
  fire?: boolean;
  aim?: number | null;
  /** They pressed it just now. It counts, also when what they hold is not ready yet. */
  tap?: boolean;
  /** They aim with a mouse, so nothing has to help them, and how many metres away it points. */
  exact?: boolean;
  far?: number;
  /** With a thumb: how far it is out, from 0 to 1, for what they throw. Null: it did not move yet. */
  out?: number | null;
  /** They changed their mind, and do not throw what they hold back. */
  off?: boolean;
}

const [WALK, RUN, SWIM, CRAWL] = [4, 7, 1.7, 3.2];
/** A thumb stick pushed all the way runs. A key is always all the way, so there it takes Shift. */
const runs = (wish: Wish): boolean => wish.run || wish.push > 0.97;
/** Faster than this nobody steps out of a car: they jump, and roll over the ground. */
export const JUMP = 4;
/** Faster than this nobody gets into a car, in the traffic or beside a friend. */
const SLOW = 5;
/** Metres from the edge of a low deck that they can step off it. */
const SIDE = 1.3;
/** Metres per second between two boats, and nobody jumps from the one to the other. */
const HOPS = 5;
/** Metres per second from which on nobody ties a boat up or drops its anchor. */
const MOORS = 2.5;
/** What a car loses every second of what the nitro gave it, once that is gone. */
const FADES = 5;
/** Seconds on its side or its roof before a car with somebody in it catches fire. */
const BURNS_AFTER = 6;
/** Metres per second that somebody thrown by a car, or out of one, flies at most. */
const FURTHEST = 18;
/** Seconds that a cheat waits for the container ship it sent them to. */
const ARRIVES = 6;
/** Who goes down with this much heat wakes up in the prison (row 541). */
const SENTENCED = 5;
/** What it costs to be thrown out of a casino. */
const THROWN_OUT = 8;
/** Seconds after something threw them in which that is why it hurts to come down. */
const FLIGHT = 3;
/**
 * Off an elevated station: metres out at once and where they come down at the least, metres per second out and up, and which
 * part it hurts of falling from there.
 */
const LEAP = { first: 0.9, out: 2.6, v: 4, up: 2.2, hurts: 0.45 } as const;
/** Metres per second a bike can go sideways before it slips away under you. */
const SLIP = 12;
/** Seconds after they emptied a till in which nobody tells them that this shop is closed. */
const KNOWS = 6;
/** Metres further than an explosion reaches, in which everybody in a shop gets away from it. */
const BLAST_HEARD = 14;
/** How many of the last things that paid are kept to show, and seconds in the air from which it was a jump. */
const [MOST_GAINS, LEAST_JUMP] = [8, 0.5];

/** Something they can get into. */
interface Door {
  label: string;
  get: () => Loose | null;
  /** Somebody else has the wheel, so they sit down beside them. */
  along: boolean;
  /** It is a bus that drives by a timetable. */
  line: boolean;
  /** It is the wheel of a ship they stand on. */
  helm?: boolean;
  /** The team bought it. */
  ours?: boolean;
}

export class World extends Indoors implements Guest {
  readonly hero: Hero;
  readonly help: Help = { corners: true, street: null };
  readonly travels: Travels | null;
  /** The time on the clock of the trams and trains. Who shows the world sets it. */
  time = 0;
  /** Cranes they work themselves, and what a forklift carries. */
  readonly machines: Machines;
  /** The water of their own cannon, when they shoot with it. */
  jet: Jet | null = null;
  /** Whom they help up now, and for how many seconds already. */
  tending: { id: string; t: number } | null = null;
  /** What they had on them when they went to the hospital. */
  lost = 0;
  // Their parts, in the order they are made: see `part.ts`. Which of them does something, and when, is in `move`.
  /** What is in their hands, and what they do with it. */
  readonly fight = new Fight(this);
  /** The guards of a hospital, when they make trouble in there. */
  readonly security = new Security(this);
  private readonly scuffles = new Scuffles(this);
  /** The big bin they hide in, or can climb into. */
  readonly hideout = new Hideout(this);
  get binned(): boolean {
    return this.hideout.bin !== null;
  }

  constructor(
    flow: Flow,
    x: number,
    y: number,
    look: ParkedLook,
    /** The dice of a thing with a place of its own, by its number. */
    diceOf?: (spot: number) => number,
    /** Whoever runs the trams, trains and buses. Without them nobody can travel. */
    vehicles: Vehicles | null = null,
    /** A town that is there already. Otherwise they get one of their own. */
    town: Town = new Town(flow, look, diceOf),
  ) {
    super(town);
    this.machines = new Machines({
      works: flow.works,
      time: () => flow.time,
      // Not what somebody drives, or has on a hook already.
      loose: () => town.loose.filter((c) => !town.driverOf(c) && !town.isHeld(c)),
      by: this,
      free: (px, py, h) => town.liftable(px, py, h),
      ground: (px, py) => town.floors.at(px, py, 0.5)?.z ?? 0,
    });
    const low = (px: number, py: number) => -(flow.hollows.at(px, py)?.z ?? 0);
    this.travels = vehicles && new Travels(flow.city, vehicles, low);
    town.trains ??= vehicles;
    this.hero = {
      ...town.ground.pavement(x, y),
      dx: 1,
      dy: 0,
      v: 0,
      steps: 0,
      car: null,
      rides: null,
      swims: false,
      down: 0,
      h: 0,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      flails: false,
    };
    town.guests.push(this);
  }

  // --- What the town has, for who shows it ---

  override get flow(): Flow {
    return this.town.flow;
  }
  get loose(): Loose[] {
    return this.town.loose;
  }
  get trailers(): Dropped[] {
    return this.town.trailers;
  }
  get effects(): Effect[] {
    return this.town.effects;
  }
  get fires(): Fire[] {
    return this.town.fires;
  }
  get mess(): Mess {
    return this.town.mess;
  }
  get taken(): Set<string> {
    return this.town.stands.taken;
  }
  get changed(): { x: number; y: number }[] {
    return this.town.stands.changed;
  }
  get garages(): Garages {
    return this.town.stands.garages;
  }
  get dealers() {
    return this.town.dealers;
  }
  get now(): number {
    return this.town.now;
  }
  set grip(grip: number) {
    this.town.grip = grip;
  }
  /** What lies under a spot. */
  ground(x: number, y: number, below = false, h = 0) {
    return this.town.ground.at(x, y, below, h);
  }

  // --- What the town sees of them ---

  get away(): boolean {
    return this.inside !== null || Boolean(this.travels?.now);
  }
  get shop(): number {
    return this.company?.id ?? 0;
  }
  holds(car: Loose): boolean {
    return this.machines.has(car);
  }
  struck(b: Box, vx: number, vy: number) {
    this.runOver(b, vx, vy);
  }
  bumped(hard: number) {
    this.hardest = Math.max(this.hardest, hard);
    const { x, y, h } = this.hero;
    if (hard > 1) this.mess.noise("crash", x, y, hard, h);
  }
  /** Another player drove into their car, so hard in metres per second. */
  rammed(hard: number) {
    this.shake = Math.max(this.shake, Math.min(0.6, hard * 0.03));
    this.hurt(painOf("crash", hard), "crash");
  }
  earned(much: number) {
    this.score += much;
  }
  /** What damage brought them lately, and where: it floats up from there. The newest comes last. */
  readonly gained: (Gain & { x: number; y: number; at: number })[] = [];
  private chain: { times: number; until: number } | null = null;
  gains(gain: Gain, x: number, y: number) {
    const { now } = this.town;
    this.gained.push({ ...gain, x, y, at: now });
    if (this.gained.length > MOST_GAINS) this.gained.shift();
    this.chain = { times: gain.times, until: now + gain.left };
  }
  /** Their combo: how many times as much the next thing pays, and which part of the time for it is left. */
  get combo(): { times: number; part: number } | null {
    const { chain } = this;
    const left = chain ? chain.until - this.town.now : 0;
    if (!chain || left <= 0 || chain.times <= 1) return null;
    return { times: chain.times, part: left / CHAINS };
  }
  /** Seconds that their car is in the air. */
  private air = 0;
  /** A jump counts from the moment that no wheel touches anything until it lands (row 81). */
  private leaps(car: Loose) {
    if (!isBoat(car) && this.town.floors.flies(car)) {
      this.air += STEP;
      return;
    }
    if (this.air >= LEAST_JUMP && car.damage < 100) this.town.jumped(this, this.air);
    this.air = 0;
  }
  takes({ what }: Drop): boolean {
    return this.finds(what);
  }
  get gear(): Gear {
    return this.fight.gear;
  }
  has(what: Find): boolean {
    return ARMS.some((a, n) => a.id === what && this.fight.has(n));
  }
  /** What they picked up last, and how often that happened: for who shows it. */
  found: { what: Find; times: number } | null = null;
  /** They pick something up. False when they have no use for it. Money comes by itself: see `earned`. */
  finds(what: Find): boolean {
    const { vitals, fight } = this;
    const useful = () => {
      if (what === "cash" || what === "crate") return true;
      if (what === "health") return vitals.heal(FIRST_AID);
      if (what === "bullets") return fight.refill();
      if (isWeapon(what)) return fight.give(what);
      if (vitals.armour >= FULL || vitals.condition !== "up") return false;
      vitals.protect();
      return true;
    };
    if (!useful()) return false;
    this.found = { what, times: (this.found?.times ?? 0) + 1 };
    return true;
  }
  /** Nobody sees what they have in their hands in a car, until they lean out of the window with it. */
  get threat(): number {
    const hidden = this.sitsIn !== null && this.fight.leans === null;
    return hidden ? 0 : threatOf(this.fight.armed);
  }
  get sitsIn(): Loose | null {
    return carOf(this.hero);
  }
  /** Their bag is so full that everybody sees what is in it (rows 84 and 131). Null: here nobody minds. */
  get loaded(): boolean | null {
    return this.town.shared && this.score >= showsFrom(this.ups.bag);
  }
  /** And they walk around with it: in a car nobody sees it. */
  get flashy(): boolean {
    return this.loaded === true && !this.sitsIn;
  }
  get shoots(): boolean {
    return this.fight.arm.gun !== undefined;
  }
  get fair(): boolean {
    const { hero, vitals } = this;
    if (carOf(hero) || this.away || hero.swims || this.machines.run || this.binned) return false;
    return hero.down <= 0 && vitals.condition === "up";
  }
  mugged(much: number, vx: number, vy: number, how: End) {
    this.fight.beaten(much, vx, vy, how);
  }
  /** Who they are for the people of a shop (decision 561). On the ground, or gone from there, nobody goes for them. */
  foeIn(place: Company): Foe {
    const me = this;
    return {
      mine: true,
      spot: () => {
        const { hero, vitals } = me;
        const here = me.company === place && vitals.condition === "up" && !me.held && !me.safe;
        return here ? place.toRoom(hero.x, hero.y) : null;
      },
      get threat() {
        return me.threat;
      },
    };
  }
  /** The same for a friend, who plays on another page. Nobody with that name: then nobody knows who it was. */
  rivalIn(place: Company, id: string): Foe | null {
    const who = () => this.friends.find((f) => f.id === id);
    if (!who()) return null;
    return {
      mine: false,
      spot: () => {
        const f = who();
        return f && f.shop === place.id && f.state !== "down" ? place.toRoom(f.x, f.y) : null;
      },
      get threat() {
        return threatOf(who()?.arm ?? 0);
      },
    };
  }
  /**
   * Officers who came into the shop or the station they are in, and are not upstairs or on the street over a safehouse (feedback
   * 257).
   */
  get raiders(): Walker[] {
    const { inside, hall } = this;
    if (!inside && hall) return this.flow.people.walkers.filter((w) => hall.hosts(w));
    if (!inside || this.safe || (inside.unit.mall?.level ?? 0) !== 0) return [];
    return this.visitors(inside);
  }
  /** Everybody of the street who is in this shop now. */
  visitors(place: Inside): Walker[] {
    return this.flow.people.walkers.filter((w) => place.holds(place.toRoom(w.x, w.y)));
  }
  /** The shop or the station somebody of the street is in, when that is theirs. */
  shares(w: Walker): Company | null {
    return this.raiders.includes(w) ? this.company : null;
  }
  glimpse(from: Muzzle, arm: number, shop = 0) {
    if (shop === 0) this.booms(from.x, from.y);
    // Out of the window of a shop they see it too when somebody shoots on the street.
    const window = shop === 0 && this.inside && isAtStreet(this.inside.unit);
    if (this.shop !== shop && !window) return;
    if (shop !== 0) this.company?.panic(this.company.toRoom(from.x, from.y), "shot");
    // The police shoot at them in a bank, so its guards do too (decision 563).
    if (this.inside && this.heat >= WAR) this.inside.nerves.joins(this.foeIn(this.inside));
    // From the end of the gun, or it would stop in whoever holds it.
    const [x, y] = [from.x + Math.cos(from.dir) * 0.6, from.y + Math.sin(from.dir) * 0.6];
    this.fight.seen({ ...from, x, y }, arm);
  }
  /** Another player shoots, in that shop or on the street. What comes out of a shop they see from its window on. */
  watches(from: Muzzle, arm: number, shop: number, car: Loose | null) {
    const { inside, fight } = this;
    const { stands } = this.town;
    if (shop === this.shop || (shop === 0 && inside && isAtStreet(inside.unit))) {
      fight.seen(from, arm, car);
      return;
    }
    if (shop === 0 || isHall(shop)) return;
    const unit = stands.unitOf(shop, from.x, from.y);
    const out = unit && leaves(stands, unit, from, armOf(arm).reach);
    if (out === null) return;
    const window = further(from, out);
    fight.seen(window, arm);
    if (!isThrown(armOf(arm).gun)) this.booms(window.x, window.y);
  }
  quake(x: number, y: number, reach: number) {
    if (this.safe) return;
    const { company, town, hero } = this;
    company?.people.forEach((p, n) => {
      const [px, py] = company.toMap(p.a, p.b);
      const [dx, dy] = [px - x, py - y];
      const far = Math.hypot(dx, dy) || 1;
      if (far >= reach || p.down > 0 || Math.abs(company.heightOf(p) - hero.h) > APART) return;
      const push = 5 * (1 - far / reach) + 1.5;
      const blow = { vx: (dx / far) * push, vy: (dy / far) * push, hurts: true };
      town.dolls.because(p, "blast");
      town.brawl(company, n, 100, { ...blow, burns: far < reach / 2 }, this);
    });
  }
  /** Their own fire on the floor of the shop or the station they are in: whoever stands in it burns. */
  private smoulder() {
    const { town } = this;
    const company = this.company ?? this.hole;
    if (!company || this.safe) return;
    for (const p of town.flames) {
      if (p.behind || !company.covers(p.x, p.y)) continue;
      if (!town.together(p.shop, this.shop, p.x, p.y)) continue;
      company.panic(company.toRoom(p.x, p.y), "fire");
      if (p.by !== this) continue;
      company.people.forEach((q, n) => {
        const [x, y] = company.toMap(q.a, q.b);
        const [dx, dy] = [x - p.x, y - p.y];
        const far = Math.hypot(dx, dy) || 1;
        if (far >= p.wide || q.down > 0 || Math.abs(company.heightOf(q) - p.h) > 1) return;
        const blow = { vx: (dx / far) * 3, vy: (dy / far) * 3, hurts: true, burns: true };
        town.brawl(company, n, 100, blow, this);
      });
    }
  }
  blasted(x: number, y: number, reach: number, car: Loose | null, shop = 0) {
    const { hero } = this;
    if (shop === 0) this.booms(x, y, reach + BLAST_HEARD, "blast");
    else if (this.shop === shop) this.company?.panic(this.company.toRoom(x, y), "blast");
    const own = car !== null && carOf(hero) === car;
    if (own) {
      const [ax, ay] = isShip(car) ? helmOf(car) : [car.x + 1.5, car.y + 1.5];
      Object.assign(hero, { car: null, rides: null, x: ax, y: ay });
    }
    if (carOf(hero) || this.shop !== shop || this.aboard || this.safe) return;
    const [dx, dy] = [hero.x - x, hero.y - y];
    const far = Math.hypot(dx, dy) || 1;
    if (far >= reach) return;
    const push = 18 - (far / reach) * 10;
    // Nobody flies through the wall of a shop.
    if (this.inside) hero.down = Math.max(hero.down, 1.4);
    else this.knock((dx / far) * push, (dy / far) * push);
    this.mess.ignite(hero, 5);
    this.throws("blast");
    // Fireworks are the only ones that small.
    this.hurt(own ? OWN_BLAST : painOfBlast(far, reach) * Math.min(1, reach / 6), "blast");
  }

  // --- Health ---

  /** What was the last bit for them, and the bill of the life that just ended. Null: nobody sent one. */
  private how: End = "other";
  bill: Past | null = null;
  private thrown: { how: End; until: number } | null = null;
  /** This makes them fly: how they come down is because of that too. */
  throws(how: End) {
    this.thrown = { how, until: this.town.now + FLIGHT };
  }
  /** Something hurts them, so much. `how`: what it is called when it is the last bit. */
  hurt(much: number, how: End = "other") {
    if (!this.vitals.hurt(much * feltOf(this.drinks))) return;
    this.how = how;
    this.collapse();
  }
  /** At zero they lie down, wherever they are. */
  private collapse() {
    const { hero, vitals } = this;
    const car = carOf(hero);
    if (car && !this.getOut()) {
      Object.assign(hero, { car: null, rides: null, x: car.x, y: car.y, h: car.h });
    }
    this.machines.stop();
    [this.climbing, this.above, this.tending, this.inBed] = [null, 0, null, null];
    Object.assign(hero, { v: 0, down: Math.max(hero.down, 1) });
    vitals.drop();
    // In the water, under a train, or without anybody else in the city, no help can come.
    const wet = !this.away && this.ground(hero.x, hero.y, hero.h < -APART, hero.h).water;
    const lost = wet || this.aboard || this.travels?.onRails === true;
    if (this.friends.length === 0 || lost) this.giveUp();
  }
  /**
   * They do not wait for help. All their cash stays there in a bag (row 342), and a moment later they are in the hospital. In
   * the back of a patrol car they do not wait for that either.
   */
  giveUp(): boolean {
    if (this.law.cuffs && !this.givesIn) {
      this.givesIn = true;
      this.town.yields();
      return true;
    }
    if (this.vitals.condition !== "down") return false;
    this.vitals.leave();
    this.sentenced = this.heat >= SENTENCED && this.cells !== undefined;
    const { x, y } = this.hero;
    this.lost = this.score;
    if (this.score > 0) this.town.leaveBag(this, this.score, x, y, true);
    this.score = 0;
    this.bill = null;
    this.town.ends(this.how);
    return true;
  }

  // --- The bag with cash ---

  /** The bag beside them that they could pick up. */
  bagHere(): Drop | null {
    const { vitals, machines, seat } = this;
    if (vitals.condition !== "up" || this.held || this.inBed || seat || machines.run) return null;
    return this.town.supplies.bagBy(this);
  }
  pickUp(): boolean {
    const bag = this.bagHere();
    if (bag) this.town.grab(this, bag);
    return bag !== null;
  }
  /** Whether they can put down all they have on them. Not where it would drive or float away. */
  canPutDown(): boolean {
    const { hero, vitals, machines } = this;
    if (this.score <= 0 || vitals.condition !== "up" || this.held || this.inBed) return false;
    // Under the next train it would be gone.
    if (this.aboard || this.travels?.onRails) return false;
    if (machines.run || this.lifting || this.hoist || this.seat) return false;
    return hero.down <= 0 && hero.z <= 0 && !hero.swims;
  }
  putDown(): boolean {
    if (!this.canPutDown()) return false;
    const { x, y } = this.bagSpot();
    this.town.leaveBag(this, this.score, x, y);
    this.score = 0;
    return true;
  }
  /** Right before their feet, or out of the window of the car they sit in. */
  private bagSpot(): { x: number; y: number } {
    const { hero, near } = this;
    const car = carOf(hero);
    if (car) return this.beside(car, hero.car !== null) ?? hero;
    // On a platform it could fall off the edge.
    if (this.hall) return hero;
    const at = { x: hero.x + hero.dx * 0.7, y: hero.y + hero.dy * 0.7 };
    const free = !this.inside && !near.wallsAt(hero.h).some((w) => inBox(w, at.x, at.y, BODY));
    return free ? at : hero;
  }
  /** The friend beside them who is down and has cash on them. */
  purse(): Friend | null {
    const down = this.patient();
    return down?.cash ? down : null;
  }
  /** Takes what that friend has on them. It falls beside them, so picking it up is a choice of its own. */
  rob(): boolean {
    const friend = this.purse();
    if (friend) this.town.rob(friend.id);
    return friend !== null;
  }

  // --- Caught ---

  /** At the station, until they wake up in a cell. */
  arrested = false;
  givesIn = false;
  /** In the hands of the police: they cannot do a thing. */
  get held(): boolean {
    return this.law.cuffs || this.arrested;
  }
  get gone(): boolean {
    return this.vitals.condition === "gone";
  }
  get helpless(): boolean {
    return this.vitals.condition !== "up";
  }
  cuffed(car: Loose) {
    this.letsGo();
    Object.assign(this.hero, { car: null, rides: car, v: 0, z: 0, vz: 0 });
    [this.givesIn, this.law.cuffs] = [false, true];
  }
  freed() {
    const { hero } = this;
    const { rides } = hero;
    this.law.cuffs = false;
    if (!rides) return;
    const off = rides.wide / 2 + 0.7;
    const [x, y] = [rides.x - Math.sin(rides.dir) * off, rides.y + Math.cos(rides.dir) * off];
    Object.assign(hero, { rides: null, x, y, h: rides.h, v: 0 });
  }
  /** All they had on them is gone, and a moment later they are in a cell (rows 34 and 321). */
  jailed() {
    if (this.gone) return;
    const { hero, vitals } = this;
    if (hero.car) Object.assign(hero, { car: null, x: hero.car.x, y: hero.car.y });
    this.freed();
    this.letsGo();
    this.arrested = true;
    vitals.leave(true);
    this.lost = this.score;
    if (this.score > 0) this.town.lose(this.score);
    this.score = 0;
    this.bill = null;
    this.town.ends("arrest");
  }
  /** How far an officer in a station has them, from 0 to 1. Who is in there only this page knows. */
  grab = 0;
  private looks = 0;
  /** They stand in a station of a city that has police. */
  private get guarded(): Inside | null {
    const { inside, town } = this;
    return inside?.unit.mall?.civic?.site.what === "police" && town.policed() ? inside : null;
  }
  /**
   * Something the police in a station do not like (row 322): `person` is who they hit, or null when they take something or
   * shoot. Only when an officer sees it, or is the one who was hit.
   */
  offends(place: Company, person: number | null, loud = false) {
    const { inside } = this;
    // A platform has people too, but nobody who guards it.
    if (!inside || inside !== place) return;
    this.security.offends(inside, person, loud);
    if (this.guarded !== inside || this.held) return;
    const { x, y } = this.hero;
    const seen = inside.alert(inside.toRoom(x, y), loud);
    const works = person !== null && inside.people[person]?.duty?.crew.works === true;
    if (seen > 0 || works) this.town.suspects(this, 2);
  }
  /** Officers in there go after who the police want, and hold on to them when they can. */
  private dodges() {
    const inside = this.held ? null : this.guarded;
    if (!inside) {
      this.grab = 0;
      return;
    }
    const at = inside.toRoom(this.hero.x, this.hero.y);
    this.looks -= STEP;
    if (this.heat > 0 && this.looks <= 0) {
      this.looks = 0.5;
      inside.alert(at);
    }
    if (this.heat >= WAR) {
      this.grab = 0;
      this.underFire(inside, at);
      return;
    }
    inside.lowers();
    const firm = this.hero.v > RUNS ? SLIPS : 1;
    const more = inside.holdsOn(at) ? (STEP / HOLD.stands) * firm : -STEP / 0.7;
    this.grab = Math.max(0, this.grab + more);
    if (this.grab < 1) return;
    this.grab = 0;
    inside.calm();
    this.town.caught(this);
    this.jailed();
  }
  /** How many shots that were already, for the dice. */
  private shots = 0;
  /** The officers in there shoot, as well and as often as those on the street. Only this page knows where they stand. */
  private underFire(inside: Inside, at: Point) {
    const { hero, town } = this;
    const strength = town.forces();
    if (strength === "off") return;
    const { aims, guns } = FORCES[strength];
    for (const p of inside.shoots(at, STEP, guns)) {
      const [x, y] = inside.toMap(p.a, p.b);
      const [dx, dy] = [hero.x - x, hero.y - y];
      const far = Math.hypot(dx, dy);
      const [a, b] = [0, 1].map((k) => unit(hash(this.shots, k, 13, 97))) as [number, number];
      this.shots++;
      const hits = a < chanceOf(aims, far, hero.v, false);
      const off = hits ? 0 : (b < 0.5 ? -1 : 1) * Math.atan2(0.8 + b * 1.8, Math.max(2, far));
      const dir = Math.atan2(dy, dx) + off;
      const [c, s] = [Math.cos(dir), Math.sin(dir)];
      this.fight.seen({ x: x + c * 0.6, y: y + s * 0.6, h: hero.h, dir }, numberOfArm("pistol"));
      if (hits) this.fight.beaten(GUN.hurts, c * GUN.push, s * GUN.push, "police");
    }
  }
  /** Whatever they were busy with. */
  private letsGo() {
    this.machines.stop();
    this.hideout.forgets();
    [this.climbing, this.above, this.tending, this.inBed] = [null, 0, null, null];
  }
  /** A friend helped them up. */
  getUp() {
    if (this.vitals.condition !== "down") return;
    this.vitals.rise();
    Object.assign(this.hero, { down: 0, vx: 0, vy: 0 });
    this.mess.fires.delete(this.hero);
  }
  /** They were here before, and this is how they were and what they had. */
  comeBack(health: number, armour: number, gear: Gear) {
    this.vitals.resume(health, armour);
    this.fight.wear(gear);
    if (health <= 0) this.hero.down = 1;
  }
  /** What time does to them: they burn, it gets better, or nobody came. */
  private recover() {
    const { vitals, hero } = this;
    if (vitals.condition === "up") {
      if (this.mess.burns(hero) && !hero.swims) this.hurt(BURNS * STEP, "fire");
      const walks = !carOf(hero) && !this.aboard && !this.safe && hero.z < 0.5;
      const { shells, friendlyFire } = this.town;
      const whose = friendlyFire ? null : this;
      if (walks && shells.holds(hero.x, hero.y, hero.h, this.shop, whose)) {
        this.mess.ignite(hero, 2.5);
        this.hurt(POOL_HURTS * STEP, "fire");
      }
      const inBoat = carOf(hero) !== null;
      // Oil that burns hurts everybody, whoever lit it (row 485).
      const heat = this.away || hero.z > 1 ? 0 : this.town.spills.heat(hero, inBoat);
      if (heat > 0) {
        if (!inBoat && !hero.swims) this.mess.ignite(hero, 2.5);
        this.hurt(heat * STEP, "fire");
      }
    } else if (!this.arrested) hero.down = Math.max(hero.down, 0.5);
    // Everybody else left. Who just came in does not know yet who is here.
    const alone = this.friends.length === 0 && vitals.left < HELP_WINDOW - 2;
    if (vitals.condition === "down" && alone) this.giveUp();
    const gone = vitals.condition === "gone";
    if (!vitals.step(STEP)) return;
    if (gone) this.wake();
    else this.giveUp();
  }
  /** They went down with so much heat that they wake up in the prison (row 541). Stays true until they do. */
  sentenced = false;
  /** The prison with its cells, when this city has one that did not burn down. */
  private get cells(): Unit | undefined {
    return this.prisons.find(
      (u) => u.mall?.civic?.site.id === "prison" && !this.town.stands.isScorched(u.house),
    );
  }
  /**
   * In a bed of the closest hospital that is open (row 307): on an island without one they wake up before the door of the
   * closest. Or in a cell of the closest station that is open, on whatever island that is (row 321). Or in the prison.
   */
  private wake() {
    const { hero, arrested } = this;
    const cells = this.sentenced ? this.cells : undefined;
    this.sentenced = false;
    [this.arrested, this.helmet] = [false, false];
    // They are not after who they had already, nor after who was that badly hurt.
    this.town.police.forgives(this);
    const what = arrested ? "police" : "hospital";
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - hero.x, p.y - hero.y);
    const [near] = this.flow.city.islands
      .flatMap((i, island) =>
        i.places.flatMap((p) => (p.kind === what ? [{ x: p.x, y: p.y, island }] : [])),
      )
      .sort((a, b) => far(a) - far(b));
    // Not in one that burns, or that burnt down.
    const whole = (u: Unit) => !this.town.stands.isScorched(u.house);
    const open = arrested ? this.stations : this.hospitals;
    const own = open.find((u) => u.house.island === near?.island && whole(u));
    // The police drive on until there is a station with a cell.
    const ward = cells ?? own ?? (arrested ? open.find(whole) : undefined);
    const { x, y } = ward ?? near ?? hero;
    this.wakeAt(x, y);
    if (ward) this.wakeIn(ward);
    this.woke++;
  }
  /** How often they woke up after an ambulance or the police took them: for who shows it. */
  woke = 0;
  /** On their feet on the pavement there, as good as new, out of whatever they were in. */
  private wakeAt(x: number, y: number) {
    const { hero, mess } = this;
    const still = { down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0, swims: false, flails: false };
    this.send({ ...this.town.ground.pavement(x, y), ...still, rides: null });
    mess.fires.delete(hero);
    mess.gotUp(hero);
    this.vitals.wake();
    this.style.sober = 0;
  }
  /** Another day begins, in a city that is whole again. What they wear, their armour and their weapons they keep. */
  dawn(x: number, y: number) {
    const { machines } = this;
    machines.stop();
    machines.holds = null;
    [this.climbing, this.above, this.tending, this.last] = [null, 0, null, null];
    this.shut = null;
    this.style.sober = 0;
    this.shops.clear();
    this.arrive(x, y);
    this.score = 0;
  }
  /** They come into the city there, with all they had. */
  arrive(x: number, y: number) {
    const { armour } = this.vitals;
    this.wakeAt(x, y);
    this.vitals.armour = armour;
  }

  /** The friend beside them who cannot get up alone. */
  patient(): Friend | null {
    const { hero, vitals, shop, machines } = this;
    if (carOf(hero) || hero.down > 0 || hero.z > 0 || hero.swims || machines.run) return null;
    if (vitals.condition !== "up" || this.aboard || this.inBed || this.seat) return null;
    let [best, least] = [null as Friend | null, BESIDE];
    for (const f of this.friends) {
      if (f.state !== "down" || f.shop !== shop || Math.abs(f.h - hero.h) > APART) continue;
      const far = Math.hypot(f.x - hero.x, f.y - hero.y);
      if (far < least) [best, least] = [f, far];
    }
    return best;
  }
  /** Seconds they need for that. */
  get aids(): number {
    return aidOf(this.ups.aid);
  }
  /** Kneels beside a friend, until they can get up. */
  private tend(wish: Wish): boolean {
    const patient = wish.help ? this.patient() : null;
    if (!patient) {
      this.tending = null;
      return false;
    }
    const { hero } = this;
    if (this.tending?.id !== patient.id) this.tending = { id: patient.id, t: 0 };
    const [dx, dy] = [patient.x - hero.x, patient.y - hero.y];
    const far = Math.hypot(dx, dy);
    hero.v = 0;
    if (far > 0.1) [hero.dx, hero.dy] = [dx / far, dy / far];
    this.tending.t += STEP;
    if (this.tending.t < this.aids) return true;
    this.town.helpUp(patient.id);
    this.tending = null;
    return true;
  }

  // --- A job for the whole group: see `jobs.ts` ---

  /** What they see of the one they are in. */
  get job(): JobSight | null {
    return this.town.jobOf(this);
  }
  // --- A boat race: see `races.ts` ---

  get race(): RaceSight | null {
    return this.town.raceOf(this);
  }
  /** Whether they lie in the ring where one begins, with a boat that may take part. */
  get canRace(): boolean {
    return this.town.races.inRing(this) !== null;
  }
  asksRace(what: RaceAsk): boolean {
    return this.town.asksRace(this, what);
  }
  /** What the key for it does: begin or join one, or not wait for the rest. False: there is none here. */
  enters(): boolean {
    const { race } = this;
    if (race?.mine) return race.phase === "asks" && this.asksRace("go");
    return this.canRace && this.asksRace("race");
  }
  /** What they have to pass next, while they race. */
  get nextMark(): Mark | null {
    const { race } = this;
    if (!race?.mine || race.end || race.phase === "over") return null;
    return this.town.races.course?.marks[race.next] ?? null;
  }
  /** They carry a sack. */
  get hauls(): boolean {
    const { hero } = this;
    return this.job?.carries === true && !carOf(hero) && hero.down <= 0 && !this.travels?.now;
  }
  /** They hold on to something, such as the door of a van. */
  works = false;
  /** For as long as they hold the button beside it. */
  private pries(wish: Wish): boolean {
    const on = wish.help === true && this.job?.can === "work" && this.hero.down <= 0;
    if (on !== this.works) {
      this.works = on;
      this.town.jobDoes(this, "work", on);
    }
    if (on) this.hero.v = 0;
    return on;
  }
  /** Takes a sack, puts it in a car, or puts it down. */
  handles(): boolean {
    const can = this.job?.can ?? "none";
    if (can === "none" || can === "work" || carOf(this.hero)) return false;
    this.town.jobDoes(this, can);
    return true;
  }

  // --- A hold-up: see `holdups.ts` ---

  /** The till they have emptied now: how much is in it, and which part of that is in their bag. */
  holdup: { shop: Inside; till: Unit; clerk: Person; much: number; part: number } | null = null;
  /** When they let go of the last one: they just heard what they got, and that it is closed. */
  private letGo = Number.NEGATIVE_INFINITY;
  protected override get busyAtTill(): boolean {
    return this.holdup !== null || this.town.now - this.letGo < KNOWS;
  }
  /** The till they could have emptied here: with a gun in their hands, and with somebody behind it (row 63). */
  tillHere(): { shop: Inside; till: Unit; clerk: Person } | null {
    const { hero, inside, holdup } = this;
    if (holdup) return holdup;
    if (!inside || this.helpless || this.held || hero.down > 0 || this.threat < 2) return null;
    const p = inside.toRoom(hero.x, hero.y);
    const till = inside.tillAt(p);
    const clerk = till && inside.clerkAt(p);
    if (!till || !clerk || !hasTill(inside.unit, till)) return null;
    return isShut(this.town.stands.taken, inside.unit, till) ? null : { shop: inside, till, clerk };
  }
  /** For as long as they hold the button. What is in the bag by then is theirs. */
  private robs(wish: Wish): boolean {
    const here = wish.help ? this.tillHere() : null;
    if (!here || here.clerk.down > 0 || this.inside !== here.shop || this.threat < 2) {
      this.letsTillGo();
      return false;
    }
    const { shop, till, clerk } = here;
    const { hero, town } = this;
    if (!this.holdup) {
      town.holdsUp(this, shop.unit, stallOf(shop.room, till));
      this.holdup = { ...here, much: tillOf(this.flow.city, till), part: 0 };
    }
    const [x, y] = shop.toMap(clerk.a, clerk.b);
    const far = Math.hypot(x - hero.x, y - hero.y) || 1;
    [hero.v, hero.dx, hero.dy] = [0, (x - hero.x) / far, (y - hero.y) / far];
    shop.handsUp(clerk, shop.toRoom(hero.x, hero.y), 0.4, this.foeIn(shop));
    const helped = this.friends.some((f) => f.shop === shop.id && f.state !== "down");
    this.holdup.part += STEP / (helped ? HELPED : ALONE);
    if (this.holdup.part >= 1) this.letsTillGo();
    return true;
  }
  /** A friend holds up the shop they are in too: whoever stands behind that till puts their hands up here as well. */
  seesHoldup(id: number, stall: number) {
    const shop = this.inside;
    if (shop?.id !== id) return;
    const { room, unit } = shop;
    const own = stall < 0 ? unit : room.halls?.stalls[stall]?.unit;
    const till = room.tills.find((t) => (t.of ?? unit).key === own?.key);
    const clerk = till && shop.clerkAt(till.pay);
    if (till && clerk) shop.handsUp(clerk, till.pay, HELPED);
  }
  private letsTillGo() {
    const { holdup } = this;
    if (!holdup) return;
    [this.holdup, this.letGo] = [null, this.town.now];
    this.town.letsTillGo(this, Math.min(1, holdup.part));
  }

  /** The car park building they are in now. */
  get garage(): Garage | null {
    const { x, y } = this.hero;
    return this.away ? null : this.garages.at(x, y);
  }

  /** Where the camera has to look: at who plays, or at the hook of the crane they work. */
  focus(): { x: number; y: number; vx: number; vy: number } {
    const { hero, machines } = this;
    const { run } = machines;
    if (run) {
      const [x, y] = machines.spot();
      return { x, y, vx: run.vx, vy: run.vy };
    }
    const { x, y, dx, dy, v } = hero;
    const car = carOf(hero);
    if (car && isShip(car)) return lookoutOf(car);
    return car ? { x, y, vx: car.vx, vy: car.vy } : { x, y, vx: dx * v, vy: dy * v };
  }

  // --- Climbing ---

  /** Over a fence on foot: from where to where, and since how long. */
  private climbing: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    kind: FenceKind;
    t: number;
  } | null = null;
  /** Walks against a fence: it stops them. Over it they only go when they ask for it: `climbOver`. */
  private fenced(x: number, y: number): [number, number] {
    let [px, py] = [x, y];
    for (const p of this.panelsAt(x, y)) [px, py] = pushOut(p, px, py, BODY * 0.8);
    return [px, py];
  }
  private panelsAt(x: number, y: number): Panel[] {
    if (Math.abs(this.hero.h) > 1) return [];
    return this.near.panels.filter((p) => Math.abs(p.x - x) + Math.abs(p.y - y) <= p.long + 3);
  }
  /** The fence right before them that they can climb, and which way over it. */
  private fenceAhead(): { panel: Panel; nx: number; ny: number } | null {
    const { hero, climbing } = this;
    if (carOf(hero) || this.away || climbing || hero.swims) return null;
    if (hero.down > 0 || hero.z > 0 || this.machines.run) return null;
    for (const panel of this.panelsAt(hero.x, hero.y)) {
      if (panel.kind.climb === 0) continue;
      const [qx, qy] = pushOut(panel, hero.x, hero.y, BODY * 0.8 + 0.45);
      if (qx === hero.x && qy === hero.y) continue;
      // They have to look at it or walk against it, not along it. With a mouse those are two different things.
      const [nx, ny] = [-Math.sin(panel.dir), Math.cos(panel.dir)];
      const side = (hero.x - panel.x) * nx + (hero.y - panel.y) * ny;
      const at = [this.goes, [hero.dx, hero.dy] as const]
        .map(([dx, dy]) => dx * nx + dy * ny)
        .find((d) => Math.abs(d) >= 0.5 && d * side <= 0);
      if (at === undefined) continue;
      return { panel, nx: nx * Math.sign(at), ny: ny * Math.sign(at) };
    }
    return null;
  }
  canClimb(): boolean {
    return this.fenceAhead() !== null;
  }

  /** The edge of an elevated station right before them, with nothing but the street below. `down`: metres. */
  private ledge(): { dx: number; dy: number; down: number } | null {
    const { hero, travels, near } = this;
    if (!travels?.now || this.held || hero.down > 0 || hero.z > 0) return null;
    for (const [dx, dy] of [this.goes, [hero.dx, hero.dy] as const]) {
      const down = travels.ledge(hero, dx, dy);
      if (down === null) continue;
      const [x, y] = [hero.x + dx * LEAP.out, hero.y + dy * LEAP.out];
      // Some stations stand right against a house.
      if (!near.walls.some((w) => inBox(w, x, y, BODY))) return { dx, dy, down };
    }
    return null;
  }
  canLeap(): boolean {
    return this.ledge() !== null;
  }
  /** They jumped, so they come down better than somebody who was thrown. */
  private leapt = false;
  /** Off the platform or the tracks, down to the street (feedback 181). */
  private leap(): boolean {
    const edge = this.ledge();
    const { hero, travels } = this;
    if (!edge || !travels) return false;
    const { dx, dy, down } = edge;
    travels.now = null;
    this.leapt = true;
    Object.assign(hero, {
      ...{ x: hero.x + dx * LEAP.first, y: hero.y + dy * LEAP.first, dx, dy, v: 0 },
      ...{ h: 0, z: down, vx: dx * LEAP.v, vy: dy * LEAP.v, vz: LEAP.up, down: 1.4, flails: true },
    });
    return true;
  }

  /** Starts to climb over the fence before them, or jumps off the edge they stand at. */
  climbOver(): boolean {
    if (this.leap()) return true;
    const ahead = this.fenceAhead();
    if (!ahead) return false;
    const { hero } = this;
    const { panel, nx, ny } = ahead;
    const side = Math.abs((hero.x - panel.x) * nx + (hero.y - panel.y) * ny);
    // Just as far behind it as somebody stands before it.
    const far = side + panel.wide / 2 + BODY + 0.35;
    [hero.dx, hero.dy] = [nx, ny];
    const { x, y } = hero;
    this.climbing = { x, y, dx: nx * far, dy: ny * far, kind: panel.kind, t: 0 };
    return true;
  }
  /** How far over a fence they are, from 0 to 1, or null when they do not climb. */
  get climbPart(): number | null {
    return this.climbing ? Math.min(1, this.climbing.t) : null;
  }
  /** How high on a fence they are, in metres. */
  above = 0;

  private climb() {
    const { climbing: c, hero } = this;
    if (!c) return;
    c.t += STEP / c.kind.climb;
    const t = Math.min(1, c.t);
    // Up, over the top, and down on the other side.
    const on = t < 0.55 ? 0.1 * (t / 0.55) : t < 0.75 ? 0.1 + ((t - 0.55) / 0.2) * 0.8 : 0.9;
    hero.x = c.x + c.dx * (t >= 1 ? 1 : on);
    hero.y = c.y + c.dy * (t >= 1 ? 1 : on);
    hero.v = 0;
    hero.steps += STEP * 3;
    this.above = c.kind.high * (t < 0.55 ? t / 0.55 : t < 0.75 ? 1 : (1 - t) * 4);
    if (t < 1) return;
    [this.climbing, this.above] = [null, 0];
    if (!c.kind.sharp) return;
    this.mess.splash(hero.x, hero.y, hero.dx * 2, hero.dy * 2);
    this.hurt(BARBED, "wire");
  }

  // --- Straight to a place, to try it ---

  /** Puts them on the pavement that is the closest to a spot. */
  visitPavement(x: number, y: number): boolean {
    this.send({ ...this.town.ground.pavement(x, y), h: 0, z: 0 });
    return true;
  }
  /** On that very spot, also in the water. Only in a building there is no room: then it is the pavement before it. */
  visitSpot(x: number, y: number): boolean {
    for (const h of this.flow.finder.housesIn(x, y, x, y)) {
      const [dx, dy] = [x - h.x, y - h.y];
      const [a, b] = [Math.abs(dx * h.ux + dy * h.uy), Math.abs(dy * h.ux - dx * h.uy)];
      if (a < h.width / 2 + 0.6 && b < h.depth / 2 + 0.6) return this.visitPavement(x, y);
    }
    this.send({ x, y, h: 0, z: 0 });
    return true;
  }
  /** On the closest airport, beside the stand where a plane leaves or lands next. */
  airportSpot(): Before | null {
    const { x, y } = this.hero;
    const far = (f: { ax: number; ay: number }) => Math.hypot(f.ax - x, f.ay - y);
    const { islands } = this.flow.city;
    const [field] = islands.flatMap((i) => i.airfields).sort((a, b) => far(a) - far(b));
    const gate = field?.gates[0];
    if (!field || !gate) return null;
    const [back, aside] = field.small ? [4, 9] : [16, 25];
    return {
      x: gate.x - gate.dx * back - gate.dy * aside,
      y: gate.y - gate.dy * back + gate.dx * aside,
      dx: gate.dy,
      dy: -gate.dx,
    };
  }
  /** Puts them there. */
  visitAirport(): boolean {
    const to = this.airportSpot();
    if (to) this.send({ ...to, h: 0 });
    return to !== null;
  }
  /** Puts them in a car at the foot of the closest way up to a highway on legs. */
  visitHighway(): boolean {
    const { x, y } = this.hero;
    const feet = this.flow.city.islands.flatMap(({ viaducts }) =>
      viaducts.flatMap(({ ramps }) =>
        ramps.flatMap((r) => {
          if (r.off) return [];
          // The path runs along the deck. Who drives the other way begins at its end.
          const at = (k: number) => {
            const i = r.way > 0 ? k * 3 : r.path.length - 3 - k * 3;
            return [r.path[i] as number, r.path[i + 1] as number] as const;
          };
          const [[ax, ay], [bx, by]] = [at(0), at(3)];
          return [{ x: ax, y: ay, dir: Math.atan2(by - ay, bx - ax) }];
        }),
      ),
    );
    const far = (f: { x: number; y: number }) => Math.hypot(f.x - x, f.y - y);
    const [foot] = feet.sort((a, b) => far(a) - far(b));
    if (!foot) return false;
    const paint = [214, 70, 58] as const;
    const car = this.town.free(vehicleOf("merrow"), [...paint], 0.4, foot.x, foot.y, foot.dir);
    car.driven = false;
    const [dx, dy] = [Math.cos(foot.dir), Math.sin(foot.dir)];
    this.send({ x: foot.x, y: foot.y, dx, dy, car, h: 0, z: 0 });
    return true;
  }
  /** The mat of the closest buyer of a kind, more than `beyond` metres away. */
  closestDealer(what: Dealer, beyond = -1): Pad | null {
    const { hero } = this;
    const far = (p: Pad) => Math.hypot(p.x - hero.x, p.y - hero.y);
    const [pad] = this.dealers.all
      .filter((p) => p.what === what && far(p) > beyond)
      .sort((p, q) => far(p) - far(q));
    return pad ?? null;
  }
  /** Puts them on foot beside the closest buyer of a kind, with something to sell close by. */
  visitDealer(what: Dealer): boolean {
    const pad = this.closestDealer(what, 25);
    if (!pad) return false;
    if (pad.foot) {
      this.send({ ...pad.foot, dx: -pad.dx, dy: -pad.dy });
      return true;
    }
    // Further back from a chop shop is the street.
    const back = what === "chop" ? 3 : 9;
    this.send({ x: pad.x - pad.dx * back, y: pad.y - pad.dy * back, dx: pad.dx, dy: pad.dy });
    return true;
  }
  /** The closest boats that still lie at a pier, and from where they can get in. */
  boats(most = 4): ReturnType<Town["boatsNear"]> {
    return this.town.boatsNear(this.hero.x, this.hero.y, most);
  }
  /** Where many boats lie together, the closest one first, with how many are left there. `n`: its number in the town. */
  get marinas(): { n: number; name: string; x: number; y: number; left: number; far: number }[] {
    const { hero, town } = this;
    const { taken } = town.stands;
    return town.marinas
      .map(({ name, x, y, boats }, n) => {
        const left = boats.reduce((sum, k) => sum + (taken.has(k.key) ? 0 : 1), 0);
        return { n, name, x, y, left, far: Math.hypot(x - hero.x, y - hero.y) };
      })
      .filter((m) => m.left > 0)
      .sort((p, q) => p.far - q.far);
  }
  /** Beside the closest boat of one of those. */
  marinaAt(n: number): { x: number; y: number } | null {
    const one = this.town.marinas[n];
    return one ? this.town.berthAt(one, this.hero.x, this.hero.y) : null;
  }
  visitMarina(n: number): boolean {
    const at = this.marinaAt(n);
    if (at) this.send({ x: at.x, y: at.y });
    return at !== null;
  }
  boatAt(key: string): { x: number; y: number } | null {
    const k = this.town.stands.moored.find((o) => o.key === key);
    return k ? this.town.berth(k) : null;
  }
  /** The container ships, those on their round and the real ones close by, the closest one first. `id`: to find it again. */
  get cargoShips(): { id: string; x: number; y: number; far: number }[] {
    const { hero, town, flow } = this;
    const real = town.ships.all.filter((v) => isShip(v.car)).map((v) => v.car as Loose);
    const known = [
      ...flow.rounds.ships(flow.time).map(({ id, x, y }) => ({ id: `r${id}`, x, y })),
      ...real.filter((c) => c.damage < 100).map(({ id, x, y }) => ({ id: `c${id}`, x, y })),
    ];
    // One that a friend is on is a real one, and this page hears nothing of it when it is far away. But where they are it knows.
    const isAt = (f: Friend) => Math.abs(f.h - SHIP.deck) < 1.5 && town.ground.wet(f.x, f.y);
    for (const f of this.friends.filter(isAt)) {
      if (known.some((s) => Math.hypot(s.x - f.x, s.y - f.y) < SHIP.long)) continue;
      known.push({ id: `f${f.id}`, x: f.x, y: f.y });
    }
    return known
      .map((s) => ({ ...s, far: Math.hypot(s.x - hero.x, s.y - hero.y) }))
      .sort((p, q) => p.far - q.far);
  }
  /**
   * Puts them on the deck of one of those, at the top of its ladder. Far away it is only a picture, and the town makes a real one of it
   * when they are close. So for a moment they swim there: see `getsAboard`.
   */
  visitShip(id: string): boolean {
    const to = this.cargoShips.find((s) => s.id === id);
    if (!to) return false;
    this.send({ x: to.x, y: to.y, h: 0, z: 0 });
    this.sentTo = { x: to.x, y: to.y, until: this.town.now + ARRIVES };
    return true;
  }
  private sentTo: { x: number; y: number; until: number } | null = null;
  private getsAboard() {
    const { hero, town, sentTo } = this;
    if (!sentTo) return;
    const off = (v: Vessel) => Math.hypot(v.car.x - sentTo.x, v.car.y - sentTo.y);
    const ship = town.ships.all.find((v) => isShip(v.car) && off(v) < SHIP.long);
    // Somebody who died there, or got into something, does not want to go any more.
    if (!ship && town.now < sentTo.until && !carOf(hero)) return;
    this.sentTo = null;
    if (!ship || carOf(hero)) return;
    const [x, y] = ship.toMap(LADDER.a, SHIP.wide / 2 - 1.6);
    Object.assign(hero, { x, y, h: SHIP.deck, v: 0, z: 0, vz: 0, swims: false, down: 0 });
    this.was = { x, y };
    this.stood = null;
  }
  /** Puts them on the pier beside a boat. */
  visitBoat(key: string): boolean {
    const at = this.boatAt(key);
    if (at) this.send({ ...at });
    return at !== null;
  }
  /** Puts them at the closest stop of a tram, a bus, the metro or the elevated train. */
  visitStop(system: System): boolean {
    const { hero, travels } = this;
    const to = travels?.closest(system, hero.x, hero.y);
    if (!to) return false;
    this.send(to);
    return true;
  }

  // --- The door of a safehouse at the water (row 135) ---

  /**
   * The one they can go through from here: on foot at the hatch, out of a boat that lies beside it, or at the ladder in the
   * safehouse. At night nobody goes out.
   */
  waterDoor(): WaterDoor | null {
    const { hero, town, inside, machines } = this;
    if (hero.down > 0 || hero.z > 0 || machines.run) return null;
    if (this.shut || this.held || this.seat) return null;
    const car = carOf(hero);
    const { waterDoors } = town;
    if (inside) {
      const { unit } = inside;
      if (car || !this.safe || !isAtHatch(unit, inside.toRoom(hero.x, hero.y))) return null;
      return waterDoors.find((d) => d.unit.key === unit.key) ?? null;
    }
    if (this.away || Math.abs(hero.h) > APART) return null;
    if (car && (!isBoat(car) || isShip(car) || speedOf(car) > SLOW)) return null;
    const far = car ? FROM_BOAT + car.wide / 2 : hero.swims ? FROM_BOAT / 2 : STEPS_ON;
    const at = car ?? hero;
    return waterDoors.find((d) => Math.hypot(d.x - at.x, d.y - at.y) < far) ?? null;
  }
  /** In or out. A boat stays where it is. */
  usesWaterDoor(): boolean {
    const door = this.waterDoor();
    if (!door) return false;
    const { unit, x, y, dx, dy } = door;
    const still = { rides: null, swims: false, z: 0, vz: 0, vx: 0, vy: 0 };
    if (this.inside) this.send({ x, y, dx, dy, ...still });
    else {
      const { a, b } = upFrom(unit);
      const [px, py] = onMapOf(unit, a, b);
      this.send({ x: px, y: py, dx: -unit.uy, dy: unit.ux, ...still });
      this.goesInto(unit);
    }
    return true;
  }

  // --- What their vehicle does besides driving ---

  /** What the vehicle they are in can do besides driving. */
  special(): string | null {
    const { car } = this.hero;
    if (this.machines.run) return this.machines.holds ? "Let go" : null;
    if (!car) return null;
    const { name } = car.vehicle;
    // With the cheat everything has it. What the machine itself does still happens too.
    if (this.wild) return "Nitro";
    if (name === "fire-engine") return "Water";
    const { nitro } = this;
    if (nitro) return nitro.burns || nitro.wait === 0 ? "Nitro" : `Nitro in ${nitro.wait}`;
    return name === "moleclaw" ? "Swing" : this.machines.liftOf(car);
  }

  private wasSpecial = false;
  /** The button for what a machine does, once for every push. */
  private act(wish: Wish) {
    const { machines, hero } = this;
    const pushed = wish.special === true && !this.wasSpecial;
    this.wasSpecial = wish.special === true;
    this.jet = null;
    if (machines.run) {
      if (pushed) machines.letGo();
      return;
    }
    if (!hero.car) {
      machines.letGo();
      return;
    }
    if (pushed) this.boosts();
    if (pushed && machines.liftOf(hero.car)) machines.lift(hero.car);
    machines.follow(hero.car);
    if (hero.car.vehicle.name === "moleclaw") this.swing(hero.car, pushed);
    const cannon = hero.car.vehicle.name === "fire-engine" && hero.car.damage < 100;
    if (wish.special && cannon) this.jet = this.town.spray(hero.car);
  }

  /** The arm of a digger goes round once and takes along whatever stands there. */
  private swing(car: Loose, pushed: boolean) {
    if (car.arm === undefined) {
      if (!pushed || car.damage >= 100) return;
      car.arm = 0;
    }
    const before = car.arm;
    car.arm += 4.6 * STEP;
    if (car.arm >= Math.PI * 2) {
      car.arm = undefined;
      return;
    }
    // Every tenth of a turn is close enough for something as wide as a bucket.
    if (Math.floor(before * 5) === Math.floor(car.arm * 5)) return;
    const { town } = this;
    const [c, s] = [Math.cos(car.dir + car.arm), Math.sin(car.dir + car.arm)];
    const [vx, vy] = [-s * 13, c * 13];
    for (const out of [3.2, 5]) {
      const [x, y] = [car.x + c * out, car.y + s * out];
      for (const w of this.flow.people.walkers) {
        if (Math.hypot(w.x - x, w.y - y) > 1.3 || Math.abs(w.low - car.h) > APART) continue;
        town.knockDown(w, vx, vy, false);
      }
      for (const k of this.near.kerbs) {
        const far = Math.hypot(k.x - x, k.y - y);
        if (far > 3.4 || Math.abs(k.h - car.h) > APART) continue;
        if (k.what === "car") town.unpark(k);
        else if (k.what === "loose" && far < 1.5) town.smash(k, vx, vy);
      }
      for (const b of [...this.flow.bodies]) {
        if (Math.abs(b.h - car.h) > APART) continue;
        if (b.vehicle && b.kind !== "tram" && Math.hypot(b.x - x, b.y - y) < b.long / 2 + 1) {
          town.outOfTraffic(b);
        }
      }
      for (const o of this.loose) {
        if (o === car || Math.abs(o.h - car.h) > APART || !inBox(o, x, y, 0.8)) continue;
        town.shove(o, vx, vy, this);
        town.flash("glass", x, y);
        this.shake = Math.max(this.shake, 0.16);
      }
    }
  }

  // --- Getting in and out ---

  /** The crane they can climb into from here. */
  crane(): ReturnType<Machines["near"]> {
    const { x, y, down, z } = this.hero;
    if (carOf(this.hero) || down > 0 || z > 0 || this.away || this.held) return null;
    return this.machines.run ? null : this.machines.near(x, y);
  }
  /** What they could get into from here. */
  within(): Door | null {
    const { x, y, down, z, h } = this.hero;
    const { town } = this;
    // In a shop there only is one when somebody drove in.
    const drovenIn = this.inside?.open === true;
    if (carOf(this.hero) || down > 0 || z > 0 || this.machines.run) return null;
    if (this.held || (this.away && !drovenIn)) return null;
    let [best, least] = [null as Door | null, 1.9];
    const try_ = (
      b: Box,
      label: string,
      get: Door["get"],
      along = false,
      line = false,
      leaps = 0,
      ours = false,
    ) => {
      const [dx, dy, c, s] = [x - b.x, y - b.y, Math.cos(b.dir), Math.sin(b.dir)];
      const far = Math.hypot(
        Math.max(0, Math.abs(dx * c + dy * s) - b.long / 2),
        Math.max(0, Math.abs(dy * c - dx * s) - b.wide / 2),
      );
      const out = Math.max(0, far - leaps);
      if (out < least) [best, least] = [{ label, get, along, line, ours }, out];
    };
    for (const c of this.loose) {
      if (Machines.isBox(c) || town.isHeld(c) || c.vehicle.name === TRAMCAR) continue;
      const own = town.ships.of(c);
      if (isShip(c) || (own?.carries(h) && own.holds(x, y))) {
        // On its deck: only at its wheel, and with nobody there yet.
        const there = own?.carries(h) && own.atHelm(x, y);
        if (!there || town.driverOf(c) || !town.hasSeat(c)) continue;
        return { label: c.vehicle.label, get: () => c, along: false, line: false, helm: true };
      }
      const floats = isBoat(c);
      // Out of the water they climb in under a bridge too.
      const level = (floats && this.hero.swims) || Math.abs(c.h - h) < APART;
      if (c.damage >= 100 || !level || !town.hasSeat(c)) continue;
      const along = town.driverOf(c) !== null;
      // Nobody climbs on top of a tank that drives.
      if ((along || isTank(c)) && speedOf(c) > SLOW) continue;
      const ours = placeOf(c.from) >= 0;
      try_(c, c.vehicle.label, () => c, along, false, floats ? LEAPS : 0, ours);
    }
    if (drovenIn) return best;
    // At the wheel of a ferry that sails by itself.
    const ferry = this.ferry();
    if (ferry && town.ships.atWheel(ferry.n, x, y)) {
      const { label } = vehicleOf(CRAFT.name);
      const get = () => town.offLine(ferry.n);
      return { label, get, along: false, line: false, helm: true };
    }
    for (const r of town.tractors(x, y)) {
      try_(boxOfTractor(r), TRACTOR.label, () => town.offField(r));
    }
    for (const r of h > -APART || this.hero.swims ? town.floaters(x, y) : []) {
      const { label } = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
      try_(boxOfRound(r), label, () => town.offRound(r), false, false, LEAPS);
    }
    for (const r of town.haulers(x, y)) {
      if (Math.abs(r.h - h) > APART) continue;
      const label = vehicleOf(r.vehicle).label;
      try_(boxesOfHauler(r)[0] as Box, label, () => town.outOfYard(r));
    }
    for (const k of this.near.kerbs) {
      if (k.what !== "car" || Math.abs(k.h - h) > APART) continue;
      const v = town.stands.vehicleAt(k);
      const leaps = v.family === "boat" ? LEAPS : 0;
      try_(boxOfKerb(k, v), v.label, () => town.unpark(k), false, false, leaps);
    }
    for (const b of this.flow.bodies) {
      if (!b.vehicle || b.v > SLOW || Math.abs(b.x - x) + Math.abs(b.y - y) > 30) continue;
      if (Math.abs(b.h - h) > APART) continue;
      const v = b.vehicle;
      const line = b.service !== undefined;
      for (const box of boxesOf(b)) try_(box, v.label, () => town.outOfTraffic(b), false, line);
    }
    return best;
  }
  /**
   * What stands at their stop, when they want that more than what they can get into. On a platform they always do. But a car
   * right beside them comes before a bus that stands a few steps away.
   */
  boards(): Choice | null {
    const [first] = this.choices();
    const door = first?.bus ? this.within() : null;
    return first && (!door || door.line) ? first : null;
  }

  /**
   * Out of what they are in. Otherwise what they want most here (row 340): the bag beside them, the tram or the train at
   * their platform, the car next to them, or a crane.
   */
  use(): boolean {
    if (this.held) return false;
    if (this.hideout.climbsOut()) return true;
    // On a low deck they get with a key of its own: this one is for its wheel.
    const climbs = this.ladder()?.low === false && this.climbAboard();
    if (this.getUpFromTable() || this.usesWaterDoor() || climbs) return true;
    if (this.pullsOpen() || this.jumpsOver()) return true;
    if (this.leave() || this.pickUp()) return true;
    // Down again goes with another key.
    if ((this.job?.can !== "put" && this.handles()) || this.openGate()) return true;
    if (this.loadsUp()) return true;
    if (this.reads() || this.talks()) return true;
    const line = this.boards();
    line?.act();
    if (line !== null || this.getIn() || this.workCrane() || this.play()) return true;
    return this.hideout.climbsIn();
  }
  protected get barrel() {
    return this.fight.barrel;
  }
  protected get self(): this {
    return this;
  }
  /** Out of the car they sit in, or down from the crane. */
  leave(): boolean {
    const { hero, machines } = this;
    if (this.held) return false;
    if (!machines.run) return carOf(hero) !== null && this.getOut();
    machines.stop();
    return true;
  }
  /** Into the car next to them. */
  getIn(): boolean {
    const near = this.within();
    const car = near?.get();
    if (!car) return false;
    if (near?.along) this.town.rideAlong(this, car);
    else this.drives(car);
    return true;
  }
  workCrane(): boolean {
    const crane = this.crane();
    if (!crane) return false;
    this.machines.start(crane.machine);
    Object.assign(this.hero, { v: 0, dx: crane.machine.dx, dy: crane.machine.dy });
    return true;
  }
  private drives(car: Loose) {
    this.town.board(this, car);
    Object.assign(this.hero, { car, rides: null, swims: false });
    this.last = car;
  }

  /** Whether the car they sit in has nobody at the wheel any more. Then they can drive on. */
  canTakeWheel(): boolean {
    const { rides } = this.hero;
    if (this.held) return false;
    return rides !== null && rides.damage < 100 && !this.town.driverOf(rides);
  }
  takeWheel(): boolean {
    const { rides } = this.hero;
    if (!rides || !this.canTakeWheel()) return false;
    this.drives(rides);
    return true;
  }

  private getOut(): boolean {
    const { hero } = this;
    const car = carOf(hero);
    if (!car) return false;
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const v = speedOf(car);
    const drove = car === hero.car;
    const at = this.beside(car, drove);
    if (!at) return false;
    const { x, y, side, swims, deck } = at;
    const h = deck ?? (isBoat(car) ? 0 : car.h);
    Object.assign(hero, { x, y, car: null, rides: null, dx: c, dy: s, v: 0, h, swims });
    // From its middle to its wheel can be many metres, and nobody sent them there.
    if (deck !== undefined) this.was = { x, y };
    // Out of a boat they jump in the water, however fast it goes. And from the wheel of a ship they step on its deck.
    if (v <= JUMP || swims || deck !== undefined) return true;
    // Out of a car that drives: over the ground beside it, while the car goes on without them.
    const keep = Math.min(0.85, 15 / v);
    const [vx, vy] = [car.vx * keep - s * side * 3, car.vy * keep + c * side * 3];
    Object.assign(hero, { vx, vy, vz: 1.6, z: 0.05, down: 0.5 + Math.min(0.9, v * 0.05) });
    hero.flails = false;
    this.shake = Math.max(this.shake, Math.min(0.3, v / 60));
    if (drove) car.wild = true;
    return true;
  }
  /** Beside their own door, or the one on the other side when there is a wall. */
  private beside(
    car: Loose,
    drove: boolean,
  ): { x: number; y: number; side: number; swims: boolean; deck?: number } | null {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const walls = this.near.wallsAt(car.h).filter((w) => !w.bar);
    const ship = this.town.ships.of(car);
    /** On its own deck, at the wheel. */
    const stays = () => {
      if (!ship) return null;
      const { helm, deck } = ship.plan;
      const [x, y] = ship.toMap(helm.a, helm.b);
      return { x, y, side: 1, swims: false, deck };
    };
    if (isShip(car)) return stays();
    if (isBoat(car) || fellIn(car)) {
      const free = (x: number, y: number) => !walls.some((w) => inBox(w, x, y, BODY));
      const { x, y, dry } = ashore(car, this.town.ground, free);
      // At a pier they step off it. At sea they stay on board, if there is room to stand. Out of a car that sinks they swim.
      return (dry ? null : stays()) ?? { x, y, side: -1, swims: !dry };
    }
    for (const side of drove ? [-1, 1] : [1, -1]) {
      const off = side * (car.wide / 2 + 0.6);
      const [x, y] = [car.x - s * off, car.y + c * off];
      if (!walls.some((w) => inBox(w, x, y, BODY))) return { x, y, side, swims: false };
    }
    return null;
  }

  /** Leaves the trailer behind. Only when they stand still. */
  drop(): boolean {
    const { car } = this.hero;
    return car !== null && this.town.uncouple(car);
  }

  // --- Who buys what they stole ---

  /** Who would buy the car they sit in, on whose mat they stand still: the price, or why not. */
  sale(): { pad: Pad; price: number | null; label: string; load?: true } | null {
    const { car } = this.hero;
    // A boat has no brakes, so it never lies quite still.
    if (!car || speedOf(car) > (isBoat(car) ? 2.5 : 1)) return null;
    const pad = this.dealers.at(car);
    if (!pad || this.dealers.on(pad)) return null;
    // First what is on it, and then they can still sell the truck.
    const load = this.dealers.loadOf(pad, car);
    if (load !== null) {
      const label = `Sell the ${car.load} on it for $${load.toLocaleString("en")}`;
      return { pad, price: load, label, load: true };
    }
    const offer = this.dealers.offer(pad, car);
    if ("no" in offer) return { pad, price: null, label: offer.no };
    const verb = pad.what === "press" ? "Crush it" : pad.what === "export" ? "Ship it" : "Sell it";
    return { pad, price: offer.price, label: `${verb} for $${offer.price.toLocaleString("en")}` };
  }
  sell(): boolean {
    const { hero } = this;
    const { car } = hero;
    const sale = this.sale();
    if (car && sale?.load) {
      const paid = this.town.unloads(car, sale.pad);
      if (paid === null) return false;
      this.earned(paid);
      this.town.flash("money", hero.x, hero.y, 2);
      return true;
    }
    if (!car || !sale || sale.price === null || !this.getOut()) return false;
    const price = this.town.sell(car, sale.pad);
    if (price === null) return false;
    // Who buys a boat gives them a hand onto the pier.
    if (sale.pad.foot) Object.assign(hero, { ...sale.pad.foot, h: 0, z: 0, v: 0, swims: false });
    this.earned(price);
    this.town.flash("money", hero.x, hero.y, 2);
    return true;
  }

  // --- Supplies out of a yard: see `stock.ts` ---

  /** What they can put on a truck that stands close by. Null: there is nothing here, or no truck with room. */
  stockHere(): { k: Kerb; car: Loose; label: string } | null {
    const { hero, town } = this;
    if (carOf(hero) || this.away || hero.down > 0 || hero.z > 0 || hero.swims) return null;
    const { city } = this.flow;
    let [best, least] = [null as { k: Kerb; name: string } | null, AT_HAND as number];
    for (const k of this.near.kerbs) {
      const far = Math.hypot(k.x - hero.x, k.y - hero.y);
      if (far >= least || !k.key.startsWith("spot:") || Math.abs(k.h - hero.h) > 1) continue;
      const name = town.stands.taken.has(k.key) ? null : stockOf(city, k.key);
      if (name) [best, least] = [{ k, name }, far];
    }
    if (!best) return null;
    const { k, name } = best;
    const away = (c: Loose) => Math.hypot(c.x - k.x, c.y - k.y);
    const [car] = this.loose
      .filter((c) => hasRoom(c) && speedOf(c) < 1 && away(c) < TRUCK_NEAR && !town.isHeld(c))
      .sort((a, b) => away(a) - away(b));
    if (!car) return null;
    const { load = 0, vehicle } = car;
    return { k, car, label: `Load the ${name}: ${load + 1} of ${bedOf(vehicle)}` };
  }
  loadsUp(): boolean {
    const here = this.stockHere();
    return here !== null && this.town.loadsUp(this, here.k, here.car);
  }

  // --- Every step ---

  private was = { x: 0, y: 0 };

  /** One step of `STEP` seconds for them and for the town. */
  step(wish: Wish) {
    this.town.begin();
    this.crosses();
    this.getsAboard();
    this.move(wish);
    this.town.step();
  }

  /** How hard they push the gas of what they drive now, from 0 to 1: for who listens to it. */
  foot = 0;
  /** They lean on the horn of it (row 151), and which station its radio is on: see `sound/dial.ts`. 0 is off. */
  horn = false;
  radio = 0;
  /** How far off their way a drink takes them now, in radians. */
  private sway = 0;
  /** What becomes of what they want after a drink or two (L2): behind the wheel, and with a gun. On foot: see `towards`. */
  private swayed(wish: Wish): Wish {
    this.sway = swayAt(this.drinks, this.town.now);
    const { sway } = this;
    if (sway === 0) return wish;
    const off = drivesOff(sway);
    const drives = this.hero.car && {
      toward: wish.toward + off,
      turn: Math.max(-1, Math.min(1, wish.turn + off)),
    };
    const { aim } = wish;
    const aims = aim !== null && aim !== undefined && { aim: aim + aimsOff(sway) };
    return { ...wish, ...drives, ...aims };
  }
  protected topples() {
    const { dx, dy } = this.hero;
    this.knock(dx * 3, dy * 3);
    this.town.flash("shout", this.hero.x, this.hero.y);
  }

  /** One step for them alone. */
  move(asked: Wish) {
    const { hero } = this;
    const wish = this.swayed(asked);
    this.foot = hero.car ? Math.max(wish.gas, wish.push, wish.brake * 0.35) : 0;
    this.horn = wish.horn === true && hero.car !== null && hero.car.damage < 100;
    this.shake *= Math.exp(-STEP * 12);
    for (const tank of this.tanks.values()) tank.step(STEP);
    // Whoever drives it on says so again in this step.
    if (this.lit) this.lit.burst = false;
    this.lit = null;
    this.carried();
    const spot = this.focus();
    this.near.look(spot.x, spot.y);
    // Indoors the floor is that of the street, and who was sent somewhere else begins there again.
    const sent = Math.hypot(hero.x - this.was.x, hero.y - this.was.y) > 6;
    if (this.away || sent) hero.h = 0;
    this.was = { x: hero.x, y: hero.y };
    this.rises();
    this.mess.floor = hero.h;
    const { hall } = this;
    // In a train of the metro they are below the street too, but in no station.
    const under = this.travels?.level?.value.startsWith("metro") ? UNDER : 0;
    this.mess.place = hall?.deep ? hall.id : under;
    this.town.depth = hall ? hero.h : 0;
    this.recover();
    this.openShops();
    const sits = carOf(hero) !== null;
    if (sits || this.travels?.now) this.inside = null;
    // Somebody sent them elsewhere.
    if (!this.inside) [this.lifting, this.hoist, this.inBed, this.gown] = [null, null, null, null];
    if (hero.down > 0 || hero.z > 0) this.inBed = null;
    this.keepsOut();
    // Knocked off their stool, or an officer has them.
    if (!this.inside || hero.down > 0 || hero.z > 0 || this.held) this.leaveTable();
    if (sent || sits || hero.z > 0) [this.climbing, this.above] = [null, 0];
    // By the clock of the timetable: that is the same for everybody in the room.
    this.keepsCars();
    this.inside?.step(STEP, this.inside.toRoom(hero.x, hero.y), this.time, this.flow.hour);
    this.peep();
    this.crowds(sent);
    this.dodges();
    this.security.step(STEP);
    if (this.inside) this.scuffles.step(this.inside);
    if (this.machines.run && (sent || hero.down > 0 || hero.z > 0)) this.machines.stop();
    if (hero.car) {
      this.steer(hero.car, wish);
    } else if (hero.rides) {
      // They go where the car goes.
      const { x, y, dir } = hero.rides;
      const h = isBoat(hero.rides) ? 0 : hero.rides.h;
      Object.assign(hero, { x, y, h, dx: Math.cos(dir), dy: Math.sin(dir), v: 0, swims: false });
    } else if (this.machines.run) {
      const [ax, ay, push] = this.towards(wish);
      this.machines.step(ax, ay, push, lowers(wish));
    } else if (this.hoist) this.hoisted();
    else if (this.lifting) this.carry(this.along(wish));
    else if (this.inBed) this.rest(this.towards(wish));
    else if (this.seat) this.playing();
    else if (this.hideout.step()) hero.v = 0;
    else if (this.climbing && hero.down <= 0 && hero.z <= 0) this.climb();
    else if (hero.z > 0 || hero.vz > 0 || hero.down > 0) this.tumble();
    // An officer has them.
    else if (this.held) hero.v = 0;
    // On a platform or on board nothing on the street can touch them.
    else if (!this.tend(wish) && !this.pries(wish) && !this.robs(wish)) {
      if (!this.breaks(wish.help === true) && !this.travel(wish)) this.walk(wish);
    }
    if (hero.down > 0 || this.held || !this.inside) this.breaking = null;
    this.drowns();
    this.onTracks();
    if (this.holdup && (this.helpless || this.held || hero.down > 0)) this.letsTillGo();
    // Nobody fights in bed, in cuffs, while they play, force a door or empty a till. With a sack on their back they do
    // (row 404).
    const still = this.inBed || this.seat || this.held;
    const calm = still || this.works || this.holdup !== null || this.breaking !== null;
    const { dx, dy } = hero;
    this.fight.step(calm ? { ...wish, fire: false, tap: false } : wish);
    // And who lies or sits there does not turn with the mouse (feedback 250).
    if (still) Object.assign(hero, { dx, dy });
    this.smoulder();
    this.act(wish);
    this.bleed();
    this.mess.floor = 0;
    this.stands();
  }

  // --- On the deck of a ship, or on a part of a pier that floats: see `ships.ts` and `rafts.ts` ---

  /** What they stand on, where on it that is, and which way it was turned then. */
  private stood: {
    on: Floating;
    a: number;
    b: number;
    way: number;
    x: number;
    y: number;
    /** The car that they drove there. */
    car: Loose | null;
  } | null = null;
  private stands() {
    const { hero, town } = this;
    const { car } = hero;
    // The car that they drive on a ferry goes along with them in it. Whoever sits beside them goes where the car goes.
    const { x, y, h } = car && !isBoat(car) ? car : hero;
    const free = !this.away && !hero.rides && !(car && isBoat(car));
    const on = free ? (town.ships.under(x, y, h) ?? town.rafts.under(x, y, h)) : null;
    const [a, b] = on?.toOwn(x, y) ?? [0, 0];
    this.stood = on && { on, a, b, way: on.way, x, y, car };
  }
  /** It went on under them since the last step, and turned. */
  private carried() {
    const { hero, was, town } = this;
    // Somebody can have taken the wheel of the ferry they stand on.
    const stood = this.stood && { ...this.stood, on: town.ships.now(this.stood.on) };
    if (!stood || hero.car !== stood.car || hero.rides || !town.isAfloat(stood.on)) return;
    // Somebody sent them elsewhere.
    if (Math.hypot(hero.x - was.x, hero.y - was.y) > 6) return;
    const { on, a, b, way, car } = stood;
    const [mx, my] = on.toMap(a, b);
    const [c, s] = [Math.cos(on.way - way), Math.sin(on.way - way)];
    const turned = (dx: number, dy: number) => [dx * c - dy * s, dx * s + dy * c] as const;
    if (car) {
      [car.x, car.y] = [mx + car.x - stood.x, my + car.y - stood.y];
      [car.vx, car.vy] = turned(car.vx, car.vy);
      car.dir += on.way - way;
      Object.assign(hero, { x: car.x, y: car.y });
      this.was = { x: car.x, y: car.y };
      return;
    }
    // And whatever else moved them in between.
    const [x, y] = [mx + hero.x - stood.x, my + hero.y - stood.y];
    [hero.dx, hero.dy] = turned(hero.dx, hero.dy);
    this.goes = turned(...this.goes);
    [hero.x, hero.y] = [x, y];
    this.was = { x, y };
  }
  /**
   * How they get on the deck right beside them: up the ladder of a ship, for who swims there or sits in a boat. Over the side of a big
   * boat with a low deck, also from the pier it lies at (feedback 330).
   */
  ladder(): Way | null {
    const { hero, town } = this;
    if (this.held || this.away || hero.down > 0 || hero.z > 0) return null;
    const car = carOf(hero);
    if (car && (!isBoat(car) || isShip(car))) return null;
    // From a deck or a bridge nobody steps over.
    if (!car && !hero.swims && Math.abs(hero.h) > 0.6) return null;
    return town.ships.ladder(hero.x, hero.y, hero.swims || car !== null, car);
  }
  /** Off a low deck again: on the pier beside it, or into the water. Null: they do not stand at the side of one. */
  overSide(): { x: number; y: number; dry: boolean } | null {
    const { hero, town } = this;
    if (this.held || this.away || carOf(hero) || hero.down > 0 || hero.z > 0) return null;
    const on = town.ships.under(hero.x, hero.y, hero.h);
    if (!on || on.plan.ladder) return null;
    const [a, b] = on.toShip(hero.x, hero.y);
    const { half, from, to } = on.plan;
    const side = Math.sign(b) || 1;
    /** Over its side, over the stern and over the bow, as far as they stand close enough to that. */
    const outs: ((far: number) => [number, number])[] = [];
    if (half(a) - Math.abs(b) < SIDE) outs.push((far) => on.toMap(a, side * (half(a) + far)));
    if (a - from < SIDE) outs.push((far) => on.toMap(from - far, b));
    if (to - a < SIDE) outs.push((far) => on.toMap(to + far, b));
    const walls = this.near.wallsAt(0).filter((w) => !w.bar);
    for (let far = 0.6; far <= SIDE + LEAPS; far += 0.35) {
      for (const out of outs) {
        const [x, y] = out(far);
        const [fx, fy] = out(far + 0.35);
        const dry = !this.ground(x, y, true).water && !this.ground(fx, fy, true).water;
        if (dry && !walls.some((w) => inBox(w, x, y, BODY))) return { x, y, dry };
      }
    }
    for (const out of outs) {
      const [x, y] = out(0.8);
      if (town.ground.wet(x, y)) return { x, y, dry: false };
    }
    return null;
  }
  stepsOff(): boolean {
    const at = this.overSide();
    if (!at) return false;
    const { x, y, dry } = at;
    Object.assign(this.hero, { x, y, h: 0, z: 0, vz: 0, v: 0, swims: !dry });
    this.was = { x, y };
    if (!dry) this.town.flash("plunge", x, y);
    return true;
  }
  /** On a low deck, or off it again: the same key does both. */
  overTheSide(): boolean {
    return this.stepsOff() || (this.ladder()?.low === true && this.climbAboard());
  }
  /** The boat right beside the one they sit in, when they could jump over to its wheel. */
  alongside(): { label: string; get: () => Loose } | null {
    const { hero, town } = this;
    const own = carOf(hero);
    if (!own || !isBoat(own) || isShip(own) || this.held || this.away) return null;
    const near = (b: Box): boolean => {
      // As fast as theirs, or nobody lands on it. And its side within reach of one of five spots of theirs.
      if (Math.hypot(b.vx - own.vx, b.vy - own.vy) > HOPS) return false;
      const [c, s] = [Math.cos(own.dir), Math.sin(own.dir)];
      return [-0.4, -0.2, 0, 0.2, 0.4].some((k) => {
        const a = k * own.long;
        return inBox(b, own.x + c * a, own.y + s * a, own.wide / 2 + LEAPS);
      });
    };
    for (const c of this.loose) {
      if (c === own || !isBoat(c) || isShip(c) || c.damage >= 100 || town.isHeld(c)) continue;
      if (town.driverOf(c) || town.crewed(c) || !town.hasSeat(c) || !near(c)) continue;
      return { label: c.vehicle.label, get: () => c };
    }
    for (const r of town.floaters(own.x, own.y)) {
      if (!near(boxOfRound(r))) continue;
      const { label } = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
      return { label, get: () => town.offRound(r) };
    }
    return null;
  }
  /** Where they land in a moment. First they let go of their own boat, and that has to be known everywhere. */
  private crossing: { get: () => Loose; in: number } | null = null;
  jumpsOver(): boolean {
    const to = this.alongside();
    if (!to) return false;
    this.crossing = { get: to.get, in: 3 };
    Object.assign(this.hero, { car: null, rides: null, v: 0, z: 0, vz: 0, h: 0, swims: true });
    return true;
  }
  private crosses() {
    if (!this.crossing || --this.crossing.in > 0) return;
    const { get } = this.crossing;
    this.crossing = null;
    if (carOf(this.hero) || this.hero.down > 0) return;
    const car = get();
    if (car.damage < 100 && !this.town.driverOf(car)) this.drives(car);
  }
  /** Up that ladder, or over that side. */
  climbAboard(): boolean {
    const way = this.ladder();
    if (!way) return false;
    // From here on it is a real one, if it only lay at its pier or sailed its round.
    way.get();
    const { x, y, h } = way;
    const still = { v: 0, z: 0, vz: 0, swims: false, car: null, rides: null };
    Object.assign(this.hero, { x, y, h }, still);
    this.was = { x, y };
    return true;
  }
  /** The container of a lost ship that floats beside their boat, when they can pull it open. */
  floating(): Loose | null {
    return this.held || this.away ? null : this.town.spills.beside(this);
  }
  pullsOpen(): boolean {
    const box = this.floating();
    if (box) this.town.unboxes(this, box);
    return box !== null;
  }

  /** A pool of blood under them when they lie there. Water puts out who burns. */
  private bleed() {
    const { mess, hero } = this;
    if (hero.swims) mess.fires.delete(hero);
    if (hero.down <= 0) mess.gotUp(hero);
    else if (this.inside || this.aboard || hero.car) return;
    else if (hero.z <= 0 && hero.vx === 0 && hero.vy === 0) {
      const own = { x: hero.x, y: hero.y, size: 0.4 };
      const { x, y, size } = this.town.dolls.pool(hero) ?? own;
      // Who cannot get up alone bleeds on.
      mess.rests(hero, x, y, this.vitals.condition === "up" ? size : size + 0.6);
    }
  }

  /** Where somebody on foot wants to go, and how eagerly from 0 to 1. */
  private towards(wish: Wish): [ax: number, ay: number, push: number] {
    // On foot the keys go up, down, left and right on the screen.
    const [ax, ay] =
      wish.push > 0
        ? [Math.cos(wish.toward) * wish.push, Math.sin(wish.toward) * wish.push]
        : [wish.turn, wish.brake - wish.gas];
    const len = Math.hypot(ax, ay);
    if (len === 0) return [0, 0, 0];
    const [c, s] = [Math.cos(this.sway), Math.sin(this.sway)];
    return [(ax * c - ay * s) / len, (ax * s + ay * c) / len, Math.min(1, len)];
  }
  /** How fast they walk along an escalator that goes that way. */
  private along(wish: Wish) {
    const [ax, ay, push] = this.towards(wish);
    return (dx: number, dy: number, stairs: boolean) =>
      push * (runs(wish) ? RUN : WALK) * (ax * dx + ay * dy) * (stairs ? 0.75 : 0.6);
  }

  // --- Public transport ---

  private travel(wish: Wish): boolean {
    const { travels, hero } = this;
    if (!travels?.now) return false;
    const [ax, ay, push] = this.towards(wish);
    const v = push * (runs(wish) ? RUN : WALK);
    if (push > 0) this.goes = [ax, ay];
    hero.steps += v * STEP;
    const goes = travels.step(hero, { ax, ay, v }, STEP, this.time);
    const { hit } = travels;
    if (hit) this.fling(hit.ux, hit.uy, hit.v, hit.side);
    // Away over the tracks they are still down in the cutting.
    const deep = hero.h < -APART ? this.flow.hollows.at(hero.x, hero.y) : null;
    if (!travels.now) hero.h = deep?.z ?? 0;
    this.rises();
    const { hall } = this;
    if (hall && v > 0) {
      const { a, b } = hall.shoulder(hero.x, hero.y, hero.h);
      travels.nudge(hero, a, b);
      this.rises();
    }
    return goes;
  }
  /** Whether this city has one. */
  get railway(): boolean {
    const { islands } = this.flow.city;
    return islands.some(({ transit }) => transit.lines.some((l) => l.system === "train"));
  }
  /** On the tracks of the railway outside of a station: a train does not brake for anybody. */
  private onTracks() {
    const { hero, town, time } = this;
    if (!town.trains || this.travels?.now || this.inside || hero.rides) return;
    if (Math.abs(hero.h) < 0.3 || hero.swims) return;
    if (hero.car) {
      const hard = town.rammed(hero.car);
      if (hard === 0) return;
      this.bumped(hard);
      this.shake = Math.max(this.shake, Math.min(1, hard / 14));
      this.hurt(painOf("crash", hard), "crash");
      return;
    }
    const train = hero.down > 0 ? null : trainAt(town.trains, hero.x, hero.y, hero.h, time);
    if (!train) return;
    if (isStanding(train)) {
      // One that stands there is a wall.
      const [dx, dy] = this.goes;
      [hero.x, hero.y, hero.v] = [hero.x - dx * 0.12, hero.y - dy * 0.12, 0];
      return;
    }
    const v = Math.hypot(train.vx, train.vy);
    const [ux, uy] = [train.vx / v, train.vy / v];
    // To the side they were going.
    const side = this.goes[1] * ux - this.goes[0] * uy;
    this.fling(ux, uy, v, side);
  }
  /** In a station: how high the floor under their feet lies above the street, or how deep below it. */
  private rises() {
    const high = this.inside ? null : this.travels?.high;
    if (high) this.hero.h = high(this.hero.x, this.hero.y);
  }
  /**
   * The stations close by, with their people. You see those of the elevated train from the street too. Those of the metro
   * are only made ready, for when somebody walks down.
   */
  halls: readonly Concourse[] = [];
  private turns = 0;
  private crowds(sent: boolean) {
    const { travels, hero } = this;
    if (!travels) return;
    if (sent || this.turns++ % 20 === 0) {
      const reach = travels.now ? 45 : 22;
      this.halls = this.inside ? [] : travels.hallsNear(hero.x, hero.y, reach);
    }
    const under = Boolean(travels.now);
    for (const hall of this.halls) {
      if (hall.ready && hall.deep && !under) continue;
      const here = hall === this.hall ? { a: hero.x, b: hero.y, h: hero.h } : null;
      hall.step(STEP, here, this.time, this.flow.hour);
    }
  }
  /** What the sign says at the stop, the stairs or the platform they stand at. */
  board(): Board | null {
    const { hero, travels } = this;
    if (this.inside) return null;
    // Who drives there wants to know when it leaves too.
    const sign = travels?.now ? null : this.ferryBoard();
    return sign ?? (carOf(hero) ? null : (travels?.board(hero, this.time) ?? null));
  }
  private ferryBoard(): Board | null {
    const { flow, time } = this;
    if (flow.ferries.many === 0) return null;
    return ferrySign(flow.ferries, flow.city.islands, time, this.hero, this.ferry());
  }
  /** The ferry they are on, by themselves or in a car. */
  ferry(): Sailing | null {
    const { hero, town } = this;
    return town.ships.ferryUnder(carOf(hero) ?? hero);
  }
  /** Where the ferry leaves, for the maps and for "Go to". `to`: the island it goes to. */
  get landings(): { n: number; to: string; x: number; y: number }[] {
    const { ferries, city } = this.flow;
    const all = ferries.lines.flatMap(({ ends }) => {
      return ends.map(({ x, y }, e) => ({ x, y, island: ends[1 - e]?.island ?? -1 }));
    });
    return all.map(({ x, y, island }, n) => ({ n, to: city.islands[island]?.name ?? "", x, y }));
  }
  /** Get on, get off, go down to the platform and up again. */
  choices(): Choice[] {
    const { hero, travels } = this;
    if (!travels || carOf(hero) || this.inside || hero.down > 0 || hero.swims) return [];
    return travels.choices(hero, this.time);
  }

  // --- On foot ---

  /** Which way they walked last. */
  private goes: readonly [number, number] = [1, 0];
  private walk(wish: Wish) {
    const { hero, town } = this;
    const [ax, ay, push] = this.towards(wish);
    const below = hero.swims || hero.h < -APART;
    const { water } = this.inside ? { water: false } : this.ground(hero.x, hero.y, below, hero.h);
    hero.swims = water;
    if (water) hero.h *= 0.9;
    const quick = this.style.shoes * (town.now < this.style.awake ? 1.12 : 1);
    // With something that heavy nobody runs.
    const { slow } = this.fight.arm;
    const pace = slow ? WALK * slow : runs(wish) ? RUN * quick : WALK;
    // In the water as on land: slowly by itself, and faster for who would run there (feedback 297).
    const goal = push * (water ? (runs(wish) ? CRAWL : SWIM) : pace);
    hero.v += Math.max(-28 * STEP, Math.min(22 * STEP, goal - hero.v));
    if (push > 0) {
      const turn = turnTo(Math.atan2(hero.dy, hero.dx), Math.atan2(ay, ax));
      const dir = Math.atan2(hero.dy, hero.dx) + turn * (1 - Math.exp(-STEP * 16));
      [hero.dx, hero.dy] = [Math.cos(dir), Math.sin(dir)];
    }
    // Who aims looks another way than they walk, and does not slip there when they stop.
    if (push > 0) this.goes = [ax, ay];
    let [x, y] = [hero.x + this.goes[0] * hero.v * STEP, hero.y + this.goes[1] * hero.v * STEP];
    hero.steps += hero.v * STEP;
    const shop = this.shopAt(x, y);
    if (shop && !this.refuses(shop)) {
      // In a shop only its own walls count, and those of the building do not.
      const p = shop.push(shop.toRoom(x, y), 0.3);
      // Only in the doorway somebody can get this far.
      if (this.shut?.key === shop.unit.key && p.b < WALL + 0.29) {
        p.b = WALL + 0.29;
        this.turnsAway("night");
      }
      [hero.x, hero.y] = shop.toMap(p.a, p.b);
      if (shop.open) {
        // Somebody drove in here, so there are cars as on the street.
        const cars = this.loose.filter((c) => Math.abs(c.h - hero.h) < APART);
        for (const c of cars) [hero.x, hero.y] = pushOut(c, hero.x, hero.y, BODY);
        for (const c of cars) if (inBox(c, hero.x, hero.y, 0.4)) this.meetsCar(c);
        if (hero.z > 0) return;
      }
      const over = shop.within(p);
      const stays = this.inside === shop && over > -0.5;
      this.inside = over > WALL || stays ? shop : null;
      const { ux, uy } = shop.unit;
      const lift = push > 0 ? shop.liftAt(p, ax * ux + ay * uy, ay * ux - ax * uy) : null;
      if (lift && this.inside) this.ride(shop, lift);
      if (push > 0.3) this.force(shop, ax * ux + ay * uy, ay * ux - ax * uy);
      else this.kick = 0;
      return;
    }
    this.inside = null;
    if (water) {
      // Down there nobody bumps into who is on the bridge.
      for (const b of this.near.walls) [x, y] = pushOut(b, x, y, BODY);
      [hero.x, hero.y] = [x, y];
      return;
    }
    const onStreet = Math.abs(hero.h) < APART;
    const met = onStreet ? this.flow.people.bump(x, y, BODY, hero.v > 5.5) : { x, y, bumped: null };
    [x, y] = [met.x, met.y];
    if (met.bumped && hero.v > 5.5) {
      hero.v = 3;
      if (!this.effects.some((e) => e.kind === "shout" && town.now - e.since < 1)) {
        town.flash("shout", x, y);
      }
    }
    // Out of every wall and every car, twice for corners.
    for (let k = 0; k < 2; k++) {
      for (const b of this.around(x, y)) [x, y] = pushOut(b, x, y, BODY);
      for (const t of this.near.kerbs) {
        if (!t.round || Math.abs(t.h - hero.h) > APART) continue;
        const far = Math.hypot(x - t.x, y - t.y);
        const room = t.round + BODY;
        if (far < room && far > 0) {
          [x, y] = [t.x + ((x - t.x) / far) * room, t.y + ((y - t.y) / far) * room];
        }
      }
    }
    const { travels } = this;
    // Round the railing of a stairwell, and by the open end down the stairs.
    if (travels?.blocks(x, y)) {
      if (!travels.blocks(x, hero.y)) y = hero.y;
      else if (!travels.blocks(hero.x, y)) x = hero.x;
      else if (!travels.blocks(hero.x, hero.y)) [x, y] = [hero.x, hero.y];
    }
    [x, y] = this.fenced(x, y);
    const f = town.floors.at(x, y, hero.h);
    // Nobody walks up a wall. On a steep side they climb, slowly.
    if (!f) {
      hero.v = 0;
      return;
    }
    const steep = Math.hypot(f.gx, f.gy);
    if (steep > 0.3) {
      const less = 1 / (1 + steep * 0.8);
      [x, y] = [hero.x + (x - hero.x) * less, hero.y + (y - hero.y) * less];
    }
    [hero.x, hero.y] = [x, y];
    const drop = hero.h - f.z;
    hero.h = f.z;
    if (drop > 0.6) {
      // Over the edge, the way they walk.
      const [vx, vy] = [this.goes[0] * hero.v, this.goes[1] * hero.v];
      Object.assign(hero, { z: drop, vz: 0, vx, vy, down: 0 });
      return;
    }
    // With any heat: no station refuses anybody (row 564).
    if (travels?.enter(hero)) return;
    // Somebody drives into them.
    for (const c of this.loose) {
      if (Math.abs(c.h - hero.h) < APART && inBox(c, x, y, 0.4)) this.meetsCar(c);
    }
    for (const p of town.planes(x, y)) if (inBox(p, x, y, 0.4)) this.runOver(p, p.vx, p.vy);
    for (const b of this.flow.bodies) {
      if (Math.abs(b.h - hero.h) > APART) continue;
      if (b.v < HIT || Math.abs(b.x - x) + Math.abs(b.y - y) > b.long + 3) continue;
      const box = boxesOf(b).find((o) => inBox(o, x, y, 0.45));
      if (box) this.runOver(box, b.dx * b.v, b.dy * b.v);
    }
  }

  private meetsCar(c: Loose) {
    const { town } = this;
    // Without friendly fire a friend still throws them over, but it costs nothing.
    this.runOver(c, c.vx, c.vy, !town.friendlyFire && town.driverOf(c) !== null);
  }
  /** Something that drives touches them. Along its side nothing happens, in front of it they fly. */
  private runOver(b: Box, vx: number, vy: number, gently = false) {
    const { hero } = this;
    const v = Math.hypot(vx, vy);
    if (v < HIT || hero.down > 0) return;
    const [dx, dy] = [hero.x - b.x, hero.y - b.y];
    const [ux, uy] = [vx / v, vy / v];
    const [ahead, side] = [dx * ux + dy * uy, dy * ux - dx * uy];
    if (ahead < b.long / 2 - 0.6) return;
    this.fling(ux, uy, v, side, gently);
  }

  /** Over the ground and out of the way, further when it came faster. `gently`: it does not hurt. */
  private fling(ux: number, uy: number, v: number, side: number, gently = false) {
    const { hero } = this;
    const push = Math.min(22, 5 + v * 0.75);
    const off = (Math.sign(side) || 1) * push * 0.35;
    this.knock(ux * push - uy * off, uy * push + ux * off, FURTHEST);
    this.town.splash(hero.x, hero.y, hero.vx, hero.vy, hero.h);
    hero.vz = Math.min(6.5, 2.5 + v * 0.3);
    this.shake = Math.max(this.shake, Math.min(1, v / 14));
    this.town.flash("shout", hero.x, hero.y);
    this.throws("car");
    if (!gently) this.hurt(painOf("hit", v), "car");
  }

  protected flies(vx: number, vy: number) {
    this.knock(vx, vy);
    this.shake = Math.max(this.shake, 0.5);
    this.town.flash("shout", this.hero.x, this.hero.y);
    this.throws("casino");
    this.hurt(THROWN_OUT, "casino");
  }
  knock(vx: number, vy: number, most = 14) {
    const v = Math.hypot(vx, vy);
    const keep = Math.min(0.8, most / v);
    Object.assign(this.hero, {
      vx: vx * keep,
      vy: vy * keep,
      vz: Math.min(6, v * 0.3),
      z: 0.05,
      down: 1.4,
      flails: false,
    });
  }

  private tumble() {
    const { hero, travels } = this;
    const flew = hero.z > 0 || hero.vz > 0;
    if (travels?.now) {
      const up = travels.fly(hero, hero.vx * STEP, hero.vy * STEP);
      if (up === null) [hero.vx, hero.vy] = [-hero.vx * 0.3, -hero.vy * 0.3];
      // Over a higher floor they are that much closer to it.
      else hero.z = Math.max(0, hero.z - up);
      this.rises();
    } else {
      const from = { x: hero.x, y: hero.y };
      [hero.x, hero.y] = [hero.x + hero.vx * STEP, hero.y + hero.vy * STEP];
      this.bounce();
      const high = hero.h + hero.z;
      const f = this.town.floors.at(hero.x, hero.y, high);
      if (f) [hero.h, hero.z] = [f.z, Math.max(0, high - f.z)];
      else {
        // Against the side of whatever stands there.
        Object.assign(hero, from, { vx: -hero.vx * 0.3, vy: -hero.vy * 0.3 });
      }
    }
    if (hero.z > 0 || hero.vz > 0) {
      hero.z = Math.max(0, hero.z + hero.vz * STEP);
      hero.vz -= 9.8 * STEP;
      if (hero.z === 0) this.lands();
      return;
    }
    // The ground came up to them.
    if (flew) this.lands();
    hero.vz = 0;
    const v = Math.hypot(hero.vx, hero.vy);
    const next = Math.max(0, v - 7 * STEP);
    if (v > 0) [hero.vx, hero.vy] = [(hero.vx * next) / v, (hero.vy * next) / v];
    // Rolling on, they leave a trail. Their ragdoll does that by itself.
    if (next > 2 && !this.town.dolls.of(hero)) {
      this.mess.smear(hero.x, hero.y, hero.vx, hero.vy);
    }
    if (next === 0) hero.down -= STEP;
    hero.v = 0;
  }

  /** They come down on the street. Only now it hurts, by how fast they still go. */
  private lands() {
    const { hero, leapt } = this;
    this.leapt = false;
    const deep = !this.travels?.now && hero.vz < -PAIN.fall.from;
    // Water catches them.
    if (!this.travels?.now && this.ground(hero.x, hero.y, hero.h < -APART, hero.h).water) return;
    // Who comes down on their own feet does not skid.
    const over = hero.down > 0 ? painOf("land", Math.hypot(hero.vx, hero.vy)) : 0;
    const fell = deep ? painOf("fall", -hero.vz) : 0;
    const much = over + fell * (leapt ? LEAP.hurts : 1);
    if (deep) {
      // A long way down.
      hero.down = Math.max(hero.down, 1.2);
      this.town.splash(hero.x, hero.y, hero.vx, hero.vy, hero.h);
    }
    if (much <= 0) return;
    this.shake = Math.max(this.shake, Math.min(0.7, 0.15 + much / 70));
    this.aches(much);
    // It did what it is for, and now and then it is gone after that.
    const dice = unit(hash(Math.round(this.town.now * 10), Math.round(hero.x * 10), 3, 61));
    if (!this.helmet || dice >= HELMET.lost) return;
    this.helmet = false;
    this.helmetsLost++;
    const fly = { x: hero.x, y: hero.y, h: hero.h, vx: hero.vx, vy: hero.vy };
    this.town.show({ kind: "shatter", ...fly, made: "metal" });
  }

  /** Who flies does not go through things: off walls, cars, trees and poles, and over other people. */
  private bounce() {
    const { hero, near } = this;
    const speed = Math.hypot(hero.vx, hero.vy);
    if (speed < 0.5) return;
    const { x, y } = hero;
    let [px, py] = [x, y];
    for (const b of this.around(px, py)) {
      // High in the air they pass over a car, but never over a house.
      const low = hero.z < 1.5 || near.walls.includes(b);
      if (low) [px, py] = pushOut(b, px, py, BODY);
    }
    for (const p of near.panels) {
      if (hero.h + hero.z < p.kind.high && hero.h > -1) [px, py] = pushOut(p, px, py, BODY);
    }
    for (const t of near.kerbs) {
      if (!t.round || Math.abs(t.h - hero.h) > APART) continue;
      const room = BODY + t.round;
      const far = Math.hypot(px - t.x, py - t.y);
      if (far >= room || far === 0) continue;
      [px, py] = [t.x + ((px - t.x) / far) * room, t.y + ((py - t.y) / far) * room];
    }
    const [ex, ey] = [px - x, py - y];
    const deep = Math.hypot(ex, ey);
    if (deep > 1e-4) {
      [hero.x, hero.y] = [px, py];
      const [nx, ny] = [ex / deep, ey / deep];
      const into = hero.vx * nx + hero.vy * ny;
      if (into < 0) {
        hero.vx -= 1.45 * into * nx;
        hero.vy -= 1.45 * into * ny;
        if (into < -PAIN.wall.from) {
          if (!this.travels?.now) this.town.splash(px, py, hero.vx, hero.vy, hero.h);
          this.shake = Math.min(0.8, this.shake + 0.1 - into * 0.025);
          this.town.flash("shout", px, py);
          this.aches(painOf("wall", -into));
        }
      }
    }
    if (Math.abs(hero.h + hero.z) > 1.6 || speed < 3) return;
    for (const w of this.flow.people.walkers) {
      if (Math.hypot(w.x - hero.x, w.y - hero.y) > 0.9) continue;
      // They go down too, and take some of the speed. Both feel it, and hard enough one needs an ambulance.
      const v = Math.hypot(hero.vx, hero.vy);
      if (!this.town.knockDown(w, hero.vx, hero.vy, v < CLASH)) continue;
      if (this.mess.burns(hero)) this.mess.ignite(w, 3);
      [hero.vx, hero.vy] = [hero.vx * KEEPS, hero.vy * KEEPS];
      this.shake = Math.min(0.6, this.shake + v * 0.02);
      this.aches(painOf("body", v));
    }
  }

  /** Every box somebody on foot can stand against. */
  private around(x: number, y: number): Box[] {
    const { h } = this.hero;
    const { town, near } = this;
    const out: Box[] = near
      .wallsAt(h)
      .filter((w) => !w.bar && Math.abs(w.x - x) + Math.abs(w.y - y) < w.long + w.wide + 2);
    for (const k of near.kerbs) {
      if (k.what !== "car" || Math.abs(k.x - x) + Math.abs(k.y - y) > 16) continue;
      if (Math.abs(k.h - h) <= APART) out.push(boxOfKerb(k, town.stands.vehicleAt(k)));
    }
    for (const c of this.loose) {
      if (Math.abs(c.h - h) > APART || onRampOf(c, x, y, h)) continue;
      out.push(c, ...(c.trailer ? [c.trailer] : []));
    }
    for (const r of town.haulers(x, y)) {
      if (Math.abs(r.h - h) < APART) out.push(...boxesOfHauler(r));
    }
    for (const b of this.flow.bodies) {
      if (Math.abs(b.x - x) + Math.abs(b.y - y) > b.long + 6) continue;
      if (Math.abs(b.h - h) > APART) continue;
      if (!onRampOf(b, x, y, h)) out.push(...boxesOf(b));
    }
    if (Math.abs(h) >= APART) return out;
    out.push(...near.carts.map(boxOfCart), ...this.trailers);
    out.push(...town.tractors(x, y).map(boxOfTractor), ...town.planes(x, y));
    return out;
  }

  // --- At the wheel ---

  /** At the wheel of a boat: see `afloat.ts`. */
  private helm(car: Loose, wish: Wish) {
    const { hero, town } = this;
    this.hardest = 0;
    const [vx, vy] = [car.vx, car.vy];
    // Nobody is off before the others: until the start their engine only holds them where they are.
    const { race } = this;
    const waits = race?.mine === true && race.phase === "counts" && race.time > 0;
    const goes = waits ? { ...HANDS_OFF, hand: true } : wish;
    if (car.moor) {
      // As long as they do nothing it lies there. As soon as they want to sail, it comes loose by itself.
      if (wish.push > 0.25 || wish.gas > 0.1 || wish.brake > 0.1) {
        town.moors(this, car, null);
        this.berth = null;
      } else {
        town.drifts(car);
        car.idle = 0;
        [hero.x, hero.y, hero.h] = [car.x, car.y, 0];
        [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
        return;
      }
    }
    const boost = waits ? null : this.burns(car, wish);
    town.sails(car, car.damage >= 100 ? HANDS_OFF : goes, boost);
    car.idle = 0;
    [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
    const ship = isShip(car) ? town.ships.of(car) : null;
    if (ship) {
      // Nothing throws them off that. They stand at its wheel, high above the water.
      [hero.x, hero.y] = ship.toMap(HELM.a, HELM.b);
      hero.h = SHIP.deck;
      return;
    }
    // They themselves count as high as the street, so whoever is thrown out of it lands on a pier or in the water.
    [hero.x, hero.y, hero.h] = [car.x, car.y, 0];
    this.holdOn(car, vx, vy);
    if (hero.car === car) this.hurt(painOf("crash", this.hardest), "crash");
  }
  private steer(car: Loose, wish: Wish) {
    if (isBoat(car)) {
      this.helm(car, wish);
      return;
    }
    const { hero, town } = this;
    if (town.depths.takes(car) || fellIn(car)) {
      // No wheel and no pedal does a thing any more.
      town.depths.floats(car);
      town.depths.parts(car);
      car.idle = 0;
      [hero.x, hero.y, hero.h] = [car.x, car.y, 0];
      [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
      return;
    }
    const wreck = car.damage >= 100;
    const under = this.ground(car.x, car.y, car.h < -APART, car.h);
    this.help.street = town.ground.street(car);
    const rough = driveOf(car) && ["offroad", "pickup", "tractor"].includes(car.vehicle.drive);
    const tune = town.tuneOf(car);
    const grip = under.grip * town.grip * gripOf(tune);
    const drag = under.drag * (rough ? 0.4 : 1);
    const from = { x: car.x, y: car.y };
    const boost = this.burns(car, wish);
    const drives = () => {
      drive(car, wreck ? HANDS_OFF : wish, grip, drag, this.help, boost);
      if (!boost && (this.wild || tune.nitro > 0)) this.fades(car);
    };
    this.hardest = 0;
    if (hasHeft(car)) {
      const side = Math.sign(Math.sin(wish.toward - car.dir)) || 1;
      town.heave(car, drives, wish.push > 0 ? side : Math.sign(wish.turn));
      // Nobody lies there for ever: it begins to burn, and then they had better be out.
      if ((car.heft?.lies ?? 0) > BURNS_AFTER) car.damage = Math.max(car.damage, 85);
    } else {
      if (town.floors.flies(car)) {
        // In the air no wheel does a thing.
        car.x += car.vx * STEP;
        car.y += car.vy * STEP;
        car.dir += car.spin * STEP;
      } else drives();
      town.land(car, from.x, from.y);
    }
    car.idle = 0;
    [hero.x, hero.y, hero.h] = [car.x, car.y, car.h];
    [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
    const [vx, vy] = [car.vx, car.vy];
    town.crash(car);
    this.leaps(car);
    this.mows(car);
    town.couple(car);
    this.holdOn(car, vx, vy);
    // Who flies out of it feels nothing yet: that comes with what they land on.
    if (hero.car === car) this.hurt(painOf("crash", this.hardest), "crash");
  }

  // --- In a car that fell in the water (feedback 357): see `depths.ts` ---

  /** Nothing holds them on a bike, so there they swim at once. In a car they have no air as soon as it is below the water. */
  private drowns() {
    const { hero, vitals } = this;
    const car = carOf(hero);
    if (!car || !fellIn(car)) return;
    if (car.vehicle.family === "bike") {
      const { x, y } = car;
      Object.assign(hero, { car: null, rides: null, x, y, h: 0, v: 1, swims: true });
      return;
    }
    if (!isUnder(car) || !vitals.hurt(DROWNS * STEP, true)) return;
    this.how = "drown";
    this.collapse();
  }
  /** How they are doing in there. `left`: which part of the time until it is below the water, and after that of their own air. */
  get sinking(): { left: number; under: boolean } | null {
    const { hero, vitals } = this;
    const car = carOf(hero);
    if (!car || !fellIn(car) || vitals.condition !== "up") return null;
    const under = isUnder(car);
    return { under, left: under ? vitals.health / FULL : 1 - (car.sunk ?? 0) / DEEP };
  }

  // --- Tied up, and at anchor (row 479) ---

  /** Where they left their boat, for the maps: until they sail it again, or it turns out to be gone. */
  private berth: { x: number; y: number; name: string } | null = null;
  get ownBoat(): { x: number; y: number; name: string } | null {
    const { berth, hero } = this;
    if (!berth || Math.hypot(hero.x - berth.x, hero.y - berth.y) > 60) return berth;
    // This close they would see it.
    const there = this.loose.some(
      (c) => c.moor && c.damage < 100 && Math.hypot(c.x - berth.x, c.y - berth.y) < ROPE + 8,
    );
    if (!there) this.berth = null;
    return this.berth;
  }
  /** The boat they can tie up or let go: the one they steer, or one beside them that nobody does. */
  private moorable(): Loose | null {
    const { hero, town } = this;
    const { car } = hero;
    if (car) return isBoat(car) && !isShip(car) && car.damage < 100 ? car : null;
    if (carOf(hero) || hero.down > 0 || hero.z > 0 || this.away || this.held) return null;
    let [best, least] = [null as Loose | null, 2.2 + LEAPS];
    for (const c of this.loose) {
      if (!isBoat(c) || isShip(c) || c.damage >= 100 || town.driverOf(c) || c.driven) continue;
      const [dx, dy, k, s] = [hero.x - c.x, hero.y - c.y, Math.cos(c.dir), Math.sin(c.dir)];
      const far = Math.hypot(
        Math.max(0, Math.abs(dx * k + dy * s) - c.long / 2),
        Math.max(0, Math.abs(dy * k - dx * s) - c.wide / 2),
      );
      if (far < least) [best, least] = [c, far];
    }
    return best;
  }
  /** What they can do with it now. Null: there is no boat, or it goes too fast. */
  canMoor(): { does: "tie" | "anchor" | "free"; car: Loose } | null {
    const car = this.moorable();
    if (!car || this.race?.mine) return null;
    if (car.moor) return { does: "free", car };
    if (speedOf(car) > MOORS) return null;
    // A pier or a shore within reach, and otherwise there is the anchor. What floats itself holds nothing.
    const { rafts } = this.town;
    const { dry } = ashore(car, this.town.ground, (x, y) => rafts.under(x, y) === null);
    return { does: dry ? "tie" : "anchor", car };
  }
  moors(): boolean {
    const can = this.canMoor();
    if (!can) return false;
    const { does, car } = can;
    const { x, y } = car;
    const moor = does === "free" ? null : { x, y, rope: does === "tie" ? 0 : ROPE };
    this.town.moors(this, car, moor);
    this.berth = moor && { x, y, name: car.vehicle.label };
    if (moor) [car.vx, car.vy, car.spin] = [0, 0, 0];
    return true;
  }

  /** Turns the lamps of what they drive off, or on again (feedback 311). In the dark the police see it less far then. */
  dims(): boolean {
    const { car } = this.hero;
    if (!car || car.damage >= 100) return false;
    car.dim = !car.dim;
    return true;
  }

  // --- Nitro: see `tuning.ts` ---

  /** The tanks of the cars of the team, as this page knows them: whoever sits at the wheel lets go. */
  private readonly tanks = new Map<string, Tank>();
  /** The car whose nitro burns because of them. */
  private lit: Loose | null = null;
  private tankOf({ from }: Loose): Tank {
    const own = this.tanks.get(from) ?? new Tank();
    this.tanks.set(from, own);
    return own;
  }
  /** Everything they drive or sail has nitro that never runs out, for as long as they hold the button (feedback 315). A cheat. */
  wild = false;
  /** How full that of the car they drive is, from 0 to 1, whether it burns, and seconds to wait. Null: it has none. */
  get nitro(): { full: number; burns: boolean; wait: number } | null {
    const { car } = this.hero;
    if (this.wild && car) return { full: 1, burns: this.lit === car, wait: 0 };
    const tune = car && this.town.tuneOf(car);
    if (!car || !tune || tune.nitro === 0) return null;
    const tank = this.tankOf(car);
    return { full: tank.full(tune), burns: tank.left > 0, wait: Math.ceil(tank.wait) };
  }
  /** Lets go of it. False: they drive nothing that has any, or it is not full yet. */
  boosts(): boolean {
    const { car } = this.hero;
    if (!car || car.damage >= 100 || car.flat) return false;
    if (this.wild) return true;
    return this.tankOf(car).burst(this.town.tuneOf(car));
  }
  /** What it does in this step. Null: it does not burn. Whoever brakes stops it. */
  private burns(car: Loose, wish: Wish): typeof BOOST | typeof WILD | null {
    const stops = wish.brake > 0 || wish.hand || car.damage >= 100 || car.back;
    if (this.wild) {
      if (stops || wish.special !== true) return null;
    } else {
      const tank = this.tanks.get(car.from);
      if (!tank || tank.left <= 0) return null;
      if (stops) {
        tank.stop();
        return null;
      }
    }
    this.shake = Math.max(this.shake, 0.05);
    this.lit = car;
    car.burst = true;
    return this.wild ? WILD : BOOST;
  }
  /** What it gave them wears off again, down to what the car can do by itself. */
  private fades(car: Loose) {
    const [fast, { top }] = [speedOf(car), driveOf(car)];
    if (fast <= top) return;
    const k = Math.max(top, fast - FADES * STEP) / fast;
    [car.vx, car.vy] = [car.vx * k, car.vy * k];
  }

  /** Whoever stands in the way of their car in a shop they drove into. */
  private mows(car: Loose) {
    const { hole, town } = this;
    const v = speedOf(car);
    if (!hole || v < HIT) return;
    hole.people.forEach((p, n) => {
      const [x, y] = hole.toMap(p.a, p.b);
      if (p.down > 0 || !inBox(car, x, y, 0.4)) return;
      town.dolls.because(p, "car");
      const keep = Math.min(1, 14 / v);
      const shove = { vx: car.vx * keep, vy: car.vy * keep, hurts: v > 5, burns: false };
      town.brawl(hole, n, 100, shove, this);
      this.shake = Math.max(this.shake, 0.25);
    });
  }

  // --- A seatbelt and a helmet: see `safety.ts` ---

  /** The car they have their seatbelt on in. As soon as they get out it is off. */
  private belt: Loose | null = null;
  get belted(): boolean {
    return this.belt !== null && this.belt === this.hero.car;
  }
  /** They wear a helmet, also when they walk on with it. */
  helmet = false;
  /** How often one flew off, for who says so. */
  helmetsLost = 0;
  /** What they can put on now, or take off again. A helmet they can take off anywhere. Null: neither. */
  canWear(): { what: Safety; on: boolean } | null {
    const { hero, helmet, belted, vitals } = this;
    if (vitals.condition !== "up" || hero.down > 0 || hero.z > 0) return null;
    const car = carOf(hero);
    const what = car && safetyOf(car.vehicle);
    // Who rides along in a car never flies out of it.
    if (what === "belt" && hero.car && !fellIn(hero.car)) return { what, on: belted };
    return what === "helmet" || (helmet && !car) ? { what: "helmet", on: helmet } : null;
  }
  wear(): boolean {
    const can = this.canWear();
    if (!can) return false;
    if (can.what === "belt") this.belt = can.on ? null : this.hero.car;
    else this.helmet = !can.on;
    return true;
  }
  /** What a fall costs them. */
  private aches(much: number) {
    const { thrown } = this;
    const how = thrown && this.town.now < thrown.until ? thrown.how : "fall";
    this.hurt(much * (this.helmet ? HELMET.hurts : 1), how);
  }

  /** The hardest blow to the own car in this step, in metres per second. */
  private hardest = 0;

  /** Too hard a blow throws them over the bonnet. Off a bike it takes a bit less, and a wild slide does it. */
  private holdOn(car: Loose, vx: number, vy: number) {
    const { hero, hardest } = this;
    if (hero.car !== car || isTank(car)) return;
    const wheels = car.vehicle.family === "bike";
    const bike = wheels || isSki(car.vehicle);
    const slip = Math.abs(vy * Math.cos(car.dir) - vx * Math.sin(car.dir));
    const lost = Math.hypot(vx - car.vx, vy - car.vy);
    const chance = (hardest - (bike ? 9 : 12)) / (bike ? 14 : 16);
    const dice = Math.abs(Math.sin(this.town.now * 77.7 + car.dice * 40));
    if (chance <= dice * 0.9 && !(wheels && slip > SLIP)) return;
    const v = Math.hypot(vx, vy);
    if (v < 3) return;
    if (this.belted) {
      // It holds them back, and that they feel.
      this.shake = Math.max(this.shake, 0.4);
      return;
    }
    const keep = Math.min(0.75, FURTHEST / v);
    Object.assign(hero, { car: null, v: 0, x: car.x, y: car.y, dx: vx / v, dy: vy / v });
    Object.assign(hero, { vx: vx * keep, vy: vy * keep });
    const blow = Math.max(hardest, lost) > 2.2;
    Object.assign(hero, {
      z: blow ? 1.6 : 0.4,
      vz: blow ? Math.min(5, 1.5 + v * 0.14) : 0.5,
      down: 1.4,
      flails: true,
    });
    car.wild = speedOf(car) > 3;
    this.shake = Math.max(this.shake, 0.3);
    this.throws("crash");
    this.town.flash("shout", car.x, car.y);
  }
}
