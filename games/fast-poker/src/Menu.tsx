"use client";
import { KINDS } from "@games/cards/poker";
import { SoundToggle, useFeedback } from "@games/react";
import { useState } from "react";
import { useBook } from "./book";
import { ChanceSwitch } from "./Chances";
import { CAST, CREWS, type View } from "./game";
import { Sheet } from "./Sheet";
import { Evening } from "./Stats";
import { howItGoes } from "./words";

/** What each of `KINDS` looks like, for who only knows the names. */
const LIKE = [
  "the highest one counts",
  "9 9",
  "K K Q Q",
  "7 7 7",
  "5 6 7 8 9",
  "five of one suit",
  "K K K 4 4",
  "9 9 9 9",
  "both in one",
];
/** What beats what, the best one first. `mark`: the one that you have. */
export function Ranks({ mark }: { mark?: number }) {
  return (
    <ol className="fp-ranks">
      {KINDS.map((kind, k) => (
        <li key={kind} data-mark={k === mark || undefined}>
          <b>{kind}</b>
          <span>{LIKE[k]}</span>
        </li>
      )).reverse()}
    </ol>
  );
}

/** What you do not need while you play: how it goes, the stats, the sound, feedback, and the way out. */
export function Menu({
  view,
  seat,
  name,
  onLeave,
}: {
  view: View;
  seat: number;
  name(seat: number): string;
  onLeave(): void;
}) {
  const [open, setOpen] = useState<"menu" | "stats" | "sure" | null>(null);
  const feedback = useFeedback();
  const { beaten } = useBook();
  const close = () => setOpen(null);
  const guests = view.chairs.flatMap((c) => (c.guest === null ? [] : [c.guest]));
  const crew = CREWS[view.config.crew];
  return (
    <>
      <button
        type="button"
        className="fp-round"
        aria-label="Menu"
        aria-haspopup="dialog"
        onClick={() => setOpen("menu")}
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
      {open === "stats" && (
        <Sheet title="The evening so far" onClose={close} close="Back to the table">
          <Evening view={view} seat={seat} name={name} />
        </Sheet>
      )}
      {open === "sure" && (
        <Sheet title="Leave the table?" onClose={close} close="Keep playing">
          <p>Your chips stay behind. The others can go on without you.</p>
          <button type="button" className="btn danger block" onClick={onLeave}>
            Yes, leave
          </button>
        </Sheet>
      )}
      {open === "menu" && (
        <Sheet title="Fast poker" onClose={close} close="Keep playing">
          <ul className="fp-how">
            {howItGoes(view.config).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <details>
            <summary>What beats what</summary>
            <Ranks />
          </details>
          {guests.length > 0 && crew && (
            <details>
              <summary>{crew.name}</summary>
              <ul className="fp-crew">
                {guests.map((guest) => {
                  // Whoever has beaten a table knows its regulars.
                  const known = Math.floor(guest / 3) < beaten;
                  return (
                    <li key={guest}>
                      <b>{CAST[guest]?.name}</b>
                      <span>{known ? CAST[guest]?.tell : "You have to find out for yourself"}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
          <button type="button" className="btn block" onClick={() => setOpen("stats")}>
            The evening so far
          </button>
          <SoundToggle />
          <ChanceSwitch />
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
          <button type="button" className="btn danger block" onClick={() => setOpen("sure")}>
            Leave
          </button>
        </Sheet>
      )}
    </>
  );
}
