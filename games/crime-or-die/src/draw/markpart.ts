/**
 * What one kind of mark on the maps is, such as the banks: where they are, and what the small and the big map do with them. Only types, and
 * it knows none of the marks: the lists of them are in `mapmarks.ts`.
 *
 * - **Where they are is said once,** for both maps. What is different on one of them stands under `small` or `big`. Without one of those
 *   that map does not have it.
 * - **It only looks.** The small map asks some eleven times a second, and the big one ten times, as long as it is open.
 * - **The name is for the big map.** Whoever taps a mark there goes to something with that name.
 */
import type { World } from "../play/world";
import type { Pin } from "./bigmap";
import type { Mark } from "./minimap";

/** What the small map knows of whoever plays, besides the player. */
export interface SmallNow {
  /** They sit in something with wheels or a hull, at the wheel or beside somebody. */
  drives: boolean;
  /** They are in a boat, or they swim. */
  afloat: boolean;
  /** It is time to point out the banks. */
  banks: boolean;
}

export interface OnSmall {
  /**
   * - closest: the closest one, at the edge when it is further away, and all that fit on the map
   * - near: only what is on the map. Along the edge it would be in the way all day
   * - all: every one, at the edge when it is further away
   */
  shows: "closest" | "near" | "all";
  /** Not in a job of the group: then only that counts, and what they cannot do without (feedback 321). */
  free?: true;
  /**
   * They stand still, so it looks them up when it comes on the screen, and never again. That is before `when` is asked: the banks are
   * looked up too when it does not show them.
   */
  once?: true;
  /** Without this always. */
  when?: (now: SmallNow) => boolean;
  /** What it looks like there, when that is something else than on the big map. */
  kind?: Mark["kind"];
}
export interface OnBig {
  /**
   * - still: they stand still, so it looks them up when it opens. Only what is in view, and from far away none: they would be in the way
   * - view: only what is in view, from any height
   * - all: every one, at the edge when it is further away
   */
  shows: "still" | "view" | "all";
  /** Metres of the circle round each of them: somewhere in there it is. */
  round?: number;
}

export interface MarkPart {
  /** Its name, for the tests. */
  id: string;
  spots: (world: World) => Pin[];
  small?: OnSmall;
  big?: OnBig;
}
/** What has a place in the list of that map. */
export type SmallPart = MarkPart & { small: OnSmall };
export type BigPart = MarkPart & { big: OnBig };
