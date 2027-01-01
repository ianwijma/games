/** What hides somebody from above, on the town alone. Everything stands right before or right behind the point where it begins to count. */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Guest } from "../guest";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

test("a tree hides who is under its leaves, at about the same height, and so does a roof", () => {
  const { town } = policeTown(city, HERE);
  const roof = vi.spyOn(town.floors, "covered").mockReturnValue(false);
  const under = (kerb: object, h = 0) => {
    const tree = { what: "tree", x: HERE.x, y: HERE.y, h: 0, ...kerb };
    return town.covered({ near: { kerbs: [tree] } } as unknown as Guest, HERE.x, HERE.y, h);
  };
  expect([under({ x: HERE.x + 2.3 }), under({ x: HERE.x + 2.5 })]).toEqual([true, false]);
  expect([under({ y: HERE.y - 2.3 }), under({ y: HERE.y - 2.5 })]).toEqual([true, false]);
  expect([under({}, 1.9), under({}, 2.1), under({ h: 5 }, 3.1)]).toEqual([true, false, true]);
  expect(under({ what: "lamp" })).toBe(false);
  roof.mockReturnValue(true);
  expect(under({ what: "lamp" }, 4)).toBe(true);
  expect(roof).toHaveBeenLastCalledWith(HERE.x, HERE.y, 4);
});
