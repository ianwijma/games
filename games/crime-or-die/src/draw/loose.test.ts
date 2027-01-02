/** What no world of `testworlds.ts` has between its loose cars: a container of a lost ship that floats, and one that stands on land. */
import { expect, test } from "vitest";
import { parked } from "../drive/car";
import { giveHeft } from "../drive/heft";
import { vehicleOf } from "../drive/vehicles";
import type { Loose } from "../play/loose";
import { drawLoose } from "./loose";
import { Solids, TILTED_BYTES } from "./solids";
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

/** How high every corner of its turned boxes comes out of the shader: nothing of them goes below their floor (`shaders/solid.ts`). */
function corners(s: Solids): number[] {
  const all = s.tips.done();
  const { buffer, byteOffset, byteLength } = all;
  const data = new DataView(buffer, byteOffset, byteLength);
  const out: number[] = [];
  for (let at = 0; at < byteLength; at += TILTED_BYTES) {
    const f = (k: number) => data.getFloat32(at + k * 4, true);
    const [from, to, base, side, top] = [f(4), f(6), f(9), f(12), f(15)];
    for (const end of [from, to])
      for (const j of [-0.5, 0.5])
        for (const k of [-0.5, 0.5]) out.push(base + Math.max(end + side * j + top * k, 0.01));
  }
  return out;
}

test("a car with weight looks the same below the street as on it, also on its side and its roof (feedback 362)", () => {
  const look = (h: number, turn: number, name: string) => {
    const car = { ...parked(vehicleOf(name), X, Y, DIR), h, vh: 0, heft: null } as unknown as Loose;
    // First its nose, and then over its long side.
    const [c, s] = [Math.cos(DIR / 2), Math.sin(DIR / 2)];
    const [a, b] = [Math.cos(turn / 2), Math.sin(turn / 2)];
    giveHeft(car, [c * a, c * b, s * b, s * a]);
    Object.assign(car, { dice: 0.4, colour: COLOUR, fuse: 9 });
    const solids = new Solids(() => 20);
    const town = {
      ...{ hasSiren: () => false, driverOf: () => null, hasPassenger: () => false },
      systems: { ships: { rampsOf: () => [0, 0] } },
    };
    const world = { flow: {}, town, loose: [car], job: null, dealers: { deals: [] } };
    const life = { solids, ghost: solids, layerOf: () => solids, dark: 0, glow() {}, beams() {} };
    drawLoose(life as never, [], world as never, CLOCK);
    return corners(solids);
  };
  for (const name of ["merrow", "oxbow"]) {
    for (const turn of [0, 0.3, Math.PI / 2, Math.PI]) {
      const street = look(0, turn, name);
      expect(street.length).toBeGreaterThan(80);
      expect(Math.max(...street) - Math.min(...street)).toBeGreaterThan(1);
      // On the tracks, in a storm channel, and on the way down.
      for (const h of [-5, -3.2, -1.3, -0.4]) {
        const off = look(h, turn, name).map((z, k) => Math.abs(z - h - (street[k] as number)));
        expect(Math.max(...off), `${name}, ${turn}, ${h}`).toBeLessThan(0.06);
      }
      // Its springs press it a bit into the street, and up on a deck it is as it was.
      for (const h of [-0.03, 6]) {
        const own = look(h, turn, name);
        expect(Math.min(...own)).toBeGreaterThanOrEqual(20.01 - 1e-5);
      }
    }
  }
});

test("one on land stands still and straight", () => {
  const own = new Solids();
  const box = { colour: COLOUR, dice: 0.2, damage: 0 };
  drawVehicle(own.at(X, Y, Math.cos(DIR), Math.sin(DIR), 0), vehicleOf("steelbox1"), box);
  expect(drawn(0, 0.2).solids).toEqual(bytes(own));
});
