/** The message about the day, on the phone that is still in their pocket (feedback 278). When it comes: `buzz.tsx`. What it says: `card.ts`. */
import { APP_ICONS } from "../../designer/phone";
import type { Buzz } from "../../room/card";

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
          {APP_ICONS.today}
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
