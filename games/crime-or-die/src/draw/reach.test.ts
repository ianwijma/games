/** How far you see while you drive (row 12, feedback 324), and close to a ship that is lost (feedback 318). */
import { expect, test } from "vitest";
import { parked } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { sinksFor } from "../play/sinking";
import { SHIP } from "../play/vessel";
import { reachAt, reachOf } from "./reach";

test("the faster you drive the further you see, evenly, and at 200 km/h twice as far", () => {
  const at = (kmh: number) => Math.round(reachAt(kmh / 3.6));
  expect([0, 50, 100, 150, 200].map(at)).toEqual([44, 55, 66, 77, 88]);
  // Nitro goes a bit further, and then it is enough.
  expect(at(250)).toBe(99);
  expect(at(400)).toBe(99);
});

test("close to a ship that burns or explodes you see all of it, and on its deck a bit less", () => {
  /** Somebody who swims so far from a ship. `burns`: for so many seconds, and below zero it does not. */
  const sees = (far: number, burns: number, { boat = {}, hero = {}, away = false } = {}) => {
    const [x, y] = [70, -50];
    const ship = parked(vehicleOf(SHIP.name), x + far * 0.6, y + far * 0.8, 0);
    const car = { ...ship, fuse: 9, damage: 90 };
    const body = { x, y, h: 0, car: null, rides: null, ...hero };
    return reachOf({
      ...{ hero: body, loose: [{ ...car, ...boat }], away, machines: { run: null } },
      town: { systems: { ships: { spills: { burnsFor: () => burns } } } },
    } as never);
  };
  const [ON_FOOT, WHOLE, ON_DECK] = [20, 78, 46];
  expect([sees(40, -1), sees(40, 0), sees(40, 9)]).toEqual([ON_FOOT, WHOLE, WHOLE]);
  expect([sees(124, 9), sees(126, 9)]).toEqual([WHOLE, ON_FOOT]);
  expect(sees(40, 9, { away: true })).toBe(ON_FOOT);
  // Until so many seconds after the first blast.
  const gone = (seconds: number) => {
    return { damage: 100, fuse: -2, sunk: seconds / sinksFor({ long: SHIP.long }) };
  };
  const after = [21.9, 22.1].map((t) => sees(40, 9, { boat: gone(t) }));
  expect(after).toEqual([WHOLE, ON_FOOT]);
  // Only a container ship.
  expect(sees(40, 9, { boat: { vehicle: vehicleOf("tax-haven") } })).toBe(ON_FOOT);
  const decks = [SHIP.deck, SHIP.deck - 1.4, SHIP.deck - 1.6].map((h) => {
    return sees(40, 9, { hero: { h } });
  });
  expect(decks).toEqual([ON_DECK, ON_DECK, WHOLE]);
  // In a car up there all of it too, and at its wheel you look out over more than that already.
  const [small, ship] = ["merrow", SHIP.name].map((name) => {
    return sees(40, 9, { hero: { car: parked(vehicleOf(name), 0, 0, 0), h: SHIP.deck } });
  });
  expect([small, ship]).toEqual([WHOLE, 96]);
});
