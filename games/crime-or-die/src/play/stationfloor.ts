/**
 * A station for officers who come down after somebody (row 564): the same as `floor.ts` is for a shop. It has stairs, so what they
 * see and where they walk depends on how high they are. No screen.
 */
import type { StationThing } from "../map/types";
import type { Door, Premises, Spot } from "./premises";
import { CELL, type StationPlan, type Spot as Step } from "./stationplan";
import type { Stand } from "./stationwalk";

/** What nobody sees through, or over. */
export const TALL: ReadonlySet<StationThing["kind"]> = new Set([
  "column",
  "pylon",
  "kiosk",
  "machine",
  "board",
  "coach",
  "wagon",
]);
/** Metres between two looks at the floor, for who looks and for who walks. */
const [LOOK, PACE] = [0.35, 0.3];
/** Spots they skip at most when nothing is in between, and how often on one way. The rest they do later. */
const [SKIP, TURNS] = [9, 4];
/** Metres they can stand higher or lower than somebody and still be on the same floor, and than a spot and still be on it. */
const [LEVEL, SAME] = [1.2, 0.4];
/** Metres from a spot at which somebody is still in the station. */
const NEAR = 1.5;
/** How often they look somewhere else than on a platform. */
const ELSEWHERE = 0.2;

export class StationFloor implements Premises {
  /** Further than in a shop: a platform is long, and there is little on it. */
  readonly sight = 42;
  readonly corners = 8;
  /** Below the street only who is there sees anything of it. */
  readonly level: number;
  constructor(
    /** The number of it: see `hallId`. */
    readonly id: number,
    readonly plan: StationPlan,
    deep: boolean,
    /** How high the street is there. */
    private readonly street: (x: number, y: number) => number,
  ) {
    this.level = deep ? -1 : 0;
  }

  /** Counted from the sea. */
  private high({ x, y, h, low }: Spot): number {
    return (h ?? low ?? 0) + this.street(x, y);
  }
  private spotOf({ x, y, at }: Pick<Step, "x" | "y" | "at">): Spot {
    return { x, y, h: at.z - this.street(x, y) };
  }
  private standAt(from: Spot): Stand {
    const z = this.high(from);
    const n = this.plan.at(from.x, from.y, z);
    return this.plan.spots[n]?.at ?? { on: { kind: "street" }, z };
  }

  /** Along the floor, up and down the stairs and over the rails. Behind a pillar or a train nobody sees them. */
  clear(from: Spot, to: Spot): boolean {
    const { walk } = this.plan;
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const [c, s] = [(to.x - from.x) / (far || 1), (to.y - from.y) / (far || 1)];
    let at = this.standAt(from);
    for (let d = LOOK; d < far; d += LOOK) {
      const [x, y] = [from.x + c * d, from.y + s * d];
      const next = walk.under(x, y, at);
      if (!next || next.on.kind === "street" || walk.stands(x, y, next.z, TALL)) return false;
      at = next;
    }
    // Between the rails they stand a bit lower.
    return Math.abs(at.z - this.high(to)) < LEVEL;
  }
  passes(from: Spot, to: Spot): boolean {
    return this.walks(this.standAt(from), from, to) !== null;
  }
  /** What is under them at the end of a straight line, when they can walk it. */
  private walks(from: Stand, p: Spot, q: Spot): Stand | null {
    const parts = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / PACE));
    let at = from;
    for (let k = 1; k <= parts; k++) {
      const [x, y] = [p.x + ((q.x - p.x) * k) / parts, p.y + ((q.y - p.y) * k) / parts];
      const next = this.plan.walk.fits(x, y, at);
      if (!next || next.on.kind === "street" || next.on.kind === "rails") return null;
      at = next;
    }
    return at;
  }

  /** The way out that is closest to walk to, with the spot on the street right behind it. */
  door(at: Spot): Door {
    const { plan } = this;
    const here = plan.nearest(at.x, at.y, this.high(at));
    const far = (exit: number): number => {
      const { x, y } = plan.spots[exit] as Step;
      const { way, long } = plan.wayOut(exit);
      const walks = here >= 0 && way[here] !== -1;
      // From somewhere else on the street: as the crow flies.
      return walks ? (long[here] as number) * CELL : 1000 + Math.hypot(x - at.x, y - at.y);
    };
    const best = plan.exits.reduce((a, b) => (far(b) < far(a) ? b : a), plan.exits[0] ?? 0);
    const own = plan.spots[best] as Step;
    const { x, y } = own.out ?? own;
    return { x: (own.x + x) / 2, y: (own.y + y) / 2, out: { x, y }, in: this.spotOf(own) };
  }
  holds(at: Spot): boolean {
    return this.plan.nearest(at.x, at.y, this.high(at), NEAR) >= 0;
  }

  way(from: Spot, to: Spot): Spot[] {
    const { plan } = this;
    const [a, b] = [from, to].map((p) => plan.nearest(p.x, p.y, this.high(p))) as [number, number];
    if (a < 0 || b < 0) return [];
    const { way } = plan.routeTo(b, a);
    if (way[a] === -1) return [];
    const all: Step[] = [];
    for (let n = a; n !== b; ) {
      n = way[n] as number;
      all.push(plan.spots[n] as Step);
    }
    const { on } = (plan.spots[a] as Step).at;
    const start = { x: from.x, y: from.y, at: { on, z: this.high(from) } };
    return this.straight(start, all).map((s) => this.spotOf(s));
  }
  /** Straight on where nothing is in between, and not along the squares. */
  private straight(from: Pick<Step, "x" | "y" | "at">, line: readonly Step[]): Step[] {
    const out: Step[] = [];
    let [here, k] = [from, 0];
    for (let turn = 0; turn < TURNS && k < line.length; turn++) {
      let next = Math.min(k + SKIP, line.length - 1);
      const { x, y, at } = here;
      // Up on the stairs they are over that spot, and not on it.
      const leads = (to: Step): boolean => {
        const end = this.walks(at, { x, y }, { x: to.x, y: to.y });
        return end !== null && Math.abs(end.z - to.at.z) < SAME;
      };
      while (next > k && !leads(line[next] as Step)) next--;
      const goal = line[next] as Step;
      out.push(goal);
      [here, k] = [goal, next + 1];
    }
    return [...out, ...line.slice(k)];
  }
  private platforms: Step[] | null = null;
  /** Mostly on a platform, because whoever wants to get away takes a train. */
  corner(dice: number): Spot {
    const { spots } = this.plan;
    this.platforms ??= spots.filter(
      ({ at: { on } }) => on.kind === "floor" && on.station.floors[on.floor]?.kind === "platform",
    );
    const part = dice < ELSEWHERE ? dice / ELSEWHERE : (dice - ELSEWHERE) / (1 - ELSEWHERE);
    const all = dice < ELSEWHERE || this.platforms.length === 0 ? spots : this.platforms;
    return this.spotOf(all[Math.min(all.length - 1, Math.floor(part * all.length))] as Step);
  }
  lands(at: Spot): number {
    const { x, y } = at;
    const z = this.high(at);
    const own = this.plan.spots[this.plan.nearest(x, y, z, NEAR)];
    if (!own) return at.low ?? 0;
    // From as high as they are, just as `walks` does it, or their feet go another way than their plan.
    const under = this.plan.walk.under(x, y, { on: own.at.on, z });
    const isFloor = under && under.on.kind !== "street" && under.on.kind !== "rails";
    return (isFloor ? under : own.at).z - this.street(x, y);
  }
}
