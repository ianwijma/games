"use client";
import { useFeedback } from "@games/react";
import { useEffect, useRef, useState } from "react";

/** What you do not need while you play: another box of toys, starting over, and feedback. */
export function Menu({
  onRefill,
  onStartOver,
}: {
  /** Null as long as there is no box. */
  onRefill: (() => void) | null;
  onStartOver(): void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  // Your shelf took hours, so nobody may throw it away by accident.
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
        className="claw-round"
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
        className="paper slip claw-menu"
        aria-labelledby="claw-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="claw-menu-title">{sure ? "Start over?" : "Menu"}</h2>
          {sure && <p>Your shelf is emptied, and every toy on it is gone for good.</p>}
          <button ref={keep} type="button" className="btn primary block" onClick={close}>
            Keep playing
          </button>
          {sure ? (
            <button
              key="sure"
              type="button"
              className="btn danger block"
              onClick={() => {
                close();
                onStartOver();
              }}
            >
              Yes, empty my shelf
            </button>
          ) : (
            <>
              {onRefill && (
                <button
                  type="button"
                  className="btn block"
                  onClick={() => {
                    close();
                    onRefill();
                  }}
                >
                  Another box of toys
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
              <button type="button" className="btn block" onClick={() => setSure(true)}>
                Start over
              </button>
              <p className="claw-tip">
                Slide over the machine to look from the side. The claw always grabs as hard as it
                can. Is a toy stuck? First take the ones around it.
              </p>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
