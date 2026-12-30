"use client";
import type { CSSProperties } from "react";
import { BANCO } from "./bank";
import type { View } from "./game";
import { colourOf, inkOn } from "./look";
import { scoreOf, standing } from "./state";
import { change, dollars } from "./words";

const dye = (seat: number): CSSProperties => {
  const colour = colourOf(seat);
  return { background: colour, color: inkOn(colour) };
};
export function Token({ seat, letters }: { seat: number; letters: string }) {
  return (
    <span className="bc-token" style={dye(seat)}>
      {letters}
    </span>
  );
}

/** With so many or fewer there is room for a word beside everybody, and with a few more under them. */
const [BESIDE, UNDER] = [4, 6] as const;

/** What there is to say about somebody now, in a word or two. */
function noteOf(view: View, seat: number): { text: string; mood?: "good" | "bad" } {
  const { phase, config, gains, ready, nines, squeeze, bank } = view;
  const score = dollars(scoreOf(view, seat));
  const gain = gains[seat] ?? 0;
  if ((phase === "told" || phase === "hold") && gain !== 0) {
    return { text: change(gain), mood: gain > 0 ? "good" : "bad" };
  }
  if (config.mode === "nines") {
    if (phase === "lay") return { text: ready[seat] ? "ready" : "..." };
    return { text: phase === "told" ? `${nines.wins[seat] ?? 0} of 6` : score };
  }
  if (config.mode === "squeeze") {
    const bet = squeeze.bets[seat];
    if (!bet || phase === "told" || phase === "over") return { text: score };
    if (bet.took !== null) return { text: `took $${bet.took}`, mood: "good" };
    return { text: `${bet.side === 0 ? "P" : "B"} $${bet.much + (bet.more?.much ?? 0)}` };
  }
  if (phase === "dare" && seat !== bank.holder) {
    const dare = bank.dares[seat];
    if (dare === BANCO) return { text: "banco!" };
    return { text: ready[seat] ? "ready" : "..." };
  }
  if (phase !== "told" && phase !== "over" && bank.banco === seat) return { text: "banco!" };
  const bet = bank.bets[seat] ?? 0;
  const plays = phase === "look" || phase === "choose" || phase === "bend" || phase === "show";
  return { text: plays && bet > 0 ? `in $${bet}` : score };
}

/** Everybody around the table: what they have, what they are in for, and what they shout. */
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
  const special = mode === "bank" ? view.bank.holder : (view.bend?.turner ?? null);
  return (
    <ul className="bc-crew" data-few={few} aria-label="Everybody at the table">
      {view.chairs.map((_, seat) => {
        const note = noteOf(view, seat);
        const shout = view.phase === "hold" ? view.bank.shouts[seat] : null;
        const holds = seat === special;
        const what = mode === "bank" ? ", the bank" : ", with the card";
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: a seat is its number
            key={seat}
            className="bc-person"
            data-holds={holds || undefined}
            data-away={view.away[seat] || undefined}
          >
            <Token seat={seat} letters={letters[seat] ?? "?"} />
            <span className="sr-only">
              {`${seat === own ? "You" : names[seat]}${holds ? what : ""}: `}
            </span>
            <small className={few ? "bc-note" : "sr-only"} data-mood={note.mood}>
              {note.text}
            </small>
            {shout && (
              <em data-end={seat >= view.chairs.length / 2 || undefined} role="status">
                {shout === "on" ? "Go on!" : "Take it!"}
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
    <ol className="bc-standing">
      {standing(view).map((s, k) => (
        <li key={s} data-you={s === own || undefined}>
          <span>{k + 1}</span>
          <Token seat={s} letters={letters[s] ?? "?"} />
          {s === own ? "You" : names[s]}
          {(view.loans[s] ?? 0) > 0 && <small>{`${dollars(view.loans[s] ?? 0)} lent`}</small>}
          <b>{dollars(scoreOf(view, s))}</b>
        </li>
      ))}
    </ol>
  );
}

/** The road: who won, round after round. The same one again goes under it, and another begins a new column. */
export function Road({ road }: { road: View["squeeze"]["road"] }) {
  const columns: { side: 0 | 1; many: number }[] = [];
  let draws = 0;
  for (const won of road) {
    const last = columns.at(-1);
    if (won === 2) draws++;
    else if (last?.side === won) last.many++;
    else columns.push({ side: won, many: 1 });
  }
  if (road.length === 0) return null;
  const count = (side: 0 | 1) => road.filter((w) => w === side).length;
  return (
    <div
      className="bc-road"
      role="img"
      aria-label={`Player won ${count(0)}, Bank ${count(1)}, and nobody ${draws}`}
    >
      {columns.slice(-12).map(({ side, many }, c) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a column stays where it is
        <span key={c}>
          {Array.from({ length: Math.min(many, 4) }, (_, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
            <i key={k} data-side={side}>
              {k === 3 && many > 4 ? many : side === 0 ? "P" : "B"}
            </i>
          ))}
        </span>
      ))}
    </div>
  );
}
