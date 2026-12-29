"use client";
import { type Choice, costOf, hasSeen, type Seat, VALUES } from "@games/cards";
import type { CSSProperties } from "react";
import { mostOf, rulesOf, type View } from "./game";
import { CLAY } from "./look";
import type { Hud } from "./play";
import { number } from "./words";

const CHIPS = VALUES.filter((value) => value > 1).reverse();
const NAMES: Record<Choice, string> = {
  ...{ hit: "Hit", stand: "Stand", double: "Double", split: "Split" },
};

/** At your edge of the table: your chips, and what you can do now. One brass button at a time. */
export function Bar({
  view,
  hud,
  seat,
  own,
  purse,
  left,
  onStake,
  onDeal,
  onChoose,
}: {
  view: View;
  hud: Hud;
  seat: number;
  own: Seat;
  /** What you have, as far as you have seen it. */
  purse: number;
  /** Seconds that the others still wait for you. Null: nobody is in a hurry. */
  left: number | null;
  onStake(much: number): void;
  onDeal(): void;
  onChoose(choice: Choice): void;
}) {
  const rules = rulesOf(view);
  const chooses = view.table.phase === "turn" && own.hands.length > 0;
  const lies = view.table.phase === "bet" ? own.bet : 0;
  const most = mostOf(view, seat, lies);
  const busy = view.table.phase === "paid" && !hasSeen(hud, view.table).settled;
  const again = Math.min(own.last || 25, most);
  const cost = (choice: Choice) => costOf(view.table, rules, seat, choice);
  const may = (choice: Choice) => {
    const much = cost(choice);
    return hud.ready && much !== null && much <= (view.purses[seat] ?? 0);
  };
  const key = (choice: Choice, look: string) => (
    <button
      type="button"
      className={`btn ${look}`}
      disabled={!may(choice)}
      onClick={() => onChoose(choice)}
    >
      {NAMES[choice]}
      {(choice === "double" || choice === "split") && cost(choice) !== null && (
        <small>{number(cost(choice) ?? 0)} more</small>
      )}
    </button>
  );
  return (
    <div className="bj-bar">
      <div className="bj-row">
        <p className="bj-purse">
          <b>{number(purse)}</b> your chips
        </p>
        {left !== null && (
          <p className="pill bj-clock" role="timer" data-late={left <= 5 || undefined}>
            {left} s
          </p>
        )}
        {!chooses && lies > 0 && !own.ready && (
          <button type="button" className="btn small" onClick={() => onStake(0)}>
            Take back
          </button>
        )}
      </div>
      {chooses ? (
        <>
          {/* What this table does not have gets no button. The row stays, so the table does not move. */}
          <div className="bj-two">
            {rules.double && key("double", "")}
            {rules.split && key("split", "")}
          </div>
          <div className="bj-two">
            {key("stand", "bj-big")}
            {key("hit", "primary bj-big")}
          </div>
        </>
      ) : (
        <>
          {/* biome-ignore lint/a11y/useSemanticElements: a fieldset does not lay out as a grid everywhere */}
          <div className="bj-chips" role="group" aria-label="Put chips on your bet">
            {CHIPS.map((value) => {
              const [clay, blocks] = CLAY[value] ?? ["#000000", "#ffffff"];
              return (
                <button
                  key={value}
                  type="button"
                  className="bj-chip"
                  style={{ "--clay": clay, "--blocks": blocks } as CSSProperties}
                  aria-label={`${value} more`}
                  disabled={busy || lies + value > most}
                  onClick={() => onStake(lies + value)}
                >
                  <span>{value}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="btn primary block bj-big"
            disabled={busy || own.ready || most <= 0}
            onClick={onDeal}
          >
            {own.ready
              ? "Waiting for the others"
              : lies > 0
                ? `Deal, ${number(lies)} on it`
                : own.last > 0
                  ? `Again, ${number(again)}`
                  : `Deal, ${number(again)} on it`}
          </button>
        </>
      )}
    </div>
  );
}
