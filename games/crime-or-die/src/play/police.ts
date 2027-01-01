/**
 * The police: who saw what, who calls them, how much they want somebody, where they look, and when somebody is caught. See
 * docs/crime-or-die/police.md. How one patrol car drives and what its officers do is in `patrol.ts`. Only the device that
 * runs the town thinks about this. No screen, and dice that always fall the same way.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../drive/car";
import { hash, hashText, unit } from "../map/num";
import { heightAt } from "../map/terrain";
import { CREW, lookOf } from "../people/folk";
import { isHall, shopId, stopOf } from "../shops/company";
import { densOf } from "../shops/den";
import { KNOWN } from "../shops/lawconsts";
import { lightAt } from "../sky/day";
import type { Walker } from "../traffic/walker";
import {
  CALLED,
  CARRIER,
  FIRST_TANK,
  isSoldier,
  isTank,
  NEXT_SQUAD,
  NEXT_TANK,
  ofArmy,
  TANK,
  TANKS,
  WAR_ZONE,
} from "./army";
import { Beats } from "./beats";
import { Blocks } from "./blocks";
import { Chopper } from "./chopper";
import { type Cutter, Cutters, PULLS } from "./cutters";
import { Floor } from "./floor";
import { placeOf } from "./garage";
import { carOf, type Guest } from "./guest";
import {
  AIR,
  ALL_OUT,
  ALL_ROUND,
  ARM,
  ARMY,
  BARE,
  BEHIND,
  type Beat,
  beatOf,
  CALL,
  CREEPS,
  CRIMES,
  type Crime,
  crowdOf,
  FACE,
  FORCES,
  type Force,
  FROM_CAR,
  FULL_BAG,
  forHeat,
  GO_IN,
  HIDES,
  HOLD,
  IN_SHOP,
  IN_STATION,
  LASTS,
  MOST_HEAT,
  ON_FOOT,
  ONCE,
  PAYS,
  RUNS,
  type Sight,
  SLIPS,
  type Strength,
  TEAM,
  UNLIT,
  UNSEEN,
  WAR,
  WINDOW,
  WORN,
  WORSE,
} from "./law";
import type { End } from "./lives";
import type { Loose } from "./loose";
import { Patrol, type PatrolName, type Place } from "./patrol";
import { TICK } from "./patroltick";
import type { Premises } from "./premises";
import { boxAhead } from "./shots";
import type { Shot } from "./shove";
import { StationFloor } from "./stationfloor";
import { planOf } from "./stationplan";
import { walkAt } from "./stationwalk";
import type { Town } from "./town";

type Spot = { x: number; y: number };
/** Spots of a station that they find out about in one look. */
const DIGS = 500;
/** A piece of the way somebody went, and its number. */
interface Crumb extends Spot {
  n: number;
}
/** What the police know about one player. */
export interface File {
  readonly who: Guest;
  heat: number;
  /** What else they did that is as bad as the heat they have. */
  more: number;
  /** How many of their cars and officers it cost since this heat, and seconds they last at heat 5. */
  angry: number;
  lasts: number;
  seen: boolean;
  /** Seconds that nobody saw them. */
  hidden: number;
  /** Where they were seen last, and how fast they went there. */
  last: Spot & { h: number; vx: number; vy: number };
  /** The shop or the station they were in a moment ago, as a number, and the one that the police saw them go into. */
  shop: number;
  inside: Premises | null;
  /** They saw them go into the one they are in now, and are not on their way there yet. */
  went: boolean;
  /** They shot out of the shop they are in: until then who is on the street sees them through the window (feedback 344). */
  bare: number;
  /** They sit in a big bin. `found`: somebody of the police saw them climb in, so that hides nothing (decision 565). */
  bin: "out" | "hides" | "found";
  circle: (Spot & { r: number }) | null;
  grip: number;
  crumbs: Crumb[];
  made: number;
  /** The car they were seen in last, and whether they were seen on foot, so they know how they look. */
  car: Loose | null;
  looks: boolean;
  /** When the next patrol car can leave for them. */
  next: number;
  /** How many tanks came for them in this war, and when the next one can. */
  tanks: number;
  tank: number;
  /** When spikes can lie on their way again, when they can be rammed again, and who is about to do that. */
  strip: number;
  ram: number;
  rammer: Patrol | null;
  /** Who aims at them, on foot or out of a car, and until when that counts. */
  guns: Map<Walker | Loose, number>;
  /** When they did each thing last, and until when nobody calls for them again. */
  did: Map<Crime, number>;
  quiet: number;
}
/** Somebody on the street who wants to call. */
interface Call extends Place {
  w: Walker;
  about: Guest;
  heavy: boolean;
  since: number;
  /** Seconds they are on the phone already, and how long it takes. */
  t: number;
  long: number;
  /** They ran out of a shop: as soon as they stop running they call, also when they are not on the pavement yet. */
  ran?: true;
}
/** Where a call was about, and how many cars still have to go there. */
interface Job {
  place: Place;
  left: number;
  next: number;
}
/** Who held up a shop, and where. They were told what that one looks like, or will be at `at`. */
interface Sought extends Place {
  at: number;
  told: boolean;
  until: number;
}
/** Somebody of the police who can see something. */
interface Eye extends Spot {
  h: number;
  dir: number;
  sight: Sight;
}

/** Seconds between two patrol cars for the same player, and until somebody calls for the same one again. */
const [NEXT, QUIET] = [4, 6];
/** The most seconds that somebody waits for a quiet moment to call, and among how many of those who saw it they are. */
const [HURRY, CLOSEST] = [14, 4];
/** Metres from where a patrol car that drives by joins in, for somebody they chase and for a call. */
const [JOINS, HEARS] = [130, 220];
/** Metres from which two officers on foot go after somebody, or to where it bangs. */
const WALKS_TO = 58;
/** Two calls about spots this close to each other are one. */
const SAME = 70;
/** Seconds from heat 3 to the first spikes on somebody's way, and that somebody who aimed still has their turn. */
const [FIRST_STRIP, TURN] = [8, 0.5];
/** Metres from one piece of a trail to the next, and how many are kept. */
const [PIECE, PIECES] = [2.5, 70];
/** Whoever goes this many metres below the street cannot be seen from there. */
const BELOW = 1.2;
/** The most players in the back of one car. */
const SEATS = 2;
/**
 * After a hold-up: seconds until somebody in there called, how long they look for who did it, how many metres round the shop,
 * and how badly they want them then.
 */
const HELD = { calls: 3, lasts: 60, far: 90, heat: 2 } as const;
const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
/** Who never calls: they see nothing, or are made of stone. */
const NOT_THEM = new Set(["cane", "statue"]);
/** Something the police, the FBI or the army drive. */
const isTheirs = (vehicle: string | undefined): boolean =>
  ofArmy(vehicle) || (vehicle?.startsWith("patrol") ?? false);

export class Police {
  strength: Strength = "off";
  readonly units: Patrol[] = [];
  /** Closed bridges and spikes on the road. */
  readonly blocks = new Blocks(this);
  readonly chopper = new Chopper(this);
  /** Their boats. */
  readonly cutters = new Cutters(this);
  /** Two by two, on foot. */
  readonly beats = new Beats(this);
  private readonly files = new Map<Guest, File>();
  private readonly calls: Call[] = [];
  private readonly jobs: Job[] = [];
  /** Cars they still look for, and until when. The same for how somebody looks. */
  private readonly known = new Map<Loose, number>();
  private readonly faces = new Map<Guest, number>();
  private thrown = 0;

  constructor(readonly town: Town) {}

  get now(): number {
    return this.town.now;
  }
  private get force(): Force | null {
    return this.strength === "off" ? null : FORCES[this.strength];
  }
  dice(): number {
    return unit(hash(this.thrown++, 41, 7, 503));
  }
  /** How the police are there: see `Beat`. */
  private beat({ x, y }: Spot): Beat {
    return beatOf(this.town.flow.finder.zoneAt(x, y));
  }

  /** What they know about somebody. */
  fileOf(who: Guest): File {
    let own = this.files.get(who);
    if (!own) {
      const { x, y, h } = who.hero;
      const calm = { heat: 0, more: 0, seen: false, hidden: 0, circle: null, grip: 0 };
      const last = { x, y, h, vx: 0, vy: 0 };
      const trail = { crumbs: [], made: 0, last, car: null, looks: false };
      const war = { strip: 0, ram: 0, rammer: null, guns: new Map(), angry: 0, lasts: 0 };
      const nowhere = { inside: null, bare: Number.NEGATIVE_INFINITY, bin: "out" } as const;
      const went = { shop: who.shop, went: false, ...nowhere };
      const waits = { next: 0, tanks: 0, tank: 0, quiet: 0 };
      own = { who, ...calm, ...trail, ...war, ...went, ...waits, did: new Map() };
      this.files.set(who, own);
    }
    return own;
  }

  // --- What somebody does wrong ---

  /** Somebody did this, at this spot. `victim`: who it happened to, so somebody else has to call. */
  crime(by: Guest | null, what: Crime, x: number, y: number, victim: Walker | null = null) {
    if (!this.force || !by || by.police || by.law?.cuffs) return;
    const { heat, loud } = CRIMES[what];
    const file = this.fileOf(by);
    // What happens in a shop stays there. Not what they do out of its window, or to somebody on the street.
    const onStreet = victim !== null && victim.indoors === null;
    if (by.shop !== 0 && !onStreet && file.bare < this.now) return;
    const { hero } = by;
    const saw = this.eyes().some(
      (e) => this.spies(e, by, loud) || this.sees(e, { x, y }, hero.h, loud),
    );
    if (!saw) {
      if (loud) this.hears(x, y);
      this.witness(file, what, x, y, victim);
      return;
    }
    const before = file.did.get(what) ?? Number.NEGATIVE_INFINITY;
    file.did.set(what, this.now);
    // A whole burst, or one person who is hit three times, is one thing.
    if (this.now - before < ONCE && file.heat >= heat) return;
    this.accuse(by, heat);
  }
  /** They shoot out of the shop they are in. For a moment everybody on the street sees them there. */
  bares(who: Guest) {
    if (this.force && !who.police) this.fileOf(who).bare = this.now + BARE;
  }
  /** The shop that they shoot out of now, so an officer on the street can see them and shoot back. */
  private bareIn(who: Guest): Floor | null {
    const until = this.files.get(who)?.bare ?? Number.NEGATIVE_INFINITY;
    if (who.shop === 0 || until < this.now) return null;
    const floor = this.floorOf(who);
    // A station has no windows.
    return floor instanceof Floor ? floor : null;
  }
  /** The police want somebody this much, or more than before. They know where they are. */
  accuse(who: Guest, heat: number) {
    const { force } = this;
    if (!force || who.police || who.law?.cuffs) return;
    const file = this.fileOf(who);
    const before = file.heat;
    const { wait, again } = this.beat(who.hero);
    const next = this.now + force.wait * wait;
    if (before === 0) Object.assign(file, { more: 0, next, crumbs: [] });
    // Somebody they want for shooting does not get worse by taking a car.
    else if (heat === before && heat < WAR) file.more++;
    const worse = file.more >= again ? before + 1 : 0;
    file.heat = Math.min(MOST_HEAT, Math.max(before, heat, worse));
    if (file.heat > before) Object.assign(file, { more: 0, angry: 0, lasts: 0 });
    if (file.heat >= ARMY && before < ARMY) {
      Object.assign(file, { next: this.now + force.wait, tanks: 0, tank: this.now + FIRST_TANK });
    }
    if (file.heat >= WAR && before < WAR) file.strip = this.now + FIRST_STRIP;
    this.spots(file);
  }
  /** Somebody hits an officer, shoots at their car or rams it. Nobody has to see that. `car`: which one it was. */
  provoked(by: Guest | null, car: Loose | null = null) {
    if (!by || by.police) return;
    const unit = car && this.unitOf(car);
    if (unit) unit.foe = by;
    const file = this.fileOf(by);
    if (file.heat < 2) this.accuse(by, 2);
  }
  /** Somebody they want wrecked one of their cars, or put an officer in the hospital. From here on they shoot (row 57). */
  enraged(by: Guest | null) {
    if (!by || by.police) return;
    const file = this.fileOf(by);
    const { heat } = file;
    const worse = WORSE[heat];
    if (worse === undefined) {
      this.accuse(by, heat < 2 ? 2 : Math.max(heat, WAR));
      return;
    }
    // From heat 3 on it takes more than one.
    file.angry++;
    this.accuse(by, file.angry >= worse ? heat + 1 : heat);
  }
  /**
   * One of them shoots at somebody who plays, or at the car they sit in. `shaky`: which part of the usual chance they have.
   * `how`: whether it is the police or the FBI. `own`: the car it comes out of. `floor`: the shop they are both in.
   */
  fires(from: Spot & { h: number }, who: Guest, shaky: number, how: End, at: Shot = {}) {
    const { aims, guns } = this.force ?? { aims: 0, guns: 1 };
    const crowd = crowdOf(this.fileOf(who).guns.size, guns);
    const into = at.floor ? null : this.bareIn(who);
    this.town.shootsAt(from, who, aims * shaky * crowd, how, { ...at, into });
  }
  /**
   * Whom this officer, or whoever sits in this car, shoots at: the closest one they see whom the police want that much. That
   * does not have to be who they came for (feedback 255). Null: nobody within `reach` metres.
   */
  targetFor(from: Walker | Loose, floor: Premises | null, reach: number): File | null {
    let [best, least] = [null as File | null, reach];
    for (const file of this.files.values()) {
      const { who } = file;
      const free = !who.gone && !who.helpless && !who.law?.cuffs;
      if (file.heat < WAR || !file.seen || !free) continue;
      // On a train nobody gets at them, and in a shop only who is in there too. Unless they shoot out of the window.
      const into = floor ? null : this.bareIn(who);
      if (!into && ((floor?.id ?? 0) !== who.shop || (who.away && !floor))) continue;
      const at = carOf(who.hero) ?? who.hero;
      const far = between(from, at);
      if (far > least || !(floor ? floor.clear(from, at) : this.clear(from, at, into))) continue;
      [best, least] = [file, far];
    }
    // The more of them aim at somebody, the less each of them hits.
    if (best) {
      for (const [who, until] of best.guns) if (until < this.now) best.guns.delete(who);
      best.guns.set(from, this.now + TURN);
    }
    return best;
  }
  /** Whether this car drives into theirs now. One of them at a time, and then they leave them alone for a moment. */
  rams(file: File, unit: Patrol): boolean {
    // A riot truck does nothing else.
    if (unit.riot) return true;
    if (file.heat < WAR || this.now < file.ram) return false;
    const other = file.rammer;
    if (other !== unit && other?.file === file && !other.gone && other.car) {
      if (between(other.car, file.who.hero) < between(unit.spot, file.who.hero) + 4) return false;
    }
    file.rammer = unit;
    return true;
  }
  rammed(file: File) {
    [file.ram, file.rammer] = [this.now + (this.force?.rams ?? 0), null];
  }
  /** One step more, for who picks up what somebody the police want had on them (rows 119 and 143). The army needs more than that. */
  handed(to: Guest) {
    const { heat } = this.fileOf(to);
    this.accuse(to, Math.max(heat, Math.min(ALL_OUT, heat + 1)));
  }
  /**
   * Somebody gets into this car. True when it was one of the police: whoever still sat in it gets out and goes after them,
   * and does not run off.
   */
  stolen(car: Loose, by: Guest): boolean {
    // Out of the garage of a safehouse it is theirs, whatever it is.
    if (!this.force || !isTheirs(car.vehicle.name) || placeOf(car.from) >= 0) return false;
    let own = this.units.find((u) => u.car === car);
    // One that was stolen before is just a car.
    if (!own && car.by && !car.by.police) return false;
    if (!own && car.aboard.length > 0) {
      own = new Patrol(this);
      own.adopt(car);
      this.units.push(own);
    }
    own?.leaveCar();
    if (own) own.car = null;
    Object.assign(car, { aboard: [], driven: false });
    this.accuse(by, 2);
    own?.chase(this.fileOf(by));
    return true;
  }
  /** Another colour, so nobody knows it any more. Unless they look at it right now. */
  forgets(car: Loose) {
    this.known.delete(car);
    for (const file of this.files.values()) if (file.car === car && !file.seen) file.car = null;
  }
  /** The same for somebody with other clothes or other hair (row 344). */
  forgetsLooks(who: Guest) {
    this.faces.delete(who);
    const file = this.fileOf(who);
    if (!file.seen) file.looks = false;
  }

  // --- Seeing ---

  /**
   * Whether they know somebody they search for from afar: by the car they sit in, or on foot by how they look. Somebody they
   * lost only just now they still know, whatever that does.
   */
  recognises(who: Guest): boolean {
    const file = this.fileOf(who);
    const car = carOf(who.hero);
    if (!file.circle) return true;
    return car ? car === file.car || this.known.has(car) : file.looks || this.faces.has(who);
  }

  /** Everybody of the police who can see something, also who only drives by. */
  private eyes(): Eye[] {
    const out: Eye[] = this.cutters.eyes();
    for (const u of this.units) {
      if (u.car && u.manned) {
        const { x, y, h, dir, arm = 0 } = u.car;
        // The crew of a tank looks where its turret points.
        out.push({ x, y, h, dir: dir + arm, sight: FROM_CAR });
      }
      for (const w of u.inShop(0)) {
        const dir = Math.atan2(w.dy, w.dx);
        out.push({ x: w.x, y: w.y, h: w.low, dir, sight: ON_FOOT });
      }
    }
    for (const b of this.town.flow.bodies) {
      if (!isTheirs(b.vehicle?.name)) continue;
      out.push({ x: b.x, y: b.y, h: b.h, dir: Math.atan2(b.dy, b.dx), sight: FROM_CAR });
    }
    return out;
  }
  /**
   * Whether one of them sees somebody. A bag that is too full they see from further away (row 84), and in the dark a car without
   * lamps only from close by (feedback 311).
   */
  private spies(e: Eye, who: Guest, loud = false): boolean {
    const { hero, flashy } = who;
    if (this.hides(who)) return false;
    const dim = carOf(hero)?.dim ? 1 - UNLIT * lightAt(this.town.flow.hour).lamps : 1;
    const more = (flashy ? FULL_BAG.sight : 1) * dim;
    return this.sees(e, hero, hero.h, loud, more, this.bareIn(who));
  }
  /** They sit in a big bin, and nobody of the police saw them get in there. */
  hides(who: Guest): boolean {
    return who.binned === true && this.files.get(who)?.bin !== "found";
  }
  private sees(
    e: Eye,
    at: Spot,
    h: number,
    loud = false,
    more = 1,
    into: Floor | null = null,
  ): boolean {
    const [dx, dy] = [at.x - e.x, at.y - e.y];
    const far = Math.hypot(dx, dy);
    if (far > e.sight.far * more || Math.abs(e.h - h) > 6) return false;
    // Down in a storm channel only who is there too sees them, or who stands at its edge.
    if (h < -BELOW && e.h > -BELOW && far > ALL_ROUND) return false;
    if (far > ALL_ROUND && !loud) {
      const ahead = (dx * Math.cos(e.dir) + dy * Math.sin(e.dir)) / far;
      if (ahead < Math.cos(e.sight.wide)) return false;
    }
    return this.clear(e, at, into);
  }
  /** Whether no building stands between two spots. `into`: the second one lies in there, so they look through its window. */
  clear(a: Spot, b: Spot, into: Floor | null = null): boolean {
    const { flow, stands } = this.town;
    const far = between(a, b);
    if (into && !into.clear(a, b)) return false;
    if (far < 1) return true;
    const [c, s] = [(b.x - a.x) / far, (b.y - a.y) / far];
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const own = into?.unit.house;
    for (const house of flow.finder.housesIn(x0, y0, x1, y1)) {
      if (own && house.index === own.index && house.island === own.island) continue;
      for (const w of stands.wallsOf(house)) {
        if (w.low || w.bar) continue;
        const at = boxAhead(w, a.x, a.y, c, s);
        if (at !== null && at < far - 0.2) return false;
      }
    }
    return true;
  }

  // --- In a shop or a station: see `floor.ts` and `stationfloor.ts` ---

  private readonly stops = new Map<number, StationFloor>();
  private dug = Number.NEGATIVE_INFINITY;
  /** A station, once it is known where you can walk there. That takes a moment, so it goes a bit at a time. */
  private stationOf(id: number): StationFloor | null {
    const { flow } = this.town;
    const { city, hollows } = flow;
    let own = this.stops.get(id);
    if (!own) {
      const { island, stop } = stopOf(id);
      const system = city.islands[island]?.transit.stops[stop]?.system;
      if (!system) return null;
      const walk = walkAt(city, island, stop, (x, y) => -(hollows.at(x, y)?.z ?? 0));
      const street = (x: number, y: number) => heightAt(city.terrain, x, y);
      own = new StationFloor(id, planOf(walk), system === "metro", street);
      this.stops.set(id, own);
    }
    const { plan } = own;
    if (!plan.ready && this.dug < this.now) {
      this.dug = this.now;
      plan.explore(DIGS);
    }
    return plan.ready && plan.exits.length > 0 ? own : null;
  }
  private readonly floors = new Map<number, Floor>();
  /**
   * The shop or the station somebody is in, when officers can follow them there. Not into a safehouse, up an escalator or at their
   * own place.
   */
  private floorOf({ shop, hero }: Guest): Premises | null {
    if (shop === 0) return null;
    if (isHall(shop)) return this.stationOf(shop);
    let own = this.floors.get(shop);
    if (!own) {
      const { stands } = this.town;
      const unit = stands.unitOf(shop, hero.x, hero.y);
      const { den, level, civic } = unit?.mall ?? {};
      if (!unit || den || (level ?? 0) !== 0 || civic?.site.what === "police") return null;
      own = new Floor(unit, shop, stands);
      this.floors.set(shop, own);
    }
    return own;
  }
  private denIds: ReadonlySet<number> | null = null;
  /** Whether somebody is in a safehouse. */
  private inDen({ shop }: Guest): boolean {
    const { city } = this.town.flow;
    this.denIds ??= new Set(densOf(city).map((u) => shopId(hashText(u.key))));
    return this.denIds.has(shop);
  }
  /** Whether an officer in there sees somebody. Behind a shelf or in another room nobody does. */
  watches(floor: Premises, w: Walker, { hero }: Guest): boolean {
    const [dx, dy] = [hero.x - w.x, hero.y - w.y];
    const far = Math.hypot(dx, dy);
    if (far > floor.sight) return false;
    if (far > BEHIND && dx * w.dx + dy * w.dy < far * Math.cos(IN_SHOP.wide)) return false;
    return floor.clear(w, hero);
  }
  /** Whether one more officer can go into this shop after somebody. */
  hasRoom({ inside, heat }: File): boolean {
    if (!inside) return false;
    const there = this.units.reduce((sum, u) => sum + u.inShop(inside.id).length, 0);
    return there < forHeat(GO_IN, heat);
  }

  /** They see somebody now. */
  private spots(file: File) {
    const { hero, shop } = file.who;
    // Out of the shop they were in, or into it before their eyes.
    if (shop === 0) file.inside = null;
    const car = carOf(hero);
    const [vx, vy] = car ? [car.vx, car.vy] : [hero.dx * hero.v, hero.dy * hero.v];
    Object.assign(file, { seen: true, hidden: 0, circle: null, car, looks: file.looks || !car });
    file.last = { x: hero.x, y: hero.y, h: hero.h, vx, vy };
    const end = file.crumbs[file.crumbs.length - 1];
    if (end && between(end, hero) < PIECE) return;
    file.crumbs.push({ x: hero.x, y: hero.y, n: file.made++ });
    if (file.crumbs.length > PIECES) file.crumbs.shift();
  }
  /**
   * The next spot on the way somebody went, for who cannot see them now. `own` remembers which piece that is. Null: there
   * is no trail here, or this was its end.
   */
  follow({ crumbs }: File, at: Spot, own: { crumb: number }, reach = 1.6): Spot | null {
    let i = crumbs.findIndex((c) => c.n === own.crumb);
    if (i < 0) {
      let least = 40;
      crumbs.forEach((c, k) => {
        const far = between(c, at);
        // Rather a later one: that is further on their way.
        if (far <= least) [i, least] = [k, far];
      });
    }
    if (i < 0) return null;
    while (i < crumbs.length - 1 && between(crumbs[i] as Crumb, at) < reach) i++;
    const next = crumbs[i] as Crumb;
    own.crumb = next.n;
    return i === crumbs.length - 1 && between(next, at) < reach ? null : next;
  }

  // --- Somebody calls ---

  /** Somebody on the street saw it, and wants to call. Not everybody does. */
  private witness(file: File, what: Crime, x: number, y: number, victim: Walker | null) {
    const { force, now } = this;
    const { call, heat } = CRIMES[what];
    if (!force || call === 0 || now < file.quiet) return;
    file.quiet = now + QUIET;
    const calls = file.who.flashy ? 1 : force.calls * this.beat({ x, y }).calls;
    if (this.dice() >= calls || this.calls.some((c) => c.about === file.who)) return;
    // Somebody is on their way there already.
    if (this.jobs.some(({ place }) => between(place, { x, y }) < SAME)) return;
    if (this.units.some((u) => u.place && between(u.place, { x, y }) < SAME)) return;
    const able = this.town.flow.people.walkers.filter((w) => {
      if (w === victim || w.duty || w.hurt || w.foe || NOT_THEM.has(w.kind.name)) return false;
      if (["fly", "lie", "work", "fight", "call"].includes(w.state)) return false;
      return Math.hypot(w.x - x, w.y - y) < call && this.clear(w, { x, y });
    });
    // One of those who stood close, so there is a chance to stop them.
    const near = able.sort((p, q) => between(p, { x, y }) - between(q, { x, y })).slice(0, CLOSEST);
    const w = near[Math.floor(this.dice() * near.length)];
    const long = file.who.flashy ? FULL_BAG.call : CALL;
    if (w) this.calls.push({ w, about: file.who, heavy: heat > 1, x, y, since: now, t: 0, long });
  }
  /**
   * People ran out of a shop there because of `who`, and this one of them calls as soon as they have their breath back. Nobody
   * does when the police are on their way there already. Whether they call. Whoever stops them in time stops the call too.
   */
  ranOut(who: Guest, w: Walker, x: number, y: number): boolean {
    const { force, now } = this;
    if (!force || who.police || this.calls.some((c) => c.about === who)) return false;
    if (this.jobs.some(({ place }) => between(place, { x, y }) < SAME)) return false;
    if (this.units.some((u) => u.place && between(u.place, { x, y }) < SAME)) return false;
    this.fileOf(who).quiet = now + QUIET;
    const about = { about: who, heavy: true, x, y };
    this.calls.push({ w, ...about, since: now, t: 0, long: CALL, ran: true });
    return true;
  }
  private phones() {
    const { flow } = this.town;
    const { people } = flow;
    for (const c of [...this.calls]) {
      const { w } = c;
      const down = w.hurt || ["fly", "lie", "fight"].includes(w.state);
      if (down || !people.walkers.includes(w) || this.now - c.since > HURRY) {
        this.calls.splice(this.calls.indexOf(c), 1);
        if (w.state === "call") people.hangUp(w);
        continue;
      }
      if (w.state === "call") {
        c.t += TICK;
        if (c.t < c.long) continue;
        this.calls.splice(this.calls.indexOf(c), 1);
        people.hangUp(w);
        this.reported(c, c.heavy);
        continue;
      }
      const calm = w.state === "walk" || w.state === "stand" || (c.ran && w.state === "back");
      if (calm && !w.dazed) {
        // Whoever was scared in between begins again.
        c.t = 0;
        people.phones(w, c.about.hero);
      }
    }
  }
  /** Somebody told the police that something happened there. They send a car to look around (row 324). */
  reported({ x, y }: Place, heavy: boolean) {
    if (!this.force) return;
    const left = this.force.sent + (heavy ? 1 : 0);
    const next = this.now + this.force.wait * this.beat({ x, y }).wait;
    this.jobs.push({ place: { x, y }, left, next });
  }
  /** Who held up a shop lately. */
  private readonly sought = new Map<Guest, Sought>();
  /**
   * Somebody points a gun at who works in a shop with its door there. That one calls, and tells what they look like. Only who
   * is still around when the police come is wanted for it (row 324).
   */
  heldUp(who: Guest, x: number, y: number) {
    if (!this.force || who.police) return;
    const at = this.now + HELD.calls;
    this.sought.set(who, { x, y, at, told: false, until: at + HELD.lasts });
  }
  private seeks(eyes: readonly Eye[]) {
    for (const [who, s] of this.sought) {
      if (this.now > s.until || !this.town.guests.includes(who)) {
        this.sought.delete(who);
        continue;
      }
      if (this.now < s.at) continue;
      if (!s.told) this.reported(s, true);
      s.told = true;
      const { hero } = who;
      if (who.away || who.gone || between(hero, s) > HELD.far) continue;
      if (!eyes.some((e) => this.spies(e, who))) continue;
      this.sought.delete(who);
      this.accuse(who, HELD.heat);
    }
  }

  // --- Every look, ten times a second ---

  tick() {
    const { town, force } = this;
    const { guests } = town;
    for (const who of this.files.keys()) if (!guests.includes(who)) this.files.delete(who);
    for (const who of this.raids.keys()) if (!guests.includes(who)) this.raids.delete(who);
    for (const u of this.units) {
      for (const who of [...u.prisoners]) if (!guests.includes(who)) u.loses(who);
    }
    if (!force) {
      this.rest();
      return;
    }
    const eyes = this.eyes();
    for (const who of guests) this.search(this.fileOf(who), eyes);
    this.seeks(eyes);
    this.phones();
    for (const who of guests) this.holds(this.fileOf(who));
    this.follows();
    this.sends(force);
    this.blocks.tick([...this.files.values()], force);
    this.beats.tick();
    for (const u of [...this.units]) {
      u.tick();
      if (u.gone) this.units.splice(this.units.indexOf(u), 1);
    }
    this.cutters.tick([...this.files.values()]);
    for (const [car, until] of this.known) {
      if (until < this.now || !town.loose.includes(car)) this.known.delete(car);
    }
    for (const [who, until] of this.faces) {
      if (until < this.now || !guests.includes(who)) this.faces.delete(who);
    }
    for (const who of guests) this.tells(who);
  }
  /** Nobody is wanted any more, and whoever is on the street goes home. */
  private rest() {
    if (this.files.size === 0 && this.units.length === 0) return;
    this.blocks.rest();
    this.chopper.rest();
    this.cutters.rest();
    for (const u of this.units) {
      for (const who of u.prisoners.splice(0)) who.freed?.();
      u.leaveCar();
      u.dismiss();
      if (u.car) u.car.by = null;
    }
    for (const c of this.calls) if (c.w.state === "call") this.town.flow.people.hangUp(c.w);
    this.units.length = 0;
    this.calls.length = 0;
    this.jobs.length = 0;
    this.known.clear();
    this.faces.clear();
    this.raids.clear();
    this.sought.clear();
    this.files.clear();
    for (const who of this.town.guests) this.tells(who);
  }

  /** Whether they see somebody, and where they look when they do not. */
  private search(file: File, eyes: readonly Eye[]) {
    const { who } = file;
    const { hero } = who;
    if (who.law?.cuffs) return;
    // Somebody in an ambulance is nobody's business any more.
    if (who.gone) {
      if (file.heat > 0) this.clears(file);
      return;
    }
    // Who climbs into a bin before their eyes is found there.
    if (!who.binned) file.bin = "out";
    else if (file.bin === "out") file.bin = file.heat > 0 && file.seen ? "found" : "hides";
    /** Whether one of them sees them from less than so many metres. */
    const within = (far: number) =>
      (!who.away || this.bareIn(who) !== null) &&
      eyes.some((e) => between(e, hero) < far && this.spies(e, who));
    if (file.heat === 0) {
      const { car, rides } = hero;
      // They still know this car, or this face when it is not too far away.
      const face = !car && !rides && this.faces.has(who) ? FACE : 0;
      if (within(car && this.known.has(car) ? Infinity : face)) this.accuse(who, 1);
      return;
    }
    const floor = this.floorOf(who);
    if (who.shop !== file.shop) {
      // They saw them go in there. In the doorway itself the wall is in between for a moment.
      file.went = file.seen || file.hidden < UNSEEN;
      file.shop = who.shop;
    }
    // Of a station they do not know the way at once.
    if (file.went && floor) [file.inside, file.went] = [floor, false];
    /** An officer in the same shop. */
    const inThere = () =>
      floor !== null &&
      this.units.some((u) => u.inShop(floor.id).some((w) => this.watches(floor, w, who)));
    // Who changed cars or clothes where nobody saw it is only somebody on the street, until they come close.
    const knows = this.recognises(who) ? Infinity : ALL_ROUND;
    const seen = this.chopper.sees(who) || within(knows) || inThere();
    if (seen && file.heat >= ALL_OUT) this.pays(file);
    if (seen) {
      this.spots(file);
      if (floor) file.inside = floor;
      return;
    }
    file.seen = false;
    file.hidden += TICK;
    if (file.hidden < UNSEEN) return;
    // Nobody found them where they hide, wherever that is (feedback 259).
    if (file.hidden > this.patience(file)) {
      this.lost(file);
      return;
    }
    if (!file.circle) {
      const { x, y, vx, vy } = file.last;
      const r = forHeat((this.force as Force).circle, file.heat);
      file.circle = { x: x + vx, y: y + vy, r };
    }
    // On a train or in a station nothing changes, nor in a safehouse: that can be far from the water door they went in by. Where
    // they come out of the ground it counts again.
    const rides = who.away && (who.shop === 0 || isHall(who.shop) || this.inDen(who));
    if (!rides && between(file.circle, hero) > file.circle.r) this.lost(file);
  }
  /** Whoever lasts at heat 5 earns something, as long as they are really after them (row 329). */
  private pays(file: File) {
    const { who } = file;
    if (who.helpless) return;
    file.lasts += TICK;
    if (file.lasts < LASTS) return;
    file.lasts -= LASTS;
    this.town.earn(who, PAYS, who.hero.x, who.hero.y);
  }
  /** Every step of the town: the helicopter flies on. */
  fly(dt: number) {
    if (this.strength !== "off") this.chopper.tick([...this.files.values()], dt);
  }
  /** Seconds that somebody has to stay out of sight. Whoever leaves a station with a train is rid of them sooner. */
  private patience({ who, heat }: File): number {
    return forHeat(HIDES, heat) * (isHall(who.shop) ? IN_STATION : 1);
  }
  /** They are out of the circle, and nobody saw it (row 58). */
  private lost(file: File) {
    if (file.car) this.known.set(file.car, this.now + KNOWN);
    if (file.looks) this.faces.set(file.who, this.now + KNOWN);
    this.clears(file);
  }
  private clears(file: File) {
    Object.assign(file, { heat: 0, more: 0, seen: false, hidden: 0, circle: null, grip: 0 });
    Object.assign(file, { crumbs: [], car: null, looks: false, inside: null, went: false });
  }
  /** Nobody wants them any more: they were in the hospital, or a new day began. */
  forgives(who: Guest) {
    this.clears(this.fileOf(who));
    this.faces.delete(who);
    this.sought.delete(who);
    for (const u of [...this.units]) if (u.prisoners.includes(who)) u.loses(who);
  }

  // --- The arrest ---

  /** Whether an officer has somebody, a bit more or a bit less than a moment ago. */
  private holds(file: File) {
    const { who, heat } = file;
    const { hero } = who;
    // From heat 3 on they only shoot (feedback 197).
    const calm = heat === 0 || heat >= WAR || (who.away && !this.floorOf(who));
    if (calm || who.gone || who.helpless || who.law?.cuffs) {
      file.grip = 0;
      return;
    }
    const car = carOf(hero);
    const level = (w: Walker) => Math.abs(w.low - hero.h) < 1.5;
    const officers = this.units.flatMap((u) => u.inShop(who.shop)).filter(level);
    if (this.cutters.holds(who)) file.grip += TICK / PULLS;
    else if (car) {
      // The hatch of a tank does not open from the outside for them.
      const by = !isTank(car) && officers.some((w) => inBox(car, w.x, w.y, WINDOW));
      file.grip += by && speedOf(car) < CREEPS ? TICK / HOLD.sits : -TICK;
    } else {
      // Over the edge of a bin they reach a bit further.
      const arm = who.binned ? ARM + 0.7 : ARM;
      const by = !hero.swims && officers.some((w) => between(w, hero) < arm);
      const long = hero.down > 0 ? HOLD.lies : HOLD.stands / (hero.v > RUNS ? SLIPS : 1);
      file.grip += by ? TICK / long : -TICK / 0.7;
    }
    file.grip = Math.max(0, file.grip);
    if (file.grip >= 1) this.arrests(file);
  }
  private arrests(file: File) {
    const { who } = file;
    const afloat = this.cutters.holds(who);
    this.clears(file);
    // Out of the water they go straight to the cell: nobody can stop a boat on the way.
    if (afloat) {
      this.jails(who);
      return;
    }
    // Out of a station nobody carries them up all those stairs.
    if (isHall(who.shop)) {
      this.jails(who);
      return;
    }
    // Alone there is nobody to wait for (row 34).
    const car = carOf(who.hero) ?? who.hero;
    const [own] = this.units
      .filter((u) => u.car && u.car.damage < WORN && u.prisoners.length < SEATS)
      .filter((u) => between(u.spot, car) < 60)
      .sort((a, b) => between(a.spot, car) - between(b.spot, car));
    if (this.town.guests.length < 2 || !own || !who.cuffed) {
      this.jails(who);
      return;
    }
    own.takes(who);
  }
  /** They are at the station. */
  jails(who: Guest) {
    this.forgives(who);
    who.jailed?.();
  }
  /** Somebody stopped the car they sat in. */
  frees(who: Guest) {
    who.freed?.();
    const file = this.fileOf(who);
    this.accuse(who, 1);
    file.seen = false;
  }

  // --- Who goes where ---

  private sends(force: Force) {
    const { now, units } = this;
    const wanted = [...this.files.values()]
      .filter((f) => f.heat > 0)
      .sort((a, b) => b.heat - a.heat);
    this.alerts(wanted);
    // Those at a closed bridge or with a spike strip come on top, and who walks there already.
    const busy = () => units.filter((u) => !u.post && !u.foot).length;
    // Two players they want bring twice as many (feedback 255).
    const most = Math.min(TEAM, force.most * Math.max(1, wanted.length));
    for (const file of wanted) {
      if (file.heat >= ARMY) {
        this.mobilises(file, force);
        continue;
      }
      const own = units.filter((u) => u.file === file && !u.post && !u.foot).length;
      if (own >= forHeat(force.cars, file.heat)) continue;
      const close = this.joins(file.last, JOINS);
      if (close) {
        close.chase(file);
        continue;
      }
      if (now < file.next || busy() >= most) continue;
      file.next = now + NEXT;
      this.dispatch(file.last, this.nextFor(file))?.chase(file);
    }
    for (const job of [...this.jobs]) {
      if (now < job.next) continue;
      job.next = now + NEXT;
      const { place } = job;
      const more = () => (busy() < most ? this.dispatch(place) : null);
      const unit = this.joins(place, HEARS) ?? more();
      if (!unit) continue;
      unit.look(place);
      job.left--;
      if (job.left <= 0) this.jobs.splice(this.jobs.indexOf(job), 1);
    }
  }
  /** Who walks a beat close to somebody they want goes after them too. The closest one first, until the army takes over. */
  private alerts(wanted: readonly File[]) {
    for (const u of this.units) {
      if (!u.foot || u.gone || !u.free) continue;
      const [file] = wanted
        .filter((f) => f.heat < ARMY && between(u.spot, f.last) < WALKS_TO && f.hidden < UNSEEN)
        .sort((a, b) => between(a.last, u.spot) - between(b.last, u.spot));
      if (file) u.chase(file);
    }
  }
  /** It bangs, and they did not see who did it. Two of them on foot who hear that go and look. */
  private hears(x: number, y: number) {
    const at = { x, y };
    const [near] = this.units
      .filter((u) => u.foot && u.idle && !u.gone && between(u.spot, at) < WALKS_TO)
      .filter((u) => this.clear(u.spot, at));
    near?.look(at);
  }
  /** The army takes over (feedback 228): the police and the FBI leave, and carriers with soldiers come. */
  private mobilises(file: File, force: Force) {
    const { now, units } = this;
    for (const u of units) if (u.file === file && !u.army && !u.post) u.done();
    const own = units.filter((u) => u.file === file && !u.post);
    this.rollsOut(file, own);
    const squads = own.filter((u) => !u.tank).length;
    if (squads >= forHeat(force.cars, file.heat) || now < file.next) return;
    file.next = now + NEXT_SQUAD;
    this.dispatch(file.last, CARRIER)?.chase(file);
  }
  /** One tank at a time, and only so many of them (feedback 230). `own`: everybody who is after this one now. */
  private rollsOut(file: File, own: readonly Patrol[]) {
    const { now, strength } = this;
    if (own.some((u) => u.tank && (u.body ?? u.car))) {
      file.tank = now + NEXT_TANK;
      return;
    }
    if (strength === "off" || file.tanks >= TANKS[strength] || now < file.tank) return;
    // When there is no way for it now, it tries again in a moment.
    file.tank = now + NEXT;
    const unit = this.dispatch(file.last, TANK);
    if (!unit) return;
    file.tanks++;
    unit.chase(file);
  }
  /**
   * Whom a medic of the army helps now: whoever of them lies closest by, and nobody else is busy with. `task`: whom they were busy
   * with already.
   */
  casualty(medic: Walker, task: Walker | null): Walker | null {
    const { walkers } = this.town.flow.people;
    const lies = (w: Walker) => w.hurt && w.state === "lie" && !w.indoors;
    const needs = (w: Walker) => lies(w) && isSoldier(w.kind.name);
    if (task && needs(task) && walkers.includes(task)) return task;
    const taken = new Set(this.units.flatMap((u) => u.officers.map((o) => o.task)));
    const [next = null] = walkers
      .filter((w) => needs(w) && !taken.has(w) && between(w, medic) < CALLED)
      .sort((a, b) => between(a, medic) - between(b, medic));
    return next;
  }
  /** Whether somebody lies where the army fights: no ambulance goes there (feedback 234). */
  inWar(at: Spot): boolean {
    for (const f of this.files.values()) {
      if (f.heat >= ARMY && between(f.who.hero, at) < WAR_ZONE) return true;
    }
    return false;
  }
  /** One that is close by and has nothing better to do: of theirs, or out of the traffic. */
  private joins(to: Spot, far: number): Patrol | null {
    const [own] = this.units
      .filter((u) => u.free && !u.army && !u.foot && !u.gone && between(u.spot, to) < far)
      .sort((a, b) => between(a.spot, to) - between(b.spot, to));
    if (own) return own;
    const { flow } = this.town;
    const [body] = flow.bodies
      .filter((b) => b.vehicle?.name === "patrol" && b.stop === null && between(b, to) < far)
      .sort((a, b) => between(a, to) - between(b, to));
    const car = body && this.town.outOfTraffic(body);
    if (!car) return null;
    const unit = new Patrol(this);
    unit.adopt(car);
    this.units.push(unit);
    return unit;
  }
  /**
   * What comes next for somebody. From heat 4 on that is the FBI: black cars, and one armoured van. At heat 5 a riot truck and
   * one van more.
   */
  private nextFor(file: File): PatrolName {
    const own = (name: PatrolName) =>
      this.units.filter((u) => u.file === file && !u.gone && u.name === name).length;
    if (file.heat >= ALL_OUT && own("patrol-riot") < 1) return "patrol-riot";
    if (file.heat >= AIR && own("patrol-van") < file.heat - AIR + 1) return "patrol-van";
    return file.heat >= AIR ? "patrol-fbi" : "patrol";
  }
  /** One from out of sight. Null: there is no way there now. */
  private dispatch({ x, y }: Spot, name: PatrolName = "patrol"): Patrol | null {
    const { flow } = this.town;
    const route = flow.rescue.routeTo(x, y);
    if (!route) return null;
    const unit = new Patrol(this);
    unit.is(name);
    unit.body = flow.dispatch(name, route);
    this.units.push(unit);
    return unit;
  }
  /** Who did something in a station, by which door they left it, and when somebody comes out after them. */
  private readonly raids = new Map<Guest, { door: Spot; at: number } | null>();
  /** An officer in a station saw what they did in there (row 322). */
  raided(who: Guest, heat: number) {
    this.accuse(who, heat);
    if (who.shop !== 0) this.raids.set(who, null);
  }
  private follows() {
    for (const [who, left] of this.raids) {
      const { x, y } = who.hero;
      if (this.fileOf(who).heat === 0) this.raids.delete(who);
      else if (!left && who.shop === 0) this.raids.set(who, { door: { x, y }, at: this.now + 1.2 });
      else if (left && this.now >= left.at) {
        this.raids.delete(who);
        this.comeOut(who, left.door);
      }
    }
  }
  /** Two officers come out of that door. */
  private comeOut(who: Guest, door: Spot) {
    const { people } = this.town.flow;
    const unit = new Patrol(this);
    for (const k of [0, 1]) {
      const look = lookOf(CREW.officer, hash(this.thrown++, k, 3, 77));
      const w = people.join(door.x + (k - 0.5) * 1.2, door.y, look);
      if (!w) continue;
      Object.assign(w, { state: "work", duty: true });
      unit.enlist(look, w);
    }
    if (unit.officers.length === 0) return;
    unit.chase(this.fileOf(who));
    this.units.push(unit);
  }

  // --- For the others ---

  /** Whether an officer drives this car or steers this boat now, so nobody else moves it or gets in. */
  has(car: Loose): boolean {
    return this.units.some((u) => u.car === car && u.manned) || this.cutters.of(car) !== null;
  }
  /** What the officer at the wheel does. */
  wishOf(car: Loose): Steering {
    return this.unitOf(car)?.wish ?? HANDS_OFF;
  }
  /** Any car or boat of theirs, also while they are out of it. */
  owns(car: Loose): boolean {
    return this.unitOf(car) !== null;
  }
  unitOf(car: Loose): Patrol | Cutter | null {
    return this.units.find((u) => u.car === car) ?? this.cutters.of(car);
  }
  /** Whether nobody who plays is within so many metres. */
  alone(at: Spot, far: number): boolean {
    return (this.town.closest(at.x, at.y)?.far ?? Number.POSITIVE_INFINITY) > far;
  }
  private stations: (Spot & { island: number })[] | null = null;
  /** The closest station. */
  stationNear(at: Spot): Spot | null {
    this.stations ??= this.town.flow.city.islands.flatMap(({ places }, island) =>
      places.flatMap((p) => (p.kind === "police" ? [{ x: p.x, y: p.y, island }] : [])),
    );
    const [near] = [...this.stations].sort((a, b) => between(a, at) - between(b, at));
    return near ?? null;
  }

  /** Writes down what somebody knows about all this. */
  private tells(who: Guest) {
    const { law } = who;
    if (!law) return;
    const file = this.files.get(who);
    const car = carOf(who.hero);
    // A car is wanted as much as whoever in it has the most (row 100).
    const along = car ? this.town.guests.filter((g) => carOf(g.hero) === car) : [who];
    const files = along.flatMap((g) => this.files.get(g) ?? []);
    const most = files.reduce((a, b) => (b.heat > a.heat ? b : a), file ?? (files[0] as File));
    const call = this.calls.find((c) => c.about === who && c.w.state === "call");
    const chased = files.some((f) => f.heat > 0 && f.car !== null && f.car === car);
    const left = (until = 0) => Math.max(0, until - this.now);
    const hides = most && most.heat > 0 && !most.seen;
    Object.assign(law, {
      heat: most?.heat ?? 0,
      seen: most?.seen ?? false,
      hides: hides ? Math.min(1, most.hidden / this.patience(most)) : 0,
      circle: most?.circle ?? null,
      grip: Math.min(1, file?.grip ?? 0),
      caller: call ? { x: call.w.x, y: call.w.y, left: Math.max(0, call.long - call.t) } : null,
      known: chased ? KNOWN : car ? left(this.known.get(car)) : 0,
      looks: file && file.heat > 0 && file.looks ? KNOWN : left(this.faces.get(who)),
      cuffs: this.units.some((u) => u.prisoners.includes(who)),
    });
  }
}
