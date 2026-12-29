"use client";
import { SoundToggle, useFeedback } from "@games/react";
import { signOf } from "@games/wheels";
import { useEffect, useRef, useState } from "react";
import { Standing } from "./Board";
import type { View } from "./game";
import { howItGoes } from "./words";

/** What you do not need while you play: who has what, how it goes, the sound, feedback, and the way out. */
export function Menu({
  view,
  points,
  names,
  seat,
  onLeave,
}: {
  view: View;
  points: readonly number[];
  names: readonly string[];
  seat: number;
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
        className="ro-round"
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
        className="paper slip ro-menu"
        aria-labelledby="ro-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="ro-menu-title">{sure ? "Leave the table?" : "Roulette"}</h2>
          {sure ? (
            <p>Your points stay behind. The others can go on without you.</p>
          ) : (
            <>
              <Standing points={points} names={names} seat={seat} />
              {view.results.length > 0 && (
                <p className="ro-results">
                  <span>The last numbers</span>
                  {view.results.slice(0, 8).map((n, k) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: they only move on
                    <b key={k} data-sign={signOf(n)}>
                      {n}
                    </b>
                  ))}
                </p>
              )}
              <ul className="ro-how">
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
