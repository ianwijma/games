import { useEffect } from "react";

/** The part of the browser this needs. Tests give another one. */
export interface AwakeHost {
  document: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
  /** Missing in an old browser, and on a page without https. */
  wakeLock?: Pick<WakeLock, "request"> | undefined;
}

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
      else lock = got;
    } catch {
      // Not now. The next touch tries again.
    }
    asking = false;
  };
  const again = () => void ask();
  document.addEventListener("visibilitychange", again);
  document.addEventListener("pointerdown", again);
  again();
  return () => {
    over = true;
    document.removeEventListener("visibilitychange", again);
    document.removeEventListener("pointerdown", again);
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
