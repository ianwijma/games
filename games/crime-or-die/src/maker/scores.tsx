/** The score of the map: rule by rule, with a way to the spots where it could be better. */
import { useState } from "react";
import type { Check, Score } from "../score/common";

/** One rule with weak spots, and which of those you look at. */
export interface Tour {
  check: Check;
  at: number;
}

const gradeOf = (c: Check): "good" | "fair" | "bad" =>
  c.score > 0.95 ? "good" : c.must || c.score < 0.5 ? "bad" : "fair";
const MARK = { good: "✓", fair: "!", bad: "✗" } as const;
const WORD = { good: "Good", fair: "Could be better", bad: "Not good" } as const;

export function Scores({ score, onShow }: { score: Score | null; onShow: (c: Check) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!score) return <p className="cod-note cod-after">Working it out…</p>;
  // The weakest first: those are the ones to look at. The order stays the same between equals.
  const list = [...score.checks].sort(
    (a, b) => Number(b.must && b.score < 1) - Number(a.must && a.score < 1) || a.score - b.score,
  );
  return (
    <>
      <p className="cod-total">
        <strong>{score.total}</strong> of 100
      </p>
      <ul className="cod-checks">
        {list.map((c) => {
          const grade = gradeOf(c);
          const isOpen = open === c.name;
          return (
            <li key={c.name}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : c.name)}
              >
                <span className="cod-grade" data-grade={grade} role="img" aria-label={WORD[grade]}>
                  {MARK[grade]}
                </span>
                <span>{c.name}</span>
              </button>
              {isOpen && (
                <div className="cod-why">
                  <p>{c.why}</p>
                  <dl className="cod-facts">
                    <dt>This map</dt>
                    <dd>{c.found}</dd>
                    <dt>Wanted</dt>
                    <dd>{c.wanted}</dd>
                    <dt>Counts for</dt>
                    <dd>{c.must ? "a must" : `${c.weight} of 3`}</dd>
                  </dl>
                  {c.spots.length > 0 && (
                    <button type="button" className="cod-block" onClick={() => onShow(c)}>
                      {grade === "good" ? "Show the weakest spots" : "Show where"} ({c.spots.length}
                      )
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The bar over the map while you go past the spots of one rule. */
export function TourBar({ tour, onGo }: { tour: Tour; onGo: (at: number | null) => void }) {
  const { check, at } = tour;
  const count = check.spots.length;
  return (
    <div className="cod-tour" role="status">
      <p>
        <strong>{check.name}</strong>
        <span>
          {at + 1} of {count}
        </span>
      </p>
      <button
        type="button"
        aria-label="Spot before this one"
        disabled={count < 2}
        onClick={() => onGo((at + count - 1) % count)}
      >
        ‹
      </button>
      <button
        type="button"
        aria-label="Next spot"
        disabled={count < 2}
        onClick={() => onGo((at + 1) % count)}
      >
        ›
      </button>
      <button type="button" aria-label="Stop looking at spots" onClick={() => onGo(null)}>
        ✕
      </button>
    </div>
  );
}
