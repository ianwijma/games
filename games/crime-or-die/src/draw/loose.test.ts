/** What no world of `testworlds.ts` has between its loose cars: a container of a lost ship that floats, and one that stands on land. */
import { expect, test } from "vitest";
import { parked } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { drawLoose } from "./loose";
import { Solids } from "./solids";
import { drawVehicle } from "./vehicles";
import { lay } from "./water";

const [X, Y, DIR, CLOCK] = [40, -30, 0.7, 12.3] as const;
const COLOUR = [172, 70, 52] as const;
const bytes = (s: Solids) => [s.out, s.tips].map((p) => Buffer.from(p.done()).toString("base64"));

/** All that is drawn of a container that lies so high, above and below a bridge. */
function drawn(h: number, dice: number, isUnder = false) {
  const box = { ...parked(vehicleOf("steelbox1"), X, Y, DIR), h, dice, colour: COLOUR };
  const [solids, ghost] = [new Solids(), new Solids()];
  const flow = { decks: { over: () => (isUnder ? {} : null) } };
  const town = {
    ...{ hasSiren: () => false, driverOf: () => null, hasPassenger: () => false },
    systems: { ships: { rampsOf: () => [0, 0] } },
  };
  const world = { flow, town, loose: [{ ...box, fuse: 9 }], job: null, dealers: { deals: [] } };
  const life = { solids, ghost, layerOf: () => solids, dark: 0, glow() {}, beams() {} };
  drawLoose(life as never, [], world as never, CLOCK);
  return { solids: bytes(solids), ghost: bytes(ghost) };
}

test("a container that floats lies low in the water, and rocks by its own dice", () => {
  for (const dice of [0.2, 0.8]) {
    const own = new Solids();
    own.drowns = true;
    const lies = {
      z: -1.55 + 0.12 * Math.sin(CLOCK * 0.9 + dice * 20),
      pitch: 0.05 * Math.sin(CLOCK * 0.7 + dice * 31) + (dice - 0.5) * 0.12,
      roll: 0.07 * Math.sin(CLOCK * 1.1 + dice * 17),
    };
    drawVehicle(lay(own, X, Y, DIR, lies), vehicleOf("steelbox1"), { colour: COLOUR, dice });
    const nothing = bytes(new Solids());
    expect(drawn(-1.1, dice)).toEqual({ solids: bytes(own), ghost: nothing });
    // Deep below a bridge you see it through that.
    expect(drawn(-3, dice, true)).toEqual({ solids: nothing, ghost: bytes(own) });
  }
});

test("one on land stands still and straight", () => {
  const own = new Solids();
  const box = { colour: COLOUR, dice: 0.2, damage: 0 };
  drawVehicle(own.at(X, Y, Math.cos(DIR), Math.sin(DIR), 0), vehicleOf("steelbox1"), box);
  expect(drawn(0, 0.2).solids).toEqual(bytes(own));
});
