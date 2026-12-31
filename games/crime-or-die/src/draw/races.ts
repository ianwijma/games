/** A boat race on the water: the ring and the line where it begins, the way round the next buoy, and an arrow to it. */
import type { World } from "../play/world";
import type { Mark } from "./minimap";
import { FOE, LIGHT, NEXT } from "./racecolours";

/** What both maps point out of it: the buoys, the next one, and who they race against. */
export function raceMarks(world: World): (Mark & { name: string })[] {
  const { race, town } = world;
  const { course } = town.systems.races;
  if (!course) return [];
  if (!race?.mine || race.phase === "over") {
    const asks = race?.phase === "asks" && !race.mine;
    return asks ? [{ ...course.start, colour: NEXT, kind: "goal", name: "Boat race" }] : [];
  }
  const out: (Mark & { name: string })[] = [];
  for (const id of race.foes) {
    const car = town.numbered(id);
    if (car) out.push({ x: car.x, y: car.y, colour: FOE, kind: "ship", name: "Rival" });
  }
  const next = world.nextMark;
  if (next) out.push({ x: next.x, y: next.y, colour: NEXT, kind: "goal", name: "Next buoy" });
  return out;
}
/** The line where a race begins, for the big map and for who sails close by. */
export const startMark = (world: World): (Mark & { name: string })[] => {
  const { course } = world.town.systems.races;
  return course ? [{ ...course.start, colour: LIGHT, kind: "ring", name: "Boat races" }] : [];
};
