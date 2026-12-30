"use client";
import type { CSSProperties } from "react";
import { standing, total, type View } from "./game";
import { colourOf, inkOn } from "./look";
import { FIRST, SEVEN } from "./odds";
import { shoutOf } from "./tells";
import { scoreText, short } from "./words";

const dye = (seat: number): CSSProperties => {
  const colour = colourOf(seat);
  return { background: colour, color: inkOn(colour) };
};
export function Token({ seat, letters }: { seat: number; letters: string }) {
  return (
    <span className="td-token" style={dye(seat)}>
      {letters}
    </span>
  );
}

/** With so many or fewer there is room for a word beside everybody, and with a few more under them. */
const [BESIDE, UNDER] = [4, 6] as const;

/** What there is to say about somebody now, in a word. */
function noteOf(view: View, seat: number): { text: string; mood?: "good" | "bad" } {
  const { phase, config, gains, losses, on, pots, bets, point, ready } = view;
  const [won, lost] = [gains[seat] ?? 0, losses[seat] ?? 0];
  if (config.mode === "board") return { text: `${view.money[seat] ?? 0}` };
  if (phase === "told" && won > lost) return { text: `+$${short(won)}`, mood: "good" };
  if (phase === "told" && lost > 0) return { text: `-$${short(lost)}`, mood: "bad" };
  if (config.mode === "jump" && phase !== "over") {
    return { text: on[seat] ? `$${short(pots[seat] ?? 0)}` : "off" };
  }
  if (phase === "bet") return { text: ready[seat] ? "ready" : "..." };
  const mine = bets[seat] ?? [];
  if (point === null || total(mine) === 0) return { text: `$${short(view.money[seat] ?? 0)}` };
  const has = (field: number) => mine.some(([f]) => f === field);
  if (has(SEVEN) && !has(FIRST)) return { text: "on 7" };
  return { text: has(FIRST) ? `on ${point}` : "boxes" };
}

/** Everybody around the table: who has the dice, what they are in for, and what they shout. */
export function Crew({
  view,
  names,
  letters,
  own,
}: {
  view: View;
  names: readonly string[];
  letters: readonly string[];
  own: number;
}) {
  const many = view.chairs.length;
  const few = many <= BESIDE ? "beside" : many <= UNDER ? "under" : undefined;
  return (
    <ul className="td-crew" data-few={few} aria-label="Everybody at the table">
      {view.chairs.map((_, seat) => {
        const note = noteOf(view, seat);
        const shout = view.shouts[seat];
        const words = shout === "on" ? "Once more!" : shout === "lock" ? "Lock it!" : null;
        const text = shout ? (words ?? shoutOf(view, seat)) : null;
        const throws = seat === view.thrower;
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: a seat is its number
            key={seat}
            className="td-person"
            data-throws={throws || undefined}
            data-off={
              (view.config.mode === "jump" && view.phase !== "over" && !view.on[seat]) || undefined
            }
            data-away={view.away[seat] || undefined}
          >
            <Token seat={seat} letters={letters[seat] ?? "?"} />
            <span className="sr-only">
              {`${seat === own ? "You" : names[seat]}${throws ? ", with the dice" : ""}: `}
            </span>
            <small className={few ? "td-note" : "sr-only"} data-mood={note.mood}>
              {note.text}
            </small>
            {text && (
              <em data-end={seat >= view.chairs.length / 2 || undefined} role="status">
                {text}
              </em>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Everybody, the best first. */
export function Standing({
  view,
  names,
  letters,
  own,
}: {
  view: View;
  names: readonly string[];
  letters: readonly string[];
  own: number;
}) {
  return (
    <ol className="td-standing">
      {standing(view.money).map((s, k) => (
        <li key={s} data-you={s === own || undefined}>
          <span>{k + 1}</span>
          <Token seat={s} letters={letters[s] ?? "?"} />
          {s === own ? "You" : names[s]}
          <b>{scoreText(view.config.mode, view.money[s] ?? 0)}</b>
        </li>
      ))}
    </ol>
  );
}

/** How often every sum came, beside how often it should: so you can see that the dice are fair. */
export function Sums({ sums }: { sums: readonly number[] }) {
  const all = sums.reduce((a, b) => a + b, 0);
  const rows = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => {
    const came = sums[n] ?? 0;
    return { n, came, should: (all * (6 - Math.abs(7 - n))) / 36 };
  });
  const most = Math.max(1, ...rows.map((r) => Math.max(r.came, r.should)));
  return (
    <figure className="td-sums">
      <figcaption>{`${all} throws. The line is what fair dice do`}</figcaption>
      <div>
        {rows.map(({ n, came, should }) => (
          <span key={n} data-seven={n === 7 || undefined}>
            <b>{came}</b>
            <i>
              <s style={{ height: `${(came / most) * 100}%` }} />
              <u style={{ bottom: `${(should / most) * 100}%` }} />
            </i>
            {n}
          </span>
        ))}
      </div>
    </figure>
  );
}
