/**
 * The job "Slow Money": a cash van drives round at 30. Block the road or wreck its engine, and it stands still. Guards get
 * out and shoot. The back door takes 8 seconds to open, half of that with two, and then the sacks have to go to a chop
 * shop: by hand into your own car, or with the whole van, that loses them in every sharp bend. See
 * docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { between, type Spot } from "../../play/between";
import { along, noHands, steer, type Way } from "../../play/chase";
import { MAT, type Pad } from "../../play/dealers";
import { takenBy } from "../../play/drivers";
import { type Guard, goHome, guardAt } from "../../play/guards";
import { carOf, type Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import { bankDoor, banksOf } from "../../shops/bank";
import { strollFrom } from "../../traffic/ways";
import { behind, Cargo, type Haul, Hold, isFree } from "./rules-cargo";
import { NO_SIGHT, TICK } from "./rules-consts";
import type { JobCrew, JobDef, Running } from "./rules-def";
import type { Does, JobSight, JobStep } from "./types";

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
/** Seconds to open the door, alone, and metres from it in which somebody can do that, and take something out. */
const [OPENS, AT_DOOR] = [8, 2.1] as const;
/** Metres to the chop shop at least, when there is one so far away. */
const FAR_ENOUGH = 260;
/** Seconds until its alarm brings the police. */
const ALARM = 10;

export class CashVan implements Running, Haul {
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
  private guards: Guard[] = [];
  private readonly door = new Hold(OPENS);
  private readonly cargo: Cargo;
  private inside: number;
  readonly drop: Haul["drop"];

  constructor(
    private readonly town: Town,
    private readonly jobs: JobCrew,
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
    const pad = this.dropOff();
    this.drop = pad && { x: pad.x, y: pad.y, wide: MAT };
    this.cargo = new Cargo(town, jobs, this);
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
    const all = town.systems.dealers.all
      .filter((p) => p.what === "chop" && between(p, van) < 2600)
      .sort((a, b) => between(a, van) - between(b, van));
    return (
      all.find((p) => between(p, van) > FAR_ENOUGH) ?? all[0] ?? town.systems.dealers.all[0] ?? null
    );
  }

  get step(): JobStep {
    if (this.state === "drives") {
      const close = this.jobs.members.some((g) => between(g.hero, this.van) < 70);
      return close ? "stop" : "find";
    }
    if (this.state === "stands") return "open";
    return this.cargo.moves && this.inside + this.cargo.ground.length === 0 ? "bring" : "load";
  }
  get brought(): number {
    return this.cargo.brought;
  }
  get lost(): number {
    return this.cargo.lost;
  }
  get got(): number {
    return this.cargo.got;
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
      if (this.state === "stands" && this.door.tick((g) => this.atDoor(g))) {
        this.state = "open";
        if (!this.rang) this.rings();
      }
      if (!this.rang && town.now - this.stopped > ALARM) this.rings();
      const free = this.state === "open" && this.guards.every((g) => g.out);
      if (free) this.leavesIt();
    }
    this.cargo.tick();
  }
  /** It blew up. Paper burns. */
  private burns() {
    this.cargo.lost += this.inside;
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
      const guard = guardAt(town, spot, spot, seed, { low: van.h });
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
    if (this.inside > 0 && town.loose.includes(van)) this.cargo.put(van, this.inside);
    else this.cargo.lost += this.inside;
    this.inside = 0;
  }

  // --- What the crew does ---

  private atDoor(g: Guest): boolean {
    const { town, van } = this;
    return isFree(town, g) && between(g.hero, behind(van)) < AT_DOOR && speedOf(van) < 1;
  }
  source(who: Guest, take: boolean): boolean {
    const { van, cargo, state } = this;
    if (state !== "open" && state !== "free") return false;
    const left = state === "open" ? this.inside : cargo.in(van);
    if (left <= 0 || !this.atDoor(who)) return false;
    if (take && state === "open") this.inside--;
    else if (take) cargo.put(van, -1);
    return true;
  }
  isShut(car: Loose): boolean {
    return this.has(car);
  }
  /** Once it is open that van does not shut any more. */
  leaks(car: Loose): boolean {
    return car === this.van && this.state === "free";
  }
  private can(g: Guest): Does {
    const own = this.cargo.can(g);
    return own === "none" && this.state === "stands" && this.atDoor(g) ? "work" : own;
  }
  does(who: Guest, what: Does, on: boolean) {
    if (what === "work") this.door.set(who, on);
    else this.cargo.does(who, what);
  }

  // --- For the pages, and for the town ---

  sight(who: Guest): JobSight {
    const { van, drop, cargo, state } = this;
    const marks: JobSight["marks"] = [];
    // Once it stands only its back door counts.
    const door = state === "stands" || state === "open" ? behind(van) : null;
    if (door && this.inside > 0) marks.push(["door", door.x, door.y]);
    else if (this.inside > 0 || cargo.in(van) > 0) marks.push(["goal", van.x, van.y]);
    if (drop && (cargo.moves || cargo.brought > 0 || state !== "drives")) {
      marks.push(["drop", drop.x, drop.y]);
    }
    marks.push(...cargo.marks(van));
    const can = this.can(who);
    return {
      ...NO_SIGHT,
      ...cargo.sight(who),
      marks: marks.slice(0, 12),
      ...{ part: this.door.part, can },
      work: can === "work" ? "open the back door" : null,
    };
  }
  has(car: Loose): boolean {
    return car === this.van && this.state !== "free";
  }
  keeps(car: Loose): boolean {
    return this.has(car) || this.cargo.in(car) > 0;
  }
  get locked(): number {
    return this.state === "free" ? 0 : this.van.id;
  }
  drives(_car: Loose): Steering {
    return this.wish;
  }
  loses(who: Guest) {
    this.door.set(who, false);
    this.cargo.drops(who);
  }
  /** Whoever still stands there goes home, and nobody owns the van any more. */
  end() {
    goHome(this.guards);
    this.state = "free";
  }
}

export const SLOW_MONEY = {
  id: "slow-money" as const,
  card: {
    ...{ name: "Slow Money", size: "quick", things: "sacks", to: "to the chop shop" },
    about: "A cash van drives 30 all day. Stop it, open it, and bring the sacks to a chop shop.",
    minutes: [5, 6],
    loud: "Guards, and then the police",
    pays: 0.45,
    loot: (crew) => 5 + crew,
    says: {
      find: "Find the cash van",
      stop: "Block the road in front of it",
      open: "Open the back door",
      load: "Put the sacks in a car",
      bring: "Drive them to the chop shop",
    },
  },
  giver: {
    ...{ name: "Penny Loafer", at: "bank", where: "by a bank" },
    says: "That van does thirty. My grandmother does forty.",
    ...{ top: [230, 190, 76], head: "bun", item: "bags" },
  },
  start: (town, jobs, total) => new CashVan(town, jobs, total),
} satisfies JobDef;
