"use client";
import { useEffect } from "react";

/** The part of the browser this needs. Tests give another one. */
export interface AwakeHost {
  document: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
  /** Missing in an old browser, and on a page without https. */
  wakeLock?: Pick<WakeLock, "request"> | undefined;
}

/**
 * What can be a yes from whoever plays. Safari and every other browser on an iPhone say no until somebody touched the page a
 * moment ago, and a finger only counts when it comes up again: not at `pointerdown`, as a mouse does. After one yes it needs no
 * touch any more. See `WakeLock::request` in WebKit, and "activation triggering input event" in the HTML standard.
 */
const TOUCHES = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
/** Milliseconds between two looks whether the screen is still kept on: a phone can let go of it by itself. */
export const LOOKS = 15_000;

/**
 * Keeps the screen of a phone on. The browser lets go of it whenever the page is out of sight, so it asks again when
 * the page comes back. Some browsers only say yes after a touch, and one that saves its battery says no: then every
 * touch is another try. Gives back what ends it.
 */
export function stayAwake({ document, wakeLock }: AwakeHost): () => void {
  if (!wakeLock) return () => {};
  let [over, asking] = [false, false];
  let lock: WakeLockSentinel | null = null;
  const ask = async () => {
    const held = lock !== null && !lock.released;
    if (over || asking || held || document.visibilityState !== "visible") return;
    asking = true;
    try {
      const got = await wakeLock.request("screen");
      // They left the room while the browser thought about it.
      if (over) await got.release();
      else {
        lock = got;
        got.addEventListener("release", again);
      }
    } catch {
      // Not now. The next touch tries again.
    }
    asking = false;
  };
  const again = () => void ask();
  document.addEventListener("visibilitychange", again);
  // Before the game itself hears of it: that can keep a touch to itself.
  for (const touch of TOUCHES) document.addEventListener(touch, again, { capture: true });
  const looks = setInterval(again, LOOKS);
  again();
  return () => {
    over = true;
    clearInterval(looks);
    document.removeEventListener("visibilitychange", again);
    for (const touch of TOUCHES) document.removeEventListener(touch, again, { capture: true });
    lock?.release().catch(() => {});
    lock = null;
  };
}

/** While this is true the screen of the phone does not lock. */
export function useStayAwake(active: boolean) {
  useEffect(() => {
    if (!active) return;
    return stayAwake({ document, wakeLock: navigator.wakeLock });
  }, [active]);
}
