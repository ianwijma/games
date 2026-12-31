/**
 * Where no fence can stand: on a bridge, and across a road (feedback 281). The map draws one along a whole river, also where a
 * bridge goes over it, and one round an airport that knows nothing of the road into it. Looked up while the game runs and not
 * in the map itself, so it is right in a city from before this as well.
 */
import type { Finder } from "../map/finder";
import { type City, WATER_STRIDE } from "../map/types";
import { Decks } from "./decks";
import { Roads } from "./roads";

/**
 * Metres past its side that something is really on the road. When it hardly crosses that, it has to be further in: a barrier along
 * a road is fine.
 */
const [ON, IN, CROSSES] = [0.4, 2, 0.5];
/** Metres from the edge of a river or a cutting in which a fence keeps cars out of it. That one stays. */
const EDGE = 3.5;
/** Metres round a spot in which the middle of a road can lie that it is on. */
const ROUND = 30;

export class Clearways {
  private readonly roads: Roads;
  private readonly decks: Decks;
  constructor(
    private readonly city: City,
    private readonly finder: Finder,
  ) {
    this.roads = new Roads(city);
    this.decks = new Decks(city);
  }
  /** Whether a fence that runs this way is in the way there. */
  at(x: number, y: number, dx: number, dy: number): boolean {
    if (this.decks.over(x, y)) return true;
    // A block ends at the street.
    if (this.finder.blockAt(x, y)) return false;
    const over = this.roads.stretchesIn(x - ROUND, y - ROUND, x + ROUND, y + ROUND).some((s) => {
      // One on legs goes over it.
      if (s.deck) return false;
      const { s: at, off } = s.line.nearest(x, y);
      if (off > s.half - ON) return false;
      const [wx, wy] = s.line.way(at);
      return off < s.half - IN || Math.abs(dx * wy - dy * wx) > CROSSES;
    });
    return over && !this.atWater(x, y);
  }
  /** Right beside a river, a storm channel or the cutting of the railway. */
  private atWater(x: number, y: number): boolean {
    return this.city.islands.some(({ waters }) =>
      waters.some(({ line }) => {
        for (let i = 0; i + WATER_STRIDE + 2 < line.length; i += WATER_STRIDE) {
          const at = (k: number) => line[i + k] as number;
          const [ax, ay, wide] = [at(0), at(1), at(2)];
          const [ex, ey] = [at(WATER_STRIDE) - ax, at(WATER_STRIDE + 1) - ay];
          const t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1);
          const on = Math.max(0, Math.min(1, t));
          const half = wide + (at(WATER_STRIDE + 2) - wide) * on;
          if (Math.hypot(x - ax - ex * on, y - ay - ey * on) < half + EDGE) return true;
        }
        return false;
      }),
    );
  }
}
