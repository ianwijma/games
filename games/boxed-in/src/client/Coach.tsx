"use client";
import type { CoachView } from "./coach";
import { tipsStore } from "./tips";

/**
 * The paper slip with the current tip, under the top HUD (never over the thumbs or the slots).
 * Taps fall through to the playfield; only "Hide tips" catches them, and it turns tips off for
 * this device only.
 */
export function CoachSlip({
  view,
  touch,
  crowded,
}: {
  view: CoachView | null;
  touch: boolean;
  /** Extra chips (lid, spectate) sit under the top HUD: make room. */
  crowded: boolean;
}) {
  return (
    <div
      className={`bx-coach${crowded ? " crowded" : ""}`}
      role="status"
      aria-live="polite"
      hidden={!view}
    >
      {view && (
        <>
          <p className="bx-coach-text">
            {view.done && (
              <span className="bx-coach-tick" role="img" aria-label="Done">
                {"✓ "}
              </span>
            )}
            {touch ? view.tip.touch : view.tip.desktop}
          </p>
          <button
            type="button"
            className="bx-btn bx-coach-hide"
            onClick={() => tipsStore.set(false)}
          >
            Hide tips
          </button>
        </>
      )}
    </div>
  );
}
