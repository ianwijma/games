/**
 * Taking a free sample (feedback 358): one bite from every stand, and a while later another one. As long as somebody stands behind it.
 * Every page knows this about its own player. Where the stands are is in `shops/samples.ts`. No screen.
 */
import type { Inside } from "../shops/inside";
import type { Goods } from "../shops/kinds";
import type { Point } from "../shops/layout";
import { stuffKey } from "../shops/pieces";
import { type Tasting, tastingsOf } from "../shops/samples";

/** Metres from where somebody takes one, and how far whoever hands them out can be from their place. */
const [REACH, THERE] = [1.5, 1];
/** Seconds until whoever stands there gives them another one. */
export const AGAIN = 60;

export class Samples {
  /** Until when every stand has nothing for them, by its name. */
  private readonly until = new Map<string, number>();

  /** The stand they are at, with somebody behind it. Null: there is none, or it broke. */
  private at(inside: Inside, p: Point, taken: ReadonlySet<string>): Tasting | null {
    const near = ({ take }: Tasting) => Math.hypot(p.a - take.a, p.b - take.b) < REACH;
    const stand = tastingsOf(inside.room).find(near);
    if (!stand || taken.has(this.keyOf(inside, stand))) return null;
    const works = inside.people.some(
      (o) =>
        o.post === stand.serve &&
        !o.gone &&
        o.down <= 0 &&
        o.rush <= 0 &&
        // Not while they stand there frozen, hit somebody or have their hands up.
        !o.nerve &&
        !o.up &&
        Math.hypot(o.a - stand.serve.a, o.b - stand.serve.b) < THERE,
    );
    return works ? stand : null;
  }
  private keyOf({ unit }: Inside, { rect }: Tasting): string {
    return stuffKey(unit, unit, rect);
  }
  /** What there is to take where they stand. Null: this is no such stand. */
  offer(inside: Inside, p: Point, taken: ReadonlySet<string>, now: number): Goods | null {
    const stand = this.at(inside, p, taken);
    const { samples = [] } = inside.unit.kind;
    const name = samples[Math.floor((stand?.dice ?? 0) * samples.length)];
    if (!stand || !name) return null;
    const waits = Math.ceil((this.until.get(this.keyOf(inside, stand)) ?? 0) - now);
    const later = waits > 0 && { soon: true, tells: `One each. Another one in ${waits} s` };
    return { name, price: 0, does: "snack", ...later };
  }
  /** They take it. */
  takes(inside: Inside, p: Point, taken: ReadonlySet<string>, now: number): boolean {
    const stand = this.at(inside, p, taken);
    if (stand) this.until.set(this.keyOf(inside, stand), now + AGAIN);
    return stand !== null;
  }
}
