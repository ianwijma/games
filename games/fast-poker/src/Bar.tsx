"use client";
import { type PokerChoice, pokerSeat, priceOf } from "@games/cards/poker";
import type { ReactNode } from "react";
import { emptyIn } from "./config";
import { isEmpty, isRest, type View } from "./game";
import type { Hud } from "./play";
import { inHand, number, seenChips } from "./words";

/** At your edge of the table: your chips, what you hold, and what you can do now. One brass button. */
export function Bar({
  view,
  hud,
  seat,
  left,
  hint,
  isOwner,
  onPick,
  onNext,
  onShow,
  onStop,
}: {
  view: View;
  hud: Hud;
  seat: number;
  /** Seconds that the others still wait for you. Null: nobody is in a hurry. */
  left: number | null;
  /** What is going on, for when there is nothing to say about your cards. */
  hint: string;
  isOwner: boolean;
  onPick(choice: PokerChoice): void;
  onNext(): void;
  onShow(): void;
  onStop(): void;
}) {
  const { table, purses, owes, config, stage } = view;
  const own = pokerSeat(table, seat);
  const said = hud.seats[seat];
  const done = !hud.moving && hud.table.told;
  // What you won is not yours before you have seen it. And what lies under your cup does not show here
  // either: a friend beside you can read this too.
  const purse = seenChips(view, seat, said, done);
  const cards = own?.cards ?? [];
  const text = hud.seen || own?.open ? inHand(cards, hud.table.board) : "";
  // Whoever chooses last is already in what comes next. But first the cups go up, and until then nothing
  // here may tell what was under them.
  const down =
    own?.choice != null || said?.did === "chose" || (said?.did === "thinks" && !hud.ready);

  const rests = isRest(view) && !down;
  const price = (choice: PokerChoice) =>
    hud.ready && !down ? priceOf(table, seat, choice, purses[seat] ?? 0) : null;
  const follows = table.phase === "follow";
  const empty = isEmpty(view, seat);
  /** With this it is all you have. */
  const all = (much: number | null) => much !== null && much > 0 && much === purses[seat];

  let buttons: ReactNode;
  if (!rests) {
    const [stay, double] = [price("stay"), price("double")];
    const verb = follows ? "Follow" : "Stay";
    buttons = (
      <>
        <div className="fp-two">
          <button
            type="button"
            className="btn"
            disabled={price("out") === null}
            onClick={() => onPick("out")}
          >
            Out
          </button>
          <button
            type="button"
            className="btn"
            disabled={double === null}
            onClick={() => onPick("double")}
          >
            {double === null ? "Double" : `${all(double) ? "All in" : "Double"} ${number(double)}`}
          </button>
        </div>
        <button
          type="button"
          className="btn primary block fp-big"
          disabled={stay === null}
          onClick={() => onPick("stay")}
        >
          {stay !== null
            ? `${all(stay) ? "All in" : verb} ${number(stay)}`
            : down
              ? "Your cup is down"
              : !own?.plays
                ? "In from the next hand"
                : own.out
                  ? "You are out"
                  : own.all
                    ? "You are all in"
                    : verb}
        </button>
      </>
    );
  } else {
    const waits = view.ready[seat] ?? false;
    const shows = table.phase === "show" && done && own?.plays && !own.open;
    const plays = !empty || emptyIn(config) === "lend";
    const stops =
      isOwner && (config.win === "endless" || purses.filter((has) => has > 0).length < 2);
    const next = view.away[seat]
      ? "I am back"
      : table.hand === 0
        ? "Deal the cards"
        : config.win === "hands" && table.hand === config.hands - 1
          ? "Last hand"
          : "Next hand";
    buttons = (
      <>
        <div className="fp-two">
          {shows && (
            <button type="button" className="btn" onClick={onShow}>
              Show my cards
            </button>
          )}
          {stops && table.hand > 0 && (
            <button type="button" className="btn" disabled={!done} onClick={onStop}>
              End the evening
            </button>
          )}
        </div>
        <button
          type="button"
          className="btn primary block fp-big"
          disabled={waits || !plays || stage === "over" || (table.hand > 0 && !done)}
          onClick={onNext}
        >
          {!plays ? "You are out of chips" : waits ? "Waiting for the others" : next}
          {plays && !waits && <small>{number(view.next)} a step</small>}
        </button>
      </>
    );
  }
  return (
    <div className="fp-bar">
      <div className="fp-row">
        <p className="fp-purse">
          <b>{number(purse)}</b>
          {(owes[seat] ?? 0) > 0 && <span>owes {number(owes[seat] ?? 0)}</span>}
        </p>
        {/* Only while you can see your cards, so nobody reads it over your shoulder. */}
        <p className="fp-hand" data-how={!text ? "hint" : said?.did === "won" ? "won" : undefined}>
          {text || hint}
        </p>
        {left !== null && (
          <p className="pill fp-clock" role="timer" data-late={left <= 5 || undefined}>
            {left} s
          </p>
        )}
      </div>
      {buttons}
    </div>
  );
}
