"use client";
import { SoundToggle, useFeedback } from "@games/react";
import { useEffect, useRef, useState } from "react";
import type { View } from "./game";
import { Everybody } from "./Parts";
import { howItGoes, MODE_NAMES } from "./words";

/** What you do not need while they run: who has what, how it goes, the sound, feedback, and the way out. */
export function Menu({
  view,
  money,
  names,
  seat,
  onLearn,
  onLeave,
}: {
  view: View;
  money: readonly number[];
  names: readonly string[];
  seat: number;
  /** Shows the short races that explain it. */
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
  return (
    <>
      <button
        type="button"
        className="tc-round"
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
        className="paper slip tc-menu"
        aria-labelledby="tc-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="tc-menu-title">{sure ? "Leave the race?" : MODE_NAMES[view.config.mode]}</h2>
          {sure ? (
            <p>Your money stays behind. The others can go on without you.</p>
          ) : (
            <>
              <Everybody money={money} names={names} seat={seat} />
              <ul className="tc-how">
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
