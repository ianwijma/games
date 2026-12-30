"use client";
import { SoundToggle, useFeedback } from "@games/react";
import { useEffect, useRef, useState } from "react";
import { Standing } from "./Crew";
import type { View } from "./game";
import { useHelp } from "./kept";
import { howItGoes, nameOf } from "./words";

/** What you do not need while you play: who has what, how it goes, help, the sound, feedback, and the way out. */
export function Menu({
  view,
  names,
  letters,
  own,
  onStop,
  onLearn,
  onLeave,
}: {
  view: View;
  names: readonly string[];
  letters: readonly string[];
  own: number;
  onStop(stop: boolean): void;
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
  const [help, setHelp] = useHelp();
  const close = () => sheet.current?.close();
  const { stops, chairs, away, config } = view;
  const friends = [...chairs.keys()].filter((s) => chairs[s]?.player && !away[s]);
  const wants = friends.filter((s) => stops[s]).length;
  const mine = stops[own] === true;
  return (
    <>
      <button
        type="button"
        className="bc-round"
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
        className="paper slip bc-menu"
        aria-labelledby="bc-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="bc-menu-title">{sure ? "Leave the table?" : nameOf(config.mode)}</h2>
          {sure ? (
            <p>What you won stays behind. The others can go on without you.</p>
          ) : (
            <>
              <Standing view={view} names={names} letters={letters} own={own} />
              <ul className="bc-how">
                {howItGoes(config).map((line) => (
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
              {config.end === "never" && own >= 0 && (
                <button
                  type="button"
                  className="btn block"
                  aria-pressed={mine}
                  onClick={() => onStop(!mine)}
                >
                  {mine ? "Play on after all" : "This is the last one"}
                  {friends.length > 1 && (
                    <small>{` ${wants} of ${friends.length} want to stop`}</small>
                  )}
                </button>
              )}
              <button
                type="button"
                className="btn block"
                aria-pressed={help}
                onClick={() => setHelp(!help)}
              >
                {help ? "Help is on: chances and good places" : "Help is off"}
              </button>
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
