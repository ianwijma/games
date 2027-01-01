/** All patrol cars together: from where their crews look, and which way. Their turns and how they go home are in `play/policelists-look.test.ts`. */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { FROM_CAR, ON_FOOT } from "../../play/law";
import type { Loose } from "../../play/loose";
import type { Premises } from "../../play/premises";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });

test("who sits in a car looks where it points, or its turret, and who got out looks for themselves", () => {
  const { police, patrol } = policeTown(city, testSpot(city));
  const [unit, tank] = [patrol(-30), patrol(-60)];
  const [car, other] = [unit.car as Loose, tank.car as Loose];
  Object.assign(car, { dir: 0.6, h: 2 });
  Object.assign(other, { dir: 1, arm: 0.4 });
  const fromCar = { x: car.x, y: car.y, h: 2, dir: 0.6, sight: FROM_CAR };
  const fromTank = { x: other.x, y: other.y, h: 0, dir: 1.4, sight: FROM_CAR };
  expect(police.patrols.eyes()).toEqual([fromCar, fromTank]);

  // One of the two gets out, and then the other one too.
  unit.leaveCar(1);
  const [first, second] = unit.officers;
  Object.assign(first?.w as object, { x: 3, y: 4, low: 5, dx: 0, dy: -1 });
  const onFoot = { x: 3, y: 4, h: 5, dir: -Math.PI / 2, sight: ON_FOOT };
  expect(police.patrols.eyes()).toEqual([fromCar, onFoot, fromTank]);
  unit.leaveCar();
  Object.assign(second?.w as object, { x: 6, y: 7, low: 0, dx: 1, dy: 0 });
  const last = { x: 6, y: 7, h: 0, dir: 0, sight: ON_FOOT };
  expect(police.patrols.eyes()).toEqual([onFoot, last, fromTank]);

  // In a shop they see nobody on the street, and without a car there is nothing to look out of.
  if (second) second.floor = { id: 7 } as Premises;
  tank.car = null;
  expect(police.patrols.eyes()).toEqual([onFoot]);
});

test("all of them together keep nothing of their own: what they did would be in no fingerprint of a scene", () => {
  const { police } = policeTown(city, testSpot(city));
  expect(Object.keys(police.patrols)).toEqual(["police"]);
});

test("a car that is of nobody of them has no unit: that is null", () => {
  const { police, patrol, seat } = policeTown(city, testSpot(city));
  const unit = patrol(-30);
  expect(police.patrols.unitOf(unit.car as Loose)).toBe(unit);
  expect(police.patrols.unitOf(seat())).toBeNull();
});
