/**
 * The lands of a world beside its city, and what the rules ask of them. What a land is: see `land.ts`. Everybody here asks with a place in
 * the world, and only what is close by answers: how many lands there are makes no difference for who is on one of them.
 */
import { jungleBy, jungleMaker } from "./jungle/jungle";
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

/** One of them, with its plan from the moment that somebody asks for it. */
export class KnownLand {
  private made: LandPlan | null = null;
  private readonly stand = new Map<number, readonly Trunk[]>();
  constructor(
    readonly land: Land,
    private readonly maker: LandMaker,
  ) {}
  get plan(): LandPlan {
    this.made ??= this.maker.plan(this.land);
    return this.made;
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

  /** One more land in this world. Whoever makes a world does this on every device, before anybody is close to it. */
  join(land: Land, maker: LandMaker): KnownLand {
    const old = this.all.find((k) => k.land.key === land.key);
    if (old) return old;
    const known = new KnownLand(land, maker);
    this.all.push(known);
    const { middle, reach } = land;
    const far = Math.max(0, Math.sqrt(middle.x * middle.x + middle.y * middle.y) - reach);
    this.free = Math.min(this.free, far * far);
    return known;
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
  /** How high the ground is there. 0 when there is none of them. */
  high(x: number, y: number): number {
    return this.at(x, y)?.high(x, y) ?? 0;
  }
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
    // The jungle is not ready, so a release does not have it. The bundler takes this line out there, and the code of the jungle with it.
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
