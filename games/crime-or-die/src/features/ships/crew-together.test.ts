/** The sailors of a container ship over the wire (feedback 338 to 340): the cheat that puts you there, what a friend sees, and a save. */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { shipsOf, teleport } from "../../play/places";
import { isShip, SHIP } from "../../play/vessel";
import { type Page, TestRoom } from "../../room/testroom";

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
    return room.live.town.systems.ships.under(x, y, h);
  });
  if (!ship || !isShip(ship.car)) throw new Error("No ship");
  expect(other).toBe(ship);
  return { room, me, ship, town: room.live.town };
}

test("the teleport puts both on the same deck, and both see the crew there", () => {
  const { room, me, ship, town } = open();
  for (const n of [0, 1]) {
    const { hero, town: own } = me(n);
    expect(own.systems.ships.under(hero.x, hero.y, hero.h)).not.toBeNull();
    const guest = room.live.guests.get(`p${n}`)?.hero;
    expect(guest?.h).toBeCloseTo(SHIP.deck, 1);
  }
  const { armed, plain } = town.systems.ships.crews.on(ship.car as Loose);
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

test("bodies, fires and what lies on deck go along with the ship (feedback 341)", () => {
  const { room, me, ship, town } = open();
  const { armed } = town.systems.ships.crews.on(ship.car as Loose);
  const { hero, flow } = me(0);
  const [guard] = armed
    .filter((w) => w.state !== "fly")
    .sort(
      (p, q) => Math.hypot(p.x - hero.x, p.y - hero.y) - Math.hypot(q.x - hero.x, q.y - hero.y),
    );
  if (!guard) throw new Error("Nobody is there");
  // Shot: he falls over, and lies there.
  Object.assign(guard, { state: "fly", hurt: true, vx: 1.5, vy: 0, vz: 1.5 });
  room.run(9);
  expect(guard.state).toBe("lie");
  const seen = flow.people.walkers.find((w) => w.state === "lie");
  const rest = flow.people.walkers.map((w) => `${w.kind.name} ${w.state}`);
  if (!seen) throw new Error(`Nobody sees him: ${rest}`);
  const doll = () => me(0).town.systems.ragdolls.of(seen);
  expect(doll()?.asleep).toBe(true);
  // A bottle broke beside him, and he dropped something.
  const [fx, fy] = ship.toMap(...(ship.toShip(hero.x, hero.y) as [number, number]));
  const fire = { x: fx, y: fy, h: SHIP.deck, left: 1000, by: null, shop: 0, wide: 1.6 };
  town.systems.shells.pools.push(fire);
  const { finds } = town.systems;
  finds.drop("bullets", { x: fx + 1, y: fy, h: SHIP.deck });
  const drop = finds.all[finds.all.length - 1] as (typeof finds.all)[0];
  room.run(1);

  /** Where everything lies on the deck, on the owner's device and on the page of who plays. */
  const page = me(0).town;
  const own = page.systems.ships.under(me(0).hero.x, me(0).hero.y, me(0).hero.h);
  if (!own) throw new Error("They are not on it");
  const lie = () => {
    const body = doll();
    const flame = page.systems.shells.pools.find(
      (p) => !p.behind && Math.abs(p.h - SHIP.deck) < 0.5,
    );
    const kit = page.systems.finds.all.find((d) => d.id === drop.id);
    if (!body || !flame || !kit) throw new Error("Something is gone");
    return {
      "the fire": ship.toShip(fire.x, fire.y),
      "what he dropped": ship.toShip(drop.x, drop.y),
      "the body on the page": own.toShip(body.x, body.y),
      "the fire on the page": own.toShip(flame.x, flame.y),
      "what he dropped, on the page": own.toShip(kit.x, kit.y),
    };
  };
  const before = lie();
  const from = { x: ship.car.x, y: ship.car.y };
  let least = 1;
  for (let k = 0; k < 60; k++) {
    room.run(0.25);
    for (const [name, [a, b]] of Object.entries(lie())) {
      const [a0, b0] = before[name as keyof typeof before];
      expect(Math.hypot(a - a0, b - b0), `${name} after ${k / 4} s`).toBeLessThan(0.45);
    }
    least = Math.min(least, doll()?.asleep ? 1 : 0);
  }
  // It really sailed, and he lay still all that time.
  expect(Math.hypot(ship.car.x - from.x, ship.car.y - from.y)).toBeGreaterThan(20);
  expect(least).toBe(1);
});

test("a save knows who is dead, and a ship that burns is empty before it explodes", () => {
  const { room, me, ship, town } = open();
  const car = ship.car as Loose;
  const { armed, plain } = town.systems.ships.crews.on(car);
  for (const w of armed.slice(0, 4)) Object.assign(w, { state: "lie", hurt: true });
  room.run(1);
  const dead = room.save().log.filter(([name]) => name.startsWith("crew:"));
  expect(dead).toHaveLength(4);
  Object.assign(car, { damage: 95, fuse: 25 });
  room.run(20);
  expect(town.systems.ships.crews.on(car)).toEqual({ armed: [], plain: [] });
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
