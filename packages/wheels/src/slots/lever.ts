/**
 * The lever in your hand: some slack, a spring that gets heavier, and then it suddenly lets go. A pump holds it
 * back on its way up. It goes along with a finger, or pulls itself for a button. Pure: a step for every picture.
 */

/** So many pixels of your finger are the whole way. */
export const LONG = 170;
/** Where the spring lets go. */
const TRIP = 0.78;
/** Without a coin, or while the drums turn, it is locked: only the slack is left. */
const SLACK = 0.1;
const TEETH = 15;
/** Seconds for the whole way when a button pulls it. */
const BY_ITSELF = 0.24;

/** What there is to hear, and whether the drums go. */
export interface LeverNews {
  /** The spring let go: now the drums turn. */
  pulled: boolean;
  /** Teeth that it went over. */
  teeth: number;
  /** It hit the bottom, or it is home again. */
  bottom: boolean;
  home: boolean;
}

export interface Lever {
  /** 0 is up and 1 is down. */
  readonly at: number;
  /** Somebody has it, or it is still on its way up. */
  readonly busy: boolean;
  /** So far a finger went down since it took the lever, in pixels. */
  hold(pixels: number): void;
  letGo(): void;
  /** For a button and the keyboard: it pulls itself, once. */
  pull(): void;
  /** `open`: whether it may go down now. */
  step(seconds: number, open: boolean): LeverNews;
}

const follow = (p: number) => (p < 0.12 ? p : 0.12 + (p - 0.12) * (0.95 - 0.12 * p));

export function createLever(): Lever {
  let at = 0;
  let finger = 0;
  let held = false;
  /** Seconds since a button was pressed, or -1. */
  let self = -1;
  let [fired, down] = [false, false];

  return {
    get at() {
      return at;
    },
    get busy() {
      return held || at > 0;
    },
    hold(pixels) {
      self = -1;
      held = true;
      finger = Math.max(0, Math.min(1.1, pixels / LONG));
    },
    letGo() {
      if (self < 0) held = false;
    },
    pull() {
      if (held || at > 0.15) return;
      self = 0;
      held = true;
    },
    step(seconds, open) {
      const news: LeverNews = { pulled: false, teeth: 0, bottom: false, home: false };
      if (self >= 0) {
        self += seconds;
        const p = self / BY_ITSELF;
        finger = p >= 1 ? 1.1 : Math.min(1.1, p * p * (2 - p) + p * 0.2);
        // It holds on until the spring let go, also when pictures come slowly.
        held = p < 1.2 || (!down && (fired || open));
        if (!held) self = -1;
      }
      const before = at;
      if (held) {
        const want = fired ? 1 : Math.min(follow(finger), open ? 1 : SLACK);
        at += (want - at) * (1 - Math.exp(-seconds * (fired ? 34 : 26)));
        if (!fired) news.teeth = Math.max(0, Math.floor(at * TEETH) - Math.floor(before * TEETH));
        if (!fired && open && at > TRIP) {
          fired = true;
          news.pulled = true;
        }
        if (fired && !down && at > 0.96) {
          down = true;
          news.bottom = true;
        }
      } else if (at > 0) {
        at = Math.max(0, at - seconds * (0.45 + 1.75 * at));
        // From here on it can be pulled again without going all the way up.
        if (at < 0.5) [fired, down] = [false, false];
        if (at === 0) news.home = true;
      }
      return news;
    },
  };
}
