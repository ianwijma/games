import { describe, expect, it } from "vitest";
import { createFingers, type Habit, type Side } from "./fingers";

/** Four lanes, a clock that you turn by hand, and fingers. */
function hands(habit: Habit = null, start = 1) {
  let [now, lane] = [0, start];
  const timers: { at: number; run: () => void }[] = [];
  const lanes: number[] = [];
  const learned: Habit[] = [];
  const fingers = createFingers({
    habit,
    go: (way: Side) => {
      const to = Math.max(0, Math.min(3, lane + way));
      const moved = to !== lane;
      lane = to;
      lanes.push(lane);
      return moved;
    },
    learned: (h) => learned.push(h),
    clock: () => now,
    later: (run, ms) => {
      const timer = { at: now + ms, run };
      timers.push(timer);
      return () => void timers.splice(timers.indexOf(timer), timers.includes(timer) ? 1 : 0);
    },
  });
  const wait = (ms: number) => {
    now += ms;
    for (const t of timers.filter((t) => t.at <= now)) {
      timers.splice(timers.indexOf(t), 1);
      t.run();
    }
  };
  /** A finger that goes `by` pixels aside in so many ms. */
  const swipe = (half: Side, by: number, ms = 80) => {
    fingers.down(1, 200, half);
    for (let k = 1; k <= 5; k++) {
      wait(ms / 5);
      fingers.move(1, 200 + (by * k) / 5);
    }
    fingers.up(1);
  };
  const tap = (half: Side, ms = 70) => {
    fingers.down(1, 200, half);
    wait(ms);
    fingers.up(1);
  };
  return { fingers, wait, swipe, tap, lanes, learned, lane: () => lane };
}

describe("a tap", () => {
  it("counts at the moment that the finger comes down, for somebody who taps", () => {
    const h = hands("tap");
    h.fingers.down(1, 300, 1);
    expect(h.lane()).toBe(2);
    h.fingers.move(1, 306);
    h.fingers.up(1);
    expect(h.lanes).toEqual([2]);
  });
  it("counts once, also when the finger stays", () => {
    const h = hands(null);
    h.fingers.down(1, 300, 1);
    expect(h.lanes).toEqual([]);
    h.wait(90);
    expect(h.lanes).toEqual([2]);
    h.wait(900);
    h.fingers.up(1);
    expect(h.lanes).toEqual([2]);
  });
  it("counts when the finger goes up, before that time is over", () => {
    const h = hands("swipe");
    h.tap(-1, 50);
    h.wait(500);
    expect(h.lanes).toEqual([0]);
  });
  it("of two thumbs is two taps, also when they are down together", () => {
    const h = hands("tap");
    h.fingers.down(1, 20, -1);
    h.fingers.down(2, 380, 1);
    h.fingers.up(1);
    h.fingers.up(2);
    expect(h.lanes).toEqual([0, 1]);
  });
});

describe("a swipe", () => {
  it.each([null, "swipe", "tap"] as const)(
    "goes its own way, on whatever half it begins, when the habit is %s",
    (habit) => {
      for (const half of [-1, 1] as const) {
        for (const way of [-1, 1] as const) {
          const h = hands(habit);
          h.swipe(half, way * 120);
          expect([half, way, h.lane()]).toEqual([half, way, 1 + way]);
        }
      }
    },
  );
  it("is one lane, however long it is", () => {
    const h = hands("swipe");
    h.swipe(1, 330, 300);
    expect(h.lanes).toEqual([2]);
  });
  it("never goes a lane the wrong way first, for somebody who swipes", () => {
    const h = hands("swipe");
    h.swipe(-1, 90);
    expect(h.lanes).toEqual([2]);
  });
  it("at the edge of the road is one lane too, when it was taken for a tap to the other side", () => {
    // The tap to the left did nothing there, so there is nothing to make good.
    const h = hands("tap", 0);
    h.swipe(-1, 90);
    expect(h.lane()).toBe(1);
  });
  it("can come back without lifting the finger", () => {
    const h = hands("swipe");
    h.fingers.down(1, 100, -1);
    for (const x of [130, 180, 220]) h.fingers.move(1, x);
    expect(h.lane()).toBe(2);
    // A bit back is only a thumb that rolls.
    h.fingers.move(1, 195);
    expect(h.lane()).toBe(2);
    h.fingers.move(1, 175);
    expect(h.lane()).toBe(1);
    h.fingers.move(1, 220);
    expect(h.lane()).toBe(2);
  });
  it("long after a tap, with the same finger, is a move of its own", () => {
    const h = hands("tap");
    h.fingers.down(1, 300, 1);
    h.wait(600);
    h.fingers.move(1, 260);
    // One lane to the right with the tap, and one back.
    expect(h.lanes).toEqual([2, 1]);
  });
  it("that the phone takes away does nothing", () => {
    const h = hands("swipe");
    h.fingers.down(1, 100, 1);
    h.fingers.cancel(1);
    h.wait(500);
    h.fingers.move(1, 300);
    h.fingers.up(1);
    expect(h.lanes).toEqual([]);
  });
});

describe("what it learns", () => {
  it("one swipe is a habit, and two taps in a row are another one", () => {
    const h = hands();
    h.tap(1);
    expect(h.learned).toEqual(["tap"]);
    h.swipe(1, 80);
    expect(h.learned).toEqual(["tap", "swipe"]);
    h.tap(1);
    h.swipe(1, 80);
    h.tap(1);
    expect(h.learned).toEqual(["tap", "swipe"]);
    h.tap(1);
    expect(h.learned).toEqual(["tap", "swipe", "tap"]);
  });
  it("a mouse never waits", () => {
    const h = hands("swipe");
    h.fingers.down(1, 100, 1, true);
    expect(h.lanes).toEqual([2]);
  });
});
