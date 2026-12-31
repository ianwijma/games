/**
 * Fog on the sea, with hardly any wind: a guest takes a boat out there with the owner of the room on board, lies still and sails a
 * bend. Then the fog lifts and it blows harder, and the same boat goes further up and down on the waves.
 */
import type { Scene } from "../kit";
import { boatAt, CALM, harbourOf, jumps, own, takes } from "./hands";

export const FOG: Scene = {
  name: "water/fog",
  players: 2,
  world: { ...CALM, weather: "fog" },
  from: harbourOf,
  play(on, { courseOf, speedOf, waterOf, withQuays }) {
    // Where the races begin it is open sea, so no land takes the waves away.
    const course = courseOf(withQuays(on.city));
    if (!course) throw new Error("No open sea in this city");
    const { start, dx, dy } = course;
    const way = Math.atan2(dy, dx);
    takes(on, 1, boatAt(on, "splashback", start, way));
    on.put(0, start.x, start.y);
    on.run(0.3);
    on.does(0, "Ride along in Splashback");
    on.run(0.2);
    const boat = own(on, 1);
    on.sure("they float", waterOf(on.town).wet(boat.x, boat.y));

    /** Metres between the lowest and the highest that it lies, with the engine off. */
    const swings = () => {
      jumps(on, 1, start, way);
      let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
      on.run(2, () => {
        const z = boat.float?.z ?? 0;
        [low, high] = [Math.min(low, z), Math.max(high, z)];
      });
      return high - low;
    };
    const calm = swings();
    on.wish(1, { gas: 1, turn: 0.7 });
    on.run(1);
    on.sure("they sail", speedOf(boat) > 2);
    on.wish(1);

    on.weather("clear");
    // Until both pages heard of it and had a picture of that sky.
    on.run(0.5);
    const rough = swings();
    on.sure(
      `${calm.toFixed(3)} metres up and down in the fog, ${rough.toFixed(3)} after it`,
      rough > calm * 1.2 && calm > 0,
    );
  },
};
