/**
 * The lands of a world beside its city, and what the rules ask of them. What a land is: see `land.ts`. Everybody here asks with a place in
 * the world, and only what is close by answers: how many lands there are makes no difference for who is on one of them.
 */
import type { Land, LandMaker, LandPart, LandPlan, Soil, Square } from "./land";
import { heightAt } from "./terrain";
import type { City } from "./types";

/** One of them, with its plan from the moment that somebody asks for it. */
export class KnownLand {
  private made: LandPlan | null = null;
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
  piece(at: Square): LandPart {
    return this.maker.piece(this.land, this.plan, at);
  }
  far(metres: number): LandPart {
    return this.maker.far(this.land, this.plan, metres);
  }
}

export class Lands {
  readonly all: KnownLand[] = [];

  /** One more land in this world. Whoever makes a world does this on every device, before anybody is close to it. */
  join(land: Land, maker: LandMaker): KnownLand {
    const old = this.all.find((k) => k.land.key === land.key);
    if (old) return old;
    const known = new KnownLand(land, maker);
    this.all.push(known);
    return known;
  }
  /** The one that somebody is on, or in the water of. Null: that is the city, or the sea. */
  at(x: number, y: number): KnownLand | null {
    for (const known of this.all) {
      const { middle, reach } = known.land;
      const [dx, dy] = [x - middle.x, y - middle.y];
      if (dx * dx + dy * dy <= reach * reach) return known;
    }
    return null;
  }
}

const ALL = new WeakMap<object, Lands>();
/** Those in the world of this city. */
export function landsOf(city: object): Lands {
  let lands = ALL.get(city);
  if (!lands) {
    lands = new Lands();
    ALL.set(city, lands);
  }
  return lands;
}

/** How high the ground is somewhere in this world. 0 is as high as downtown, and as the sea. */
export function highAt(city: Pick<City, "terrain">, x: number, y: number): number {
  const own = heightAt(city.terrain, x, y);
  // Nearly everywhere the city is flat, so who asks there may not pay for this.
  if (own !== 0) return own;
  const { all } = landsOf(city);
  return all.length === 0 ? 0 : (landsOf(city).at(x, y)?.high(x, y) ?? 0);
}
