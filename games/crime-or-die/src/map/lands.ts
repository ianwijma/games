/**
 * The lands of a world beside its city, and what the rules ask of them. What a land is: see `land.ts`. Everybody here asks with a place in
 * the world, and only what is close by answers: how many lands there are makes no difference for who is on one of them.
 */
import { finish } from "./bites";
import { JUNGLE, jungleBy, jungleMaker } from "./jungle/jungle";
import {
  type Land,
  type LandMaker,
  type LandPart,
  type LandPlan,
  type Soil,
  SQUARE,
  type Square,
  TRUNK_STRIDE,
} from "./land";
import { squareKey } from "./num";
import { heightAt } from "./terrain";
import type { City } from "./types";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/** A trunk that stands in the way, and where that is in the world. Its key is the same on every device. */
export interface Trunk {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly round: number;
  readonly high: number;
}
/** The trunks of so many squares stay known. Somebody who walks has four at most round them, and the host has everybody. */
const KEEPS = 96;
/**
 * Metres before a land that the owner's device begins with its plan. The fastest boat (37 m/s) needs 40 seconds for that, and the plan of the
 * jungle about four. The page asks its worker just as early: `draw/viewlands.ts`.
 */
const AHEAD = 1500;

/**
 * The plans that were made on this page, the last ones. The owner's device has its city twice, once for the town and once for the picture, and
 * a worker can make one too: each of them is made once.
 */
const PLANS = new Map<string, LandPlan>();
const PLANS_KEPT = 4;

/** One of them, with its plan from the moment that somebody asks for it. */
export class KnownLand {
  private made: LandPlan | null = null;
  private readonly name: string;
  private readonly stand = new Map<number, readonly Trunk[]>();
  constructor(
    readonly land: Land,
    private readonly maker: LandMaker,
  ) {
    this.name = `${land.key} ${land.seed} ${land.middle.x} ${land.middle.y}`;
  }
  get plan(): LandPlan {
    if (!this.made && !this.isPlanned) {
      // Somebody got there before the last bite: then the rest of it now.
      this.takes(this.work ? finish(this.work) : this.maker.plan(this.land));
    }
    return this.made as LandPlan;
  }
  /** What is left of a plan in bites. */
  private work: Generator<void, LandPlan> | null = null;
  /** One bite of its plan. False when there is nothing to do: it is there already, or it does not come in bites. */
  bite(): boolean {
    if (this.isPlanned) return false;
    this.work ??= this.maker.bites?.(this.land) ?? null;
    const step = this.work?.next();
    if (step?.done) this.takes(step.value);
    return step !== undefined;
  }
  /** Whether `plan` costs nothing any more. */
  get isPlanned(): boolean {
    this.made ??= PLANS.get(this.name) ?? null;
    return this.made !== null;
  }
  /** Its plan from a worker. It is the same one as this page would make, so who asked before it came has nothing else. */
  takes(plan: LandPlan) {
    this.work = null;
    if (this.isPlanned) return;
    this.made = plan;
    for (const first of PLANS.keys()) {
      if (PLANS.size < PLANS_KEPT) break;
      PLANS.delete(first);
    }
    PLANS.set(this.name, plan);
  }
  /** What lies there. Null: open sea. */
  soil(x: number, y: number): Soil | null {
    const { middle } = this.land;
    return this.maker.soil(this.land, this.plan, x - middle.x, y - middle.y);
  }
  /** How high the ground is there. */
  high(x: number, y: number): number {
    const { middle } = this.land;
    return heightAt(this.plan.hills, x - middle.x, y - middle.y);
  }
  /** How many levels its pieces have, when those have all that lies in their square. 0: they lie on top of `far`. */
  get levels(): number {
    return this.maker.levels ?? 0;
  }
  piece(at: Square): LandPart {
    return this.maker.piece(this.land, this.plan, at);
  }
  far(metres: number): LandPart {
    return this.maker.far(this.land, this.plan, metres);
  }
  /**
   * All trunks with their middle less than so many metres from there. Only for a place that `Lands.at` found on this land: that is never an
   * endless number, and with one of those this would count squares for ever.
   */
  trunksNear(x: number, y: number, far: number): Trunk[] {
    const { middle } = this.land;
    const [px, py] = [x - middle.x, y - middle.y];
    const out: Trunk[] = [];
    const cell = (v: number) => Math.floor(v / SQUARE);
    for (let i = cell(px - far); i <= cell(px + far); i++) {
      for (let j = cell(py - far); j <= cell(py + far); j++) {
        for (const t of this.trunksIn(i, j)) {
          const [dx, dy] = [t.x - x, t.y - y];
          if (dx * dx + dy * dy < far * far) out.push(t);
        }
      }
    }
    return out;
  }
  private trunksIn(i: number, j: number): readonly Trunk[] {
    const at = squareKey(i, j);
    const old = this.stand.get(at);
    if (old) {
      // Behind the others again, so the ones that nobody asks for are the first to go.
      this.stand.delete(at);
      this.stand.set(at, old);
      return old;
    }
    const { middle, key } = this.land;
    const all = this.maker.trunks?.(this.land, this.plan, { level: 0, i, j });
    const made = Array.from({ length: (all?.length ?? 0) / TRUNK_STRIDE }, (_, k): Trunk => {
      const of = (n: number) => all?.[k * TRUNK_STRIDE + n] as number;
      const at = { x: middle.x + of(0), y: middle.y + of(1) };
      return { key: `${key}:${i}:${j}:${k}`, ...at, round: of(2), high: of(3) };
    });
    if (this.stand.size >= KEEPS) {
      for (const first of this.stand.keys()) {
        this.stand.delete(first);
        break;
      }
    }
    this.stand.set(at, made);
    return made;
  }
}

export class Lands {
  readonly all: KnownLand[] = [];
  /** The square of how many metres from the middle of the city there is none of them yet. Most people are in there, and that is one look. */
  private free = Infinity;
  /** The same, for where nobody is on their way to one yet. */
  private calm = Infinity;

  /** One more land in this world. Whoever makes a world does this on every device, before anybody is close to it. */
  join(land: Land, maker: LandMaker): KnownLand {
    const old = this.all.find((k) => k.land.key === land.key);
    if (old) return old;
    const known = new KnownLand(land, maker);
    this.all.push(known);
    const { middle, reach } = land;
    const far = Math.max(0, Math.sqrt(middle.x * middle.x + middle.y * middle.y) - reach);
    this.free = Math.min(this.free, far * far);
    this.calm = Math.min(this.calm, Math.max(0, far - AHEAD) ** 2);
    return known;
  }
  /**
   * Somebody is there. Are they on their way to a land whose plan is not made yet, then this does one bite of it. True when it did: the owner's
   * device does one in a tick at most, whoever it is for.
   */
  nears(x: number, y: number): boolean {
    if (x * x + y * y < this.calm) return false;
    return this.all.some((known) => {
      const { middle, reach } = known.land;
      const [dx, dy] = [x - middle.x, y - middle.y];
      return dx * dx + dy * dy < (reach + AHEAD) ** 2 && known.bite();
    });
  }
  /** The one that somebody is on, or in the water of. Null: that is the city, or the sea. */
  at(x: number, y: number): KnownLand | null {
    if (x * x + y * y < this.free) return null;
    for (const known of this.all) {
      const { middle, reach } = known.land;
      const [dx, dy] = [x - middle.x, y - middle.y];
      if (dx * dx + dy * dy <= reach * reach) return known;
    }
    return null;
  }
  /**
   * A worker makes their plans for who draws them. Until such a plan is there nothing of that land is in the picture, and `high` does not make
   * the plan after all.
   */
  waits = false;
  /** How high the ground is there, for who draws something on it. 0 when there is none of them. */
  high(x: number, y: number): number {
    const known = this.at(x, y);
    return !known || (this.waits && !known.isPlanned) ? 0 : known.high(x, y);
  }
}

/**
 * Who makes the land with that name, for a worker: that has no city, and is told which land it is about. Null: a worker does not know it, and
 * who wants something of it makes that themselves. The jungle is not ready, so a release does not have it: the bundler takes what is inside this
 * `if` out there, and the code of the jungle with it. Not what stands beside the check: with `&& key === JUNGLE` its name was in a release.
 */
export function makerOf(key: string): LandMaker | null {
  if (process.env.NEXT_PUBLIC_TEST_TOOLS === "1") {
    return key === JUNGLE ? jungleMaker : null;
  }
  return null;
}

const ALL = new WeakMap<object, Lands>();
/** A whole city, and not only its coasts. */
const isCity = (city: object): city is City => "thingSeed" in city && "islands" in city;
/** Those in the world of this city. Each device works out the same ones, so nobody has to send them. */
export function landsOf(city: object): Lands {
  let lands = ALL.get(city);
  if (!lands) {
    lands = new Lands();
    ALL.set(city, lands);
    // Not in a release either: see `makerOf`.
    if (process.env.NEXT_PUBLIC_TEST_TOOLS === "1" && isCity(city)) {
      lands.join(jungleBy(city), jungleMaker);
    }
  }
  return lands;
}

/** How high the ground is somewhere in this world. 0 is as high as downtown, and as the sea. */
export function highAt(city: Pick<City, "terrain">, x: number, y: number): number {
  const own = heightAt(city.terrain, x, y);
  return own === 0 ? landsOf(city).high(x, y) : own;
}
