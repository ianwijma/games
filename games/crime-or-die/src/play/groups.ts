/**
 * Weapons by kind, for the wheel with eight slices (rows 415 and 416). One slice is one group, always in the same place, and
 * gives them the weapon of it that they used last. Only what belongs together: no screen, and what they have is in `fight.ts`.
 */
import { ARMS, type ArmId, armOf, type Gear, NONE, numberOfArm } from "../people/arms";

export interface Group {
  id: "hands" | "pistols" | "smg" | "shotgun" | "rifles" | "sniper" | "heavy" | "throw";
  label: string;
  arms: readonly ArmId[];
}
/** With the clock, from the top, and on the keys 1 to 8. */
export const GROUPS: readonly Group[] = [
  { id: "hands", label: "Hands", arms: ["fists", "bat"] },
  { id: "pistols", label: "Pistols", arms: ["pistol", "revolver"] },
  { id: "smg", label: "SMG", arms: ["smg"] },
  { id: "shotgun", label: "Shotgun", arms: ["shotgun"] },
  { id: "rifles", label: "Rifles", arms: ["rifle"] },
  { id: "sniper", label: "Sniper", arms: ["sniper"] },
  { id: "heavy", label: "Heavy", arms: ["minigun", "rocket", "launcher", "flamer", "fireworks"] },
  { id: "throw", label: "Throw", arms: ["molotov", "grenade", "teddy"] },
];
const IN: readonly number[] = ARMS.map((a) => GROUPS.findIndex((g) => g.arms.includes(a.id)));
/** In which group a weapon is, by both of their numbers. The cannon of a tank is in none of them, so that is -1. */
export const groupOf = (arm: number): number => IN[arm] ?? 0;

/**
 * What of all they have they can use now. "guns": only what shoots, because they sit in a car. "fists": nothing else, because
 * they woke up in here and are not outside yet. "cannon": none of it, because they sit in a tank.
 */
export type Only = "guns" | "fists" | "cannon" | null;
/** Everything of a group that is theirs and that they can use now, in the order of the group. */
export function ownIn(group: number, gear: Gear, only: Only = null): number[] {
  const { arms = [] } = GROUPS[group] ?? {};
  if (only === "cannon") return [];
  return arms.map(numberOfArm).filter((n) => {
    if ((gear[n] ?? NONE) < 0) return false;
    return only === null || (only === "guns" ? armOf(n).gun !== undefined : n === 0);
  });
}
/** What they get when they pick a group: what they used last of it, or else the first one. Null: there is nothing for them. */
export function pickOf(
  group: number,
  gear: Gear,
  last: readonly number[],
  only: Only = null,
): number | null {
  const own = ownIn(group, gear, only);
  const before = last[group];
  return before !== undefined && own.includes(before) ? before : (own[0] ?? null);
}
/** The next one in the group of this weapon, and after the last one the first again. `by`: -1 goes back. */
export const nextOf = (arm: number, gear: Gear, only: Only = null, by: 1 | -1 = 1): number =>
  after(arm, ownIn(groupOf(arm), gear, only), by);
/** The next one of everything they have, group by group, for who has a key for that. */
export const nextOfAll = (arm: number, gear: Gear, only: Only = null, by: 1 | -1 = 1): number => {
  const own = GROUPS.flatMap((_, group) => ownIn(group, gear, only));
  return after(arm, own, by);
};
function after(arm: number, own: readonly number[], by: 1 | -1): number {
  const at = own.indexOf(arm);
  return at < 0 ? (own[0] ?? arm) : (own[(at + by + own.length) % own.length] as number);
}
