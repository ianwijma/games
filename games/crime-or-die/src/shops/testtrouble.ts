/** For the tests of trouble in a shop, `trouble*.test.ts`: one customer or guard on a spot, and a look for every temper. */
import type { Look } from "../people/look";
import { dares, reactionTo, type Trouble, temperOf, toolOf } from "../people/temper";
import type { Inside } from "./inside";
import type { Person } from "./person";
import type { Point } from "./spots";
import { lookLike, type Plan, paperShop, put, who } from "./testinside";

/** Where they stand, and a spot so many metres to their left. */
export const [A, B] = [78, 6.3];
export const left = (metres: number, from = A): Point => ({ a: from - metres, b: B });
export const near =
  (what: Trouble, threat: number | null = 0) =>
  (l: Look) =>
    reactionTo(l, what, true, threat);
export const fighter = (tool: string, threat = 2) =>
  lookLike((l) => temperOf(l) === "fights" && toolOf(l) === tool && dares(l, threat));

/** One customer on that spot. */
export function one(look: Look, plan: Plan = {}): [Inside, Person] {
  const s = paperShop({ guests: 1, ...plan });
  return [s, put(who.guests(s)[0] as Person, A, B, look)];
}
/** One guard on that spot. */
export function guard(of: "casino" | "bank" = "casino", plan: Plan = {}): [Inside, Person] {
  const s = paperShop({ ...(of === "bank" ? { hall: { guards: 1 } } : { guards: 1 }), ...plan });
  return [s, put(who.guards(s)[0] as Person, A, B)];
}

/** Somebody of every temper, looked up once for each test file. */
export function tempers() {
  const FREEZES = lookLike((l) => near("shot")(l) === "freezes" && temperOf(l) === "runs");
  const STARES = lookLike((l) => temperOf(l) === "stares");
  const FISTS = fighter("fists", 0);
  const GUN = fighter("pistol");
  return { FREEZES, STARES, FISTS, GUN };
}
