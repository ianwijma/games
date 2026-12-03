/**
 * The "new version is out" notice: when it is due, what it says and how a swipe ends. Pure, so it
 * is tested without a browser; `UpdateNotice.tsx` only draws it. All times are relay-clock ms.
 */

const MINUTE = 60_000;

/** Minutes left at which a notice is shown, besides the one shown when the drain is learned. */
export const NOTICE_MINUTES = [50, 40, 30, 20, 15, 10, 5, 4, 3, 2, 1] as const;

/** A timer that fires up to this late still counts as on time (the notice then says the exact minute). */
const ON_TIME_MS = 5_000;

/** Whole minutes left, rounded up; 0 under one minute and after the deadline. */
export function minutesLeft(drainAt: number, now: number): number {
  const left = drainAt - now;
  return left < MINUTE ? 0 : Math.ceil(left / MINUTE);
}

/**
 * The next relay-clock time a notice is due: the earliest moment from the schedule that is still
 * ahead of `now`, or null when none is left. A tab that slept past several of them gets only the
 * next one, so waking up never replays the missed notices.
 */
export function nextNoticeAt(drainAt: number, now: number): number | null {
  for (const minutes of NOTICE_MINUTES) {
    const due = drainAt - minutes * MINUTE;
    if (due > now) return due;
  }
  return null;
}

export function noticeTitle(): string {
  return "New version is out";
}

export function noticeText(minutes: number): string {
  if (minutes < 1) return "This game ends in less than a minute.";
  return `This game ends in ${minutes === 1 ? "1 minute" : `${minutes} minutes`}.`;
}

/** Pixels the finger must travel up, or the speed (px/ms) with at least `FLICK_MIN` pixels, to dismiss. */
export const SWIPE_DISTANCE = 56;
export const FLICK_SPEED = 0.5;
export const FLICK_MIN = 16;

/** What to do when a drag ends: `dy` is the finger's travel (negative = up), `ms` how long it took. */
export function swipeOutcome(dy: number, ms: number): "dismiss" | "back" {
  const up = -dy;
  if (up >= SWIPE_DISTANCE) return "dismiss";
  if (up >= FLICK_MIN && ms > 0 && up / ms >= FLICK_SPEED) return "dismiss";
  return "back";
}

export interface Notice {
  /** Changes with every notice, so the next one is a new element even when the text is the same. */
  id: number;
  minutes: number;
}

export interface NoticeController {
  readonly notice: Notice | null;
  /** The drain time the room reports; null calls it off and hides the notice. */
  setDrain(at: number | null): void;
  /** Hides the current notice. The next one on the schedule still comes. */
  dismiss(): void;
  /** Call when the tab comes back: a notice that fell due while it slept is shown at once. */
  wake(): void;
  dispose(): void;
}

export interface NoticeClock {
  /** The relay's clock. */
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

/**
 * Shows a notice when a drain time is first learned or changes, then at each time of the schedule,
 * driven by one timer. A timer that fires late (hidden tab, sleep) shows one notice with the time
 * that is really left and goes on from there.
 */
export function createNoticeController(
  clock: NoticeClock,
  onChange: (notice: Notice | null) => void,
): NoticeController {
  let drainAt: number | null = null;
  let notice: Notice | null = null;
  let counter = 0;
  let timer: unknown;
  let due: number | null = null;

  const set = (next: Notice | null) => {
    notice = next;
    onChange(next);
  };
  const cancel = () => {
    if (timer !== undefined) clock.clearTimer(timer);
    timer = undefined;
    due = null;
  };
  const show = (at: number) => {
    if (drainAt === null) return;
    set({ id: ++counter, minutes: minutesLeft(drainAt, at) });
  };
  /** `after`: look for a notice strictly later than this time (default: now). */
  const arm = (after?: number) => {
    cancel();
    if (drainAt === null) return;
    const now = clock.now();
    const next = nextNoticeAt(drainAt, after === undefined ? now : Math.max(now, after));
    if (next === null) return;
    due = next;
    timer = clock.setTimer(fire, Math.max(0, next - clock.now()));
  };
  function fire() {
    timer = undefined;
    const planned = due;
    due = null;
    if (drainAt === null) return;
    const now = clock.now();
    show(planned !== null && now - planned < ON_TIME_MS ? planned : now);
    // The offset can have shrunk since arming (now < planned): never pick the same notice again.
    arm(planned === null ? now : Math.max(now, planned));
  }

  return {
    get notice() {
      return notice;
    },
    setDrain(at) {
      if (at === drainAt) return;
      drainAt = at;
      cancel();
      if (at === null) {
        if (notice !== null) set(null);
        return;
      }
      show(clock.now());
      arm();
    },
    dismiss() {
      if (notice !== null) set(null);
    },
    wake() {
      if (due !== null && clock.now() >= due) {
        cancel();
        fire();
      }
    },
    dispose() {
      cancel();
      drainAt = null;
    },
  };
}
