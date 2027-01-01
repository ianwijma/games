/** The helicopter of the police, or of the army. The loops themselves are in `sound/motors.ts`. */
import { hearFrom } from "../../sound/around";
import type { Hum } from "../../sound/part";

/** Metres from where it can be heard. */
const FAR = 150;

export const rotor = (): Hum => ({
  listen({ world, here, all }) {
    const { flying } = world.town.systems.helicopters;
    const air = flying && hearFrom(here, flying, FAR);
    if (!flying || !air) return;
    const name = flying.army ? "gunship" : "rotor";
    all.set("rotor", { ...air, name, rate: flying.falls ? 0.7 : 1 });
    if (flying.falls) all.set("falls", { ...air, name: "nitro", rate: 0.6 });
  },
});
