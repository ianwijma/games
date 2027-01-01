/** Sirens, and what flies. */
import { ofPolice } from "../../play/policecars";
import { type Plane, planesAt } from "../../traffic/planes";
import { hearFrom } from "../around";
import type { SoundName } from "../bank";
import type { Hear } from "../mixer";
import type { Hum } from "../part";
import { LOOKS } from "./places";

/** Metres from where they can be heard. */
const REACH = { siren: 150, rotor: 150, jet: 420 } as const;

export const sirens = (): Hum => ({
  listen({ world, here, all }) {
    const { town, flow, loose, hero } = world;
    const best = new Map<SoundName, Hear>();
    const hears = (name: SoundName, o: { x: number; y: number }) => {
      const how = hearFrom(here, o, REACH.siren);
      if (how && (how.loud ?? 0) > (best.get(name)?.loud ?? 0)) best.set(name, how);
    };
    const police = (o: { x: number; y: number }) =>
      hears(Math.hypot(o.x - hero.x, o.y - hero.y) < 32 ? "yelp" : "police", o);
    for (const c of loose) if (town.hasSiren(c)) police(c);
    for (const b of flow.bodies) {
      if (b.stop === null || !b.vehicle) continue;
      const { name } = b.vehicle;
      if (ofPolice(name)) police(b);
      else if (b.vehicle.drive === "ambulance") hears("ambulance", b);
      else if (b.vehicle.drive === "fire") hears("brigade", b);
    }
    // One of the two of the police is enough.
    if ((best.get("yelp")?.loud ?? 0) > 0) best.delete("police");
    for (const [name, how] of best) all.set(`siren:${name}`, { ...how, name });
  },
});
/** The helicopter of the police, or of the army. */
export const rotor = (): Hum => ({
  listen({ world, here, all }) {
    const { flying } = world.town;
    const air = flying && hearFrom(here, flying, REACH.rotor);
    if (!flying || !air) return;
    const name = flying.army ? "gunship" : "rotor";
    all.set("rotor", { ...air, name, rate: flying.falls ? 0.7 : 1 });
    if (flying.falls) all.set("falls", { ...air, name: "nitro", rate: 0.6 });
  },
});
export const jets = (): Hum => {
  let looked = Number.NEGATIVE_INFINITY;
  let planes: Plane[] = [];
  return {
    listen({ world, here, now, all }) {
      let [loud, jet] = [0, null as { x: number; y: number } | null];
      for (const p of planes) {
        const near = 1 - Math.hypot(p.x - here.x, p.y - here.y, p.z) / REACH.jet;
        if (near > loud) [loud, jet] = [near, p];
      }
      const how = jet && hearFrom(here, jet, REACH.jet);
      if (how) all.set("jet", { ...how, name: "jet", loud: loud ** 2 * (here.indoors ? 0.4 : 1) });
      // Only now, for the next time: so a plane is heard one look after it is there.
      if (now - looked <= LOOKS) return;
      looked = now;
      const [x, y, r] = [here.x, here.y, REACH.jet];
      planes = planesAt(world.flow.city, world.time, [x - r, y - r, x + r, y + r]).filter(
        (p) => p.what !== "parked" && p.what !== "push",
      );
    },
  };
};
