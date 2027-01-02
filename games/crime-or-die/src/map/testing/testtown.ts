/** For tests and pictures: towns in the middle of a land, with gates as a land would give them. */
import { atField } from "../fieldedge";
import { clamp, cos, Rng, sin, TAU } from "../num";
import { defaults, type Settings } from "../settings";
import { GATE_RULES, type TownGate } from "../towngate";
import { ROAD } from "../types";

const gateAt = (angle: number, far: number, isHighway: boolean): TownGate => ({
  // With a 0 on top, because -0 does not come back out of the text of the settings.
  ...{ kind: "road", x: Math.round(cos(angle) * far) + 0, y: Math.round(sin(angle) * far) + 0 },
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

/**
 * The worst that `GATE_RULES` allows: two gates as close together as may be on the right of a town, the one as near and the other as far as
 * may be. With downtown on the right too, they are nearly in line from there.
 */
export function nastyGates(dice: number, km: number): TownGate[] {
  const rng = new Rng(dice, 7);
  const { apart, near, far } = GATE_RULES;
  const degree = TAU / 360;
  const from = rng.range(-70, 25) * degree;
  const [a, b] = dice % 2 === 0 ? [far, near] : [near, far];
  const wide = km * 1000;
  return [
    gateAt(from, wide * (a + (a === near ? 0.001 : -0.001)), true),
    gateAt(
      from + rng.range(apart + 0.5, apart + 5) * degree,
      wide * (b + (b === near ? 0.001 : -0.001)),
      false,
    ),
    gateAt(from + TAU / 2, wide * 0.45, false),
  ];
}

/** The settings of a town so many kilometres across. */
export const townSettings = (km: number, seed: string, gates: TownGate[]): Settings => ({
  ...{ ...defaults(), ...atField(gates), "hub-size": km, seed },
});
