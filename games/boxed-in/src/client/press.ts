/**
 * Tap or hold on one button (plan C5): a short press is a tap, a press held for `holdMs` is a hold.
 * A hold never also taps: that is what keeps "hold a bag item to drop it" from using it.
 * Pure, with an injectable timer so the test needs no real time.
 */

/** Hold time in milliseconds (plan: 450 ms). */
export const HOLD_MS = 450;

export interface PressTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimers: PressTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export interface Press {
  /** The finger or button went down. */
  down(): void;
  /** It came up: a tap when the hold did not fire yet. */
  up(): void;
  /** It was cancelled or left the button: neither tap nor hold. */
  cancel(): void;
}

export function createPress(
  handlers: { onTap(): void; onHold(): void },
  options: { holdMs?: number; timers?: PressTimers } = {},
): Press {
  const holdMs = options.holdMs ?? HOLD_MS;
  const timers = options.timers ?? realTimers;
  let timer: unknown = null;
  /** Down and neither up nor cancelled yet. */
  let pressed = false;
  /** The hold fired during this press. */
  let held = false;

  function stop(): void {
    if (timer !== null) timers.clear(timer);
    timer = null;
  }

  return {
    down() {
      stop();
      pressed = true;
      held = false;
      timer = timers.set(() => {
        timer = null;
        if (!pressed) return;
        held = true;
        handlers.onHold();
      }, holdMs);
    },
    up() {
      if (!pressed) return;
      pressed = false;
      stop();
      if (!held) handlers.onTap();
      held = false;
    },
    cancel() {
      pressed = false;
      held = false;
      stop();
    },
  };
}
