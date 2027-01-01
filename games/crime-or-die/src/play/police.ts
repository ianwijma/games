/**
 * The police: who saw what, who calls them, how much they want somebody, where they look, and when somebody is caught. See
 * docs/crime-or-die/police.md. How one patrol car drives and what its officers do is in `patrol.ts`. Only the device that
 * runs the town thinks about this. No screen, and dice that always fall the same way.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../drive/car";
import { hash, unit } from "../map/num";
import { isHall } from "../shops/company";
import { KNOWN } from "../shops/lawconsts";
import type { Walker } from "../traffic/walker";
import { isTank } from "./army";
import { between, type Spot } from "./between";
import type { Branch, OpenCar, OwnCar } from "./branch";
import type { Floor } from "./floor";
import { carOf, type Guest } from "./guest";
import type { Headquarters, Soldiers } from "./headquarters";
import {
  ARM,
  type Beat,
  beatOf,
  CREEPS,
  type Crime,
  FORCES,
  type Force,
  HOLD,
  RUNS,
  SLIPS,
  type Strength,
  WAR,
  WINDOW,
  WORN,
} from "./law";
import type { End } from "./lives";
import type { Loose } from "./loose";
import type { Patrol, Place } from "./patrol";
import { TICK } from "./patroltick";
import { fires, rammed, rams, targetFor } from "./police/aims";
import { heldUp, phones, ranOut, reported, seeks } from "./police/calls";
import {
  accuse,
  bares,
  crime,
  enraged,
  forgets,
  forgetsLooks,
  handed,
  provoked,
  stolen,
} from "./police/crimes";
import { allEyes, clear, hides, recognises, sees } from "./police/eyes";
import type { Call, Job, Office, Sought } from "./police/office";
import { floorOf, hasRoom, watches } from "./police/premises";
import { clears, forgives, patience, search } from "./police/search";
import { dispatch, follows, raided, sends } from "./police/sending";
import { follow } from "./police/trail";
import type { PatrolName, PoliceCar } from "./policecar";
import type { Eye, File } from "./policefile";
import type { Premises } from "./premises";
import type { Shot } from "./shove";
import type { StationFloor } from "./stationfloor";
import type { Town } from "./town";

/** The most players in the back of one car. */
const SEATS = 2;
/** What the police are handed when a town makes them, by `policeOf` in `branches.ts`: two lists that they may not take themselves. */
interface Lists {
  /** One of each kind of police, in the order of their turns, by the name of its field: `police.blocks`. */
  kindsOf(police: Headquarters): Readonly<Record<string, Branch>>;
  /** The line of a car in the list of what they drive, and which one comes next: see `policecars.ts`. */
  listed(name: string | undefined): PoliceCar | undefined;
  nextCar(heat: number, own: (name: string) => number): PatrolName;
}

export class Police implements Office {
  /** The only kind that is called by its name in here. All of them are fields, and `TownPolice` has their types. */
  declare readonly army: Soldiers;
  /** Hidden from a fingerprint, because nothing of this ever changes: the lists, and who of the kinds answers what the town asks in every step. */
  readonly #lists: Lists;
  readonly #kinds: readonly Branch[];
  readonly #fly: readonly Branch[];
  readonly #have: readonly Branch[];
  readonly #own: readonly Branch[];
  strength: Strength = "off";
  /** Every car with its officers, and who walks a beat. In the order in which they came. */
  readonly units: Patrol[] = [];
  readonly files = new Map<Guest, File>();
  readonly calls: Call[] = [];
  readonly jobs: Job[] = [];
  /** Cars they still look for, and until when. The same for how somebody looks. */
  readonly known = new Map<Loose, number>();
  readonly faces = new Map<Guest, number>();
  /** Who held up a shop lately. */
  readonly sought = new Map<Guest, Sought>();
  /** Who did something in a station, by which door they left it, and when somebody comes out after them. */
  readonly raids = new Map<Guest, { door: Spot; at: number } | null>();
  /** Stations and shops that they can go into, the safehouses, where they cannot, and where there is a police station: all worked out once. */
  readonly stops = new Map<number, StationFloor>();
  readonly floors = new Map<number, Floor>();
  denIds: ReadonlySet<number> | null = null;
  private stations: (Spot & { island: number })[] | null = null;
  /** When they last found out a bit more about a station. */
  dug = Number.NEGATIVE_INFINITY;
  /** How many times they threw their dice: see `dice`. */
  thrown = 0;

  constructor(
    readonly town: Town,
    lists: Lists,
  ) {
    this.#lists = lists;
    const kinds = lists.kindsOf(this);
    Object.assign(this, kinds);
    this.#kinds = Object.values(kinds);
    this.#fly = this.#kinds.filter((kind) => kind.fly);
    this.#have = this.#kinds.filter((kind) => kind.has);
    this.#own = this.#kinds.filter((kind) => kind.unitOf);
  }

  get now(): number {
    return this.town.now;
  }
  listed(name: string | undefined): PoliceCar | undefined {
    return this.#lists.listed(name);
  }
  /** Something the police, the FBI or the army drive. */
  isTheirs(vehicle: string | undefined): boolean {
    return this.listed(vehicle) !== undefined;
  }
  /** All kinds of police, one after the other in the order of the list. */
  each(does: (branch: Branch) => void) {
    for (const kind of this.#kinds) does(kind);
  }
  /** What the first of them says that has an answer. */
  first<Answer>(asks: (branch: Branch) => Answer | null | undefined): Answer | null {
    for (const kind of this.#kinds) {
      const says = asks(kind);
      if (says) return says;
    }
    return null;
  }
  get force(): Force | null {
    return this.strength === "off" ? null : FORCES[this.strength];
  }
  dice(): number {
    return unit(hash(this.thrown++, 41, 7, 503));
  }
  /** How the police are there: see `Beat`. */
  beat({ x, y }: Spot): Beat {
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

  // --- What somebody does wrong: see `police/crimes.ts` ---

  crime(by: Guest | null, what: Crime, x: number, y: number, victim: Walker | null = null) {
    return crime(this, by, what, x, y, victim);
  }
  bares(who: Guest) {
    return bares(this, who);
  }
  accuse(who: Guest, heat: number) {
    return accuse(this, who, heat);
  }
  provoked(by: Guest | null, car: Loose | null = null) {
    return provoked(this, by, car);
  }
  enraged(by: Guest | null) {
    return enraged(this, by);
  }
  handed(to: Guest) {
    return handed(this, to);
  }
  stolen(car: Loose, by: Guest): boolean {
    return stolen(this, car, by);
  }
  forgets(car: Loose) {
    return forgets(this, car);
  }
  forgetsLooks(who: Guest) {
    return forgetsLooks(this, who);
  }

  // --- With a gun, or with their car: see `police/aims.ts` ---

  fires(from: Spot & { h: number }, who: Guest, shaky: number, how: End, at: Shot = {}) {
    return fires(this, from, who, shaky, how, at);
  }
  targetFor(from: Walker | Loose, floor: Premises | null, reach: number): File | null {
    return targetFor(this, from, floor, reach);
  }
  rams(file: File, unit: Patrol): boolean {
    return rams(this, file, unit);
  }
  rammed(file: File) {
    return rammed(this, file);
  }

  // --- Seeing: see `police/eyes.ts` ---

  recognises(who: Guest): boolean {
    return recognises(this, who);
  }
  hides(who: Guest): boolean {
    return hides(this, who);
  }
  sees(e: Eye, at: Spot, h: number, loud = false, more = 1, into: Floor | null = null): boolean {
    return sees(this, e, at, h, loud, more, into);
  }
  clear(a: Spot, b: Spot, into: Floor | null = null): boolean {
    return clear(this, a, b, into);
  }

  // --- In a shop or a station: see `police/premises.ts` ---

  floorOf(who: Guest): Premises | null {
    return floorOf(this, who);
  }
  watches(floor: Premises, w: Walker, who: Guest): boolean {
    return watches(this, floor, w, who);
  }
  hasRoom(file: File): boolean {
    return hasRoom(this, file);
  }

  // --- Somebody calls: see `police/calls.ts` ---

  ranOut(who: Guest, w: Walker, x: number, y: number): boolean {
    return ranOut(this, who, w, x, y);
  }
  reported(place: Place, heavy: boolean) {
    return reported(this, place, heavy);
  }
  heldUp(who: Guest, x: number, y: number) {
    return heldUp(this, who, x, y);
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
    const eyes = allEyes(this);
    for (const who of guests) search(this, this.fileOf(who), eyes);
    seeks(this, eyes);
    phones(this);
    for (const who of guests) this.holds(this.fileOf(who));
    follows(this);
    this.sends(force);
    this.each((b) => b.tick?.([...this.files.values()], force));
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
    this.each((b) => b.rest?.());
    for (const c of this.calls) if (c.w.state === "call") this.town.flow.people.hangUp(c.w);
    this.calls.length = 0;
    this.jobs.length = 0;
    this.known.clear();
    this.faces.clear();
    this.raids.clear();
    this.sought.clear();
    this.files.clear();
    for (const who of this.town.guests) this.tells(who);
  }

  // --- Whom they look for: see `police/search.ts` ---

  forgives(who: Guest) {
    return forgives(this, who);
  }
  /** Every step of the town: the helicopter flies on. */
  fly(dt: number) {
    if (this.strength === "off") return;
    for (const kind of this.#fly) kind.fly?.([...this.files.values()], dt);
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
    const long = this.first((b) => b.grips?.(who));
    if (long) file.grip += TICK / long;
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
    const afloat = this.first((b) => b.grips?.(who));
    clears(this, file);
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

  // --- Who goes where: see `police/sending.ts` ---

  sends(force: Force) {
    return sends(this, force);
  }
  dispatch(to: Spot, name: PatrolName = "patrol"): Patrol | null {
    return dispatch(this, to, name);
  }
  raided(who: Guest, heat: number) {
    return raided(this, who, heat);
  }
  /** What comes next for somebody. How many of each belong to which heat is in `policecars.ts`. */
  nextFor(file: File): PatrolName {
    return this.#lists.nextCar(
      file.heat,
      (name) => this.units.filter((u) => u.file === file && !u.gone && u.name === name).length,
    );
  }

  // --- For the others ---

  /** Whether an officer drives this car or steers this boat now, so nobody else moves it or gets in. */
  has(car: Loose): boolean {
    for (const kind of this.#have) if (kind.has?.(car)) return true;
    return false;
  }
  /** What the officer at the wheel does. */
  wishOf(car: Loose): Steering {
    return this.unitOf(car)?.wish ?? HANDS_OFF;
  }
  /** Any car or boat of theirs, also while they are out of it. */
  owns(car: Loose): boolean {
    return this.unitOf(car) !== null;
  }
  unitOf(car: Loose): OwnCar | OpenCar | null {
    for (const kind of this.#own) {
      const unit = kind.unitOf?.(car);
      if (unit) return unit;
    }
    return null;
  }
  /** Whether nobody who plays is within so many metres. */
  alone(at: Spot, far: number): boolean {
    return (this.town.closest(at.x, at.y)?.far ?? Number.POSITIVE_INFINITY) > far;
  }
  /** The next spot on the way somebody went: see `police/trail.ts`. */
  follow(file: File, at: Spot, own: { crumb: number }, reach?: number): Spot | null {
    return follow(file, at, own, reach);
  }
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
      hides: hides ? Math.min(1, most.hidden / patience(this, most)) : 0,
      circle: most?.circle ?? null,
      grip: Math.min(1, file?.grip ?? 0),
      caller: call ? { x: call.w.x, y: call.w.y, left: Math.max(0, call.long - call.t) } : null,
      known: chased ? KNOWN : car ? left(this.known.get(car)) : 0,
      looks: file && file.heat > 0 && file.looks ? KNOWN : left(this.faces.get(who)),
      cuffs: this.units.some((u) => u.prisoners.includes(who)),
    });
  }
}
