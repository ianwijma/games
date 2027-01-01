/**
 * The message about the day, on the phone that is still in their pocket (feedback 278). When it comes is in `room/buzz.tsx`, and what it says in
 * `room/card.ts`: the whole board asks those. Its looks are `room/buzz.css`, that the message of a job wears too.
 */
import type { Buzz } from "../../room/card";
import { todayIcon } from "./icons-app";

export function BuzzCard({
  buzz: { card, read },
  say,
}: {
  buzz: Buzz;
  /** They want the day to end, or take that back. */
  say: (on: boolean) => void;
}) {
  if (!card) return null;
  const { key, title, about, answers } = card;
  return (
    <aside className="cod-buzzes" key={key} aria-label="A message on your phone">
      <header>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {todayIcon}
        </svg>
        <b>Today</b>
        <small>now</small>
      </header>
      <p role="status">
        <strong>{title}</strong>
        <span>{about}</span>
      </p>
      {answers.length > 0 && (
        <footer>
          {answers.map(([label, does]) => (
            <button
              key={label}
              type="button"
              data-does={does}
              onClick={() => {
                if (does !== "away") say(does === "yes");
                read();
              }}
            >
              {label}
            </button>
          ))}
        </footer>
      )}
    </aside>
  );
}
