/** The names of what somebody can find, on the street or in a machine. The rules are in `play/supplies.ts`. */
import { ARMS, type Arm, type FoundArm } from "../people/arms";

/** `cash`: a bag with all that somebody had on them. */
const THINGS = ["cash", "crate", "health", "armour", "bullets"] as const;
export type Thing = (typeof THINGS)[number];
export type Find = Thing | FoundArm;
/** A weapon that somebody can find. */
type Findable = Arm & { readonly id: FoundArm; readonly found: NonNullable<Arm["found"]> };
export const isFound = (a: Arm): a is Findable => a.found !== null;
/**
 * They go over the wire by their number: first those five, and then every weapon that can be found, in the order of `ARMS`. So a new
 * weapon comes at the end by itself. **Something new that is no weapon has no place at the end any more:** before the weapons it gives each
 * of them another number. Write the whole list out then.
 */
export const FINDS: readonly Find[] = [...THINGS, ...ARMS.filter(isFound).map((a) => a.id)];
