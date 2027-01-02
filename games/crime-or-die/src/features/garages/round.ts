/**
 * The cars of the team in a round: who does something with one, which ones are wrecks now, where they were left, and where they are in the
 * evening and in the morning. The rules of a garage: `rules.ts`. Where a car stands in the city: `sendsOut` in `room/city.ts`.
 */
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { costOf, noGarage, STOCK } from "../../play/garage";
import { isDay } from "../../play/run";
import type { RoundPart } from "../../room/roundpart";
import { pays } from "../../room/run";
import { dealt, evening, left, lost, morning, readGarage } from "./rules";

export const GARAGE = {
  name: "garage",
  begins: noGarage,
  reads: readGarage,
  hears: (_own, { garage }) => garage,
  // Their own cars come along in the garage. From there they can go out. What is in there at night stays as it is: what is new can still go back.
  travels(garage, { run }) {
    const home = evening(garage);
    if (isDay(run)) return home;
    return garage.map((own, place) => (own?.stands === "in" ? own : (home[place] ?? null)));
  },
  tells(town, places, { run }) {
    town.garage = { places, day: isDay(run) };
  },

  dusk(head, ctx) {
    head.garage = evening(head.garage);
    ctx.emit({ k: "garage", garage: head.garage });
  },
  dawn(head, ctx) {
    head.garage = morning(head.garage);
    for (const [place, own] of head.garage.entries()) {
      if (own?.stands === "out") ctx.world.sendsOut(place, own);
    }
    ctx.emit({ k: "garage", garage: head.garage });
  },
  steps(head, ctx) {
    const { world: city, random } = ctx;
    const day = isDay(head.run);
    const before = head.garage;
    for (const { by, place, deal } of city.deals.splice(0)) {
      const who = city.guests.get(by);
      const { colours } = vehicleOf(STOCK[deal.stock]?.name ?? "");
      const [colour] = colours[random.int(colours.length)] ?? [[200, 200, 200] as Rgb];
      const next = dealt(head.garage, place, deal, day, colour);
      const price = costOf(head.garage, place, deal);
      if (!who || !next || !pays(head.run, who, price)) continue;
      const [old, own] = [head.garage[place], next[place]];
      head.garage = next;
      // A part for one that is out already gets built in where it is.
      if (own?.stands === "out" && old?.stands !== "out") city.sendsOut(place, own, by);
      if (price !== 0 && head.run) ctx.emit({ k: "run", run: head.run });
    }
    for (const [place, own] of head.garage.entries()) {
      if (own?.stands !== "out") continue;
      const car = city.ownCar(place);
      if (!car || car.damage >= 100) head.garage = lost(head.garage, place);
      // Everybody finds it back on the map, once it stands still somewhere else.
      else if (!city.town.driverOf(car) && Math.hypot(car.vx, car.vy) < 0.5) {
        const [x, y] = own.at ?? [Number.NaN, Number.NaN];
        const same = Math.hypot(car.x - x, car.y - y) < 4;
        if (!same) head.garage = left(head.garage, place, car.x, car.y);
      }
    }
    if (head.garage !== before) ctx.emit({ k: "garage", garage: head.garage });
  },
} satisfies RoundPart<"garage">;
