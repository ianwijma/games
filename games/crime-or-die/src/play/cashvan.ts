/**
 * The job "Slow Money": a cash van drives round at 30. Block the road or wreck its engine, and it stands still. Guards get
 * out and shoot. The back door takes 8 seconds to open, half of that with two, and then the sacks have to go to a chop
 * shop: by hand into your own car, or with the whole van, that loses them in every sharp bend. See
 * docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { bankDoor, banksOf } from "../shops/bank";
import { strollFrom } from "../traffic/ways";
import { along, noHands, steer, type Way } from "./chase";
import { MAT, type Pad } from "./dealers";
import { takenBy } from "./drivers";
import { type Guard, guardAt } from "./guards";
import { type Does, type JobSight, type JobStep, type Jobs, type Running, TICK } from "./jobs";
import { carOf, type Guest, type Loose, type Town } from "./town";

type Spot = { x: number; y: number };
const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Metres per second it drives, and when somebody shot at it or drove into it. */
const [SLOW, SCARED] = [8.3, 14] as const;
/** Metres round where it begins that it stays in, and that it begins from the crew at least and at most. */
const [ROUND, BEGINS, FURTHEST] = [330, 190, 900] as const;
/** From this far on nobody sees it, so it only moves along its way. */
const UNSEEN = 150;
/** Seconds it has to stand before somebody of the crew until the driver gives up, and metres in which that counts. */
const [BLOCKED, BEFORE] = [1.4, 16] as const;
/** Seconds it waits behind a car that nobody comes for, and metres it looks ahead. */
const [PATIENCE, LOOKS] = [5, 2.6] as const;
/** This much damage stops the engine. */
const DEAD = 45;
/** Seconds to open the door, alone. With two it is twice as fast, and no faster with more. */
const OPENS = 8;
/** Metres from the door in which somebody can work on it, and take something out. And from what lies on the ground. */
const [AT_DOOR, PICKS] = [2.1, 1.9] as const;
/** What fits in a car, and in something big. */
const [IN_CAR, IN_VAN] = [5, 99] as const;
/** Seconds between two sacks that somebody unloads, and metres per second in which that goes. */
const [UNLOADS, STILL] = [0.4, 2.5] as const;
/** Metres to the chop shop at least, when there is one so far away. */
const FAR_ENOUGH = 260;
/** Seconds until its alarm brings the police. */
const ALARM = 10;
/** An open van loses a sack in a bend that is so sharp, in radians a second, from this speed on. And not too often. */
const [SHARP, FAST, SPILLS] = [0.85, 8, 2.2] as const;
/** What lies there is gone after so many seconds with nobody around, and metres of that. */
const [GONE, AROUND] = [90, 60] as const;

export class CashVan implements Running {
  brought = 0;
  lost = 0;
  private van: Loose;
  private way: Way | null = null;
  private wayAt = Number.NEGATIVE_INFINITY;
  private readonly hands = noHands();
  private wish: Steering = HANDS_OFF;
  private readonly home: Spot & { r: number };
  /** - drives. stands: it was stopped, and is shut. open: its back door is. free: anybody can drive it. */
  private state: "drives" | "stands" | "open" | "free" = "drives";
  private stopped = 0;
  private blocked = 0;
  private waits = 0;
  private scared = 0;
  private harmed = 0;
  private rang = false;
  private part = 0;
  private spilled = Number.NEGATIVE_INFINITY;
  private guards: Guard[] = [];
  private readonly working = new Set<Guest>();
  private readonly carries = new Set<Guest>();
  private readonly loads = new Map<Loose, number>();
  /** What lies on the ground, and since when nobody is around. */
  private ground: (Spot & { alone: number })[] = [];
  private inside: number;
  private readonly pad: Pad | null;
  private unloads = 0;

  constructor(
    private readonly town: Town,
    private readonly jobs: Jobs,
    /** Sacks in it. */
    private readonly total: number,
  ) {
    this.inside = total;
    const at = this.begins();
    const dir = at.dir;
    const vehicle = vehicleOf("vaultline");
    const colour = vehicle.colours[0]?.[0] ?? [190, 194, 204];
    this.van = town.free(vehicle, [...colour], jobs.dice(), at.x, at.y, dir);
    Object.assign(this.van, { driven: false, aboard: [] });
    this.home = { x: at.x, y: at.y, r: ROUND };
    this.pad = this.dropOff();
  }

  // --- Where it all is ---

  /** On a road by a bank, not too close to anybody. Or by any road, when no bank is far enough. */
  private begins(): Spot & { dir: number } {
    const { town, jobs } = this;
    const { flow } = town;
    const crew = jobs.members.map((g) => g.hero);
    const least = (s: Spot) => Math.min(...crew.map((h) => between(h, s)));
    const banks = banksOf(flow.city)
      .map(bankDoor)
      .map(([x, y]) => ({ x, y }))
      .filter((s) => least(s) > BEGINS && least(s) < FURTHEST)
      .sort((a, b) => least(a) - least(b));
    const [me] = crew;
    const round = Array.from({ length: 40 }, (_, k) => {
      const [way, far] = [jobs.dice() * Math.PI * 2, BEGINS + 60 + k * 14];
      return { x: (me?.x ?? 0) + Math.cos(way) * far, y: (me?.y ?? 0) + Math.sin(way) * far };
    });
    for (const s of [...banks, ...round]) {
      const line = strollFrom(flow, { ...s, dir: jobs.dice() * 6 }, 260, null, jobs.dice);
      if (!line) continue;
      const spot = { x: 0, y: 0 };
      line.locate(0, spot);
      const [dx, dy] = line.way(0);
      if (least(spot) < BEGINS * 0.8) continue;
      this.way = { line, s: 0 };
      return { ...spot, dir: Math.atan2(dy, dx) };
    }
    return { x: me?.x ?? 0, y: me?.y ?? 0, dir: 0 };
  }
  /** The closest chop shop that is a bit of a drive away. */
  private dropOff(): Pad | null {
    const { van, town } = this;
    const all = town.dealers.all
      .filter((p) => p.what === "chop" && between(p, van) < 2600)
      .sort((a, b) => between(a, van) - between(b, van));
    return all.find((p) => between(p, van) > FAR_ENOUGH) ?? all[0] ?? town.dealers.all[0] ?? null;
  }
  /** Right behind it, where its door is. */
  private get door(): Spot {
    const { van } = this;
    const back = van.long / 2 + 0.7;
    return { x: van.x - Math.cos(van.dir) * back, y: van.y - Math.sin(van.dir) * back };
  }

  get step(): JobStep {
    if (this.state === "drives") {
      const close = this.jobs.members.some((g) => between(g.hero, this.van) < 70);
      return close ? "stop" : "find";
    }
    if (this.state === "stands") return "open";
    const loaded = [...this.loads.values()].some((n) => n > 0) || this.carries.size > 0;
    return loaded && this.inside + this.ground.length === 0 ? "bring" : "load";
  }
  get done(): boolean {
    return this.brought + this.lost >= this.total;
  }

  // --- Every look ---

  tick() {
    const { town, van, jobs } = this;
    if (this.state !== "free" && (!town.loose.includes(van) || van.damage >= 100)) this.burns();
    if (this.state === "drives") this.rolls();
    else if (this.state !== "free") {
      const busy = new Map<Guest, number>();
      for (const g of this.guards) g.tick(town, jobs.members, busy, TICK, jobs.dice);
      this.works();
      if (!this.rang && town.now - this.stopped > ALARM) this.rings();
      const free = this.state === "open" && this.guards.every((g) => g.out);
      if (free) this.leavesIt();
    }
    this.spills();
    this.holds();
    this.delivers();
    this.fades();
  }
  /** Who carries something and cannot any more, drops it. Into a car it comes along. */
  private holds() {
    const { town } = this;
    for (const g of [...this.carries]) {
      const { hero } = g;
      const car = carOf(hero);
      if (car && this.fits(car)) {
        this.carries.delete(g);
        this.loads.set(car, (this.loads.get(car) ?? 0) + 1);
      } else if (car || hero.down > 0 || hero.swims || g.gone || g.helpless || g.away) {
        this.carries.delete(g);
        this.falls(hero);
      }
    }
    for (const [car, n] of [...this.loads]) {
      if (n > 0 && town.loose.includes(car) && car.damage < 100) continue;
      this.loads.delete(car);
      // With the car it is gone: burned, sunk, or sold with everything in it.
      this.lost += n;
    }
  }
  private falls({ x, y }: Spot) {
    this.ground.push({ x, y, alone: 0 });
  }
  /** Whoever lets it lie long enough has lost it. */
  private fades() {
    for (const s of [...this.ground]) {
      const near = this.jobs.members.some((g) => between(g.hero, s) < AROUND);
      s.alone = near ? 0 : s.alone + TICK;
      if (s.alone < GONE) continue;
      this.ground.splice(this.ground.indexOf(s), 1);
      this.lost++;
    }
  }
  /** It blew up. Paper burns. */
  private burns() {
    this.lost += this.inside;
    this.inside = 0;
    this.leavesIt();
  }

  // --- On its way ---

  private rolls() {
    const { town, van, jobs } = this;
    const { x, y } = van;
    const far = Math.min(...town.guests.map(({ hero }) => Math.hypot(hero.x - x, hero.y - y)));
    if (van.damage > this.harmed + 2) this.scared = 9;
    [this.harmed, this.scared] = [van.damage, Math.max(0, this.scared - TICK)];
    if (!this.way && town.now - this.wayAt > 1) {
      const line = strollFrom(town.flow, van, 260, this.home, jobs.dice);
      this.way = line && { line, s: 0 };
      this.wayAt = town.now;
    }
    const { way } = this;
    if (far > UNSEEN) {
      this.wish = HANDS_OFF;
      if (!way) return;
      // Nobody sees how it takes a bend.
      way.s += SLOW * TICK;
      const spot = { x: 0, y: 0 };
      way.line.locate(Math.min(way.s, way.line.long), spot);
      const [dx, dy] = way.line.way(Math.min(way.s, way.line.long));
      Object.assign(van, { ...spot, dir: Math.atan2(dy, dx), vx: dx * SLOW, vy: dy * SLOW });
      Object.assign(van, { spin: 0, h: 0, vh: 0, heft: null });
      if (way.s >= way.line.long - 4) this.way = null;
      return;
    }
    // Only somebody of the crew counts, or every queue at a light would stop it.
    const near = jobs.members.some(({ hero }) => {
      const at = carOf(hero) ?? hero;
      return between(at, van) < BEFORE;
    });
    const shut = this.shut();
    this.waits = shut ? this.waits + TICK : Math.max(0, this.waits - TICK * 3);
    // Whoever is paid by the hour waits, and only goes round it when nobody comes for that car.
    const patient = shut && this.scared <= 0 && (near || this.waits < PATIENCE);
    // Without an engine there is nothing left but the brake.
    const dead = van.damage >= DEAD;
    if (!way || patient || dead) this.wish = { ...HANDS_OFF, brake: speedOf(van) > 0.7 ? 1 : 0 };
    else {
      const { goal, want, done } = along(way, van, this.scared > 0 ? SCARED : SLOW);
      if (done) this.way = null;
      this.wish = steer(van, goal, want, this.hands, TICK, takenBy(town, van, null));
    }
    // Also while it tries to get out of there backwards.
    const stuck = near && (speedOf(van) < 1.3 || this.hands.back > 0);
    this.blocked = stuck ? this.blocked + TICK : Math.max(0, this.blocked - TICK * 0.6);
    if (this.blocked > BLOCKED || (dead && speedOf(van) < 1)) this.stops();
  }
  /** Whether a car stands across its way, right before its nose. */
  private shut(): boolean {
    const { van, town } = this;
    const [c, s] = [Math.cos(van.dir), Math.sin(van.dir)];
    const from = van.long / 2;
    // The faster it goes, the sooner it has to brake.
    const reach = LOOKS + speedOf(van) * 0.55;
    for (let far = 0.6; far < reach; far += 1.2) {
      const [x, y] = [van.x + c * (from + far), van.y + s * (from + far)];
      if (town.loose.some((o) => o !== van && speedOf(o) < 2 && inBox(o, x, y, 0.7))) return true;
    }
    return false;
  }
  /** The driver locks the doors and turns up the radio. The guards get out. */
  private stops() {
    const { town, van, jobs } = this;
    this.state = "stands";
    this.stopped = town.now;
    this.wish = HANDS_OFF;
    const many = Math.max(1, Math.min(5, jobs.members.length));
    const [c, s] = [Math.cos(van.dir), Math.sin(van.dir)];
    for (let k = 0; k < many; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const [on, off] = [1.4 - Math.floor(k / 2) * 1.7, side * (van.wide / 2 + 0.8)];
      const spot = { x: van.x + c * on - s * off, y: van.y + s * on + c * off };
      const seed = Math.floor(jobs.dice() * 1e6);
      const guard = guardAt(town, spot, spot, seed, van.h);
      if (guard) this.guards.push(guard);
    }
  }
  private rings() {
    this.rang = true;
    this.town.police.reported(this.van, true);
  }
  /** Nobody of theirs is left: from here on it is a car like every other, with whatever is still in it. */
  private leavesIt() {
    const { van, town } = this;
    if (this.state === "free") return;
    this.state = "free";
    this.wish = HANDS_OFF;
    if (this.inside > 0 && town.loose.includes(van)) this.loads.set(van, this.inside);
    else this.lost += this.inside;
    this.inside = 0;
  }
  /** The van does not shut any more, so in a sharp bend something falls out. */
  private spills() {
    const { van, town } = this;
    const n = this.loads.get(van) ?? 0;
    if (n === 0 || speedOf(van) < FAST || Math.abs(van.spin) < SHARP) return;
    if (town.now - this.spilled < SPILLS) return;
    this.spilled = town.now;
    this.loads.set(van, n - 1);
    this.falls(this.door);
  }

  // --- What the crew does ---

  private atDoor(g: Guest): boolean {
    const { hero, away } = g;
    if (carOf(hero) || away || hero.down > 0 || hero.z > 0.5) return false;
    return between(hero, this.door) < AT_DOOR && speedOf(this.van) < 1;
  }
  private works() {
    if (this.state !== "stands") return;
    const all = [...this.working].filter((g) => this.atDoor(g));
    if (all.length === 0) return;
    this.part = Math.min(1, this.part + (TICK / OPENS) * Math.min(2, all.length));
    if (this.part < 1) return;
    this.state = "open";
    this.working.clear();
    if (!this.rang) this.rings();
  }
  private fits(car: Loose): boolean {
    if (this.has(car) || car.damage >= 100 || this.town.police.has(car)) return false;
    // Whoever still sits at that wheel would drive off with it.
    if (car.driven && car.aboard.length > 0) return false;
    const big = car.long > 5.6 || car.vehicle.family === "van";
    return (this.loads.get(car) ?? 0) < (big ? IN_VAN : IN_CAR);
  }
  /** The car right beside somebody on foot: one that something still fits in, or `any`. */
  private beside({ hero }: Guest, any = false): Loose | null {
    const all = this.town.loose.filter(
      (c) => inBox(c, hero.x, hero.y, 1.5) && (any || this.fits(c)),
    );
    return all.sort((a, b) => between(a, hero) - between(b, hero))[0] ?? null;
  }
  private lying({ hero }: Guest) {
    const all = this.ground.filter((s) => between(s, hero) < PICKS);
    return all.sort((a, b) => between(a, hero) - between(b, hero))[0] ?? null;
  }
  /** What somebody can do where they stand. */
  private can(g: Guest): Does {
    const { hero } = g;
    if (carOf(hero) || g.away || hero.down > 0 || g.helpless || g.gone) return "none";
    if (this.carries.has(g)) return this.beside(g) ? "load" : "put";
    if (this.lying(g)) return "take";
    if (!this.atDoor(g)) return "none";
    if (this.state === "stands") return "work";
    const left = this.state === "open" ? this.inside : (this.loads.get(this.van) ?? 0);
    return left > 0 && this.state !== "drives" ? "take" : "none";
  }
  does(who: Guest, what: Does, on: boolean) {
    if (what === "work") {
      if (on) this.working.add(who);
      else this.working.delete(who);
      return;
    }
    if (this.can(who) !== what) return;
    if (what === "take") {
      const own = this.lying(who);
      if (own) this.ground.splice(this.ground.indexOf(own), 1);
      else if (this.state === "open") this.inside--;
      else this.loads.set(this.van, (this.loads.get(this.van) ?? 1) - 1);
      this.carries.add(who);
      return;
    }
    if (!this.carries.delete(who)) return;
    const car = what === "load" ? this.beside(who) : null;
    if (car) this.loads.set(car, (this.loads.get(car) ?? 0) + 1);
    else this.falls(who.hero);
  }
  /** One by one, on the mat of the chop shop. */
  private delivers() {
    const { pad, jobs, town } = this;
    if (!pad || town.now < this.unloads) return;
    for (const g of this.carries) {
      if (between(g.hero, pad) > MAT + 1.5) continue;
      this.carries.delete(g);
      this.brings();
      return;
    }
    for (const [car, n] of this.loads) {
      if (n === 0 || between(car, pad) > MAT + 3.5 || speedOf(car) > STILL) continue;
      // Somebody has to have brought it here.
      if (!jobs.members.some((g) => between(g.hero, car) < 25)) continue;
      if (n > 1) this.loads.set(car, n - 1);
      else this.loads.delete(car);
      this.brings();
      return;
    }
  }
  private brings() {
    this.unloads = this.town.now + UNLOADS;
    this.brought++;
    this.jobs.pays();
  }

  // --- For the pages, and for the town ---

  sight(who: Guest): JobSight {
    const { van, pad, hero } = { van: this.van, pad: this.pad, hero: who.hero };
    const marks: JobSight["marks"] = [];
    // Once it stands only its back door counts.
    const door = this.state === "stands" || this.state === "open" ? this.door : null;
    if (door && this.inside > 0) marks.push(["door", door.x, door.y]);
    else if (this.inside > 0 || (this.loads.get(van) ?? 0) > 0) marks.push(["goal", van.x, van.y]);
    const carried = this.carries.size > 0 || this.loads.size > 0 || this.brought > 0;
    if (pad && (carried || this.state !== "drives")) marks.push(["drop", pad.x, pad.y]);
    for (const [car, n] of this.loads) if (car !== van && n > 0) marks.push(["loot", car.x, car.y]);
    for (const s of this.ground) marks.push(["loot", s.x, s.y]);
    const car = carOf(hero) ?? this.beside(who, true);
    const can = this.can(who);
    return {
      into: can === "load" ? (this.beside(who)?.vehicle.label ?? null) : null,
      marks: marks.slice(0, 12),
      lies: this.ground.filter((s) => between(s, hero) < 60).map(({ x, y }) => [x, y]),
      part: this.part,
      can,
      carries: this.carries.has(who),
      loaded: car ? (this.loads.get(car) ?? 0) : 0,
    };
  }
  has(car: Loose): boolean {
    return car === this.van && this.state !== "free";
  }
  keeps(car: Loose): boolean {
    return this.has(car) || (this.loads.get(car) ?? 0) > 0;
  }
  get locked(): number {
    return this.state === "free" ? 0 : this.van.id;
  }
  drives(_car: Loose): Steering {
    return this.wish;
  }
  loses(who: Guest) {
    this.working.delete(who);
    if (this.carries.delete(who)) this.falls(who.hero);
  }
  /** Whoever still stands there goes home, and nobody owns the van any more. */
  end() {
    for (const { w } of this.guards) {
      w.duty = false;
      if (w.state === "work" || w.state === "fight") w.state = "back";
    }
    this.state = "free";
  }
}
