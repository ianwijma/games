/** For the tests that really sail a race, `sailing*.test.ts`: a small city with its course, and somebody in the ring who knows the way. */
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN } from "../../play/testspot";
import type { Wish } from "../../play/world";
import { courseOf } from "./rules-course";
import type { Course } from "./types";

/** A city for one test file: call it once, at the top. */
export function sailingIn() {
  const city: City = withQuays(makeCity({ ...defaults(), ...PLAIN }));
  const course = courseOf(city) as Course;

  /** Somebody at the wheel of this boat, in the middle of the ring, with its bow along the lap. */
  function inRing(name = "tunnel-vision") {
    const own = policeTown(city, course.start);
    const { me, hero, town, run } = own;
    const { start, dx, dy } = course;
    const boat = town.free(
      vehicleOf(name),
      [200, 60, 50],
      0.4,
      start.x,
      start.y,
      Math.atan2(dy, dx),
    );
    Object.assign(boat, { driven: false, h: -1.1 });
    hero.car = boat;
    run(0.3);
    const { races } = town.systems;
    /** The thumb of somebody who knows the way: past every buoy on the outside, at so much gas. */
    const sails = (push = 1): Partial<Wish> => {
      const next = me.nextMark;
      if (!next) return {};
      const off = next.outside < 100 ? 0 : 10;
      const goal = { x: next.x + next.ux * off, y: next.y + next.uy * off };
      return { push, toward: Math.atan2(goal.y - boat.y, goal.x - boat.x) };
    };
    /** Until they are there, or for so many seconds. Gives back how it ended. */
    const race = (seconds: number, push = 1) => {
      for (let t = 0; t < seconds && !me.race?.end; t += 0.1) run(0.1, sails(push));
      return me.race?.end ?? null;
    };
    const foes = () => (me.race?.foes ?? []).map((id) => town.numbered(id) as Loose);
    return { ...own, boat, races, race, foes, sails };
  }
  return { course, inRing };
}
