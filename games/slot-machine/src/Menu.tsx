"use client";
import { useFeedback } from "@games/react";
import { NUDGES, placesOf, TURNS } from "@games/wheels/slots";
import { useEffect, useRef, useState } from "react";
import { pictureOf, useKind } from "./kind";
import { type Rigged, TESTING } from "./testing";

/** What pays, and what the chances are. It paints the signs, so it needs a browser. */
function Facts() {
  const kind = useKind();
  const { signs, strips, joker, jackpot, line, full } = kind.machine;
  return (
    <>
      <ul className="slot-facts">
        <li>
          {TURNS} turns, and {NUDGES} nudges on a card
        </li>
        <li>Three squares in a row: {line} coins more</li>
        <li>A full card: {full} coins more</li>
        {jackpot && <li>{jackpot.says} on the line: the jackpot</li>}
        {joker !== null && (
          <li>
            <img src={pictureOf(kind, joker)} alt={signs[joker]?.name} width={30} height={30} /> is
            any sign you need
          </li>
        )}
      </ul>
      <p className="slot-odds">On every drum, out of {placesOf(kind.machine)}:</p>
      <ul className="slot-signs" style={{ gridTemplateColumns: `repeat(${signs.length}, 1fr)` }}>
        {signs.map(({ id, name }, sign) => (
          <li key={id}>
            <img src={pictureOf(kind, sign)} alt={name} width={30} height={30} />
            {strips[0]?.filter((s) => s === sign).length}
          </li>
        ))}
      </ul>
    </>
  );
}

/** From one test page to the other. */
const otherTest = (id: string) =>
  id === "slot-machine" ? "/slot-machine/street/" : "/slot-machine/";

/** What you do not need while you play: how it goes, starting over, and feedback. */
export function Menu({
  onTeach,
  onRig,
  onStartOver,
}: {
  /** Null as long as there is no machine. */
  onTeach: (() => void) | null;
  onRig(what: Rigged): void;
  onStartOver(): void;
}) {
  const { id } = useKind();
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
              {TESTING && (
                <div className="slot-tests">
                  <p>Only in this test version</p>
                  <button
                    type="button"
                    className="btn block"
                    onClick={closing(() => onRig("jackpot"))}
                  >
                    A jackpot at the next pull
                  </button>
                  <button
                    type="button"
                    className="btn block"
                    onClick={closing(() => onRig("joker"))}
                  >
                    A joker at the next pull
                  </button>
                  <a className="btn block" href={otherTest(id)}>
                    {id === "slot-machine"
                      ? "Another kind of machine"
                      : "Back to the fruit machine"}
                  </a>
                </div>
              )}
              {onTeach && <Facts />}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
