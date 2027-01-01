/** How high an engine revs: which one is under the hood, and what its gearbox does. No sound itself. */
import { DRIVES } from "../drive/vehicles/drives";
import { FIRES, type MotorLoop } from "./motors";

export interface Motor {
  /** What it sounds like when it is quiet, and when it screams. The same twice: it has only one voice. */
  low: MotorLoop;
  high: MotorLoop;
  /** How often it fires in a second when it stands still, and at its very most. */
  idle: number;
  most: number;
  /** Up to which part of its top speed every gear goes. */
  gears: readonly number[];
}
const [FIVE, SIX] = [
  [0.2, 0.36, 0.55, 0.77, 1.1],
  [0.13, 0.24, 0.38, 0.55, 0.77, 1.1],
];
const ONE = [1.1];
const motor = (
  low: MotorLoop,
  high: MotorLoop,
  idle: number,
  most: number,
  gears: readonly number[] = FIVE,
): Motor => ({ low, high, idle, most, gears });

const PLAIN = motor("carLow", "carHigh", 24, 190);
const HEAVY = motor("diesel", "diesel", 26, 96, SIX);
/** Null: it has none. */
const MOTORS: Readonly<Record<keyof typeof DRIVES, Motor | null>> = {
  small: motor("carLow", "carHigh", 27, 215),
  ...{ sedan: PLAIN, taxi: PLAIN, offroad: motor("carLow", "carHigh", 22, 165) },
  sports: motor("sportLow", "sportHigh", 32, 270),
  super: motor("sportLow", "sportHigh", 36, 320, SIX),
  muscle: motor("muscleLow", "muscleHigh", 22, 165),
  heavy: motor("muscleLow", "carHigh", 22, 160),
  pickup: motor("muscleLow", "carHigh", 22, 150),
  van: motor("diesel", "carHigh", 28, 135),
  ...{ truck: HEAVY, lorry: HEAVY, towing: HEAVY, bus: HEAVY, ambulance: HEAVY, fire: HEAVY },
  ...{ armour: HEAVY, tractor: motor("diesel", "diesel", 17, 60, ONE) },
  ...{ tracks: motor("tank", "tank", 20, 60, ONE), tank: motor("tank", "tank", 22, 74, ONE) },
  derailed: null,
  police: motor("sportLow", "sportHigh", 28, 225),
  bike: motor("bikeLow", "bikeHigh", 26, 270, SIX),
  scooter: motor("scooter", "scooter", 40, 155, ONE),
  // It runs on a battery: you only hear the wheels.
  cart: null,
  ...{ dinghy: motor("outboard", "outboard", 34, 130, ONE) },
  ...{ motorboat: motor("outboard", "sportHigh", 30, 165, ONE) },
  ...{ patrolboat: motor("outboard", "sportHigh", 28, 150, ONE) },
  // Those that race: one that screams, two V8s, and a pump behind a motorbike's engine.
  ...{ tunnel: motor("sportLow", "sportHigh", 36, 330, ONE) },
  ...{ gofast: motor("muscleLow", "muscleHigh", 24, 165, ONE) },
  ...{ sprint: motor("muscleLow", "sportHigh", 30, 250, ONE) },
  ...{ jetski: motor("outboard", "bikeHigh", 36, 215, ONE) },
  ...{ motoryacht: motor("diesel", "diesel", 18, 60, ONE) },
  ...{ superyacht: motor("ship", "ship", 10, 24, ONE) },
  ...{ fastferry: motor("ship", "diesel", 11, 38, ONE) },
  yacht: motor("outboard", "outboard", 24, 70, ONE),
  ...{ tug: motor("ship", "diesel", 13, 40, ONE), trawler: motor("ship", "diesel", 11, 32, ONE) },
  ...{ ferry: motor("ship", "ship", 9, 20, ONE), barge: motor("ship", "ship", 8, 17, ONE) },
  ...{ cruiser: motor("ship", "diesel", 14, 44, ONE), boxship: motor("ship", "ship", 7, 13, ONE) },
};
export const motorOf = (drive: keyof typeof DRIVES): Motor | null => MOTORS[drive];

/** From which part of the revs it goes up a gear, and below which it goes down again. */
const [UP, DOWN] = [0.95, 0.7];
/** The revs of a car that stands still, as a part of all it has. */
const REST = 0.12;
/** The gear somebody would drive in at this part of the top speed. `now`: the one they are in. */
export function gearAt({ gears }: Motor, part: number, now = 0): number {
  let g = Math.min(now, gears.length - 1);
  while (g < gears.length - 1 && part > (gears[g] as number) * UP) g++;
  while (g > 0 && part < (gears[g - 1] as number) * DOWN) g--;
  return g;
}
/** How high it revs then, from 0 to 1. `gas` only counts for a car that stands: that roars and goes nowhere. */
export function revsAt({ gears }: Motor, part: number, gear: number, gas = 0): number {
  const top = gears[gear] ?? 1;
  const stands = part < 0.02 ? gas * 0.55 : 0;
  return Math.min(1, Math.max(REST, REST + stands, part / top));
}

export interface Revs {
  gear: number;
  /** How high it revs, from 0 to 1, and how hard it works. */
  revs: number;
  gas: number;
}
/** Seconds the needle takes, and the foot. */
const [NEEDLE, FOOT] = [0.07, 0.1];
/** One car, `dt` seconds later. `v`: metres per second. */
export function runs(
  was: Revs | undefined,
  motor: Motor,
  drive: keyof typeof DRIVES,
  v: number,
  gas: number,
  dt: number,
): Revs {
  const part = Math.abs(v) / DRIVES[drive].top;
  const gear = gearAt(motor, part, was?.gear);
  const goal = revsAt(motor, part, gear, gas);
  if (!was) return { gear, revs: goal, gas };
  const [a, b] = [NEEDLE, FOOT].map((s) => 1 - Math.exp(-dt / s)) as [number, number];
  return { gear, revs: was.revs + (goal - was.revs) * a, gas: was.gas + (gas - was.gas) * b };
}

export interface Voice {
  name: MotorLoop;
  loud: number;
  rate: number;
}
/** What to play for that: one voice when it is quiet, another one when it screams, and both in between. */
export function voicesOf({ low, high, idle, most }: Motor, { revs, gas }: Revs): Voice[] {
  const fires = idle + (most - idle) * Math.max(0, (revs - REST) / (1 - REST));
  // At rest you hardly hear it, or a street with a few cars would hum.
  const loud = 0.16 + 0.5 * revs + 0.45 * gas;
  const rate = (name: MotorLoop) => fires / FIRES[name];
  if (low === high) return [{ name: low, loud, rate: rate(low) }];
  const t = Math.min(1, Math.max(0, (revs - 0.3) / 0.4));
  const [soft, hard] = [Math.cos((t * Math.PI) / 2), Math.sin((t * Math.PI) / 2)];
  return [
    { name: low, loud: loud * soft, rate: rate(low) },
    { name: high, loud: loud * hard, rate: rate(high) },
  ];
}
/** Hertz above which nothing is left: an engine that works has an open mouth. */
export const mouthOf = ({ revs, gas }: Revs): number =>
  500 + 1500 * revs + 5500 * gas * (0.4 + revs);
