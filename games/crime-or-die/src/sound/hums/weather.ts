/** Rain and wind. */
import { carOf } from "../../play/guest";
import type { Hum } from "../parts";
import { WINDOWS } from "./places";

/** How hard rain sounds on them, on the roof of a car, and on that of a building, where nothing is left above so many hertz. */
const RAIN = { open: 0.75, car: 0.6, house: { loud: 0.28, dull: 700 }, pours: 0.55 } as const;

/** Drops round them, or on the roof they sit under. */
export const rain = (): Hum => ({
  listen({ world, here, sky, all }) {
    const { hero, mess } = world;
    const much = sky.weather.rain;
    if (much < 0.02 || mess.place !== 0) return;
    const { family } = carOf(hero)?.vehicle ?? {};
    if (here.indoors) {
      const { loud, dull } = RAIN.house;
      all.set("rain", { name: "roof", loud: loud * much, dull });
      return;
    }
    if (family && family !== "bike" && family !== "boat") {
      all.set("rain", { name: "roof", loud: RAIN.car * (0.35 + 0.65 * much) });
      return;
    }
    all.set("rain", { name: "rain", loud: RAIN.open * (0.35 + 0.65 * much) });
    // When it pours there are more drops, and bigger ones: not the same drops, but louder.
    const more = (much - 0.5) * 2;
    if (more > 0) all.set("pours", { name: "rain", loud: RAIN.pours * more, rate: 0.74 });
  },
});
export const storm = (): Hum => ({
  listen({ world, here, sky, all }) {
    const { wind } = sky.weather;
    const blows = Math.min(1, Math.max(0, Math.hypot(wind[0], wind[1]) - 3) / 4);
    if (blows <= 0.02 || here.indoors) return;
    const loud = blows * (carOf(world.hero) !== null ? WINDOWS : 1);
    all.set("storm", { name: "wind", loud, rate: 0.9 + blows * 0.4 });
  },
});
