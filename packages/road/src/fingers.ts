/**
 * Taps and swipes, for one lane each. A tap on the left half means left, but a swipe to the right may begin
 * there too. Waiting to see which one it is makes every tap late, and here a tenth of a second is a crash. So
 * it learns: for somebody who taps, a tap counts at the moment that the finger comes down. For somebody who
 * swipes it waits until the finger moves. When it guessed wrong, it makes that good within the same swipe.
 */
export type Side = -1 | 1;
/** What somebody does. `null`: nobody knows yet. */
export type Habit = "tap" | "swipe" | null;

/** Pixels that a finger has to move for a swipe: as long as nothing happened yet, and after it counted as a tap. */
const [MOVES, SURELY] = [14, 24] as const;
/** Pixels back, without lifting the finger, for a swipe the other way. */
const BACK = 40;
/** How long (ms) a finger that does not move may still become a swipe before it is a tap. */
const WAITS = { tap: 0, swipe: 140, none: 90 } as const;
/** So long after it came down (ms) a swipe still belongs to the tap that it was taken for. */
const SAME = 250;

export interface Fingers {
  /** `half`: the side of the screen where it came down. `now`: it is a mouse, which never has to wait. */
  down(id: number, x: number, half: Side, now?: boolean): void;
  move(id: number, x: number): void;
  up(id: number): void;
  /** The phone took the finger away: what was not decided yet does not happen. */
  cancel(id: number): void;
}
interface Finger {
  from: number;
  at: number;
  half: Side;
  /** What it did: nothing yet, or this way, and whether the car really changed lanes. */
  did: { way: Side; as: "tap" | "swipe"; moved: boolean } | null;
  /** The furthest that it went that way. */
  peak: number;
  stop: () => void;
}

export function createFingers(options: {
  /** One lane that way. False: there is no lane there. */
  go: (way: Side) => boolean;
  habit?: Habit;
  /** It learned something: keep it for the next time. */
  learned?: (habit: Habit) => void;
  clock?: () => number;
  /** Calls after so many milliseconds, and gives back how to stop that. */
  later?: (run: () => void, ms: number) => () => void;
}): Fingers {
  const {
    go,
    learned = () => {},
    clock = () => performance.now(),
    later = (run, ms) => {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    },
  } = options;
  let habit: Habit = options.habit ?? null;
  let taps = 0;
  const all = new Map<number, Finger>();

  const learn = (as: "tap" | "swipe") => {
    taps = as === "tap" ? taps + 1 : 0;
    // One swipe says enough. Somebody who swipes may tap once without meaning anything by it.
    if (as === habit || (as === "tap" && habit === "swipe" && taps < 2)) return;
    habit = as;
    learned(habit);
  };
  const tapped = (f: Finger) => {
    f.stop();
    f.did = { way: f.half, as: "tap", moved: go(f.half) };
  };
  const swiped = (f: Finger, way: Side, x: number) => {
    f.stop();
    const { did } = f;
    if (did && clock() - f.at < SAME) {
      // The tap that it was taken for was the start of this. The same way: that is done already.
      if (did.way !== way) {
        if (did.moved) go(way);
        go(way);
      }
    } else go(way);
    f.did = { way, as: "swipe", moved: true };
    f.peak = x;
    learn("swipe");
  };

  return {
    down(id, x, half, now = false) {
      const f: Finger = { from: x, at: clock(), half, did: null, peak: x, stop: () => {} };
      all.set(id, f);
      const wait = now ? 0 : WAITS[habit ?? "none"];
      if (wait === 0) tapped(f);
      else f.stop = later(() => tapped(f), wait);
    },
    move(id, x) {
      const f = all.get(id);
      if (!f) return;
      if (f.did?.as === "swipe") {
        const { way } = f.did;
        f.peak = way > 0 ? Math.max(f.peak, x) : Math.min(f.peak, x);
        if ((f.peak - x) * way < BACK) return;
        const back: Side = way > 0 ? -1 : 1;
        go(back);
        f.did.way = back;
        f.peak = x;
        return;
      }
      const by = x - f.from;
      if (Math.abs(by) >= (f.did ? SURELY : MOVES)) swiped(f, by > 0 ? 1 : -1, x);
    },
    up(id) {
      const f = all.get(id);
      if (!f) return;
      all.delete(id);
      if (!f.did) tapped(f);
      if (f.did?.as === "tap") learn("tap");
    },
    cancel(id) {
      all.get(id)?.stop();
      all.delete(id);
    },
  };
}
