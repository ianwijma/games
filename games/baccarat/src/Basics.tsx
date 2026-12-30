"use client";
import { digit, RANKS, rankOf, suitOf } from "@games/cards/baccarat";
import { useEffect, useRef, useState } from "react";
import { BASICS } from "./counting";

/** Spades, hearts, clubs and diamonds as shapes: letters would come out as emoji on some phones. */
const SUITS = [
  "M0-9C-2-5-8-2-8 3-8 7-3 8-1 5-1 8-2 9-4 10H4C2 9 1 8 1 5 3 8 8 7 8 3 8-2 2-5 0-9Z",
  "M0 9C-6 3-9 0-9-4-9-8-3-9 0-5 3-9 9-8 9-4 9 0 6 3 0 9Z",
  "M0-9A4 4 0 0 1 3.500-3A4 4 0 1 1 1 3C1 7 2 9 4 10H-4C-2 9-1 7-1 3A4 4 0 1 1-3.500-3A4 4 0 0 1 0-9Z",
  "M0-10 7 0 0 10-7 0Z",
] as const;
function Card({ card }: { card: number }) {
  const suit = suitOf(card);
  const red = suit === 1 || suit === 3;
  return (
    <span className="bc-mini" data-red={red || undefined}>
      <b>{RANKS[rankOf(card)]}</b>
      <svg viewBox="-10 -11 20 22" width="22" height="24" aria-hidden="true">
        <path d={SUITS[suit]} fill="currentColor" />
      </svg>
      <span className="sr-only">{["spades", "hearts", "clubs", "diamonds"][suit]}</span>
    </span>
  );
}

/** One question about counting: every answer says why, and only the right one goes on. */
export function Basics({ k, onDone }: { k: number; onDone(): void }) {
  const question = BASICS[k];
  /** What they tried, the last one at the end. What is not it stays crossed off. */
  const [tried, setTried] = useState<readonly number[]>([]);
  const said = tried.at(-1);
  const on = useRef<HTMLButtonElement>(null);
  const good = question !== undefined && said === digit(question.cards);
  useEffect(() => {
    if (good) on.current?.focus({ preventScroll: true });
  }, [good]);
  if (!question) return null;
  const [says, why] = question.answers.find(({ total }) => total === said)?.says ?? question.ask;
  return (
    <>
      <p className="bc-cards">
        {question.cards.map((card) => (
          <Card key={card} card={card} />
        ))}
      </p>
      <div aria-live="polite">
        <b>{says}</b>
        <p>{why}</p>
      </div>
      {good ? (
        <button ref={on} type="button" className="btn primary" onClick={onDone}>
          Go on
        </button>
      ) : (
        <div className="bc-answers">
          {question.answers.map(({ total }) => (
            <button
              key={total}
              type="button"
              className="btn"
              disabled={tried.includes(total)}
              onClick={() => setTried([...tried, total])}
            >
              {total}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
