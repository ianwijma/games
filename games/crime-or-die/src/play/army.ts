/**
 * The army, that comes at heat 6 (feedback 228 to 235): who is in a squad, and how each of them shoots. An armoured carrier brings
 * six soldiers and stops a bit away from you. How they drive, walk and take cover is in `patrol.ts`, the same as for the police.
 * Every number is a first guess, to be tuned by playing. See docs/crime-or-die/army.md. No screen.
 */
import { turnTo } from "../drive/car";
import { type ArmId, numberOfArm } from "../people/arms";
import { GUN } from "../shops/lawconsts";
import type { Loose } from "./loose";

/** How somebody of the police, the FBI or the army shoots. Metres and seconds as in `GUN`. */
export interface Shooter {
  arm: ArmId;
  far: number;
  near: number;
  keeps: number;
  draws: number;
  every: number;
  hurts: number;
  car: number;
  push: number;
  /** So many times as often as an officer they hit. */
  aims: number;
}
export const OFFICER: Shooter = { ...GUN, arm: "pistol", aims: 1 };
/** By the name of their kind in `CREW`. */
const SOLDIERS: Readonly<Record<string, Shooter>> = {
  // Short bursts, that each cost little. Four of them together are what makes it dangerous.
  soldier: {
    ...{ ...OFFICER, arm: "rifle", far: 14, keeps: 8 },
    ...{ draws: 0.5, every: 0.45, hurts: 4, car: 2 },
  },
  // One shot that hurts, after a red line that says it comes. Whoever runs then is mostly past it.
  sharpshooter: {
    ...{ ...OFFICER, arm: "sniper", aims: 2.6, far: 42, near: 12, keeps: 24 },
    ...{ draws: 1.9, every: 4.4, hurts: 34, car: 12, push: 5 },
  },
  // Helps the others up. Until then as an officer.
  warmedic: { ...OFFICER, far: 9, keeps: 6 },
  // Takes the place of a rifle as soon as whom they are after sits in a tank (feedback 235). What a rocket does is in `shells.ts`.
  // It flies so slowly that you see it come.
  rocketeer: {
    ...{ ...OFFICER, arm: "rocket", far: 34, near: 13, keeps: 20 },
    ...{ draws: 1.5, every: 6 },
  },
};
export const shooterFor = (kind: string): Shooter => SOLDIERS[kind] ?? OFFICER;
export const isSoldier = (kind: string): boolean => kind in SOLDIERS;

/** Who sits in a carrier (feedback 232). The first one drives. */
export const SQUAD = [
  ...(["soldier", "sharpshooter", "warmedic"] as const),
  ...(["soldier", "soldier", "soldier"] as const),
] as const;
export const CARRIER = "army-carrier";
export const TANK = "army-tank";
export const isTank = (car: { vehicle: { name: string } } | null | undefined): boolean =>
  car?.vehicle.name === TANK;
/** What a tank fires, as a number of the list of weapons: that of the army, and that of who plays. A feature may not ask that list. */
export const CANNON = numberOfArm("cannon");
/** Turns the turret of a tank, at most so many radians, to a direction on the map. Says where the barrel points then. */
export function trains(car: Pick<Loose, "dir" | "arm">, to: number | null, most: number): number {
  const { dir, arm = 0 } = car;
  const off = to === null ? 0 : turnTo(dir + arm, to);
  car.arm = turnTo(0, arm + Math.max(-most, Math.min(most, off)));
  return dir + car.arm;
}
/** Which part of a blow or a bullet gets through what this kind of person wears. An explosion or a car does not care. */
export const paddingOf = (kind: string): number => (isSoldier(kind) ? 0.5 : 1);
/** Metres from somebody where a carrier stops and everybody gets out, and how far they come after them from there. */
export const [DROPS, COMES] = [24, 90] as const;
/** Seconds between two carriers for the same player. */
export const NEXT_SQUAD = 16;
/**
 * Tanks come one at a time, and not without end (feedback 230): so many in one war, by how strong the police are. Seconds until
 * the first one, and from when one is gone to the next.
 */
export const TANKS = { low: 2, normal: 3, high: 4 } as const;
export const [FIRST_TANK, NEXT_TANK] = [25, 40] as const;
/** Metres from somebody where a tank stops, and how fast it drives. */
export const [STANDS_OFF, ROLLS] = [27, 13] as const;
/** A medic: metres from which they come for somebody, and seconds until that one stands again. */
export const [CALLED, MENDS] = [50, 4] as const;
/** Metres round somebody the army is after where no ambulance comes (feedback 234). */
export const WAR_ZONE = 120;
