"use client";
import { useFeedback } from "@games/react";
import { useEffect, useRef, useState } from "react";
import { FULL_PAYS, LINE_PAYS, NUDGES, TURNS } from "./game";
import { pictureOf } from "./signs";
import { JOKER, NAMES, PLACES, type Sign, STRIPS } from "./tasks";

/** What is on a drum, from often to rare. The joker comes last. */
const ON_A_DRUM = ([0, 1, 2, 3, 4, 5] as const).map((sign) => ({
  sign,
  count: (STRIPS[0] as readonly Sign[]).filter((s) => s === sign).length,
}));

/** What pays, and what the chances are. It paints the signs, so it needs a browser. */
function Facts() {
  return (
    <>
      <ul className="slot-facts">
        <li>
          {TURNS} turns, and {NUDGES} nudges on a card
        </li>
        <li>Three squares in a row: {LINE_PAYS} coins more</li>
        <li>A full card: {FULL_PAYS} coins more</li>
        <li>
          <img src={pictureOf(JOKER)} alt="The joker" width={24} height={24} /> is whatever you need
        </li>
      </ul>
      <p className="slot-odds">On every drum, out of {PLACES}:</p>
      <ul className="slot-signs">
        {ON_A_DRUM.map(({ sign, count }) => (
          <li key={sign}>
            <img src={pictureOf(sign)} alt={NAMES[sign]} width={30} height={30} />
            {count}
          </li>
        ))}
      </ul>
    </>
  );
}

/** What you do not need while you play: how it goes, starting over, and feedback. */
export function Menu({
  onTeach,
  onStartOver,
}: {
  /** Null as long as there is no machine. */
  onTeach: (() => void) | null;
  onStartOver(): void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  // Nobody may throw their book away by accident.
  const [sure, setSure] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sure) keep.current?.focus();
  }, [sure]);
  // Null as long as no feedback can be sent.
  const feedback = useFeedback();
  const close = () => sheet.current?.close();
  const closing = (run: () => void) => () => {
    close();
    run();
  };
  return (
    <>
      <button
        type="button"
        className="slot-round"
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
        className="paper slip slot-menu"
        aria-labelledby="slot-menu-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => setSure(false)}
      >
        <div>
          <h2 id="slot-menu-title">{sure ? "Start over?" : "Menu"}</h2>
          {sure && <p>Your book and your best card are gone for good.</p>}
          <button ref={keep} type="button" className="btn primary block" onClick={close}>
            Keep playing
          </button>
          {sure ? (
            <button
              key="sure"
              type="button"
              className="btn danger block"
              onClick={closing(onStartOver)}
            >
              Yes, empty my book
            </button>
          ) : (
            <>
              {onTeach && (
                <button type="button" className="btn block" onClick={closing(onTeach)}>
                  Help me for three turns
                </button>
              )}
              {feedback && (
                <button type="button" className="btn block" onClick={closing(feedback.open)}>
                  Feedback
                </button>
              )}
              <button type="button" className="btn block" onClick={() => setSure(true)}>
                Start over
              </button>
              {onTeach && <Facts />}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
