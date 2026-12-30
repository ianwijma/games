"use client";
import { found, type Level, type Records } from "@games/wheels/slots";
import { useRef } from "react";
import { Signs } from "./Card";
import { useKind } from "./kind";

const LEVELS: readonly { level: Level; name: string }[] = [
  { level: "easy", name: "Easy" },
  { level: "middle", name: "In between" },
  { level: "hard", name: "Hard" },
  { level: "gold", name: "Gold" },
];

/** The button that says how many tasks you ever did, and the book with all of them behind it. */
export function Book({ records }: { records: Records }) {
  const { tasks, pays, jackpot } = useKind().machine;
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  const count = found(records);
  const facts: readonly (readonly [string, number])[] = [
    ["Best card", records.best],
    ["Cards", records.cards],
    ["Full cards", records.full],
    ...(jackpot
      ? ([
          ["Jackpots", records.jackpots],
          ["The biggest", records.biggest],
          ["In it now", records.pot],
        ] as const)
      : []),
  ];
  return (
    <>
      <button
        type="button"
        className="pill slot-count"
        aria-haspopup="dialog"
        aria-label={`Your book: ${count} of ${tasks.length} tasks`}
        onClick={() => sheet.current?.showModal()}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M12 6.5C10 5 7 4.500 3.500 4.500V18c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500zM12 6.500V20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
        <span>
          <b>{count}</b> of {tasks.length}
        </span>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself */}
      <dialog
        ref={sheet}
        className="paper slot-book"
        aria-labelledby="slot-book-title"
        // A tap beside it closes it as well.
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div>
          <header>
            <h2 id="slot-book-title">Your book</h2>
            <button type="button" className="slot-round" aria-label="Close" onClick={close}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </header>
          <dl>
            {facts.map(([what, n]) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>{n.toLocaleString("en")}</dd>
              </div>
            ))}
          </dl>
          {LEVELS.map(({ level, name }) => (
            <section key={level}>
              <h3>
                {name} <small>{pays[level]} coins</small>
              </h3>
              <ul>
                {tasks.map((task, i) => {
                  if (task.level !== level) return null;
                  const times = records.book[i] ?? 0;
                  return (
                    <li key={task.id} className={times > 0 ? level : "missing"}>
                      <Signs shows={task.shows} />
                      <span>{task.says}</span>
                      <b>{times > 0 ? `×${times}` : "Not yet"}</b>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
