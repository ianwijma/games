/** The sky. */
import type { Ear } from "../part";
import { off } from "./say";

/** Thunder comes a moment after the light. */
export const thunder = (): Ear => {
  let flashed = false;
  const thunders: { at: number; loud: number }[] = [];
  return {
    listen(at) {
      const { sky, here, now, out, dice } = at;
      const { flash, weather } = sky;
      if (flash > 0 && !flashed) {
        const loud = weather.thunder * (0.5 + 0.5 * dice());
        thunders.push({ at: now + 0.4 + (1 - loud) * 2.4, loud });
      }
      flashed = flash > 0;
      const [next] = thunders;
      if (!next || next.at > now) return;
      thunders.shift();
      const dull = here.indoors ? 500 : 900 + 5000 * next.loud;
      const loud = next.loud * (here.indoors ? 0.5 : 1);
      out.play("thunder", { loud, dull, rate: off(at, 0.1), side: dice() - 0.5 });
    },
  };
};
