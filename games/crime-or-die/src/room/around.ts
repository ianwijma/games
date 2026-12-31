/**
 * Round one player, for as long as their message takes: what is close to them, and what they heard of before. The owner's device makes one
 * for every message, and hands it to all parts of that: see `parts.ts`.
 *
 * **What has looks comes with them only now and then,** or there would be no room for where everybody is. What was told is kept with the
 * player: `Visitor.told`.
 */
import { LOOKS, type Visitor } from "./visitor";
import type { Packed } from "./wire/near";

/** What comes with its looks, now and then. A list that is not in here has nothing to look like. */
type Looked = keyof typeof LOOKS;
/** How often something new comes with its looks, and after how many seconds again. */
const [TELL, AGAIN] = [3, 3];
/** Of so many things it is kept what was told. With more, what is not close any more is forgotten. */
const MOST_TOLD = 600;
/**
 * All of them are kept together, each by one number: from where on its list counts there, and which way. So two lists never meet. The
 * traffic and the people count together already: see `Host.handleOf`. `step` in `city.ts` forgets a car by the same number.
 */
const NUMBERED: Readonly<Record<Looked, readonly [from: number, way: 1 | -1]>> = {
  bodies: [0, 1],
  walkers: [0, 1],
  cars: [0, -1],
  rafts: [-100_000, -1],
  oil: [-200_000, -1],
};

type Spot = { x: number; y: number };

export class Around {
  /** What they look at: themselves, or the hook of a crane that they work. */
  readonly x: number;
  readonly y: number;
  /** Half of their picture. */
  private readonly w: number;
  private readonly h: number;
  /** All that came by in this message, and how many of each list can still come with their looks. */
  private readonly heard = new Set<number>();
  private readonly left = { ...LOOKS };

  constructor(
    private readonly v: Visitor,
    /** Seconds on the clock of the ticks. */
    private readonly now: number,
  ) {
    const { x, y } = v.focus();
    [this.x, this.y] = [x, y];
    [this.w, this.h] = v.see;
    v.shown.length = 0;
  }
  /** Whether something is in their picture, or at most so many metres outside of it. */
  inside(o: Spot, more: number): boolean {
    return Math.abs(o.x - this.x) < this.w + more && Math.abs(o.y - this.y) < this.h + more;
  }
  /** Those that are, the closest first, because not everything may fit. At most so many. */
  closest<T extends Spot>(all: readonly T[], more: number, most: number): T[] {
    const { x, y } = this;
    return all
      .filter((o) => this.inside(o, more))
      .map((o) => ({ o, far: (o.x - x) ** 2 + (o.y - y) ** 2 }))
      .sort((a, b) => a.far - b.far)
      .slice(0, most)
      .map(({ o }) => o);
  }
  /**
   * Whether the looks of something come along this time: number `index` in its list. `number` is its own there, and another one when it
   * looks different. Only so many at once, so there is room for where everybody is. `went` writes down which of them really went out.
   */
  looks(list: Looked, index: number, number: number): boolean {
    const { heard, left, now, v } = this;
    const [from, way] = NUMBERED[list];
    const key = from + way * number;
    heard.add(key);
    const old = v.told.get(key);
    if (left[list] <= 0 || (old && old.times >= TELL && now - old.at < AGAIN)) return false;
    left[list]--;
    v.shown.push({ list, index, key });
    return true;
  }
  /** Every part had its turn: what they heard of long ago and did not come by now is forgotten. */
  forgets() {
    const { told } = this.v;
    if (told.size <= MOST_TOLD) return;
    for (const key of told.keys()) if (!this.heard.has(key)) told.delete(key);
  }
  /** The message is made, with so many of each list. What did not fit was not told. */
  went(packed: Packed) {
    const { told, shown } = this.v;
    for (const { list, index, key } of shown) {
      if (index >= packed[list]) continue;
      told.set(key, { times: (told.get(key)?.times ?? 0) + 1, at: this.now });
    }
  }
}
