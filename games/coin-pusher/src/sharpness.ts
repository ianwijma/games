/** Pictures to look at before anything changes: a second and a half. */
const WINDOW = 90;
/** Slower than this (ms a picture) is not smooth. */
const SLOW = 22;

/**
 * Fewer dots when the pictures come too slowly. When that did not help, the dots were not the reason
 * (a phone that saves its battery shows 30 a second whatever you do), so it takes them back.
 */
export function createSharpness(most: number) {
  let dots = most;
  let [count, sum] = [0, 0];
  let before: number | null = null;
  let settled = false;
  return {
    /** Device pixels to draw for one of the page. */
    get dots() {
      return dots;
    },
    /** After every picture, with how long it took. True when `dots` has changed. */
    saw(took: number): boolean {
      // The page was away.
      if (settled || took > 250) return false;
      sum += took;
      if (++count < WINDOW) return false;
      const mean = sum / count;
      [count, sum] = [0, 0];
      if (before !== null && mean > before * 0.88) {
        dots = Math.min(most, dots + 0.5);
        settled = true;
        return true;
      }
      if (mean < SLOW || dots <= 1) {
        before = null;
        return false;
      }
      before = mean;
      dots = Math.max(1, dots - 0.5);
      return true;
    },
  };
}
