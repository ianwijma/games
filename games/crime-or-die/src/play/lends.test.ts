/**
 * What a feature gives to what lies below the town: the ground, the people on the street, the ambulance and the fire brigade. Those know no
 * feature, and ask by a name that the town fills in when it is made. A page has the same, of its own. Also what the team had made better:
 * who sells and who works has to know it from the moment that somebody says so.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Page } from "../room/testroom";
import type { Pad } from "./pads";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";
import type { Town } from "./town";
import { noShared } from "./upgrades";

const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
/** Two of each, because what one town was given may not end up in the other. */
const TOWNS: readonly [string, () => Town][] = [
  ["the town", () => policeTown(city, HERE).town],
  ["a page", () => new Page("ann", city).mirror],
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(TOWNS)("%s", (_, make) => {
  const [town, other] = [make(), make()];

  test("the ground carries who is on the deck of a ship, and the people know how high that is", () => {
    const { ground, flow } = town;
    const deckAt = (h: number) => flow.people.deckAt?.(1, 2, h);
    expect([ground.carries(1, 2, 3), deckAt(3)]).toEqual([false, null]);
    const under = vi.spyOn(town.systems.ships, "under");
    under.mockImplementation((_x, _y, h) => (h === 3 ? ({ plan: { deck: 2.5 } } as never) : null));
    expect([ground.carries(1, 2, 3), deckAt(3)]).toEqual([true, 2.5]);
    expect([ground.carries(1, 2, 4), deckAt(4)]).toEqual([false, null]);
    expect(under.mock.calls.slice(0, 2)).toEqual([
      [1, 2, 3],
      [1, 2, 3],
    ]);
    // A loose part of a pier is something else, and so is the ship of another town.
    expect(ground.floats(1, 2, 3)).toBe(false);
    expect(other.ground.carries(1, 2, 3)).toBe(false);
    expect(other.flow.people.deckAt?.(1, 2, 3)).toBeNull();
  });

  test("the ground is dry on a loose part of a pier", () => {
    const { ground } = town;
    expect(ground.floats(1, 2, 0.5)).toBe(false);
    const under = vi.spyOn(town.systems.rafts, "under").mockReturnValue({} as never);
    expect(ground.floats(1, 2, 0.5)).toBe(true);
    expect(under.mock.calls).toEqual([[1, 2, 0.5]]);
    expect([ground.carries(1, 2, 0.5), other.ground.floats(1, 2, 0.5)]).toEqual([false, false]);
  });

  test("the fire brigade has the hoses of its own town", () => {
    for (const one of [town, other]) expect(one.flow.brigade.hosing).toBe(one.systems.fire.hoses);
    expect(town.flow.brigade.hosing).not.toBe(other.flow.brigade.hosing);
  });

  test("the ambulance stays away from who lies where the army is at war", () => {
    const w = { x: 1, y: 2 } as never;
    const { avoids } = town.flow.rescue;
    expect(avoids(w)).toBe(false);
    const war = vi.spyOn(town.police.army, "inWar").mockReturnValue(true);
    expect([avoids(w), other.flow.rescue.avoids(w)]).toEqual([true, false]);
    expect(war.mock.calls).toEqual([[w]]);
  });

  test("what the team had made better counts at once, and is gone with the team", () => {
    const { dealers, jobs } = town.systems;
    const car = town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, HERE.x, HERE.y, 0);
    const pad = { what: "export", x: HERE.x, y: HERE.y } as unknown as Pad;
    const pays = () => (dealers.offer(pad, car) as { price: number }).price;
    const knows = () => [dealers.better, jobs.better];
    const plain = pays();
    expect(knows()).toEqual([0, 0]);
    // In the middle of a step, by a message: what was asked before that says nothing about after it.
    town.shared = { ...noShared(), cars: 2 };
    expect([knows(), pays()]).toEqual([[2, 0], Math.round((plain * 1.2) / 10) * 10]);
    town.shared = { ...noShared(), jobs: 3, damage: 1 };
    expect([knows(), pays()]).toEqual([[0, 3], plain]);
    expect([other.systems.dealers.better, other.systems.jobs.better]).toEqual([0, 0]);
    town.shared = { ...noShared(), cars: 1, jobs: 1 };
    town.shared = null;
    expect([knows(), pays(), town.shared]).toEqual([[0, 0], plain, null]);
  });
});
