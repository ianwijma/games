/** A boat race on the small and the big map. */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { FOE, LIGHT, NEXT } from "./draw-colours";

/** The line where a race begins, for the big map and for who sails close by. */
export const start = {
  id: "race start",
  spots: (world): Pin[] => {
    const { course } = world.town.systems.races;
    return course ? [{ ...course.start, colour: LIGHT, kind: "ring", name: "Boat races" }] : [];
  },
  small: { shows: "near", free: true },
  big: { shows: "still" },
} satisfies MarkPart;

/** What both maps point out of it: who they race against, and the next buoy. Or where one is that asks who comes along. */
export const race = {
  id: "race",
  spots: (world): Pin[] => {
    const { race, town } = world;
    const { course } = town.systems.races;
    if (!course) return [];
    if (!race?.mine || race.phase === "over") {
      const asks = race?.phase === "asks" && !race.mine;
      return asks ? [{ ...course.start, colour: NEXT, kind: "goal", name: "Boat race" }] : [];
    }
    const out: Pin[] = [];
    for (const id of race.foes) {
      const car = town.numbered(id);
      if (car) out.push({ x: car.x, y: car.y, colour: FOE, kind: "ship", name: "Rival" });
    }
    const next = world.nextMark;
    if (next) out.push({ x: next.x, y: next.y, colour: NEXT, kind: "goal", name: "Next buoy" });
    return out;
  },
  small: { shows: "all" },
  big: { shows: "all" },
} satisfies MarkPart;
