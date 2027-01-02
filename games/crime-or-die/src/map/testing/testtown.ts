/** For tests and pictures: towns in the middle of a land, with gates as a land would give them. */
import { atField } from "../fieldedge";
import { clamp, cos, Rng, sin, TAU } from "../num";
import { defaults, type Settings } from "../settings";
import { GATE_RULES, type TownGate } from "../towngate";
import { ROAD } from "../types";

const gateAt = (angle: number, far: number, isHighway: boolean): TownGate => ({
  ...{ kind: "road", x: Math.round(cos(angle) * far), y: Math.round(sin(angle) * far) },
  road: isHighway ? ROAD.highway : ROAD.boulevard,
});

/** Gates by dice, spread evenly round a town that is so many kilometres across. Two highways, and for the rest boulevards. */
export function evenGates(dice: number, km: number): TownGate[] {
  const rng = new Rng(dice, 90);
  const count = clamp(Math.round(km / 2.5) + 2, 3, 6);
  const start = rng.range(0, TAU);
  return Array.from({ length: count }, (_, k) => {
    // With six of them that is 46 degrees apart at least.
    const angle = start + ((k + rng.range(-0.115, 0.115)) / count) * TAU;
    return gateAt(angle, km * 1000 * rng.range(0.41, 0.5), k < 2);
  });
}

/** Gates as awkward as `GATE_RULES` allows: all on one side when the dice say so, and anything from near to far. */
export function awkwardGates(dice: number, km: number): TownGate[] {
  const rng = new Rng(dice, 91);
  const { apart, near, far } = GATE_RULES;
  let angle = rng.range(0, TAU);
  return Array.from({ length: 3 + rng.int(3) }, (_, k) => {
    const gate = gateAt(angle, km * 1000 * rng.range(near, far), k === 0);
    angle += (apart / 360) * TAU * rng.range(1, 1.5);
    return gate;
  });
}

/** The settings of a town so many kilometres across. */
export const townSettings = (km: number, seed: string, gates: TownGate[]): Settings => ({
  ...{ ...defaults(), ...atField(gates), "hub-size": km, seed },
});
