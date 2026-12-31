/**
 * What there is to hear for as long as it goes on: engines, tyres, sirens, fire, the rain, and the place itself. As `ears.ts` it
 * only looks at what the page shows already.
 *
 * What can be heard is in the parts, in `hums/`. Their order is in `parts.ts`.
 */
import type { World } from "../play/world";
import { hereOf, type SkyNow } from "./around";
import type { Mate } from "./mate";
import type { Keeps, Speaker } from "./mixer";
import { HUMS } from "./parts";

export { abandons } from "./hums/horns";

export class Hums {
  private readonly ids = new WeakMap<object, string>();
  private last = 0;
  private now = 0;
  private readonly parts = HUMS.map((make) => make());

  constructor(
    private readonly out: Speaker,
    private readonly dice: () => number = Math.random,
  ) {}

  private readonly idOf = (o: object): string => {
    let id = this.ids.get(o);
    if (!id) {
      id = `${++this.last}`;
      this.ids.set(o, id);
    }
    return id;
  };

  /** What goes on now. `dt`: seconds since the last time. */
  listen(world: World, sky: SkyNow, dt: number, mates: readonly Mate[] = []) {
    this.now += dt;
    const all = new Map<string, Keeps>();
    const { now, out, dice, idOf } = this;
    const at = { world, here: hereOf(world), sky, dt, now, out, dice, mates, all, idOf };
    for (const part of this.parts) part.listen(at);
    this.out.keep(all);
  }
}
