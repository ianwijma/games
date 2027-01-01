/**
 * The cars that somebody wants in a round: another list every morning, and another car when one of them is a wreck (row 135). What is on a
 * list and what it pays: `rules-wanted.ts`. Where a car is hidden in the city: `hides` in `room/city.ts`.
 */
import { drivable } from "../../map/farislands";
import { isDay } from "../../play/run";
import { NEW_LIST } from "../../room/clock";
import type { RoundPart } from "../../room/roundpart";
import { NOTHING_WANTED, picksOf, readWanted } from "./rules-wanted";
import type { WantedCar } from "./types";

export const WANTED = {
  name: "wanted",
  begins: () => NOTHING_WANTED,
  reads: readWanted,
  hears: (_own, { wanted }) => wanted,
  // Where the last ones were hidden says nothing about another city.
  travels: () => NOTHING_WANTED,
  tells(town, wanted) {
    town.systems.dealers.wanted = wanted;
  },

  /** `empty`: when the last car that somebody wanted was sold, on the clock of the city. The scenes know it by that name. */
  remembers: () => ({ empty: 0 }),
  steps(head, ctx, memory) {
    const { world: city, random } = ctx;
    const { dealers } = city.town.systems;
    const before = head.wanted;
    // What was sold in the last moment.
    head.wanted = dealers.wanted;
    const { run } = head;
    const dice = () => random.int(1_000_000) / 1_000_000;
    const empty = head.wanted.cars.every((c) => c.sold);
    if (!empty) memory.empty = city.time;
    const late = head.wanted.nr === 0 || city.time - memory.empty > NEW_LIST;
    const nr = run ? run.day : head.wanted.nr + (empty && late ? 1 : 0);
    if (nr !== head.wanted.nr && isDay(run)) {
      const picks = picksOf(drivable(city.city).length, dice);
      const cars = picks.flatMap(({ name, price, island }, k): WantedCar[] => {
        const spot = city.hides(k, name, island, dice);
        return spot ? [{ name, price, ...spot, sold: false }] : [];
      });
      head.wanted = { nr, cars };
      memory.empty = city.time;
    } else if (isDay(run)) {
      // One at a time: whoever drives one still has it, and nothing is hidden twice.
      const k = head.wanted.cars.findIndex((c, i) => !c.sold && city.hidden(i) === null);
      const lost = head.wanted.cars[k];
      const spot = lost && city.hides(k, lost.name, random.int(drivable(city.city).length), dice);
      if (lost && spot) {
        const cars = head.wanted.cars.map((c, i) => (i === k ? { ...c, ...spot } : c));
        head.wanted = { ...head.wanted, cars };
      }
    }
    dealers.wanted = head.wanted;
    if (head.wanted !== before) ctx.emit({ k: "wanted", wanted: head.wanted });
  },
} satisfies RoundPart<"wanted", { empty: number }>;
