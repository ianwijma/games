/** What you hear of a day: that the quota is in, and a bell when it is almost over. */
import type { Ear } from "../../sound/part";

/** Seconds left of the day when a bell rings. */
const BELLS = [120, 30, 10] as const;
/** The quota is in, and the day is almost over. */
export const bells = (): Ear => {
  let last: { made: boolean; left: number } | null = null;
  return {
    listen({ day, out }) {
      if (!day || day.left === null) {
        last = null;
        return;
      }
      const now = { made: day.banked >= day.quota, left: day.left };
      const was = last;
      last = now;
      if (!was) return;
      if (now.made && !was.made) out.play("quota");
      if (BELLS.some((b) => was.left > b && now.left <= b)) out.play("bong");
    },
  };
};
