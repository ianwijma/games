"use client";
import { useFeedback } from "@games/react";
import { useEffect, useRef, useState } from "react";
import type { Hud, Play } from "./play";

/** What you do not need while you drive: how it works, less shaking, feedback, and starting over. */
export function Menu({
  play,
  hud,
}: {
  play: Pick<Play, "setCalm" | "startOver"> | null;
  hud: Hud | null;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  // Your cars took hours, so nobody may throw them away by accident.
  const [sure, setSure] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sure) keep.current?.focus();
  }, [sure]);
  // Null as long as no feedback can be sent.
  const feedback = useFeedback();
  const close = () => sheet.current?.close();
  return (
    <>
      <button
        type="button"
        className="nb-round"
        aria-label="Menu"
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path
            d="M5 7h14M5 12h14M5 17h14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself */}
      <dialog
        ref={sheet}
        className="paper slip nb-menu"
        aria-labelledby="nb-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="nb-menu-title">{sure ? "Start over?" : "Menu"}</h2>
          {sure ? (
            <p>Your records, goals, cars and streets are gone for good.</p>
          ) : (
            <ul>
              <li>
                <b>Tap left or right, or swipe:</b> one lane. Keys work too: the arrows, or A and D
              </li>
              <li>
                <b>Wait with it.</b> The later you go out of the way, the faster you are and the
                more a metre counts
              </li>
              <li>
                <b>Scrape a car,</b> and the police comes. Another bump, and it is over
              </li>
              <li>
                <b>Behind a van or a truck</b> the lane is always free
              </li>
            </ul>
          )}
          <button ref={keep} type="button" className="btn primary block" onClick={close}>
            {sure ? "No, keep them" : "Back"}
          </button>
          {sure ? (
            <button
              key="sure"
              type="button"
              className="btn danger block"
              onClick={() => {
                close();
                play?.startOver();
              }}
            >
              Yes, start over
            </button>
          ) : (
            <>
              {play && hud && (
                <button
                  type="button"
                  className="btn block"
                  aria-pressed={!hud.calm}
                  onClick={() => play.setCalm(!hud.calm)}
                >
                  Shaking and wind: {hud.calm ? "off" : "on"}
                </button>
              )}
              {feedback && (
                <button
                  type="button"
                  className="btn block"
                  onClick={() => {
                    close();
                    feedback.open();
                  }}
                >
                  Feedback
                </button>
              )}
              {play && (
                <button type="button" className="btn block" onClick={() => setSure(true)}>
                  Start over
                </button>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
