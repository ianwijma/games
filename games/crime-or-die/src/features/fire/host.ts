/** What they set on fire that burns on by itself. Somebody who burns, and the end of a flamethrower's flame: `room/hear/fight.ts`. */
import type { Handlers } from "../../room/handler";

export const FIRES = {
  light(host, v, r) {
    const { town } = host;
    const k = v.near.kerbs.find((o) => o.key === r[1] && o.what === "tree");
    if (k) town.systems.fire.light(k);
  },
} satisfies Partial<Handlers>;
