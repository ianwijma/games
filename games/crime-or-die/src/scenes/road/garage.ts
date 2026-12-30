/**
 * Garage and tuning: a guest buys a car in the safehouse and builds nitro and tyres into it, gets in on the street and burns the
 * nitro, drives up a ramp in a car park, and goes through the wall of its roof. A friend looks on, and rides along at the end.
 */
import type { TeamGarage } from "../door";
import { type Door, EMPTY, PLAIN, type Scene, type Stage } from "../kit";
import { goes, wheelOf } from "./moves";

const COLOUR = [40, 40, 200] as const;

/**
 * What the rules of the game do with a deal (`garage` in `room/game.ts`), because there is no game round the room of a scene: the
 * town asks, the garage of the team changes, and a car that was bought by day is sent out. `indoors/night` has the real one.
 */
function settles(on: Stage, { costOf, dealt }: Door, before: TeamGarage) {
  const { live, pages } = on.room;
  let [places, paid] = [before, 0];
  for (const { by, place, deal } of live.deals.splice(0)) {
    const next = dealt(places, place, deal, true, COLOUR);
    on.sure(`the garage agrees to ${deal.what}`, next !== null);
    if (!next) continue;
    paid += costOf(places, place, deal);
    const [old, own] = [places[place], next[place]];
    places = next;
    if (own?.stands === "out" && old?.stands !== "out") live.sendsOut(place, own, by);
  }
  live.town.garage = { places, day: true };
  for (const { mirror } of pages) {
    mirror.garage = { places, day: true };
    mirror.wallet = (mirror.wallet ?? 0) - paid;
  }
  return places;
}

export const GARAGE: Scene = {
  name: "road/garage",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: (city, { denDoor, densOf }) => {
    const [den] = densOf(city);
    if (!den) throw new Error("No safehouse");
    const [x, y] = denDoor(den, 3);
    return { x, y };
  },
  play(on, door) {
    const { badgeOf, beforeBay, carParks, densOf, noGarage, speedOf } = door;
    const [den] = densOf(on.city);
    if (!den) return;
    const me = on.me(1);
    const { pages, live } = on.room;
    for (const { mirror } of pages) mirror.wallet = 500;
    let garage = settles(on, door, noGarage());
    me.comeHome(den, 0, false);
    on.run(0.4);
    const [bx, by] = beforeBay(den, 1);
    on.put(1, bx, by);
    on.run(0.2);

    // With $500 the team cannot pay for a car, and then nobody asks for one either.
    const dear = me.offer()?.goods.findIndex((g) => g.name === "Thrumm") ?? -1;
    on.sure("they do not get a car they cannot pay for", dear >= 0 && !me.buy(dear));
    on.run(0.2);
    on.sure("nobody asked for it", live.deals.length === 0);
    for (const { mirror } of pages) mirror.wallet = 20_000;

    // By day it stands outside at once. What is built in after that is in it where it stands.
    for (const name of ["Thrumm", "Nitro", "Tyres"]) {
      const goods = me.offer()?.goods ?? [];
      const n = goods.findIndex((g) => g.name === name);
      on.sure(`the garage sells ${name}`, n >= 0);
      on.sure(`they can pay for ${name}`, me.buy(n));
      on.run(0.3);
      garage = settles(on, door, garage);
    }
    on.sure("both parts are in it", garage[1]?.tune?.nitro === 1 && garage[1]?.tune?.tyres === 1);
    on.sure("the team paid", (on.page(1).mirror.wallet ?? 0) < 20_000);
    const own = on.town.loose.find((c) => c.from === badgeOf(1));
    on.sure("it waits on the street", own !== undefined);
    if (!own) return;
    const [c, s] = [Math.cos(own.dir), Math.sin(own.dir)];
    me.arrive(own.x + s * (own.wide / 2 + 0.6), own.y - c * (own.wide / 2 + 0.6));
    on.put(0, own.x - s * (own.wide / 2 + 0.6), own.y + c * (own.wide / 2 + 0.6));
    on.run(0.6);
    on.does(1, "Get in your Thrumm");
    on.run(0.2);
    on.does(0, "Ride along in Thrumm");
    const car = wheelOf(on, 1);

    // Up the first ramp of a car park with nitro, and round the corner at its end.
    const [park] = carParks(me).filter((g) => g.floors <= 3);
    if (!park) throw new Error("No car park");
    const { ux, uy } = park.house;
    const along = Math.atan2(uy, ux);
    const [rx, ry] = park.toMap(park.a0 - 2.5, park.strip + 3.5);
    goes(car, rx, ry, along, 6);
    on.wish(1, { gas: 1, special: true });
    on.run(0.5);
    on.sure("the nitro burns", me.nitro?.burns === true && own.burst === true);
    on.wish(1, { gas: 0.5 });
    on.until("they are on the next floor", 4, () => car.h > park.storey - 0.2);
    on.wish(1, { brake: 1, turn: -1 });
    on.run(0.4);
    on.sure("the brake ends the nitro", me.nitro?.burns === false);

    // From the roof through its low wall, and down to the street.
    const high = park.floors * park.storey;
    const [wx, wy] = park.toMap(12, 8.4);
    goes(car, wx, wy, along + Math.PI, 17);
    car.h = high;
    on.wish(1);
    on.until("they fall", 2, () => car.h < high - 1);
    on.until("they land", 3, () => car.h < 0.3);
    on.run(0.3);
    on.sure("that hurts the car", own.damage > 9);
    on.sure("and they are out of the building", park.toPlan(car.x, car.y)[0] < 0);
    on.until("it slows down", 1, () => speedOf(car) < 12);
  },
};
