/** Which weapons somebody can find, and how often everything lies on the street. Who puts it there: `features/finds/rules.ts`. */
import { ARMS, type ArmId, inOrder } from "../people/arms";
import { type Find, isFound } from "../shops/finds";

/** All the others are not something you hold. */
export type Weapon = Extract<Find, ArmId>;
export const isWeapon = (what: string): what is Weapon =>
  ARMS.some((a) => a.id === what && a.gun !== undefined);

/**
 * In which order the dice walk along the weapons. Another order puts other things on the street, everywhere. One that is not named here
 * comes behind these.
 */
const ORDER = inOrder([
  ...(["pistol", "molotov", "grenade", "shotgun", "smg", "fireworks"] as const),
  ...(["flamer", "rocket", "launcher", "minigun", "revolver", "rifle", "sniper"] as const),
]);
/** How often each of them lies somewhere, compared with the others. Of a weapon its own file says that: `found`. */
export const OFTEN: readonly [Find, number][] = [
  ["bullets", 28],
  ["health", 24],
  ["crate", 15],
  ["armour", 11],
  // Of a boom bear it is never.
  ...ORDER.flatMap((a): [Find, number][] =>
    isFound(a) && a.found.often > 0 ? [[a.id, a.found.often]] : [],
  ),
];
