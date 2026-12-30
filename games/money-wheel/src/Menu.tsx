"use client";
import { SoundToggle, useFeedback } from "@games/react";
import { useEffect, useRef, useState } from "react";
import type { View } from "./game";
import { Everybody } from "./Parts";
import { howItGoes, MODE_NAMES } from "./words";

/** What you do not need while it turns: who has what, how it goes, the sound, feedback, and the way out. */
export function Menu({
  view,
  names,
  seat,
  onLearn,
  onLeave,
}: {
  view: View;
  names: readonly string[];
  seat: number;
  /** Shows the lesson. */
  onLearn(): void;
  onLeave(): void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [sure, setSure] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sure) stay.current?.focus();
  }, [sure]);
  const feedback = useFeedback();
  const close = () => sheet.current?.close();
  const { mode } = view.config;
  return (
    <>
      <button
        type="button"
        className="mw-round"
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
        className="paper slip mw-menu"
        aria-labelledby="mw-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="mw-menu-title">{sure ? "Leave the wheel?" : MODE_NAMES[mode]}</h2>
          {sure ? (
            <p>What you have stays behind. The others can go on without you.</p>
          ) : (
            <>
              {(view.stay || view.hand) && (
                <Everybody money={view.money} names={names} seat={seat} />
              )}
              <ul className="mw-how">
                {howItGoes(view).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
          <button ref={stay} type="button" className="btn primary block" onClick={close}>
            Keep playing
          </button>
          {sure ? (
            <button type="button" className="btn danger block" onClick={onLeave}>
              Yes, leave
            </button>
          ) : (
            <>
              {mode !== "words" && (
                <button
                  type="button"
                  className="btn block"
                  onClick={() => {
                    close();
                    onLearn();
                  }}
                >
                  Show me how it works
                </button>
              )}
              <SoundToggle />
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
              <button type="button" className="btn danger block" onClick={() => setSure(true)}>
                Leave
              </button>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
