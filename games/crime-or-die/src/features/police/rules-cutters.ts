/**
 * The police on the water: boats that come after whoever takes to the sea, from heat 2 on. They come from out of sight, follow over
 * the water, lie alongside to arrest somebody, and shoot from heat 3 on as the others do. A fast boat gets away from them. Who they
 * go after says `police.ts`. No screen and no dice of its own.
 */
import { HANDS_OFF, inBox, type Steering, speedOf, turnTo } from "../../drive/car";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { CREW, lookOf } from "../../people/folk";
import { hullsBy } from "../../play/afloat";
import { shooterFor } from "../../play/army";
import type { Branch, OwnCar } from "../../play/branch";
import { carOf, type Guest } from "../../play/guest";
import type { Headquarters } from "../../play/headquarters";
import { AIR, ARMY, CREEPS, FROM_WINDOW, forHeat, SHAKY, type Sight, WAR } from "../../play/law";
import { shooterOf } from "../../play/lives";
import type { Loose } from "../../play/loose";
import { PATROL } from "../../play/officer";
import { TICK } from "../../play/patroltick";
import type { File } from "../../play/policefile";
import { Sailing } from "../../play/sailing";
import { windowOf } from "../../play/shots";

/** Its name in the list of vehicles, and its colours: of the police, and from heat 4 on of the FBI. */
export const CUTTER = "patrol-boat";
const [WHITE, BLACK]: readonly [Rgb, Rgb] = [
  [226, 222, 214],
  [44, 40, 54],
];
/** How many are after somebody at once, by heat. Fewer than cars: there are no corners to hide behind out there. */
const MANY = [0, 1, 1, 2, 2] as const;
/** Seconds from one to the next, and between two looks for a spot where one can come from. */
const [NEXT, TRIES] = [9, 0.6];
/** Metres from somebody where they come from, how wide the water there is, and the longest way round for them. */
const [NEAREST, FURTHEST, ROOM, WAY] = [95, 150, 7, 420] as const;
/** Metres per second after somebody at heat 2 and from heat 3 on, along the way they went, and when they are done. */
const [CHASE, HARD, TRAIL, LEAVES] = [17, 21, 14, 10] as const;
/** How they see out there, where nothing stands in the way, and up to how many metres round a spot they look around. */
const [SIGHT, ROUNDS]: [Sight, number] = [{ far: 75, wide: 1.6 }, 65];
/** From this speed on, in metres per second, they come from the side somebody goes to. */
const GOES = 6;
/** Metres beside a boat that they lie, and from how far away they can hold on to who is in it, or to who swims. */
const [BESIDE, HOLDS] = [2.7, 7];
/** Seconds that it takes to pull somebody out of a boat that lies still, or out of the water. */
export const PULLS = 2.4;
/** Seconds on land after which they let somebody go, and metres from everybody where one that is done goes. */
const [ASHORE, AWAY] = [7, 90];
/** Which way they look for free water, in radians from where they want to go: the closest to that first. */
const FEELERS = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.8, -1.8] as const;
/** Seconds that it lies still with its engine on before it goes back, and for how long. */
const [STUCK, BACKS] = [2.5, 1.6];
/** From this damage on they jump off. */
const LOST = 85;

type Spot = { x: number; y: number };
const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether somebody is out on the water: in a boat, or beside one. */
export const atSea = ({ hero, away }: Guest): boolean =>
  !away && (hero.swims || carOf(hero)?.vehicle.family === "boat");

export class Cutter implements OwnCar {
  /** What the hands at the wheel do until the next look. */
  wish: Steering = HANDS_OFF;
  /** Which piece of the trail it follows: see `Police.follow`. */
  crumb = -1;
  /** Who plays and hit or shot at it last. */
  foe: Guest | null = null;
  gone = false;
  /** Seconds that whom it is after was on land, and that it has nobody to go after. */
  private dry = 0;
  private done = 0;
  /** They got to where they saw somebody last, and where they look around then. */
  private there = false;
  private looks: Spot | null = null;
  /** When they can shoot again. */
  private shot = 0;
  /** Seconds that it lies still, and that it still goes back. */
  private still = 0;
  private backs = 0;

  constructor(
    private readonly police: Headquarters,
    readonly car: Loose,
    public file: File | null,
  ) {}
  get siren(): boolean {
    return this.file !== null;
  }
  chase(file: File) {
    [this.file, this.crumb, this.dry, this.done] = [file, -1, 0, 0];
  }

  tick() {
    const { car, police, file } = this;
    const { town } = police;
    if (!town.loose.includes(car)) this.gone = true;
    else if (car.damage >= LOST) {
      this.empty();
      police.enraged(this.foe);
    }
    if (this.gone) return;
    if (file) {
      const { who, heat } = file;
      this.dry = atSea(who) ? 0 : this.dry + TICK;
      const free = !who.gone && !who.law?.cuffs;
      if (!free || heat < 2 || heat >= ARMY || this.dry > ASHORE) this.file = null;
    }
    this.wish = this.file ? this.after(this.file) : this.leaves();
    if (this.file) return;
    this.done += TICK;
    if (this.done < 5 || !police.alone(car, AWAY)) return;
    town.remove(car);
    this.gone = true;
  }
  /** Nobody is in it any more. */
  empty() {
    Object.assign(this.car, { aboard: [], by: null });
    this.gone = true;
  }

  /** Whether this one has somebody: it lies beside them, and they hardly move. */
  holds({ hero }: Guest): boolean {
    const theirs = carOf(hero);
    const slow = theirs ? speedOf(theirs) < CREEPS + 1 : hero.swims;
    return slow && between(this.car, theirs ?? hero) < HOLDS + (theirs ? theirs.wide / 2 : 0);
  }

  private after(file: File): Steering {
    const { car, police } = this;
    const { who, seen, last, heat } = file;
    const theirs = carOf(who.hero);
    const at = theirs ?? who.hero;
    if (heat >= WAR) this.shoots(heat);
    if (!seen || !this.free(car, at, 4)) {
      // Along the way they went, to where that ends, and from there they look around.
      const trail = police.follow(file, car, this, 9);
      if (between(car, last) < 14) this.there = true;
      if (trail || !this.there) return this.steers(trail ?? last, TRAIL);
      if (!this.looks || between(car, this.looks) < 12) this.looks = this.somewhere(last);
      return this.looks ? this.steers(this.looks, LEAVES) : this.stops();
    }
    [this.crumb, this.there, this.looks] = [-1, false, null];
    const [vx, vy] = theirs ? [theirs.vx, theirs.vy] : [0, 0];
    const [far, quick] = [between(car, at), Math.hypot(vx, vy)];
    if (quick < CREEPS && this.holds(who)) return this.stops();
    const most = heat >= WAR ? HARD : CHASE;
    if (far > 22) {
      const lead = Math.min(1.6, far / 28);
      const goal = { x: at.x + vx * lead, y: at.y + vy * lead };
      return this.steers(goal, Math.min(most, quick + (far - 14) * 0.6 + 4));
    }
    const way = quick > CREEPS ? Math.atan2(vy, vx) : theirs ? theirs.dir : car.dir;
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const [dx, dy] = [car.x - at.x, car.y - at.y];
    /** Metres that this one is ahead of them, and to which side. */
    const [ahead, aside] = [dx * c + dy * s, dy * c - dx * s];
    const side = aside >= 0 ? 1 : -1;
    const off = BESIDE + (theirs ? theirs.wide / 2 : 0.6);
    const spot = (a: number, b: number) => ({ x: at.x + c * a - s * b, y: at.y + s * a + c * b });
    if (quick > CREEPS + 1) {
      const next = ahead + 9;
      // Right behind them: out of their wake first. Then past them, and across their bow.
      const behind = ahead < 2 && Math.abs(aside) < off - 0.8;
      if (behind) return this.steers(spot(next, side * (off + 1.5)), Math.min(most, quick + 1));
      if (ahead > 7) return this.steers(spot(next, 0), quick * 0.7);
      return this.steers(spot(next, side * (off + 0.5)), Math.min(most, quick + 3.5));
    }
    // Alongside, on the side where it is already. At a quay only one side has water.
    const { wet } = police.town.ground;
    const sides = [spot(0, side * off), spot(0, -side * off)];
    const goal = sides.find(({ x, y }) => wet(x, y)) ?? at;
    return this.steers(goal, Math.min(most, quick + Math.max(0, between(car, goal) - 1) * 0.9));
  }
  /** Somewhere round a spot that they can go straight to. */
  private somewhere({ x, y }: Spot): Spot | null {
    const { police, car } = this;
    for (let k = 0; k < 6; k++) {
      const [way, far] = [police.dice() * Math.PI * 2, 25 + police.dice() * ROUNDS];
      const spot = { x: x + Math.cos(way) * far, y: y + Math.sin(way) * far };
      if (between(spot, car) > 15 && this.free(car, spot, 0)) return spot;
    }
    return null;
  }
  /** Away from everybody, until nobody sees it any more. */
  private leaves(): Steering {
    const { car, police } = this;
    const near = police.town.closest(car.x, car.y)?.guest.focus();
    const way = near ? Math.atan2(car.y - near.y, car.x - near.x) : car.dir;
    return this.steers({ x: car.x + Math.cos(way) * 60, y: car.y + Math.sin(way) * 60 }, LEAVES);
  }

  /** Whoever does not steer shoots, as out of a car. */
  private shoots(heat: number) {
    const { car, police } = this;
    if (police.now < this.shot) return;
    const kind = heat >= AIR ? "agent" : "officer";
    const gun = shooterFor(kind);
    const target = police.targetFor(car, null, FROM_WINDOW);
    if (!target) return;
    const { who } = target;
    const at = carOf(who.hero) ?? who.hero;
    this.shot = police.now + gun.every * (1 + police.dice() * 0.8);
    const from = windowOf(car, Math.atan2(at.y - car.y, at.x - car.x), 1);
    police.fires({ ...from, h: car.h }, who, SHAKY, shooterOf(kind), { own: car, gun });
  }

  // --- At the wheel ---

  private stops(): Steering {
    this.still = 0;
    return { ...HANDS_OFF, brake: speedOf(this.car) > 1 ? 1 : 0 };
  }
  /** Whether there is only water between two spots, wide enough for a boat. `rest`: the last metres do not count. */
  private free(a: Spot, b: Spot, rest: number): boolean {
    const { wet } = this.police.town.ground;
    const far = between(a, b);
    const [ux, uy] = [(b.x - a.x) / (far || 1), (b.y - a.y) / (far || 1)];
    for (let d = 2.5; d <= far - rest; d += 2.5) {
      const [x, y] = [a.x + ux * d, a.y + uy * d];
      if (![0, -1.7, 1.7].every((o) => wet(x - uy * o, y + ux * o))) return false;
    }
    return true;
  }
  /** To a spot, round the shore and round what lies in the water. `want`: metres per second. */
  private steers(goal: Spot, want: number): Steering {
    const { car, police } = this;
    const v = speedOf(car);
    if (this.backs > 0) {
      this.backs -= TICK;
      return { ...HANDS_OFF, brake: 1, turn: car.side };
    }
    this.still = v < 1 && want > 3 ? this.still + TICK : 0;
    if (this.still > STUCK) [this.still, this.backs] = [0, BACKS];
    const to = Math.atan2(goal.y - car.y, goal.x - car.x);
    // As far as it needs to stop, but not past where it wants to be.
    const ahead = Math.min(10 + v * 1.7, between(car, goal));
    const hulls = hullsBy(police.town.flow, car.x, car.y);
    const clear = (way: number) => {
      const spot = (d: number) => [car.x + Math.cos(way) * d, car.y + Math.sin(way) * d] as const;
      const [x, y] = spot(ahead);
      if (!this.free(car, { x, y }, 0)) return false;
      return [0.5, 1].every((part) => {
        const at = spot(ahead * part);
        return !hulls.some((h) => inBox(h, ...at, 3));
      });
    };
    const off = FEELERS.find((f) => clear(to + f));
    // Shore on every side: slowly, and it finds its way back by itself.
    const turn = turnTo(car.dir, to + (off ?? 0));
    const fast = off === undefined ? 3 : off === 0 ? want : want * 0.75;
    // In a sharp turn it would slide into the quay.
    const goes = Math.min(fast, Math.abs(turn) > 1 ? 8 : Number.POSITIVE_INFINITY);
    const wheel = Math.max(-1, Math.min(1, turn * 1.8));
    if (v > goes + 2.5) return { ...HANDS_OFF, brake: 1, turn: wheel };
    const gas = Math.max(0, Math.min(1, (goes - v) * 0.35));
    // It only turns when its engine pushes.
    return { ...HANDS_OFF, gas: Math.abs(turn) > 0.3 ? Math.max(0.35, gas) : gas, turn: wheel };
  }
}

export class Cutters implements Branch {
  readonly all: Cutter[] = [];
  /** When the next one can come for somebody. */
  private readonly next = new Map<Guest, number>();
  private sailing: Sailing | null = null;

  constructor(private readonly police: Headquarters) {}

  unitOf(car: Loose): Cutter | null {
    return this.all.find((u) => u.car === car) ?? null;
  }
  /** For as long as it is there somebody sits in it. */
  has(car: Loose): boolean {
    return this.unitOf(car) !== null;
  }
  /** What their crews see from the water. */
  eyes() {
    return this.all.map(({ car: { x, y, h, dir } }) => ({ x, y, h, dir, sight: SIGHT }));
  }
  /** Whether one of them has somebody in its hands. */
  grips(who: Guest): number | null {
    return this.all.some((u) => u.holds(who)) ? PULLS : null;
  }
  rest() {
    for (const u of this.all) u.empty();
    this.all.length = 0;
    this.next.clear();
  }

  tick(files: readonly File[]) {
    for (const u of [...this.all]) {
      u.tick();
      if (u.gone) this.all.splice(this.all.indexOf(u), 1);
    }
    const { now, town } = this.police;
    for (const who of this.next.keys()) if (!town.guests.includes(who)) this.next.delete(who);
    for (const file of files) {
      const { heat, who } = file;
      if (heat < 2 || heat >= ARMY || !atSea(who) || who.gone || who.law?.cuffs) continue;
      if (this.all.filter((u) => u.file === file).length >= forHeat(MANY, heat)) continue;
      // One that is on its way home turns round.
      const free = this.all.find((u) => !u.file && between(u.car, who.hero) < FURTHEST);
      if (free) {
        free.chase(file);
        continue;
      }
      if (now < (this.next.get(who) ?? now)) continue;
      const one = this.comes(file);
      this.next.set(who, now + (one ? NEXT : TRIES));
      if (one) this.all.push(one);
    }
  }

  /** One from out of sight. Null: there is no good spot for it in this look. */
  private comes(file: File): Cutter | null {
    const { police } = this;
    const { town } = police;
    const { wet } = town.ground;
    this.sailing ??= new Sailing(wet);
    const { hero } = file.who;
    const { x: gx, y: gy } = hero;
    const theirs = carOf(hero);
    const goes = theirs !== null && speedOf(theirs) > GOES;
    for (let k = 0; k < 5; k++) {
      const turn = police.dice() - 0.5;
      const way = goes ? Math.atan2(theirs.vy, theirs.vx) + turn * 2.6 : turn * Math.PI * 2;
      const far = NEAREST + police.dice() * (FURTHEST - NEAREST);
      const at = { x: gx + Math.cos(way) * far, y: gy + Math.sin(way) * far };
      const open = Array.from({ length: 8 }, (_, n) => (n / 8) * Math.PI * 2).every((a) =>
        wet(at.x + Math.cos(a) * ROOM, at.y + Math.sin(a) * ROOM),
      );
      if (!open || !wet(at.x, at.y) || !police.alone(at, NEAREST - 5)) continue;
      if (hullsBy(town.flow, at.x, at.y).length > 0) continue;
      if (town.loose.some((c) => between(c, at) < c.long / 2 + 10)) continue;
      if (this.sailing.between([at.x, at.y], [gx, gy], WAY) === null) continue;
      return this.launch(file, at.x, at.y, Math.atan2(gy - at.y, gx - at.x));
    }
    return null;
  }
  /** A boat with two of them, right there. */
  private launch(file: File, x: number, y: number, dir: number): Cutter {
    const { police } = this;
    const fbi = file.heat >= AIR;
    const vehicle = vehicleOf(CUTTER);
    const car = police.town.free(vehicle, fbi ? BLACK : WHITE, police.dice(), x, y, dir);
    const [vx, vy] = [Math.cos(dir) * 8, Math.sin(dir) * 8];
    const kind = fbi ? CREW.agent : CREW.officer;
    const aboard = [0, 1].map((k) => lookOf(kind, car.id + k));
    Object.assign(car, { by: PATROL, driven: false, aboard, vx, vy });
    return new Cutter(police, car, file);
  }
}
