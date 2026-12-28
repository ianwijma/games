/**
 * What somebody who is new is told, at the moment they need it (row 78): one thing at a time, every one only once, and nothing
 * any more from the second day on. When, and in which order. The words are in `designer/hints.tsx`. No screen.
 */
import type { Sign } from "./actions";

export type HintId =
  | ("walk" | "steal" | "drive" | "arms" | "cash" | "bank" | "heat" | "job" | "sell")
  | "phone";

/** What the page knows now. */
export interface Moment {
  /** Which day it is. Null: they roam free. */
  day: number | null;
  /** Metres they walked and seconds they played since they came in. */
  walked: number;
  played: number;
  drives: boolean;
  /** They sit in something. */
  sits: boolean;
  /** Seconds they have been driving something that is not theirs, and that somebody would pay for. */
  stolen: number;
  /** They hold something that shoots. */
  armed: boolean;
  /** They got money since they came in, and it is still on them. */
  earned: boolean;
  heat: number;
  /** What they can do here. */
  can: ReadonlySet<Sign>;
}

interface Hint {
  id: HintId;
  when: (m: Moment) => boolean;
  /** They did it, so there is nothing more to say. */
  done?: (m: Moment) => boolean;
}
/** What matters most comes first: police and money do not wait. */
const HINTS: readonly Hint[] = [
  { id: "heat", when: (m) => m.heat > 0, done: (m) => m.heat === 0 },
  { id: "bank", when: (m) => m.can.has("bank") && m.earned, done: (m) => !m.can.has("bank") },
  { id: "walk", when: (m) => m.walked < 4 && !m.sits, done: (m) => m.walked > 9 || m.sits },
  { id: "steal", when: (m) => m.can.has("car"), done: (m) => m.sits },
  { id: "drive", when: (m) => m.drives, done: (m) => !m.sits },
  { id: "arms", when: (m) => m.armed && !m.sits, done: (m) => !m.armed },
  { id: "cash", when: (m) => m.earned },
  { id: "job", when: (m) => m.can.has("talk"), done: (m) => !m.can.has("talk") },
  { id: "sell", when: (m) => m.stolen > 14, done: (m) => !m.sits },
  { id: "phone", when: (m) => m.played > 60 && !m.sits },
];
export const HINT_IDS: readonly HintId[] = HINTS.map((h) => h.id);

/** Seconds that one stays at least, also when they did it already, and at most. And until the next one. */
const [LEAST, MOST, REST] = [3, 9, 5];
/** Seconds after they came in before the first one. */
const FIRST = 1.5;

export class Coach {
  private now: { hint: Hint; since: number } | null = null;
  private free = Number.NEGATIVE_INFINITY;

  /** `seen`: what they were told before, on this device. */
  constructor(private readonly seen: Set<HintId>) {}

  /**
   * What to say now, or null. `at`: seconds on any clock. `quiet`: something else speaks, or they look at something else. Then
   * the hint waits, and does not count as seen when they had no time to read it.
   */
  look(m: Moment, at: number, quiet = false): HintId | null {
    if ((m.day ?? 1) > 1) {
      this.now = null;
      return null;
    }
    const { now } = this;
    if (now) {
      const shown = at - now.since;
      const over = shown > MOST || (shown > LEAST && now.hint.done?.(m) === true);
      if (over || quiet) {
        if (over || shown > LEAST) this.seen.add(now.hint.id);
        this.now = null;
        // Interrupted: it can come back soon.
        this.free = at + (over ? REST : 1);
        return null;
      }
      return now.hint.id;
    }
    if (quiet || at < this.free || m.played < FIRST) return null;
    const hint = HINTS.find((h) => !this.seen.has(h.id) && h.when(m));
    if (!hint) return null;
    this.now = { hint, since: at };
    return hint.id;
  }
}
