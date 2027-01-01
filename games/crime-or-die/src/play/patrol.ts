/**
 * One patrol car with its officers. It comes over the road like an ambulance does. Close by it leaves the traffic and is
 * a loose car that they drive themselves. They get out and run after somebody, get in again, look around, and take who they
 * have to the station. Who they go after says `police.ts`. No screen and no dice of its own.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../drive/car";
import { lies } from "../drive/heft";
import { numberOfArm } from "../people/arms";
import { CREW, lookOf } from "../people/folk";
import type { Look } from "../people/look";
import type { Body } from "../traffic/body";
import type { Walker } from "../traffic/walker";
import { strollFrom, wayTo } from "../traffic/ways";
import { COMES, DROPS, isTank, MENDS, OFFICER, ROLLS, STANDS_OFF, shooterFor, TANK } from "./army";
import type { OpenCar } from "./branch";
import { along, noHands, steer, stopsIn, type Way } from "./chase";
import { takenBy } from "./drivers";
import { carOf, type Guest, type Hero } from "./guest";
import { APART } from "./height";
import { ARM, CREEPS, FREES, FROM_WINDOW, forHeat, RIDE, SHAKY, WAR } from "./law";
import { shooterOf } from "./lives";
import type { Loose } from "./loose";
import { boxOfKerb, type Nearby, pushOut } from "./nearby";
import { TICK } from "./patroltick";
import type { Police } from "./police";
import type { Side } from "./policecar";
import { ofArmy, type PatrolName, policeCar, sideOf } from "./policecars";
import type { File } from "./policefile";
import type { Premises, Spot } from "./premises";
import { windowOf } from "./shots";
import { BODY } from "./shove";
import { Turret } from "./turret";

/** Metres per second: after somebody at heat 1, 2 and 3, on the way to a call, looking around, and to the station. */
const FAST = { chase: [23, 27, 31], call: 17, look: 8, haul: 17, leave: 10 } as const;
/** How much faster than somebody they drive into them at heat 3, and metres from where they do. */
const [RAMS, RUN_UP] = [6, 15];
/** Metres per second in front of somebody who comes the other way. Head on nobody lives through it. */
const ASIDE = 5;
/** Metres from their post where they still wait for who comes, instead of running after them. */
const POSTED = 14;
/** How far away, in metres, the pavement can be that an officer belongs to when they get out: the first that has one. */
const NEARBY = [60, 250, 900] as const;
/** An officer who sprints, who is out of breath, and who goes back to the car. */
const [SPRINT, TIRED, JOG] = [7.6, 5.3, 4.2];
/** Seconds of sprint they have, and how much of a second they get back in one. */
const [PUFF, REST] = [3.2, 0.45];
/** Metres to somebody in a car that stands still, or on foot, from where they get out. */
const [OUT_CAR, OUT_FOOT] = [11, 16];
/** Metres an officer runs after somebody before they go back for the car. */
const LEASH = 34;
/**
 * Seconds without seeing somebody: how long the ones at the wheel follow the way they went, and how long an officer on foot
 * looks around where they saw them last. From how close by they begin with that, and how many metres they go for it.
 */
const [LOST, SEARCHES, FROM, ROUNDS] = [4, 16, 1.8, 13];
/** In a shop: seconds at every spot they look at. */
const PEEKS = 0.9;
/** How much slower they run in there, and seconds before they think about their way again. */
const [INDOORS, THINKS] = [0.8, 0.5];
/** Metres they go over stairs before they feel again what is under them, and from where on somebody is across the rails. */
const [STAIR, ACROSS] = [0.3, 4];
/** Seconds to look around after a call, metres they walk from the spot, and that they drive when they cannot get out. */
const [LOOKS, STEPS, ROUND] = [22, 11, 70];
/** Metres per second of an officer who looks around. */
const STROLL = 1.9;
/** Metres between two officers who shoot into a shop beside each other. */
const ELBOWS = 1.1;
/** Seconds in which two officers on foot have to be where something happened. */
const ON_FOOT = 16;
/** Seconds after which a car that cannot get there turns back, and metres from everybody where one that is done goes. */
const [NEVER, AWAY] = [60, 85];
/** Metres to the station that count as there, and seconds in which the officers have to be back in the car. */
const [THERE, HURRY] = [24, 6];
/** Seconds they need after somebody freed who sat in the back. */
const DAZED = 4;
const ROCKET = numberOfArm("rocket");
/** Who sits beside the driver, and shoots out of the window. In a carrier of the army that is always one with a rifle. */
const BESIDE = { police: "officer", fbi: "agent", army: "soldier" } as const satisfies Record<
  Side,
  string
>;

/** Whoever drives a patrol car, for a town that wants to know who did it: nobody who plays. */
export const PATROL: Guest = {
  police: true,
  hero: { x: 0, y: 0 } as Hero,
  near: { doors: [] } as never,
  away: false,
  shake: 0,
  fair: false,
  threat: 0,
  shop: 0,
  focus: () => ({ x: Number.POSITIVE_INFINITY, y: 0 }),
  holds: () => false,
  struck() {},
  blasted() {},
  quake() {},
  mugged() {},
  glimpse() {},
  bumped() {},
  earned() {},
  takes: () => false,
};

interface Officer {
  look: Look;
  /** On the street. Null: in the car. */
  w: Walker | null;
  /** Seconds of sprint left, and whether they have to get their breath back first. */
  puff: number;
  tired: boolean;
  /** Which piece of the trail they follow, and seconds they still climb over a fence. */
  crumb: number;
  climbs: number;
  /** Until when no fence stops them, because they are on top of it. */
  over: number;
  /** Where they look around now, and seconds they stand still there. */
  to: Spot | null;
  waits: number;
  /** They got to where they saw somebody last, and look around there. */
  there: boolean;
  /** The shop or the station they are in, the way they walk in there and where that ends, and when they thought about it. */
  floor: Premises | null;
  path: Spot[];
  end: Spot | null;
  thought: number;
  /** How many spots in there they looked at, and whether they are on their way out. */
  looked: number;
  leaves: boolean;
  /** They see somebody in a station, but these stairs do not lead there. */
  wrong: boolean;
  /** Seconds they aim already, when they can shoot again, and whether they gave a warning shot. */
  aims: number;
  shot: number;
  warned: boolean;
  /** For a medic of the army: whom they help up, and seconds until that one stands. */
  task: Walker | null;
  mends: number;
}
/** Somewhere to look around, because somebody called. */
export interface Place {
  x: number;
  y: number;
}
const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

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
  private readonly hands = noHands();
  private way: Way | null = null;
  private wayTo_ = { x: Number.NaN, y: 0 };
  private wayAt = Number.NEGATIVE_INFINITY;
  /** Which piece of the trail this car follows: see `Police.follow`. */
  crumb = -1;
  /** Since when they do what they do now, and since when they are at the place of a call. */
  private since: number;
  private arrived = 0;
  /** Until when they do nothing, because somebody drove into them with a friend in the back. */
  private dazed = 0;
  /** How damaged the car was when somebody got in the back. */
  private before = 0;
  /** When whoever sits beside the driver can shoot again. */
  private shot = 0;

  /** Of the army: see `army.ts`. Also when their carrier is a wreck already. */
  army = false;
  /** They came in a tank, whether they still have it or not. */
  tank = false;
  /** Two of them who walk along the street, without a car: see `beats.ts`. */
  foot = false;
  private readonly turret: Turret;

  constructor(private readonly police: Police) {
    this.since = police.now;
    this.turret = new Turret(police);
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
    return policeCar(this.car?.vehicle.name)?.rams === true;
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
    [this.army, this.tank] = [ofArmy(name), name === TANK];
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
    this.launchers();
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

  /**
   * Whom they are after sits in a tank: one of the rifles of every squad takes a rocket launcher (feedback 235), and keeps it,
   * also when they get out again.
   */
  private launchers() {
    const { file, officers, police } = this;
    if (!this.army || this.tank || !file || !isTank(carOf(file.who.hero))) return;
    const kindOf = (o: Officer) => o.look.kind.name;
    if (officers.some((o) => kindOf(o) === "rocketeer")) return;
    const o = officers.find((p) => kindOf(p) === "soldier" && (!p.w || (isAble(p.w) && !p.floor)));
    if (!o) return;
    const { w } = o;
    const look = lookOf(CREW.rocketeer, Math.floor(police.dice() * 1e6));
    if (w) {
      // Every page knows somebody by how they look, so this is somebody new on the same spot.
      const { people } = police.town.flow;
      const next = people.join(w.x, w.y, look, undefined, 900);
      if (!next) return;
      const { low, dx, dy, steps, bruises, state } = w;
      Object.assign(next, { low, dx, dy, steps, bruises, state, duty: true });
      people.leave(w);
      o.w = next;
    }
    Object.assign(o, { look, aims: 0, warned: false });
    this.seats();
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
  private getIn(o: Officer) {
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
  private seats() {
    if (this.car) this.car.aboard = this.officers.flatMap((o) => (o.w ? [] : [o.look]));
  }

  // --- On foot ---

  private walks(out: readonly Officer[]) {
    const { file, police, car } = this;
    const who = file && file.heat > 0 ? file.who : null;
    const hero = who?.hero;
    for (const o of out) {
      const { w } = o;
      if (!w) continue;
      if (w.state !== "work") {
        // Back on their feet, and on with the work. Who walks a beat can be halfway across a road.
        const up = ["back", "walk", "stand", "wait", "cross"].includes(w.state) && !w.dazed;
        if (!up) continue;
        police.town.flow.people.serves(w);
      }
      if (this.tends(o, w)) continue;
      if (who && this.shoots(o, w)) continue;
      if (o.floor) {
        this.indoors(o, w, o.floor);
        continue;
      }
      if (this.post) {
        const comes = hero && !carOf(hero) && !who?.away && file?.seen && between(w, hero) < POSTED;
        if (!comes) {
          this.guards(o, w, this.post);
          continue;
        }
      }
      if (file && who && this.hunts(o, w, file)) continue;
      if (this.place && this.looksAround) {
        this.wanders(o, w, this.place);
        continue;
      }
      if (this.foot && this.place && !this.arrived) {
        this.nears(o, w, this.place);
        continue;
      }
      if (!car) {
        // On foot they go on with their round.
        if (this.foot) {
          this.done();
          return;
        }
        // Too far to run after them.
        this.file = null;
        w.v = 0;
        continue;
      }
      this.returns(o, w, car);
    }
  }

  /** Without a car, to where something happened. When that takes too long something is in between, and they go on. */
  private nears(o: Officer, w: Walker, place: Place) {
    const { police } = this;
    if (between(w, place) < 7) this.arrived = police.now;
    else if (police.now - this.since > ON_FOOT) this.done();
    else this.goes(o, w, place, JOG);
  }
  /**
   * After somebody on the street. Out of sight they only know where they saw them last (feedback 260): they go there, into the
   * shop they saw them go into, and look around for a while. False when they go back to their car instead.
   */
  private hunts(o: Officer, w: Walker, file: File): boolean {
    const { police } = this;
    const { hero, away } = file.who;
    const reach = this.army ? COMES : this.car ? LEASH : LEASH * 2;
    const { inside } = file;
    if (inside) {
      const door = inside.door(file.last);
      if (between(w, door.out) > reach) return false;
      if (!police.hasRoom(file)) {
        // The others wait on the pavement, beside each other, for who comes out again.
        const [ux, uy] = towards(door.in, door.out);
        const [out, side] = [1.6, (o.look.dice - 0.5) * 5];
        const at = {
          x: door.out.x + ux * out - uy * side,
          y: door.out.y + uy * out + ux * side,
        };
        if (between(w, at) > 0.6) this.sprints(o, w, at);
        else [w.v, w.dx, w.dy] = [0, ...towards(w, door.in)];
      } else if (between(w, door.out) < 0.8) this.enters(o, w, inside, door.in);
      else this.sprints(o, w, door.out);
      return true;
    }
    if (file.seen && !away) {
      o.there = false;
      const theirs = carOf(hero);
      if ((theirs && speedOf(theirs) >= 3) || between(w, hero) > reach) return false;
      this.runs(o, w, file);
      return true;
    }
    if (file.hidden > SEARCHES || between(w, file.last) > reach) return false;
    o.there ||= between(w, file.last) < FROM;
    if (o.there) this.wanders(o, w, file.last, ROUNDS, JOG);
    else this.sprints(o, w, police.follow(file, w, o) ?? file.last);
    return true;
  }
  /**
   * A medic of the army helps up whoever of them lies there, and then that one fights on (feedback 234). True while they are busy
   * with it: they do not shoot then.
   */
  private tends(o: Officer, w: Walker): boolean {
    if (w.kind.name !== "warmedic" || o.floor) return false;
    const { town } = this.police;
    const { people, rescue } = town.flow;
    const before = o.task;
    o.task = this.police.casualty(w, before);
    if (o.task !== before) o.mends = MENDS;
    const { task } = o;
    // Of who lies under a car nobody gets any closer than its side.
    const stuck = o.task === before && w.v < 0.5;
    const there = task !== null && between(w, task) < (stuck ? 3.2 : 1.1);
    if (!there) {
      rescue.kneeling.delete(w);
      if (task) this.sprints(o, w, task);
      return task !== null;
    }
    rescue.kneeling.add(w);
    this.breathes(o);
    [w.v, w.dx, w.dy] = [0, ...towards(w, task)];
    o.mends -= TICK;
    if (o.mends > 0) return true;
    rescue.kneeling.delete(w);
    o.task = null;
    people.revive(task);
    // From here on they belong to this squad, whatever became of their own.
    Object.assign(task, { duty: true, bruises: 0 });
    this.enlist(task.look, task);
    return true;
  }
  /** As fast as they can, for as long as they have breath. */
  private sprints(o: Officer, w: Walker, to: Spot) {
    this.goes(o, w, to, o.tired ? TIRED : SPRINT);
    o.puff -= TICK;
    if (o.puff <= 0) o.tired = true;
    if (o.tired) this.breathes(o);
  }

  // --- In a shop or a station ---

  private enters(o: Officer, w: Walker, floor: Premises, to: Spot) {
    // Straight through the door, and then they look for a way.
    const fresh = { looked: 0, leaves: false, to: null, waits: 0 };
    Object.assign(o, { floor, path: [to], end: to, thought: this.police.now, ...fresh });
    w.indoors = floor;
  }
  /** Out on the street again. */
  private steps(o: Officer, w: Walker, { x, y }: Spot) {
    [w.x, w.y, w.low, w.indoors] = [x, y, 0, null];
    Object.assign(o, { to: null, ...OUTSIDE });
  }
  /** After somebody they see in there. Or they look for them, and go out again when they find nobody. */
  private indoors(o: Officer, w: Walker, floor: Premises) {
    const { file, police } = this;
    const who = file && file.heat > 0 ? file.who : null;
    const here = who !== null && who.shop === floor.id && !who.gone && !who.helpless;
    // Half of the stations have two sides, each with its own stairs. Whoever is on the wrong one goes up again.
    const crosses = here && o.wrong && between(w, who.hero) > ACROSS;
    if (here && file?.seen && !crosses) {
      Object.assign(o, { looked: 0, leaves: false, to: null, waits: 0, wrong: false });
      const { hero } = who;
      // Between four walls nobody stays far away.
      const { keeps } = shooterFor(w.kind.name);
      const near = file.heat >= WAR ? Math.min(6, keeps) : ARM * 0.68;
      if (between(w, hero) < near && floor.clear(w, hero)) {
        [w.v, w.dx, w.dy] = [0, ...towards(w, hero)];
        this.breathes(o);
      } else {
        const goes = this.through(o, w, floor, hero, (o.tired ? TIRED : SPRINT) * INDOORS);
        o.wrong = !goes && between(w, hero) > ACROSS;
        o.puff -= TICK;
        if (o.puff <= 0) o.tired = true;
      }
      return;
    }
    this.breathes(o);
    const looks = who !== null && file?.inside === floor && !o.leaves && !crosses;
    if (looks && file) {
      if (o.waits > 0) {
        // Round and round, so nobody stands behind them for long.
        o.waits -= TICK;
        const dir = Math.atan2(w.dy, w.dx) + TICK * 4.5;
        [w.v, w.dx, w.dy] = [0, Math.cos(dir), Math.sin(dir)];
        if (o.waits <= 0) [o.looked, o.to] = [o.looked + 1, null];
        // This one saw enough, and tells the others.
        if (o.looked >= floor.corners) file.inside = null;
        return;
      }
      // First where they saw them last.
      const { x, y, h } = file.last;
      const known = o.looked === 0 && floor.holds(file.last);
      o.to ??= known ? { x, y, h } : floor.corner(police.dice());
      if (!this.through(o, w, floor, o.to, SPRINT * INDOORS)) o.waits = PEEKS;
      return;
    }
    o.leaves = true;
    const door = floor.door(w);
    const out = between(w, door.in) < 0.7 || !floor.holds(w);
    if (!out && this.through(o, w, floor, door.in, who ? SPRINT * INDOORS : JOG)) return;
    this.steps(o, w, door.out);
  }
  /** One step on the way to a spot in there. False when they are there, or get no closer. */
  private through(o: Officer, w: Walker, floor: Premises, to: Spot, fast: number): boolean {
    const { now } = this.police;
    // In a station somebody can go to another floor right below where they were.
    const moved =
      !o.end || between(o.end, to) > 0.7 || Math.abs((o.end.h ?? 0) - (to.h ?? 0)) > 0.7;
    if (moved && now - o.thought > THINKS) {
      const end = { x: to.x, y: to.y, h: to.h ?? 0 };
      Object.assign(o, { path: floor.way(w, to), end, thought: now });
    }
    let left = fast * TICK;
    const [x, y] = [w.x, w.y];
    for (let next = o.path[0]; next && left > 0; next = o.path[0]) {
      const far = between(w, next);
      // Over stairs a bit at a time, or they would step right over the first one.
      const most = floor.lands ? Math.min(left, STAIR) : left;
      const part = far > most ? most / far : 1;
      if (far > 0.01) [w.dx, w.dy] = towards(w, next);
      [w.x, w.y] = [w.x + (next.x - w.x) * part, w.y + (next.y - w.y) * part];
      if (floor.lands) w.low = floor.lands(w);
      left -= Math.min(far, most);
      if (part === 1) o.path.shift();
    }
    const went = Math.hypot(w.x - x, w.y - y);
    w.v = went / TICK;
    w.steps += went;
    return went > 0.001 || moved;
  }

  /** To their own spot, and there they look at the road. */
  private guards(o: Officer, w: Walker, post: Spot & { dir: number }) {
    this.breathes(o);
    if (between(w, post) > 0.5) this.goes(o, w, post, JOG);
    else [w.v, w.dx, w.dy] = [0, Math.cos(post.dir), Math.sin(post.dir)];
  }
  /**
   * At heat 3 they shoot, and arrest nobody any more: not who stands still, lies on the ground or stops the car (feedback
   * 197). Every one of them does, at whoever is closest (feedback 255). True while they stand there with a gun in their hands.
   */
  private shoots(o: Officer, w: Walker): boolean {
    const { police } = this;
    const { floor } = o;
    let gun = shooterFor(w.kind.name);
    const target = police.targetFor(w, floor, gun.far);
    if (!target) {
      o.aims = 0;
      return false;
    }
    const { who } = target;
    const at = carOf(who.hero) ?? who.hero;
    if (!floor && who.shop !== 0 && this.makesRoom(o, w, at)) return true;
    // Nobody fires a rocket at who stands right before them, or in a shop.
    const rocket = gun.arm === "rocket" && who.shop === 0 && between(w, at) >= gun.near;
    if (gun.arm === "rocket" && !rocket) gun = OFFICER;
    [w.state, w.v] = ["fight", 0];
    [w.dx, w.dy] = towards(w, at);
    this.breathes(o);
    o.aims += TICK;
    if (o.aims < gun.draws || police.now < o.shot) return true;
    o.shot = police.now + gun.every * (0.8 + police.dice() * 0.5);
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, police.town.flow.now];
    // The first one always goes past: that is the warning (row 325).
    const from = { x: w.x, y: w.y, h: w.low };
    if (rocket) {
      // Where they are now, and not where they will be: whoever drives on is past it.
      const off = (police.dice() - 0.5) * 0.06 + (o.warned ? 0 : police.dice() < 0.5 ? -0.2 : 0.2);
      const dir = Math.atan2(w.dy, w.dx) + off;
      const [x, y] = [w.x + Math.cos(dir), w.y + Math.sin(dir)];
      police.town.bombards(who, ROCKET, { x, y, h: w.low, dir }, gun.far + 6);
    } else {
      police.fires(from, who, o.warned ? 1 : 0, shooterOf(w.kind.name), { floor, gun });
    }
    o.warned = true;
    return true;
  }
  /**
   * They all ran to the same door. Who shoots into a shop from the street stands beside the others, and not on top of them. True
   * while they step aside. Whoever sees nothing there any more goes in.
   */
  private makesRoom(o: Officer, w: Walker, at: Spot): boolean {
    const [close] = this.police.units
      .flatMap((u) => u.inShop(0))
      .filter((p) => p !== w && between(p, w) < ELBOWS)
      .sort((p, q) => between(p, w) - between(q, w));
    if (!close) return false;
    const [ux, uy] = towards(w, at);
    // Away from that one, across the line to who they shoot at.
    const side = (w.y - close.y) * ux - (w.x - close.x) * uy;
    const way = Math.abs(side) > 0.05 ? Math.sign(side) : w.id > close.id ? 1 : -1;
    this.goes(o, w, { x: w.x - uy * way, y: w.y + ux * way }, JOG);
    return true;
  }
  /** Whoever sits beside the driver shoots out of the window, when there are two of them. */
  private leansOut(car: Loose) {
    const { police } = this;
    if (police.now < this.shot || this.officers.filter((o) => !o.w).length < 2) return;
    const kind = BESIDE[sideOf(car.vehicle.name) as Side];
    const gun = shooterFor(kind);
    const target = police.targetFor(car, null, Math.max(FROM_WINDOW, gun.far));
    if (!target) return;
    const { who } = target;
    const at = carOf(who.hero) ?? who.hero;
    this.shot = police.now + gun.every * (1 + police.dice() * 0.8);
    const window = windowOf(car, Math.atan2(at.y - car.y, at.x - car.x));
    police.fires({ ...window, h: car.h }, who, SHAKY, shooterOf(kind), { own: car, gun });
  }

  /** They are where somebody called about, and did not see enough of it yet. */
  private get looksAround(): boolean {
    return this.arrived > 0 && this.police.now - this.arrived < LOOKS;
  }
  /** Walks from one spot on the pavement to the next, up to so many metres away, and stands there for a moment. */
  private wanders(o: Officer, w: Walker, place: Place, round = STEPS, fast = STROLL) {
    const { police } = this;
    if (!o.to || between(w, o.to) < 0.6) {
      if (o.waits > 0) {
        o.waits -= TICK;
        w.v = 0;
        // They look about while they stand there.
        const dir = Math.atan2(w.dy, w.dx) + Math.sin(police.now * 1.3 + o.look.dice * 6) * 0.12;
        [w.dx, w.dy] = [Math.cos(dir), Math.sin(dir)];
        return;
      }
      const [way, far] = [police.dice() * Math.PI * 2, 3 + police.dice() * round];
      const [x, y] = [place.x + Math.cos(way) * far, place.y + Math.sin(way) * far];
      o.to = police.town.ground.pavement(x, y);
      // Who runs does not stand there for long.
      o.waits = (1 + police.dice() * 2.5) * (STROLL / fast);
    }
    this.goes(o, w, o.to, fast);
    // Something is in the way, so they look somewhere else.
    if (w.v < fast * 0.3) o.to = null;
  }

  /** After somebody that one of them sees, straight at them or along the way they went. */
  private runs(o: Officer, w: Walker, file: File) {
    const { police } = this;
    const { hero: goal } = file.who;
    // Beside a car they stand at the door.
    const theirs = carOf(goal);
    const far = between(w, goal);
    // Who shoots does not have to be any closer, but has to see them.
    const { keeps } = shooterFor(w.kind.name);
    const aims = file.heat >= WAR && far < keeps && police.clear(w, goal);
    // Beside a bin nobody gets any closer than its side.
    const near = file.who.binned ? ARM + 0.4 : ARM * 0.68;
    const close = theirs ? inBox(theirs, w.x, w.y, 0.75) : far < near;
    if (close || aims) {
      w.v = 0;
      if (far > 0.1) [w.dx, w.dy] = towards(w, goal);
      this.breathes(o);
      return;
    }
    let to: Spot = goal;
    if (far > 6 && !police.clear(w, goal)) to = police.follow(file, w, o) ?? goal;
    else o.crumb = -1;
    // A sprint, until they are out of breath.
    const fast = o.tired ? TIRED : far < 16 || !police.clear(w, goal) ? SPRINT : JOG + 1.6;
    this.goes(o, w, to, fast);
    if (fast >= SPRINT) {
      o.puff -= TICK;
      if (o.puff <= 0) o.tired = true;
    } else this.breathes(o);
  }
  private breathes(o: Officer) {
    o.puff = Math.min(PUFF, o.puff + REST * TICK);
    if (o.puff > PUFF * 0.6) o.tired = false;
  }

  /** Back to their own side of the car, and in. */
  private returns(o: Officer, w: Walker, car: Loose) {
    if (o.floor) {
      this.indoors(o, w, o.floor);
      return;
    }
    const side = this.officers.indexOf(o) % 2 === 0 ? -1 : 1;
    const off = side * (car.wide / 2 + 0.5);
    const door = {
      x: car.x + Math.cos(car.dir) * 0.3 - Math.sin(car.dir) * off,
      y: car.y + Math.sin(car.dir) * 0.3 + Math.cos(car.dir) * off,
    };
    this.breathes(o);
    if (between(w, door) < 0.9 || inBox(car, w.x, w.y, 0.55)) this.getIn(o);
    else this.goes(o, w, door, this.file ? SPRINT : JOG);
  }

  /** One step to a spot: round walls and cars, and over a fence. */
  private goes(o: Officer, w: Walker, goal: Spot, fast: number) {
    const { town, now } = this.police;
    // Soldiers get out behind their own carrier, so they have to find a way round it.
    const round = this.army && between(w, goal) > 1.5;
    const to = (round && town.wayRound(w, goal, town.around(w.x, w.y))) || goal;
    if (o.climbs > 0) {
      o.climbs -= TICK;
      w.v = 0;
      if (o.climbs <= 0) o.over = now + 0.9;
      return;
    }
    const far = between(w, to);
    if (far < 0.05) {
      w.v = 0;
      return;
    }
    const step = Math.min(far, fast * TICK);
    const [ux, uy] = [(to.x - w.x) / far, (to.y - w.y) / far];
    const near = town.around(w.x, w.y);
    const [x, y] = free(town.stands.vehicleAt.bind(town.stands), near, town.loose, w.low, [
      w.x + ux * step,
      w.y + uy * step,
    ]);
    if (now > o.over && near && Math.abs(w.low) < 1) {
      const fence = near.panels.find((p) => inBox(p, x, y, BODY));
      if (fence) {
        if (fence.kind.climb > 0) {
          o.climbs = fence.kind.climb * 1.2;
          w.v = 0;
          return;
        }
        [w.x, w.y] = pushOut(fence, w.x + uy * step, w.y - ux * step, BODY);
        return;
      }
    }
    const went = Math.hypot(x - w.x, y - w.y);
    [w.dx, w.dy] = [ux, uy];
    [w.x, w.y, w.v] = [x, y, went / TICK];
    w.steps += went;
  }

  // --- At the wheel ---

  /** Whether something stands on a spot that their car wants to drive over. */
  private taken(car: Loose, theirs: Loose | null) {
    return takenBy(this.police.town, car, theirs);
  }

  private drives(car: Loose): Steering {
    const { file, place, police, hands } = this;
    const go = (goal: Spot, want: number, theirs: Loose | null = null) =>
      steer(car, goal, want, hands, TICK, this.taken(car, theirs));
    if (file && file.heat > 0) {
      const fast = forHeat(FAST.chase, file.heat);
      const { hero, away } = file.who;
      if (isTank(car)) return this.rolls(car, file);
      if (file.inside && police.hasRoom(file)) {
        // They saw them go into a shop. To its door, and in after them.
        const { out } = file.inside.door(file.last);
        if (between(car, out) > OUT_FOOT) return this.follows(car, out, fast);
        if (speedOf(car) < 3) this.leaveCar();
        return go(out, 0);
      }
      if (file.seen && !away) {
        this.leansOut(car);
        const theirs = carOf(hero);
        const goal = theirs ?? hero;
        const far = between(car, goal);
        const quick = theirs ? speedOf(theirs) : hero.v;
        const stops = this.army
          ? // A bit away from them, and from there on foot (feedback 232).
            far < DROPS && quick < 7 && police.clear(car, goal)
          : theirs
            ? far < OUT_CAR && quick < 1.6
            : far < OUT_FOOT;
        if (stops) {
          if (speedOf(car) < 3) this.leaveCar();
          return go(goal, 0);
        }
        if (this.army && theirs && far < 55 && police.clear(car, goal)) {
          // Behind them, and never into them.
          this.way = null;
          const want = Math.max(0, Math.min(fast, quick + (far - DROPS * 0.8) * 0.8));
          return go({ x: goal.x, y: goal.y }, want, theirs);
        }
        if (far < 55 && police.clear(car, goal)) {
          this.way = null;
          const lead = Math.min(0.8, far / 25);
          const [vx, vy] = theirs ? [theirs.vx, theirs.vy] : [hero.dx * hero.v, hero.dy * hero.v];
          const spot = { x: goal.x + vx * lead, y: goal.y + vy * lead };
          const halt = this.army ? DROPS : OUT_FOOT;
          if (!theirs) return go(spot, Math.min(fast, stopsIn(far - halt + 5)));
          if (quick > 3) {
            // Which way they go, how far this car is ahead of them, and on which side.
            const [ux, uy] = [theirs.vx / quick, theirs.vy / quick];
            const [dx, dy] = [car.x - goal.x, car.y - goal.y];
            const ahead = dx * ux + dy * uy;
            const side = dy * ux - dx * uy >= 0 ? 1 : -1;
            const beside = (on: number, off: number) => {
              return { x: on * ux - off * side * uy, y: on * uy + off * side * ux };
            };
            if (quick > 6 && ahead > far * 0.6) {
              // They come straight at this car. Out of the way, and after them when they are past.
              const { x, y } = beside(ahead * 0.6, 5);
              return go({ x: goal.x + x, y: goal.y + y }, ASIDE, theirs);
            }
            if (far < RUN_UP && police.rams(file, this)) {
              const front = car.long / 2;
              const [c, s] = [Math.cos(car.dir) * front, Math.sin(car.dir) * front];
              if (inBox(theirs, car.x + c, car.y + s, 0.4)) police.rammed(file);
              // Into their tail, on the side where they are already: that turns them round (row 57).
              const { x, y } = beside(-theirs.long * 0.32, theirs.wide * 0.3);
              const most = Math.min(fast + RAMS / 2, quick + RAMS);
              return go({ x: spot.x + x, y: spot.y + y }, most, theirs);
            }
            if (far < 13) {
              // Beside them, not into them.
              const { x, y } = beside(0, 2.7);
              Object.assign(spot, { x: spot.x + x, y: spot.y + y });
            }
          }
          return go(spot, Math.max(0, Math.min(fast, quick + (far - 8) * 0.8)), theirs);
        }
      }
      const trail = file.hidden < LOST ? police.follow(file, car, this, 9) : null;
      if (trail) return go(trail, Math.min(fast, 18));
      const { circle, last } = file;
      if (circle && between(car, last) < 22) return this.strolls(car, { ...last, r: circle.r }, 11);
      return this.follows(car, last, fast);
    }
    if (place) {
      const far = between(car, place);
      if (this.arrived) {
        // They were out, and saw nothing. Or nobody of them can get out here.
        if (!this.looksAround) this.done();
        else return this.strolls(car, { ...place, r: ROUND }, FAST.look);
      } else if (police.now - this.since > NEVER) this.done();
      else if (far < 22) {
        if (speedOf(car) < 2) {
          this.arrived = police.now;
          this.leaveCar();
        }
        return go(place, 0);
      } else return this.follows(car, place, far < 60 ? FAST.look + 4 : FAST.call);
    }
    if (isTank(car)) this.turret.tick(car, null, null);
    return this.strolls(car, null, FAST.leave);
  }
  /**
   * A tank stops a bit away from whom they are after, as soon as it sees them, and goes on when they leave. Its crew stays in it,
   * and its gun follows them: see `turret.ts`.
   */
  private rolls(car: Loose, file: File): Steering {
    const { police, hands } = this;
    const { who, seen, last } = file;
    const theirs = carOf(who.hero);
    const at = theirs ?? who.hero;
    const goal = seen && !who.away && police.clear(car, at) ? at : null;
    this.turret.tick(car, goal && who, goal, last);
    if (!goal) {
      // Not on top of the spot where they saw them last: from here they can see it.
      const near = between(car, last) < STANDS_OFF / 2 && police.clear(car, last);
      return near
        ? { ...HANDS_OFF, brake: speedOf(car) > 0.7 ? 1 : 0 }
        : this.follows(car, last, ROLLS);
    }
    this.way = null;
    const far = between(car, goal);
    // Not into whoever is right before it: it is no riot truck.
    const quick = theirs ? speedOf(theirs) : 0;
    const want = Math.max(quick > 3 && far > STANDS_OFF / 2 ? quick : 0, stopsIn(far - STANDS_OFF));
    const taken = this.taken(car, theirs);
    return steer(car, { x: goal.x, y: goal.y }, Math.min(ROLLS, want), hands, TICK, taken);
  }
  /** Over the road to a spot, and straight at it when there is none. */
  private follows(car: Loose, to: Spot, fast: number): Steering {
    const { police, hands } = this;
    const moved = !(between(to, this.wayTo_) < 25);
    if ((moved || !this.way) && police.now - this.wayAt > 1) {
      const line = wayTo(police.town.flow, car, to);
      this.way = line && { line, s: 0 };
      [this.wayTo_, this.wayAt] = [{ x: to.x, y: to.y }, police.now];
    }
    const taken = this.taken(car, null);
    if (!this.way) return steer(car, to, Math.min(fast, 9), hands, TICK, taken);
    const { goal, want, done } = along(this.way, car, fast);
    if (done) this.way = null;
    return steer(car, goal, want, hands, TICK, taken);
  }
  /** Drives around, in a circle or just away. */
  private strolls(car: Loose, around: (Spot & { r: number }) | null, fast: number): Steering {
    const { police, hands } = this;
    if (!this.way && police.now - this.wayAt > 1) {
      const line = strollFrom(police.town.flow, car, 220, around, () => police.dice());
      this.way = line && { line, s: 0 };
      this.wayAt = police.now;
    }
    if (!this.way) return { ...HANDS_OFF, brake: speedOf(car) > 0.7 ? 1 : 0 };
    const { goal, want, done } = along(this.way, car, fast);
    if (done) this.way = null;
    return steer(car, goal, want, hands, TICK, this.taken(car, null));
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

/** An officer who is not in a shop. */
const OUTSIDE = {
  ...{ floor: null, end: null, thought: Number.NEGATIVE_INFINITY },
  ...{ looked: 0, leaves: false, wrong: false, there: false },
};
const recruit = (look: Look, w: Walker | null): Officer => {
  const fresh = { puff: PUFF, tired: false, crumb: -1, climbs: 0, to: null, waits: 0, path: [] };
  const calm = { over: Number.NEGATIVE_INFINITY, aims: 0, shot: 0, warned: false };
  return { look, w, ...fresh, ...calm, ...OUTSIDE, task: null, mends: 0 };
};
const isAble = (w: Walker) => ABLE.has(w.state) && !w.dazed;
/** What they do when they are at work, and when they only walk their beat. */
const ABLE: ReadonlySet<Walker["state"]> = new Set([
  ...(["work", "fight"] as const),
  ...(["walk", "back", "stand", "wait", "cross"] as const),
]);
/** The way from one spot to another, one metre long. */
const towards = (from: Spot, to: Spot): [number, number] => {
  const far = between(from, to) || 1;
  return [(to.x - from.x) / far, (to.y - from.y) / far];
};

/** Out of the walls, the parked cars and the loose ones. */
export function free(
  vehicleAt: Police["town"]["stands"]["vehicleAt"],
  near: Nearby | null,
  loose: readonly Loose[],
  low: number,
  [x, y]: [number, number],
): [number, number] {
  let at: [number, number] = [x, y];
  for (const b of near?.wallsAt(low) ?? []) if (!b.bar) at = pushOut(b, ...at, BODY);
  for (const k of near?.kerbs ?? []) {
    if (k.what !== "car" || Math.abs(k.x - x) + Math.abs(k.y - y) > 9) continue;
    at = pushOut(boxOfKerb(k, vehicleAt(k)), ...at, BODY);
  }
  for (const c of loose) if (Math.abs(c.h - low) < 1) at = pushOut(c, ...at, BODY);
  return at;
}
