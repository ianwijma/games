"use client";
import { useFeedback } from "@games/react";
import { useRef, useState } from "react";
import type { Way } from "./quota";
import { Sure } from "./Sure";

/**
 * What you do not need while you play: the way back to the lobby, a new game on the same machine, and
 * feedback. Everything that can be set is in the lobby.
 */
export function Menu({
  way,
  onLobby,
  onNewGame,
}: {
  way: Way;
  onLobby(): void;
  onNewGame(): void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [sure, setSure] = useState(false);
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
        aria-label="Menu"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          {sure ? (
            <Sure
              way={way}
              onKeep={close}
              onNew={() => {
                close();
                onNewGame();
              }}
            />
          ) : (
            <>
              <h2>Menu</h2>
              <button type="button" className="btn primary block" onClick={close}>
                Keep playing
              </button>
              <button type="button" className="btn block" onClick={onLobby}>
                To the lobby
              </button>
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
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
