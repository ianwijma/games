/**
 * What all blocks of one island share while they become lots: the settings, the dice, and the lists that `buildLots` hands out at the end.
 *
 * **Every dice here belongs to one thing, and nobody makes another one for that.** So another kind of park changes no building. A throw more
 * or less, or one in another order, is another city.
 */
import type { Raise } from "../airport";
import { DESIGNS } from "../designs";
import { Extras } from "../extras";
import { farmRules } from "../farms";
import { Rng } from "../num";
import { overheadOf } from "../overhead";
import { parkRules } from "../parks";
import type { Candidate } from "../places";
import type { Plan } from "../plan";
import { inset, type Poly, PolyList, polyAt } from "../poly";
import { AIRPORT, numberOf, PARKS, type Settings, ULTRA, ZONES } from "../settings";
import { heightAt } from "../terrain";
import { BUILDING_STRIDE, type Ground, type Terrain } from "../types";
import { pavementOf, rulesFor, type ZoneRules } from "./rules";

export const COUNTRY = ZONES.indexOf("countryside");

/** One block that is being built. */
export interface Site {
  /** Its number. */
  b: number;
  zone: number;
  /** Up to the kerb, and without the pavement. */
  kerb: Poly;
  land: Poly;
  /** Which of the districts it is in. Not given: none. */
  district: Ground["districts"][number] | undefined;
  /** The theme it follows, as a place in `THEMES`, or -1. */
  theme: number;
  /** Null: a zone where nobody builds lots, such as a park. */
  rules: ZoneRules | null;
  /** This block is countryside on a slope: villas and woods instead of farms. */
  hilly: boolean;
}

export class Works {
  // --- Settings ---
  readonly rules: readonly (ZoneRules | null)[];
  readonly alley: number;
  readonly skyline: number;
  /** How high this island builds, compared with the main one. */
  readonly tall: number;
  /** How far downtown reaches, as a part of the way to the edge of the city. */
  readonly middle: number;
  readonly variety: number;
  readonly yardThings: number;
  readonly alleyDirt: number;
  /** How many lots get shops with a car park in front. */
  readonly malls: number;
  readonly hillWoods: number;
  readonly parks: ReturnType<typeof parkRules>;
  readonly farmland: ReturnType<typeof farmRules>;

  // --- Dice ---
  /** The lots and the buildings themselves. */
  readonly rng: Rng;
  /** Parks roll their own dice, so another kind of park changes no building. */
  readonly green: Rng;
  /** And so does everything on the lots. */
  readonly dress: Rng;
  readonly mallDice: Rng;
  readonly hillDice: Rng;
  readonly fieldDice: Rng;
  readonly themeDice: Rng;

  // --- What comes out ---
  readonly lots = new PolyList();
  readonly lotBuilding: number[] = [];
  readonly lotPark: number[] = [];
  readonly lotPaths: number[] = [];
  readonly buildings: number[] = [];
  readonly kinds: number[] = [];
  readonly zones: number[] = [];
  /** Per building: its block. */
  readonly blockOf: number[] = [];
  readonly extras = new Extras();
  /** Buildings that could become a bank, a hospital, a store… */
  readonly candidates: Candidate[] = [];
  /** The hospitals that have a block of their own. */
  readonly wards: Candidate[] = [];
  /**
   * The designs of the two buildings before this one, the newest first. It goes on from block to block. Written by whatever puts a building
   * down: `build` in `house.ts` and `raiseOn` here. Read by `build`, so there are never three the same in a row, and by the landmark of a
   * district in `whole.ts`.
   */
  last: [number, number] = [-1, -1];

  readonly overhead: ReturnType<typeof overheadOf>;

  constructor(
    readonly settings: Settings,
    readonly plan: Plan,
    readonly ground: Ground,
    readonly terrain: Terrain,
    readonly seed: number,
    readonly pavement: number,
  ) {
    const part = (name: string) => numberOf(settings, name) / 100;
    const apart = [PARKS, AIRPORT, ULTRA];
    this.rules = ZONES.map((_, z) => (apart.includes(z) ? null : rulesFor(settings, z)));
    this.alley = numberOf(settings, "alley-width");
    this.skyline = part("skyline");
    this.tall = plan.index === 0 ? 1 : part("small-island-height");
    this.middle = Math.max(0.12, Math.sqrt(part("downtown-share")));
    this.variety = part("building-variety");
    this.yardThings = part("yard-things");
    this.alleyDirt = part("alley-rubbish");
    this.malls = this.variety > 0 ? part("car-park-shops") : 0;
    this.hillWoods = numberOf(settings, "hill-woods");
    this.parks = parkRules(settings);
    this.farmland = farmRules(settings);
    this.rng = this.dice(40);
    this.green = this.dice(41);
    this.dress = this.dice(42);
    this.mallDice = this.dice(45);
    this.hillDice = this.dice(50);
    this.fieldDice = this.dice(51);
    this.themeDice = this.dice(53);
    this.overhead = overheadOf(ground.transit);
  }

  /** Dice for one thing on this island. Each `what` is used once. */
  dice(what: number): Rng {
    return new Rng(this.seed, what, this.plan.index);
  }
  /** Dice for one thing on one block. */
  diceOn(what: number, b: number): Rng {
    return new Rng(this.seed, what, this.plan.index * 1000 + b);
  }

  /** A number of a building: see `BUILDING`. */
  at(building: number, k: number): number {
    return this.buildings[building * BUILDING_STRIDE + k] as number;
  }

  addLot(lot: Poly, zone: number, building: number, park: number, firstPath: number) {
    this.lots.push(lot, zone);
    this.lotBuilding.push(building);
    this.lotPark.push(park);
    this.lotPaths.push(firstPath, this.extras.pathCount);
  }

  /** For whoever lays out a whole block: puts a building on it, unless the railway turns round over that spot. */
  raiseOn({ b, zone }: Site): Raise {
    return (x, y, ux, uy, width, depth, height, design) => {
      if (this.overhead.over(x, y, ux, uy, width, depth)) return;
      this.buildings.push(x, y, ux, uy, width, depth, height, this.dress.next(), 0);
      const kind = DESIGNS.findIndex((d) => d.name === design);
      this.kinds.push(kind);
      this.last = [kind, this.last[0]];
      this.zones.push(zone);
      this.blockOf.push(b);
    };
  }

  /** The land of a block, without its pavement. */
  landOf(b: number): Poly {
    const { blocks } = this.ground;
    const zone = blocks.kind[b] as number;
    return inset(polyAt(blocks, b), (tag) => pavementOf(tag, this.pavement, zone));
  }

  /** Does the ground climb more than a few metres from one end of this land to the other? */
  tilted(land: Poly): boolean {
    if (!this.plan.hill) return false;
    const heights = land.x.map((x, i) => heightAt(this.terrain, x, land.y[i] as number));
    return Math.max(...heights) - Math.min(...heights) > 4;
  }
}
