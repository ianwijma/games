"use client";
import type { ReactNode } from "react";
import { Token } from "./Crew";
import { Face } from "./Face";
import type { View } from "./game";
import {
  AWAY,
  BIG,
  becomes,
  chanceOn,
  dieField,
  gives,
  SAME,
  SMALL,
  TOTALS,
  totalField,
} from "./odds";
import { dollars, fieldName, of100, short } from "./words";

/**
 * The cloth of "Open up", as a real table has it: with a lamp under every field. What can still come is lit, and what
 * cannot goes dark. On each stands what your money becomes when it wins.
 */
export function Cloth({
  view,
  own,
  letters,
  pick,
  may,
  lit,
  onPick,
}: {
  view: View;
  own: number;
  letters: readonly string[];
  /** Where you want your money now, or null: where it was. */
  pick: number | null;
  may: boolean;
  /** The field that a lesson is about. */
  lit: number | null;
  onPick(field: number): void;
}) {
  const { piles, opened, config, phase } = view;
  const pile = piles[own];
  const money = pile?.money || config.each;
  const on = pick === AWAY ? null : (pick ?? pile?.on ?? null);
  const all = opened.length === 3;
  // Until everybody is done nobody sees where the others go. After that their letters lie there.
  const others = (field: number) =>
    phase === "bet" && opened.length === 0
      ? []
      : piles.flatMap(({ on: there }, s) => (s !== own && there === field ? [s] : []));

  const field = (id: number, label: ReactNode, wide = false) => {
    const { worth, least, most, part } = chanceOn(id, opened);
    const dark = worth === 0;
    const won = all && gives(id, opened) > 0;
    const here = others(id);
    const wins = becomes(id, opened, money);
    const more = most > least ? "+" : "";
    return (
      <button
        key={id}
        type="button"
        className="dm-field"
        data-key={`field ${id}`}
        data-wide={wide || undefined}
        data-dark={dark || undefined}
        data-won={won || undefined}
        data-mine={on === id || undefined}
        data-lit={lit === id || undefined}
        disabled={!may || dark}
        aria-pressed={on === id}
        aria-label={
          dark
            ? `${fieldName(id)}: cannot come any more`
            : `${fieldName(id)}: ${of100(part)}, becomes ${dollars(wins)}${more ? " or more" : ""}`
        }
        onClick={() => onPick(id)}
      >
        <span>{label}</span>
        {!dark && !all && <small>{`${wide ? dollars(wins) : short(wins)}${more}`}</small>}
        {here.length > 0 && (
          <i aria-hidden="true">
            {here.slice(0, 3).map((s) => (
              <Token key={s} seat={s} letters={letters[s] ?? "?"} />
            ))}
          </i>
        )}
      </button>
    );
  };
  const row = (from: number, to: number) => (
    <div>{TOTALS.slice(from, to).map((n) => field(totalField(n), n))}</div>
  );
  return (
    <fieldset className="dm-cloth" aria-label="The cloth">
      <div>
        {field(SMALL, "Small, 3 to 10", true)}
        {field(BIG, "Big, 11 to 18", true)}
      </div>
      {row(0, 8)}
      {row(8, 16)}
      <div>
        {[1, 2, 3, 4, 5, 6].map((n) => field(dieField(n), <Face eyes={n} />))}
        {field(SAME, "3 same")}
      </div>
    </fieldset>
  );
}
