import { createFakeClock } from "@games/relay-core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Entry } from "./Entry";
import { Closed } from "./Room";
import { UpdateNoticeView } from "./UpdateNotice";
import {
  createNoticeController,
  minutesLeft,
  NOTICE_MINUTES,
  type Notice,
  nextNoticeAt,
  noticeText,
  swipeOutcome,
} from "./update-notice";

const MIN = 60_000;

describe("schedule", () => {
  test("minutes left round up, and are 0 under a minute and after the deadline", () => {
    expect(minutesLeft(60 * MIN, 0)).toBe(60);
    expect(minutesLeft(60 * MIN, 1)).toBe(60);
    expect(minutesLeft(20 * MIN, 0)).toBe(20);
    expect(minutesLeft(MIN, 0)).toBe(1);
    expect(minutesLeft(MIN, 1)).toBe(0);
    expect(minutesLeft(30_000, 0)).toBe(0);
    expect(minutesLeft(0, 10)).toBe(0);
  });

  test("every threshold is a notice, in order, and then nothing", () => {
    const drainAt = 60 * MIN;
    const due: number[] = [];
    for (let now = 0, next = nextNoticeAt(drainAt, now); next !== null; ) {
      due.push((drainAt - next) / MIN);
      now = next;
      next = nextNoticeAt(drainAt, now);
    }
    expect(due).toEqual([50, 40, 30, 20, 15, 10, 5, 4, 3, 2, 1]);
    expect([...NOTICE_MINUTES]).toEqual(due);
  });

  test("the next one is always ahead of now", () => {
    const drainAt = 100 * MIN;
    expect(nextNoticeAt(drainAt, 0)).toBe(50 * MIN);
    // exactly on a threshold: that one is now, the next one is due
    expect(nextNoticeAt(drainAt, 50 * MIN)).toBe(60 * MIN);
    expect(nextNoticeAt(drainAt, 50 * MIN - 1)).toBe(50 * MIN);
  });

  test("a wake-up skips the notices it missed", () => {
    const drainAt = 60 * MIN;
    // asleep from 12 to 3 minutes left: 10, 5 and 4 passed unseen
    expect(nextNoticeAt(drainAt, 57 * MIN)).toBe(58 * MIN);
    expect(nextNoticeAt(drainAt, 48 * MIN)).toBe(50 * MIN);
  });

  test("a past or very close deadline has none left", () => {
    expect(nextNoticeAt(60 * MIN, 60 * MIN)).toBeNull();
    expect(nextNoticeAt(60 * MIN, 70 * MIN)).toBeNull();
    expect(nextNoticeAt(60 * MIN, 59 * MIN + 1)).toBeNull();
    expect(nextNoticeAt(30_000, 0)).toBeNull();
  });
});

describe("wording", () => {
  test("minutes, one minute, under a minute", () => {
    expect(noticeText(20)).toBe("This game ends in 20 minutes.");
    expect(noticeText(2)).toBe("This game ends in 2 minutes.");
    expect(noticeText(1)).toBe("This game ends in 1 minute.");
    expect(noticeText(0)).toBe("This game ends in less than a minute.");
  });

  test("the toast says it politely, with a real Dismiss button", () => {
    const html = renderToStaticMarkup(<UpdateNoticeView minutes={20} onDismiss={() => {}} />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("New version is out");
    expect(html).toContain("This game ends in 20 minutes.");
    expect(html).toMatch(/<button type="button"[^>]*>Dismiss<\/button>/);
  });

  test("1 minute and under a minute render their own text", () => {
    expect(renderToStaticMarkup(<UpdateNoticeView minutes={1} onDismiss={() => {}} />)).toContain(
      "This game ends in 1 minute.",
    );
    expect(renderToStaticMarkup(<UpdateNoticeView minutes={0} onDismiss={() => {}} />)).toContain(
      "This game ends in less than a minute.",
    );
  });

  test("a swipe moves the toast with a transform only", () => {
    const html = renderToStaticMarkup(
      <UpdateNoticeView minutes={5} onDismiss={() => {}} lift={-30} />,
    );
    expect(html).toContain("translateY(-30px)");
  });
});

describe("controller", () => {
  function setup(drainAfter: number | null = null) {
    const clock = createFakeClock();
    const shown: (Notice | null)[] = [];
    const c = createNoticeController(
      {
        now: () => clock.now(),
        setTimer: (f, ms) => clock.setTimer(f, ms),
        clearTimer: (h) => clock.clearTimer(h),
      },
      (n) => shown.push(n),
    );
    if (drainAfter !== null) c.setDrain(clock.now() + drainAfter);
    return { clock, c, shown };
  }

  test("a clock that steps back at fire time does not show the same notice twice", () => {
    const clock = createFakeClock();
    let offset = 0;
    const shown: (Notice | null)[] = [];
    const c = createNoticeController(
      {
        now: () => clock.now() + offset,
        setTimer: (f, ms) => clock.setTimer(f, ms),
        clearTimer: (h) => clock.clearTimer(h),
      },
      (n) => shown.push(n),
    );
    c.setDrain(clock.now() + 60 * MIN);
    expect(shown).toHaveLength(1);
    // The relay-clock offset shrinks by 3 ms before the 50-minutes-left timer fires.
    offset = -3;
    clock.advance(10 * MIN);
    expect(shown).toHaveLength(2);
    expect(c.notice?.minutes).toBe(50);
    clock.advance(1000);
    expect(shown).toHaveLength(2);
    // The next one is the 40-minutes notice.
    clock.advance(10 * MIN);
    expect(shown).toHaveLength(3);
    expect(c.notice?.minutes).toBe(40);
  });

  test("shows at once when the drain is learned, whatever the time left", () => {
    const { c } = setup(37 * MIN);
    expect(c.notice?.minutes).toBe(37);
  });

  test("then at each threshold and nowhere else", () => {
    const { clock, c, shown } = setup(60 * MIN);
    for (let i = 0; i < 61 * 60; i++) clock.advance(1000);
    const minutes = shown.filter((n): n is Notice => n !== null).map((n) => n.minutes);
    expect(minutes).toEqual([60, 50, 40, 30, 20, 15, 10, 5, 4, 3, 2, 1]);
    expect(c.notice?.minutes).toBe(1);
    expect(clock.pendingTimers()).toBe(0);
  });

  test("Dismiss hides it, and the next scheduled one shows again", () => {
    const { clock, c } = setup(60 * MIN);
    c.dismiss();
    expect(c.notice).toBeNull();
    clock.advance(9 * MIN);
    expect(c.notice).toBeNull();
    clock.advance(MIN);
    expect(c.notice?.minutes).toBe(50);
    c.dismiss();
    clock.advance(10 * MIN);
    expect(c.notice?.minutes).toBe(40);
  });

  test("it stays until dismissed or replaced; nothing hides it by itself", () => {
    const { clock, c } = setup(60 * MIN);
    clock.advance(9 * MIN + 59_000);
    expect(c.notice?.minutes).toBe(60);
  });

  test("every notice is a new one, even with the same text", () => {
    const { clock, c } = setup(60 * MIN);
    const first = c.notice?.id;
    c.dismiss();
    clock.advance(10 * MIN);
    expect(c.notice?.id).not.toBe(first);
  });

  test("a notice that comes a little late still says the exact minute", () => {
    const { clock, c } = setup(60 * MIN);
    clock.advance(10 * MIN + 1500);
    expect(c.notice?.minutes).toBe(50);
  });

  test("a tab that slept shows one notice with the time really left, then goes on", () => {
    // The device slept: the relay clock moved 40 minutes while the one timer was still waiting.
    const timers = createFakeClock();
    let slept = 0;
    const seen: (Notice | null)[] = [];
    const ctl = createNoticeController(
      {
        now: () => timers.now() + slept,
        setTimer: (f, ms) => timers.setTimer(f, ms),
        clearTimer: (h) => timers.clearTimer(h),
      },
      (n) => seen.push(n),
    );
    ctl.setDrain(timers.now() + 60 * MIN);
    seen.length = 0;
    slept = 40 * MIN;
    timers.advance(10 * MIN); // the waiting timer (for 50 left) fires once, late
    expect(seen).toHaveLength(1);
    expect(ctl.notice?.minutes).toBe(10); // 10 minutes really left, not 50, and no burst for 40..15
    // and goes on from there: the next one is 5 minutes left
    timers.advance(5 * MIN);
    expect(seen).toHaveLength(2);
    expect(ctl.notice?.minutes).toBe(5);
  });

  test("wake() shows a notice that fell due while the timers were held back", () => {
    const real = createFakeClock();
    let skew = 0;
    const seen: (Notice | null)[] = [];
    const ctl = createNoticeController(
      {
        now: () => real.now() + skew,
        setTimer: (f, ms) => real.setTimer(f, ms),
        clearTimer: (h) => real.clearTimer(h),
      },
      (n) => seen.push(n),
    );
    ctl.setDrain(real.now() + 60 * MIN);
    seen.length = 0;
    skew = 25 * MIN; // 35 minutes left, the timer for 50 has not fired
    ctl.wake();
    expect(seen).toHaveLength(1);
    expect(ctl.notice?.minutes).toBe(35);
  });

  test("called off hides the notice and stops the timer", () => {
    const { clock, c } = setup(60 * MIN);
    c.setDrain(null);
    expect(c.notice).toBeNull();
    expect(clock.pendingTimers()).toBe(0);
    clock.advance(2 * 60 * MIN);
    expect(c.notice).toBeNull();
  });

  test("a new time shows a notice again, and the schedule follows it", () => {
    const { clock, c } = setup(60 * MIN);
    c.dismiss();
    c.setDrain(clock.now() + 25 * MIN);
    expect(c.notice?.minutes).toBe(25);
    c.dismiss();
    clock.advance(5 * MIN);
    expect(c.notice?.minutes).toBe(20);
  });

  test("the same time again changes nothing", () => {
    const { clock, c, shown } = setup();
    const at = clock.now() + 60 * MIN;
    c.setDrain(at);
    c.dismiss();
    shown.length = 0;
    c.setDrain(at);
    expect(shown).toEqual([]);
    expect(c.notice).toBeNull();
  });

  test("dispose leaves no timer behind", () => {
    const { clock, c } = setup(60 * MIN);
    c.dispose();
    expect(clock.pendingTimers()).toBe(0);
  });
});

describe("swipe", () => {
  test("a long swipe up dismisses", () => {
    expect(swipeOutcome(-80, 600)).toBe("dismiss");
    expect(swipeOutcome(-56, 2000)).toBe("dismiss");
  });
  test("a quick flick up dismisses even when short", () => {
    expect(swipeOutcome(-24, 40)).toBe("dismiss");
  });
  test("a short slow drag springs back", () => {
    expect(swipeOutcome(-30, 600)).toBe("back");
    expect(swipeOutcome(-8, 5)).toBe("back");
  });
  test("down or no movement never dismisses", () => {
    expect(swipeOutcome(50, 50)).toBe("back");
    expect(swipeOutcome(0, 0)).toBe("back");
  });
});

describe("closed screen and entry", () => {
  const closed = (props: Partial<Parameters<typeof Closed>[0]>) =>
    renderToStaticMarkup(
      <Closed reason="room-closed" message="x" onExit={() => {}} onReload={() => {}} {...props} />,
    );

  test("an update close says so and offers Reload", () => {
    const html = closed({ why: "update", message: "A new version is out. This room was closed." });
    expect(html).toContain("New version");
    expect(html).toContain("A new version is out. This room was closed.");
    expect(html).toContain(">Reload<");
    expect(html).not.toContain("Back to start");
    expect(html).not.toContain("Disconnected");
  });

  test("an outdated reconnect says to reload", () => {
    const html = closed({ reason: "outdated" });
    expect(html).toContain("A new version is out. Reload to keep playing.");
    expect(html).toContain(">Reload<");
  });

  test("a plain room close is what it was", () => {
    const html = closed({});
    expect(html).toContain("Disconnected");
    expect(html).toContain("The room was closed.");
    expect(html).toContain("Back to start");
    expect(html).not.toContain("Reload");
  });

  test("the entry screen says to reload instead of showing relay text", () => {
    const html = renderToStaticMarkup(
      <Entry
        title="Tic-tac-toe"
        description="d"
        online
        solo={false}
        prefillCode=""
        error={null}
        outdated
        onReload={() => {}}
        onCreate={() => {}}
        onJoin={() => {}}
        onLocal={() => {}}
      />,
    );
    expect(html).toContain("A new version is out. Reload to keep playing.");
    expect(html).toContain(">Reload<");
    expect(html).not.toContain("Create game");
  });
});
