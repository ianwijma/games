/** What somebody hears who travels: the gong when they get on, and the rails under the train that they are in. */
import { changes } from "../../sound/ears/say";
import type { Hum } from "../../sound/part";

/** They get on a tram or a train. */
export const ride = changes(
  ({ travels }) => (travels?.now?.kind === "ride" ? travels.now.title : null),
  ({ out }, now, was) => {
    if (now !== was && now) out.play("gong");
  },
);

/** In a tram or a train. */
export const rails = (): Hum => {
  /** How fast the train they are in goes. */
  let ride = { x: 0, y: 0, v: 0 };
  return {
    listen({ world, dt, all }) {
      const { hero, travels } = world;
      const v = Math.min(40, Math.hypot(hero.x - ride.x, hero.y - ride.y) / Math.max(0.005, dt));
      const rides = travels?.now?.kind === "ride";
      const smooth = ride.v + (v - ride.v) * Math.min(1, dt * 3);
      ride = { x: hero.x, y: hero.y, v: rides ? smooth : 0 };
      if (!rides) return;
      const part = Math.min(1, ride.v / 22);
      const how = { rate: 0.45 + part * 0.8, dull: 1200 + part * 2500 };
      all.set("train", { name: "rails", loud: 0.25 + part * 0.75, ...how });
    },
  };
};
