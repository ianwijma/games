"use client";
import { type PokerChoice, pokerView, priceOf } from "@games/cards/poker";
import { useEffect, useMemo, useRef, useState } from "react";
import { bookNow, writeBook } from "./book";
import "./fast-poker.css";
import { Name, useTable } from "./Felt";
import { Ranks } from "./Menu";
import { useOpen } from "./Sheet";
import {
  type Goes,
  goesByItself,
  type Lesson as Hand,
  LESSONS,
  lessonPicks,
  lessonTable,
  type Step,
  TEACHERS,
} from "./school";
import { inHand, number, underName } from "./words";

const NOBODY: readonly number[] = [];
const CHIPS = 100;

/** Three hands that explain poker, on a table of their own over everything else. */
export function Lesson({ onClose }: { onClose(): void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useOpen(sheet);
  const [hand, setHand] = useState(0);
  const done = () => {
    const book = bookNow();
    if (!book.taught) writeBook({ ...book, taught: true });
    onClose();
  };
  return (
    <dialog ref={sheet} className="fp-lesson" aria-label="Poker in three hands" onClose={onClose}>
      {/* A table of its own for every hand: the first ones are open, and the last one is not. */}
      <OneHand
        key={hand}
        hand={hand}
        onClose={onClose}
        onDone={() => (hand + 1 < LESSONS.length ? setHand(hand + 1) : done())}
      />
    </dialog>
  );
}

function OneHand({ hand, onClose, onDone }: { hand: number; onClose(): void; onDone(): void }) {
  const lesson = LESSONS[hand] as Hand;
  const [table, setTable] = useState(() => lessonTable(hand));
  /** How many questions there were. */
  const [asked, setAsked] = useState(0);
  const [at, setAt] = useState(0);
  const view = useMemo(() => pokerView(table, 0), [table]);
  const { hud, play, root, picture, label, failed } = useTable(view, {
    ...{ own: 0, slow: NOBODY, lift: !lesson.open, alone: true },
  });
  const step = lesson.steps[at] as Step;
  const settled = hud !== null && !hud.moving;
  const goes = (choice: PokerChoice | null) => {
    play?.sound.tap();
    setTable((old) => lessonPicks(old, hand, asked, choice));
    setAsked((n) => n + 1);
  };
  const next = () => {
    if (at + 1 < lesson.steps.length) setAt(at + 1);
    else onDone();
  };

  // You went: the others play it out, one question after the other.
  const alone = settled && goesByItself(table);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for every question
  useEffect(() => {
    if (!alone) return;
    const timer = setTimeout(() => goes(null), 350);
    return () => clearTimeout(timer);
  }, [alone, asked]);

  // Looking at your cards is something to do as well: it counts when you let go again.
  const seen = hud?.seen ?? false;
  const looked = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when what you see changes
  useEffect(() => {
    if (step.goes !== "lift") return;
    if (seen) looked.current = true;
    else if (looked.current) next();
  }, [seen, step]);

  // The words belong to what lies there: they wait until it does.
  const over = table.phase === "show";
  const last = lesson.steps.length - 1;
  const waits = !settled || goesByItself(table) || (over && !hud.table.told);
  const says = waits && at > 0 ? null : step;
  const presses = (choice: Goes) => !waits && step.goes === choice;
  const key = (choice: PokerChoice, text: string) => (
    <button
      type="button"
      className={`btn ${presses(choice) ? "primary" : ""}`}
      disabled={!presses(choice)}
      onClick={() => {
        goes(choice);
        next();
      }}
    >
      {text}
      <small>{priceOf(table, 0, choice) || ""}</small>
    </button>
  );
  const own = view.seats[0];
  const text = own && (seen || lesson.open) ? inHand(own.cards, hud?.table.board ?? []) : "";

  return (
    <div className="fp" ref={root}>
      {picture}
      {hud && (
        <div className="fp-labels">
          {[1, 2, 3].map((seat) => {
            const said = hud.seats[seat];
            if (!said) return null;
            const has = CHIPS - said.put + (hud.table.told ? said.got : 0);
            return (
              <Name
                key={seat}
                refer={label(`name${seat}`)}
                name={TEACHERS[seat] ?? ""}
                under={underName(said, hud.table.board, has)}
                did={said.did}
                crowded={false}
              />
            );
          })}
          {hud.table.pot > 0 && (
            <p className="fp-pot" ref={label("pot")}>
              Pot {number(hud.table.pot)}
            </p>
          )}
        </div>
      )}
      <header className="fp-top">
        <button type="button" className="fp-round" aria-label="Stop the lesson" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path
              d="M6 6l12 12M18 6L6 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <div className="fp-plate">
          <b>{lesson.title}</b>
        </div>
        <span className="fp-round" aria-hidden="true" />
      </header>
      <div className="fp-bar fp-teaches">
        <div className="paper fp-says" aria-live="polite">
          <p>{says?.says ?? "Look at the table…"}</p>
          {says?.ranks && <Ranks />}
        </div>
        <p className="fp-hand">{text}</p>
        {step.goes === "next" ? (
          <button
            type="button"
            className="btn primary block fp-big"
            disabled={waits}
            onClick={() => {
              play?.sound.tap();
              next();
            }}
          >
            {at < last ? "Go on" : hand + 1 < LESSONS.length ? "Next hand" : "I can play poker"}
          </button>
        ) : (
          <div className="fp-three">
            {key("out", "Out")}
            {key("double", "Double")}
            {key("stay", "Stay")}
          </div>
        )}
      </div>
      {failed && (
        <div className="paper slip fp-over" role="alert">
          <h2>The table did not load</h2>
          <button type="button" className="btn primary block" onClick={onClose}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}
