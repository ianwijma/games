/**
 * One patrol car with its officers. It comes over the road like an ambulance does. Close by it leaves the traffic and is
 * a loose car that they drive themselves. They get out and run after somebody, get in again, look around, and take who they
 * have to the station. Who they go after say the police, `features/police/`. It is not in there, because the army comes in the same class. No
 * screen and no dice of its own.
 *
 * Here is what it remembers, its orders, how it comes and goes, and who sits in the back. Each look the rest of it is done by a piece in
 * `patrol/`: `onfoot.ts`, `inside.ts` (a shop or a station), `shooting.ts` and `driving.ts`. They are functions that get the patrol first, and
 * what another piece or the army calls has a line in this class: call that, as `unit.follows(…)`. What one officer is: `officer.ts`.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../drive/car";
import { lies } from "../drive/heft";
import type { Gun } from "../features/army/types";
import type { Look } from "../people/look";
import type { Body } from "../traffic/body";
import type { Walker } from "../traffic/walker";
import { between, isAble } from "./afoot";
import { TANK } from "./army";
import type { OpenCar } from "./branch";
import { noHands, type Way } from "./chase";
import type { Guest } from "./guest";
import type { Headquarters } from "./headquarters";
import { FREES, RIDE } from "./law";
import type { Loose } from "./loose";
import { type Officer, OUTSIDE, PATROL, PUFF, recruit } from "./officer";
import { drives, follows, strolls, taken } from "./patrol/driving";
import { enters, indoors, steps } from "./patrol/inside";
import { AWAY, FAST, LOOKS, NEVER } from "./patrol/numbers";
import { breathes, goes, returns, sprints, walks } from "./patrol/onfoot";
import { leansOut, shoots } from "./patrol/shooting";
import type { PatrolName } from "./policecar";
import type { File } from "./policefile";
import type { Premises, Spot } from "./premises";
import { BODY } from "./shove";

/** How far away, in metres, the pavement can be that an officer belongs to when they get out: the first that has one. */
const NEARBY = [60, 250, 900] as const;
/** Metres to the station that count as there, and seconds in which the officers have to be back in the car. */
const [THERE, HURRY] = [24, 6];
/** Seconds they need after somebody freed who sat in the back. */
const DAZED = 4;
/** Somewhere to look around, because somebody called. */
export interface Place {
  x: number;
  y: number;
}

export class Patrol implements OpenCar {
  /** While it comes over the road as part of the traffic. */
  body: Body | null = null;
  car: Loose | null = null;
  officers: Officer[] = [];
  /** Whom they go after, or where they look around. Neither: they are done. */
  file: File | null = null;
  place: Place | null = null;
  /** Where one of them stands guard beside the car, and which way they look: at a closed bridge, or with a spike strip. */
  post: (Spot & { dir: number }) | null = null;
  /** Who plays and hit or shot at their car last. */
  foe: Guest | null = null;
  /** Who sits in the back. */
  readonly prisoners: Guest[] = [];
  /** Nothing is left of it, or nobody can see it any more. */
  gone = false;
  /** What the hands at the wheel do until the next look. */
  wish: Steering = HANDS_OFF;
  readonly hands = noHands();
  way: Way | null = null;
  wayTo_ = { x: Number.NaN, y: 0 };
  wayAt = Number.NEGATIVE_INFINITY;
  /** Which piece of the trail this car follows: see `Police.follow`. */
  crumb = -1;
  /** Since when they do what they do now, and since when they are at the place of a call. */
  since: number;
  arrived = 0;
  /** Until when they do nothing, because somebody drove into them with a friend in the back. */
  private dazed = 0;
  /** How damaged the car was when somebody got in the back. */
  private before = 0;
  /** When whoever sits beside the driver can shoot again. */
  shot = 0;

  /** Of the army: see `army.ts`. Also when their carrier is a wreck already. */
  army = false;
  /** They came in a tank, whether they still have it or not. */
  tank = false;
  /** Two of them who walk along the street, without a car: see `features/police/rules-beats.ts`. */
  foot = false;
  readonly turret: Gun;

  constructor(readonly police: Headquarters) {
    this.since = police.now;
    this.turret = police.army.gun();
  }

  // --- What they have to do ---

  chase(file: File) {
    [this.file, this.place, this.way, this.crumb] = [file, null, null, -1];
    this.since = this.police.now;
  }
  look(place: Place) {
    [this.file, this.place, this.way, this.arrived] = [null, place, null, 0];
    this.since = this.police.now;
  }
  done() {
    [this.file, this.place, this.way] = [null, null, null];
    this.since = this.police.now;
  }
  /** They stay where they are, and one of them gets out. */
  guard(post: Spot & { dir: number }) {
    this.post = post;
    this.leaveCar(1);
  }
  /** They do not have to stand there any more. `after`: whom they go after instead. */
  release(after: File | null) {
    if (!this.post) return;
    this.post = null;
    if (after) this.chase(after);
    else this.done();
  }
  /** Nobody can see them, so they do not have to be there. */
  vanish() {
    const { town } = this.police;
    for (const { w } of this.officers) if (w) town.flow.people.leave(w);
    if (this.car) town.remove(this.car);
    this.gone = true;
  }
  /** Whether they can be sent somewhere else. */
  get free(): boolean {
    return this.file === null && this.prisoners.length === 0;
  }
  /** Nobody to go after, and nowhere to look. */
  get idle(): boolean {
    return this.free && this.place === null;
  }
  /** Where it is, for who has to know which one is close. */
  get spot(): Spot {
    return this.body ?? this.car ?? this.officers.find((o) => o.w)?.w ?? { x: 1e9, y: 0 };
  }
  /** What they drive, or came in. */
  get name(): PatrolName {
    return (this.body?.vehicle ?? this.car?.vehicle)?.name as PatrolName;
  }
  /** A riot truck: it goes on ramming, without waiting for its turn. */
  get riot(): boolean {
    return this.police.listed(this.car?.vehicle.name)?.rams === true;
  }
  /** Lights on: they are on their way to something. The army has none. */
  get siren(): boolean {
    if (this.army) return false;
    const comes = this.place !== null && !this.arrived;
    return comes || this.file !== null || this.prisoners.length > 0;
  }
  /** Somebody of them sits in the car. */
  get manned(): boolean {
    return this.officers.some((o) => o.w === null);
  }
  /** On their feet and able to do something. */
  get onStreet(): Walker[] {
    return this.officers.flatMap(({ w }) => (w && isAble(w) ? [w] : []));
  }
  /** The same, but only who is in this shop, by its number. 0: on the street itself. */
  inShop(id: number): Walker[] {
    return this.officers.flatMap(({ w, floor }) =>
      w && isAble(w) && (floor?.id ?? 0) === id ? [w] : [],
    );
  }

  /** What they came in says who they are. */
  is(name: string) {
    [this.army, this.tank] = [this.police.listed(name)?.side === "army", name === TANK];
  }
  /** From now on this loose car is theirs, with everybody who sits in it. */
  adopt(car: Loose) {
    this.body = null;
    this.car = car;
    this.is(car.vehicle.name);
    this.officers = car.aboard.map((look) => recruit(look, null));
    Object.assign(car, { driven: false, by: PATROL, wild: false });
  }
  /** Somebody of the police who is on the street already. */
  enlist(look: Look, w: Walker) {
    this.officers.push(recruit(look, w));
  }

  // --- Every look ---

  tick() {
    const { police } = this;
    if (this.body) {
      this.comes(this.body);
      return;
    }
    this.check();
    if (this.gone) return;
    // Whoever aimed a moment ago decides again.
    for (const { w } of this.officers) if (w?.state === "fight") w.state = "work";
    if (police.now < this.dazed) {
      this.stands();
      for (const w of this.onStreet) w.v = 0;
      return;
    }
    police.army.arms(this);
    const out = this.officers.filter((o) => o.w !== null);
    if (this.prisoners.length > 0) {
      this.hauls(out);
      return;
    }
    if (this.file?.heat === 0) {
      this.post = null;
      this.done();
    }
    if (this.foot && this.idle) {
      this.beat(out);
      return;
    }
    if (out.length > 0) this.walks(out);
    const { car } = this;
    if (!car) return;
    // Nobody drives off without somebody who is on their way back.
    const waits = this.onStreet.length > 0;
    if (waits || !this.manned || this.post) this.stands();
    else this.wish = this.drives(car);
    // What they are done with goes when nobody looks, and so does who still looks around in a shop.
    if (!this.file && !this.place && police.now - this.since > 5 && police.alone(car, AWAY)) {
      this.vanish();
    }
  }

  /** On along the pavement, beside each other, as everybody does. */
  private beat(out: readonly Officer[]) {
    const all = this.onStreet;
    for (const o of out) {
      const { w } = o;
      if (!w) continue;
      // First out of the shop they looked in.
      if (o.floor) {
        if (w.state !== "work") this.police.town.flow.people.serves(w);
        this.indoors(o, w, o.floor);
        continue;
      }
      this.breathes(o);
      // Who lost the other one goes on alone.
      if (w.leader && !all.includes(w.leader)) w.leader = null;
      if (w.state === "work") w.state = "back";
    }
  }
  /** Stands still, or stops. */
  private stands() {
    const { car } = this;
    this.wish = { ...HANDS_OFF, brake: car && speedOf(car) > 0.7 ? 1 : 0 };
  }

  /** Over the road, as part of the traffic. */
  private comes(body: Body) {
    const { police } = this;
    const { town } = police;
    if (!town.flow.bodies.includes(body)) {
      // Somebody ran into it, or it drove out of the part of the city that lives.
      const car = town.looseFrom(body);
      if (car && !town.driverOf(car)) this.adopt(car);
      else this.gone = true;
      return;
    }
    const goal = this.file?.last ?? this.place;
    if (!goal || police.now - this.since > NEVER) {
      body.stop = null;
      this.gone = true;
      return;
    }
    const far = between(body, goal);
    const close = this.file ? far < 45 && police.clear(body, goal) : far < 28;
    const there = body.stop !== null && body.stop - body.s < 2;
    // In a queue they go round it by themselves.
    if (!close && !there && body.still < 1) return;
    const car = town.outOfTraffic(body);
    if (car) this.adopt(car);
    else this.gone = true;
  }

  /** Whether they still have their car and each other. */
  private check() {
    const { police } = this;
    const { town } = police;
    const { people } = town.flow;
    const { car } = this;
    if (car && (!town.loose.includes(car) || town.driverOf(car))) this.car = null;
    else if (car && (car.damage >= 85 || lies(car))) {
      this.leaveCar();
      car.by = null;
      [this.car, this.post] = [null, null];
      police.enraged(this.foe);
    }
    this.officers = this.officers.filter(({ w }) => {
      if (!w) return this.car !== null;
      if (!people.walkers.includes(w)) return false;
      // Who needs an ambulance does not go on today.
      if (w.hurt) w.duty = false;
      return !w.hurt;
    });
    if (this.officers.length === 0) {
      // Nobody is left to bring somebody anywhere.
      for (const who of this.prisoners.splice(0)) police.frees(who);
      // Whoever wants it can have the car.
      if (this.car) Object.assign(this.car, { aboard: [], by: null });
      this.gone = true;
    } else if (!this.car && !this.file && !this.foot) this.dismiss();
  }
  /** Without a car and with nobody to go after they walk off, as somebody on the street. */
  dismiss() {
    for (const o of this.officers) {
      const { w } = o;
      if (!w) continue;
      if (o.floor) this.steps(o, w, o.floor.door(w).out);
      w.duty = false;
      if (w.state === "work") w.state = "back";
    }
    this.gone = true;
  }

  // --- In and out ---

  /** Everybody gets out, the driver on the left. `most`: only so many of them. */
  leaveCar(most = Number.POSITIVE_INFINITY) {
    const { car, police } = this;
    if (!car) return;
    car.locks = false;
    const { town } = police;
    const walls = town.around(car.x, car.y)?.wallsAt(car.h) ?? [];
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    this.officers.forEach((o, k) => {
      if (o.w || k >= most) return;
      const first = k % 2 === 0 ? -1 : 1;
      for (const side of [first, -first]) {
        const off = side * (car.wide / 2 + 0.6);
        const [x, y] = [car.x + c * 0.3 - s * off, car.y + s * 0.3 + c * off];
        if (walls.some((w) => !w.bar && inBox(w, x, y, BODY))) continue;
        // On a long bridge the closest pavement can be far away.
        const w = NEARBY.reduce<Walker | null>(
          (got, far) => got ?? town.flow.people.join(x, y, o.look, undefined, far),
          null,
        );
        if (!w) return;
        Object.assign(w, { state: "work", duty: true, low: car.h, dx: -s * side, dy: c * side });
        Object.assign(o, { w, puff: PUFF, tired: false, crumb: -1, aims: 0, to: null, ...OUTSIDE });
        return;
      }
    });
    this.seats();
  }
  getIn(o: Officer) {
    if (o.w) this.police.town.flow.people.leave(o.w);
    Object.assign(o, { w: null, ...OUTSIDE });
    this.seats();
  }
  /** Number so much of those who still sit in the car is shot in there (feedback 283). */
  shotAt(seat: number) {
    const gone = this.officers.filter((o) => !o.w)[seat];
    this.officers = this.officers.filter((o) => o !== gone);
    this.seats();
  }
  /** Who burns with the car, or gets pulled out of it. */
  seats() {
    if (this.car) this.car.aboard = this.officers.flatMap((o) => (o.w ? [] : [o.look]));
  }

  // --- On foot: see `patrol/onfoot.ts` ---

  walks(out: readonly Officer[]) {
    return walks(this, out);
  }
  sprints(o: Officer, w: Walker, to: Spot) {
    return sprints(this, o, w, to);
  }
  breathes(o: Officer) {
    return breathes(this, o);
  }
  returns(o: Officer, w: Walker, car: Loose) {
    return returns(this, o, w, car);
  }
  goes(o: Officer, w: Walker, goal: Spot, fast: number) {
    return goes(this, o, w, goal, fast);
  }

  // --- In a shop or a station: see `patrol/inside.ts` ---

  enters(o: Officer, w: Walker, floor: Premises, to: Spot) {
    return enters(this, o, w, floor, to);
  }
  steps(o: Officer, w: Walker, to: Spot) {
    return steps(this, o, w, to);
  }
  indoors(o: Officer, w: Walker, floor: Premises) {
    return indoors(this, o, w, floor);
  }

  // --- With a gun: see `patrol/shooting.ts` ---

  shoots(o: Officer, w: Walker): boolean {
    return shoots(this, o, w);
  }
  leansOut(car: Loose) {
    return leansOut(this, car);
  }

  /** They are where somebody called about, and did not see enough of it yet. */
  get looksAround(): boolean {
    return this.arrived > 0 && this.police.now - this.arrived < LOOKS;
  }

  // --- At the wheel: see `patrol/driving.ts` ---

  taken(car: Loose, theirs: Loose | null) {
    return taken(this, car, theirs);
  }
  drives(car: Loose): Steering {
    return drives(this, car);
  }
  follows(car: Loose, to: Spot, fast: number): Steering {
    return follows(this, car, to, fast);
  }
  strolls(car: Loose, around: (Spot & { r: number }) | null, fast: number): Steering {
    return strolls(this, car, around, fast);
  }

  // --- To the station ---

  /** Somebody goes in the back. */
  takes(who: Guest) {
    this.prisoners.push(who);
    [this.file, this.place, this.way, this.post] = [null, null, null, null];
    this.since = this.police.now;
    if (!this.car) return;
    if (this.prisoners.length === 1) this.before = this.car.damage;
    who.cuffed?.(this.car);
  }
  private hauls(out: readonly Officer[]) {
    const { car, police, prisoners } = this;
    const passed = police.now - this.since;
    // Wrecked, or nobody is left to drive it: whoever sat in it is free.
    const able = this.officers.some((o) => !o.w || o.w.state === "work");
    if (!car || car.damage - this.before >= FREES || !able) {
      for (const who of prisoners.splice(0)) police.frees(who);
      this.done();
      // They have to come to their senses first, so whoever is free has a chance.
      this.dazed = police.now + DAZED;
      return;
    }
    for (const who of [...prisoners]) {
      if (who.givesIn) police.jails(who);
    }
    for (const o of out) {
      if (!o.w) continue;
      // They are quick about it, and nobody waits for one that cannot get there.
      if (passed > HURRY) this.getIn(o);
      else if (o.w.state === "work") this.returns(o, o.w, car);
    }
    if (this.officers.some((o) => o.w)) {
      this.stands();
      return;
    }
    const to = police.stationNear(car);
    if (!to || between(car, to) < THERE || passed > RIDE) {
      for (const who of [...prisoners]) police.jails(who);
      this.done();
      return;
    }
    this.wish = this.follows(car, to, FAST.haul);
  }
  /** Somebody is not in the back any more. */
  loses(who: Guest) {
    const n = this.prisoners.indexOf(who);
    if (n >= 0) this.prisoners.splice(n, 1);
    if (this.prisoners.length === 0) this.done();
  }
}
