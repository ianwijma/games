/** The sailors of a container ship over the wire (feedback 338 to 340): the cheat that puts you there, what a friend sees, and a save. */
import { expect, test, vi } from "vitest";
import { type City, defaults, makeCity, withQuays } from "../map/index";
import { shipsOf, teleport } from "../play/places";
import type { Loose } from "../play/town";
import { isShip, SHIP } from "../play/vessel";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 0 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = withQuays(makeCity(settings));

/** Two players on the deck of the same ship, by the cheat. */
function open() {
  const room = new TestRoom(city, settings, 2, 0.12);
  room.run(2);
  const me = (n: number) => (room.pages[n] as Page).me;
  for (const n of [1, 0]) {
    const [first] = shipsOf(me(n)).places;
    expect(teleport(me(n), first?.id ?? "")).toBe(true);
    room.run(3);
  }
  const [ship, other] = [0, 1].map((n) => {
    const { x = 0, y = 0, h = 0 } = room.live.guests.get(`p${n}`)?.hero ?? {};
    return room.live.town.ships.under(x, y, h);
  });
  if (!ship || !isShip(ship.car)) throw new Error("No ship");
  expect(other).toBe(ship);
  return { room, me, ship, town: room.live.town };
}

test("the teleport puts both on the same deck, and both see the crew there", () => {
  const { room, me, ship, town } = open();
  for (const n of [0, 1]) {
    const { hero, town: own } = me(n);
    expect(own.ships.under(hero.x, hero.y, hero.h)).not.toBeNull();
    const guest = room.live.guests.get(`p${n}`)?.hero;
    expect(guest?.h).toBeCloseTo(SHIP.deck, 1);
  }
  const { armed, plain } = town.crews.on(ship.car as Loose);
  expect(armed.length).toBeGreaterThan(5);
  expect(plain.length).toBeGreaterThan(2);
  for (const n of [0, 1]) {
    const { hero, flow } = me(n);
    const { walkers } = flow.people;
    // A page only hears of who is close to its screen.
    const near = armed.filter((w) => Math.hypot(w.x - hero.x, w.y - hero.y) < 30);
    const seen = walkers.filter((w) => w.kind.name === "deckguard");
    expect(near.length).toBeGreaterThan(0);
    expect(seen.length).toBeGreaterThanOrEqual(near.length);
    for (const w of walkers) {
      expect(["deckguard", "sailor"]).toContain(w.kind.name);
      expect(w.low).toBeCloseTo(SHIP.deck, 0);
    }
  }
});

test("a save knows who is dead, and a ship that burns is empty before it explodes", () => {
  const { room, me, ship, town } = open();
  const car = ship.car as Loose;
  const { armed, plain } = town.crews.on(car);
  for (const w of armed.slice(0, 4)) Object.assign(w, { state: "lie", hurt: true });
  room.run(1);
  const dead = room.save().log.filter(([name]) => name.startsWith("crew:"));
  expect(dead).toHaveLength(4);
  Object.assign(car, { damage: 95, fuse: 25 });
  room.run(20);
  expect(town.crews.on(car)).toEqual({ armed: [], plain: [] });
  expect(plain.length).toBeGreaterThan(0);
  // On the page of a friend nobody walks about any more either.
  const left = me(1).flow.people.walkers.filter((w) => !w.hurt && w.state !== "lie");
  expect(left).toEqual([]);
  // From the save on, only those who were alive are on that ship.
  const saved = room.save();
  room.reload(saved);
  room.run(1);
  expect(room.live.town.stands.taken.has(dead[0]?.[0] ?? "")).toBe(true);
});
