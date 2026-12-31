/**
 * What there is to hear once: shots, blasts, crashes, somebody who shouts, and what happens to whoever plays. It only looks at
 * what the page shows already, so nothing of it goes over the wire and no rule knows of it. What goes on and on is in `hums.ts`.
 *
 * What can be heard is in the parts, in `ears/`. Their order is in `parts.ts`.
 */
import type { DayNow } from "../play/daynow";
import type { World } from "../play/world";
import { hereOf, type SkyNow } from "./around";
import type { Speaker } from "./mixer";
import { EARS } from "./parts";

export class Ears {
  private first = true;
  private now = 0;
  private readonly parts = EARS.map((make) => make());

  constructor(
    private readonly out: Speaker,
    /** Nobody plays by this, so it may throw real dice. */
    private readonly dice: () => number = Math.random,
  ) {}

  /** One picture later. `dt`: seconds since the last one. */
  listen(world: World, sky: SkyNow, dt: number, day: DayNow | null = null) {
    this.now += dt;
    const { first, now, out, dice } = this;
    const at = { world, here: hereOf(world), sky, dt, now, out, dice, first, day };
    for (const part of this.parts) part.listen(at);
    this.first = false;
  }
}
