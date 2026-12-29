"use client";
import { SoundToggle, useFeedback } from "@games/react";
import { useEffect, useRef, useState } from "react";
import { bankOf, DEALERS, type View } from "./game";
import { howItGoes } from "./Settings";
import { number } from "./words";

/** What you do not need while you play: how it goes, the sound, feedback, and the way out. */
export function Menu({ view, onLeave }: { view: View; onLeave(): void }) {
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
        className="bj-round"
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
        className="paper slip bj-menu"
        aria-labelledby="bj-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="bj-menu-title">{sure ? "Leave the table?" : "Blackjack"}</h2>
          {sure ? (
            <p>Your chips stay behind. The others can go on without you.</p>
          ) : (
            <>
              <ul className="bj-how">
                {howItGoes(view.config, view.dealer, view.players.length).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <ol className="bj-dealers">
                {DEALERS.map(({ name, rule }, k) =>
                  // Those before the one that this evening began with did not play.
                  k < view.config.first ? null : (
                    <li key={name} data-now={k === view.dealer || undefined}>
                      <b>{k <= view.dealer ? name : "?"}</b>
                      <span>{number(bankOf(view, k))} chips</span>
                      <small>{k <= view.dealer ? (rule ?? "Plays it straight") : ""}</small>
                    </li>
                  ),
                )}
              </ol>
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
