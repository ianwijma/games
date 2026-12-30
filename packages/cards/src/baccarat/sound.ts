/** What a card sounds like that is bent. The other sounds are those of every card table. No sound files. Pure. */
import type { Made, Tones } from "@games/stage";

/** `paper`: it rustles as long as it bends. `pip`: something comes in sight. */
export type PaperNoise = "paper" | "pip";

/** Air through paper: noise around one height. Its end fits its beginning, so it can go on. */
const paper: Made = (rate, seed) => {
  const count = Math.round(rate * 1.1);
  const fade = Math.round(rate * 0.05);
  let state = (seed * 2654435761) >>> 0 || 1;
  const luck = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 31 - 1;
  };
  const all = new Float32Array(count + fade);
  let [low, band] = [0, 0];
  const w = (2 * Math.PI * 1700) / rate;
  let top = 0.001;
  // A moment goes by before the filter is on its way.
  for (let k = -count; k < all.length; k++) {
    const x = luck();
    low += w * band;
    band += w * (x - low - 1.1 * band);
    if (k < 0) continue;
    all[k] = band * (0.6 + 0.4 * Math.sin((k * 2 * Math.PI * 9) / count));
    top = Math.max(top, Math.abs(all[k] as number));
  }
  const out = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const t = Math.min(1, k / fade);
    // Its first bit is mixed with what would come after the end.
    const after = k < fade ? (all[count + k] as number) : 0;
    out[k] = (((all[k] as number) * t + after * (1 - t)) / top) * 0.9;
  }
  return out;
};
const pip: Tones = {
  tones: [
    [620, 0.5, 0.03],
    [1240, 0.2, 0.015],
  ],
  tick: [0.12, 0.003, 0.3],
};
export const PAPER_VOICES: Readonly<Record<PaperNoise, Made | Tones>> = { paper, pip };
