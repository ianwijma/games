"use client";
import { type PokerChoice, pokerView, priceOf } from "@games/cards/poker";
import { useEffect, useMemo, useRef, useState } from "react";
import { bookNow, writeBook } from "./book";
import "./fast-poker.css";
import { Name, useTable } from "./Felt";
import { Ranks } from "./Menu";
import { Points } from "./Points";
import { momentOf } from "./play";
import { useOpen } from "./Sheet";
import {
  cardsOf,
  chances,
  emptyTable,
  goesByItself,
  type Lesson as Hand,
  LESSONS,
  lessonPicks,
  lessonShows,
  lessonTable,
  RULES,
  type Step,
  showsLater,
  TEACHERS,
} from "./school";
import { inHand, number, underName } from "./words";

const NOBODY: readonly number[] = [];
const CHIPS = 100;
const SAID: Record<PokerChoice, string> = { out: "Out", stay: "Stay", double: "Double" };
/** So long (ms) words stand there before a tap on the table goes on: somebody may just be tapping. */
const READ = 450;

/** Three hands that explain poker, on a table of their own over everything else. */
export function Lesson({ onClose }: { onClose(): void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useOpen(sheet);
  const done = () => {
    const book = bookNow();
    if (!book.taught) writeBook({ ...book, taught: true });
    onClose();
  };
  return (
    <dialog ref={sheet} className="fp-lesson" aria-label="Poker in three hands" onClose={onClose}>
      <Hands onClose={onClose} onDone={done} />
    </dialog>
  );
}

/** Where they are: which hand, which words, and how many questions there were. */
interface Where {
  hand: number;
  at: number;
  asked: number;
  /** What they tried that is not the best here. */
  tried: readonly PokerChoice[];
}

function Hands({ onClose, onDone }: { onClose(): void; onDone(): void }) {
  const [table, setTable] = useState(emptyTable);
  const [{ hand, at, asked, tried }, setWhere] = useState<Where>({
    ...{ hand: 0, at: 0, asked: 0, tried: [] },
  });
  const lesson = LESSONS[hand] as Hand;
  const step = lesson.steps[at] as Step;
  const view = useMemo(() => pokerView(table, 0), [table]);
  const { hud, play, root, picture, label, failed } = useTable(view, {
    ...{ own: 0, slow: NOBODY, lift: true, alone: true },
  });

  // The first cards come when there is a table to see them on.
  const empty = table.phase === "rest";
  useEffect(() => {
    if (play && empty) setTable(lessonTable(0));
  }, [play, empty]);

  /** What the table says is about what lies there now, and not about the moment before. */
  const now = hud !== null && !empty && hud.moment === momentOf(view) ? hud : null;
  const settled = now !== null && !now.moving;
  const seen = now?.seen ?? false;
  const over = table.phase === "show";
  const told = over && (now?.table.told ?? false);
  const itself = goesByItself(table);
  const later = showsLater(table, hand);
  /**
   * The words belong to what lies there, so they wait until it does. Who won is there as soon as you see
   * it, when the chips still have to go: unless somebody comes back to show what they had.
   */
  const waits =
    itself ||
    later ||
    (over && lesson.shows === undefined ? !told : !settled) ||
    (lesson.open && !seen);

  // In the open hands yours turn over too, as soon as they lie there.
  const turns = lesson.open && settled && !seen;
  useEffect(() => {
    if (turns) play?.look();
  }, [turns, play]);

  const goes = (choice: PokerChoice | null) => {
    setTable((old) => lessonPicks(old, hand, asked, choice));
    setWhere((old) => ({ ...old, asked: old.asked + 1 }));
  };
  // You went: the others play it out, one question after the other, and quicker, because you only look.
  const alone = settled && itself;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for every question
  useEffect(() => {
    if (!alone) return;
    const timer = setTimeout(() => goes(null), 200);
    return () => clearTimeout(timer);
  }, [alone, asked]);
  const watches = itself || (over && !told && table.seats[0]?.out === true);
  useEffect(() => {
    if (play) play.quick = watches;
  }, [play, watches]);
  // Somebody shows what they had.
  const reveals = told && later;
  useEffect(() => {
    if (reveals) setTable((old) => lessonShows(old, hand));
  }, [reveals, hand]);

  const next = () => {
    if (at + 1 < lesson.steps.length) return setWhere((old) => ({ ...old, at: at + 1, tried: [] }));
    if (hand + 1 >= LESSONS.length) return onDone();
    setTable(lessonTable(hand + 1));
    setWhere({ hand: hand + 1, at: 0, asked: 0, tried: [] });
  };
  const id = waits ? null : `${hand}.${at}.${tried.length}`;
  const since = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (id === null) return;
    since.current = performance.now();
    button.current?.focus({ preventScroll: true });
  }, [id]);
  const reads = !waits && step.goes === "next";
  const goOn = () => {
    if (!reads) return;
    play?.sound.tap();
    next();
  };

  // Looking at your cards is something to do as well: it counts when you let go again.
  const looked = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when what you see changes
  useEffect(() => {
    if (step.goes !== "lift" || waits) return;
    if (seen) looked.current = true;
    else if (looked.current) next();
  }, [seen, step, waits]);

  // Every choice may be tapped. One that is worth less says why, and then the best one lights up.
  const asks = !waits && step.goes !== "next" && step.goes !== "lift";
  const lit = asks && (!step.ask || tried.length > 0) ? step.goes : null;
  const choose = (choice: PokerChoice) => {
    play?.sound.tap();
    if (choice === step.goes) {
      goes(choice);
      next();
    } else setWhere((old) => ({ ...old, tried: [...old.tried, choice] }));
  };
  const key = (choice: PokerChoice, more = "") => (
    <button
      type="button"
      className={`btn ${more} ${lit === choice ? "primary fp-lit" : ""}`}
      disabled={!asks || tried.includes(choice)}
      onClick={() => choose(choice)}
    >
      {SAID[choice]} {(asks && priceOf(table, 0, choice)) || ""}
    </button>
  );
  const wrong = tried.at(-1);
  const [says, why] = wrong ? [`${SAID[wrong]}?`, step.not?.[wrong] ?? ""] : [step.says, step.why];

  // How often everybody wins, by what lies on the table at this moment.
  const board = hud?.table.board.length ?? 0;
  const gone = hud ? [0, 1, 2, 3].map((k) => hud.seats[k]?.did === "out").join() : "";
  const often = useMemo(() => {
    if (!lesson.begins) return null;
    if (board < 3) return lesson.begins;
    return chances(
      lesson.hands.map(cardsOf),
      cardsOf(lesson.board).slice(0, board),
      gone.split(",").map((g) => g === "true"),
    );
  }, [lesson, board, gone]);

  const cards = view.seats[0]?.cards ?? [];
  const text = seen ? inHand(cards, hud?.table.board ?? []) : "";
  const purse = (seat: number) => {
    const said = hud?.seats[seat];
    // What somebody won is theirs when it has left the middle.
    const got = hud?.table.told && hud.table.pot === 0 ? (said?.got ?? 0) : 0;
    return CHIPS - (said?.put ?? 0) + got;
  };
  const last = at === lesson.steps.length - 1;

  return (
    <div className="fp" ref={root}>
      {picture}
      {hud && (
        <div className="fp-labels">
          {[0, 1, 2, 3].map((seat) => {
            const said = hud.seats[seat];
            const chance =
              often && !empty && said?.did !== "out" && said?.did !== "won"
                ? Math.round(often[seat] ?? 0)
                : undefined;
            // You know what you have: your own only says how often you win.
            if (!said || (seat === 0 && (chance === undefined || !seen))) return null;
            const under = underName(said, hud.table.board, purse(seat));
            return (
              <Name
                key={seat}
                refer={label(`name${seat}`)}
                name={TEACHERS[seat] ?? ""}
                under={chance === undefined ? under : `${chance}%`}
                chance={chance}
                you={seat === 0}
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
      {/* Anywhere on the table goes on. For the keyboard there is the button in the bubble. */}
      {reads && (
        <button
          type="button"
          className="fp-anywhere"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => performance.now() - since.current > READ && goOn()}
        />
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
      <Points id={id} at={step.at} play={play} root={root}>
        <div aria-live="polite">
          <b>{says}</b>
          {why && <p>{why}</p>}
        </div>
        {step.list === "ranks" && <Ranks mark={2} />}
        {step.list === "rules" && (
          <dl className="fp-rules">
            {RULES.map(([when, what, because]) => (
              <div key={when}>
                <dt>{when}</dt>
                <dd>
                  <b>{what}</b> {because}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {reads && (
          <button ref={button} type="button" className="btn primary" onClick={goOn}>
            {!last ? "Go on" : hand + 1 < LESSONS.length ? "Next hand" : "I can play poker"}
          </button>
        )}
      </Points>
      <div className="fp-bar">
        <div className="fp-row">
          <p className="fp-purse">
            <b>{number(purse(0))}</b>
          </p>
          <p className="fp-hand">{text}</p>
        </div>
        <div className="fp-two">
          {key("out")}
          {key("double")}
        </div>
        {key("stay", "block fp-big")}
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
