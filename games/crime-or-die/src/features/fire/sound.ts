/** Water out of the closest hose of the fire brigade. The fire itself is in `sound/hums/fire.ts`, with all else that burns. */
import { hearFrom } from "../../sound/around";
import type { Hear } from "../../sound/mixer";
import type { Hum } from "../../sound/part";

/** Metres from where it can be heard. */
const REACH = 42;

export const hoses = (): Hum => ({
  listen({ world, here, all }) {
    let wet: Hear | null = null;
    for (const { line, spray } of world.town.systems.fire.hosesFor(world)) {
      const end = line.at(-1);
      const how = spray && end ? hearFrom(here, end, REACH, 0.9, true) : null;
      if (how && (how.loud ?? 0) > (wet?.loud ?? 0)) wet = how;
    }
    if (wet) all.set("hose", { ...wet, name: "wash", rate: 1.5 });
  },
});
