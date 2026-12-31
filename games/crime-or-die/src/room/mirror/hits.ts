/** What a page does when something became of a job on somebody's own list. What the screen says about it: `../boardparts/hits.ts`. */
import { goalOf } from "../../play/hitlist";
import type { Happenings } from "../happening";

export const HIT_NEWS = {
  /** Whoever just picked something up sees at once where it has to go. */
  hit(page, { to, hit, what }, myself) {
    if (to !== myself) return;
    const goal = goalOf({ ...hit, state: "on" });
    if (what === "on" && hit.to && goal) page.me?.lead?.(goal);
  },
} satisfies Partial<Happenings>;
