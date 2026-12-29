"use client";
import { useFeedback } from "@games/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { RACK_SIZE } from "./game";
import { OneOf } from "./OneOf";
import { WAYS, type Way } from "./quota";

const NAMES: Record<Way, string> = { endless: "Endless", quota: "Quota" };
const ABOUT: Record<Way, string> = {
  endless: "Your table stays for days.",
  quota: "Reach the points of every round before your chips are gone. Big pushes count more.",
};

/**
 * What you do not need while you play: how you play, a new game, and feedback. `children`: more of it, below
 * those. Both ways keep a game of their own, so going from one to the other loses nothing.
 */
export function Menu({
  way,
  onWay,
  onNewGame,
  children,
}: {
  way: Way;
  onWay(way: Way): void;
  onNewGame(): void;
  children?: ReactNode;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  // Your table stays for days, so nobody may throw it away by accident.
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
        className="pusher-round"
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
        className="paper slip pusher-menu"
        aria-labelledby="pusher-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="pusher-menu-title">{sure ? "Start a new game?" : "Menu"}</h2>
          {sure && (
            <p>
              This table goes, with your chips, your cards and the jackpot. You begin again with{" "}
              {RACK_SIZE} chips{way === "quota" && ", in round 1"}.
            </p>
          )}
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
                onNewGame();
              }}
            >
              Yes, start a new game
            </button>
          ) : (
            <>
              <div>
                <OneOf
                  title="How you play"
                  all={WAYS.map((one) => [one, NAMES[one]])}
                  now={way}
                  onChange={onWay}
                />
                <p className="pusher-about">{ABOUT[way]}</p>
              </div>
              <button type="button" className="btn block" onClick={() => setSure(true)}>
                New game
              </button>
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
              {children}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
