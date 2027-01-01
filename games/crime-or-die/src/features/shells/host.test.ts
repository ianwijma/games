/**
 * Who may send off what, as the owner's device knows them. What it does with the report, in every situation: `room/hear.test.ts`, under `launch`.
 */
import { expect, test } from "vitest";
import { parked } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { ARMS, type ArmId, NONE, numberOfArm } from "../../people/arms";
import { TANK } from "../../play/army";
import { Visitor } from "../../room/visitor";

/** Somebody with only these, and so many bullets in each. */
function holds(own: Partial<Record<ArmId, number>>, hero: object = {}) {
  const who = Object.create(Visitor.prototype) as Visitor;
  const gear = ARMS.map(({ id }) => own[id] ?? NONE);
  return Object.assign(who, { gear, hero: { car: null, rides: null, ...hero } });
}

test("what is in their bag, also when it is empty, and never what nobody knows", () => {
  const who = holds({ rocket: 2, grenade: 0 });
  const has = (["rocket", "grenade", "molotov"] as const).map((id) => who.hasArm(numberOfArm(id)));
  expect([...has, who.hasArm(99)]).toEqual([true, true, false, false]);
});

test("the cannon only belongs to who drives the tank, and not to who rides along", () => {
  const [tank, car] = [TANK, "merrow"].map((name) => parked(vehicleOf(name), 0, 0, 0));
  const has = (hero: object) => holds({}, hero).hasArm(numberOfArm("cannon"));
  expect([has({ car: tank }), has({ rides: tank }), has({ car }), has({})]).toEqual([
    ...[true, false, false, false],
  ]);
});
