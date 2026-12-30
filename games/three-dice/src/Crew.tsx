"use client";
import type { CSSProperties } from "react";
import { openerOf, standing, type View } from "./game";
import { colourOf, inkOn } from "./look";
import { sumOf, waysOf } from "./odds";
import { type Mood, scoreText, short, shoutOf } from "./words";

const dye = (seat: number): CSSProperties => {
  const colour = colourOf(seat);
  return { background: colour, color: inkOn(colour) };
};
export function Token({ seat, letters }: { seat: number; letters: string }) {
  return (
    <span className="dm-token" style={dye(seat)}>
      {letters}
    </span>
  );
}

/** With so many or fewer there is room for a word beside everybody, and with a few more under them. */
const [BESIDE, UNDER] = [4, 6] as const;

/** What there is to say about somebody now, in a word. */
function noteOf(view: View, seat: number): { text: string; mood?: Mood } {
  const { phase, config, piles, hearts, still, runs, calls, waits, opened, ready } = view;
  if (config.mode === "liar") return { text: "♥".repeat(hearts[seat] ?? 0) || "out" };
  if (config.mode === "streak") {
    if (!still[seat]) return { text: "out", mood: "bad" };
    const call = calls[seat];
    if (call && phase !== "shake") return { text: call.up ? "higher" : "lower" };
    if (phase === "guess" && waits[seat]) return { text: "waits" };
    return { text: `${runs[seat] ?? 0}` };
  }
  const money = piles[seat]?.money ?? 0;
  if (phase === "bet" && opened.length === 0) return { text: ready[seat] ? "ready" : "..." };
  if (phase === "shake" || phase === "over") return { text: short(view.money[seat] ?? 0) };
  if (money === 0) return { text: "gone", mood: "bad" };
  return { text: short(money), mood: money > config.each ? "good" : "plain" };
}
/** What somebody says out loud now. */
function saysOf(view: View, seat: number): string | null {
  const { phase, said, shouts, verdict } = view;
  if (said?.seat === seat && !verdict && (phase === "judge" || phase === "open")) {
    return `At least ${said.many}`;
  }
  if (phase === "open" && view.judge === seat && view.opened.length === 0) return "Liar!";
  return shouts[seat] ? shoutOf(view, seat) : null;
}

/** Everybody around the table: who has the dome, how they stand, and what they say. */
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
  const { mode } = view.config;
  return (
    <ul className="dm-crew" data-few={few} aria-label="Everybody at the table">
      {view.chairs.map((_, seat) => {
        const note = noteOf(view, seat);
        const says = saysOf(view, seat);
        const has = seat === openerOf(view) && view.phase !== "bet" && view.phase !== "guess";
        const off =
          mode === "liar" ? view.hearts[seat] === 0 : mode === "streak" && !view.still[seat];
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: a seat is its number
            key={seat}
            className="dm-person"
            data-has={has || undefined}
            data-off={off || undefined}
            data-away={view.away[seat] || undefined}
          >
            <Token seat={seat} letters={letters[seat] ?? "?"} />
            <span className="sr-only">
              {`${seat === own ? "You" : names[seat]}${has ? ", with the dome" : ""}: `}
            </span>
            <small className={few ? "dm-note" : "sr-only"} data-mood={note.mood}>
              {note.text}
            </small>
            {says && (
              <em data-end={seat >= many / 2 || undefined} role="status">
                {says}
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
    <ol className="dm-standing">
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

/** How often every total came, beside how often it should: so you can see that the dice are fair. */
export function Sums({ sums }: { sums: readonly number[] }) {
  const all = sumOf(sums);
  const rows = Array.from({ length: 16 }, (_, k) => k + 3).map((n) => {
    const came = sums[n] ?? 0;
    return { n, came, should: (all * waysOf(n)) / 216 };
  });
  const most = Math.max(1, ...rows.map((r) => Math.max(r.came, r.should)));
  return (
    <figure className="dm-sums">
      <figcaption>{`${all} times shaken. The line is what fair dice do`}</figcaption>
      <div>
        {rows.map(({ n, came, should }) => (
          <span key={n}>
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
