"use client";
import { useEffect, useRef } from "react";
import { useKind } from "./kind";
import type { Hud, Play } from "./play";

/** When a card is over: what it brought. A new one only comes when you ask for it. */
export function End({ play, hud }: { play: Play; hud: Hud }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const { tasks } = useKind().machine;
  const { end, records } = hud;
  useEffect(() => {
    if (end && !sheet.current?.open) sheet.current?.showModal();
  }, [end]);
  if (!end) return null;
  const { ticked, coins, jackpot } = end.game;
  const done = ticked.filter(Boolean).length;
  const next = () => {
    sheet.current?.close();
    play.next();
  };
  return (
    <dialog
      ref={sheet}
      className="paper slip slot-end"
      aria-labelledby="slot-end-title"
      // Escape is the next card as well: there is nothing else to go back to.
      onCancel={(e) => {
        e.preventDefault();
        next();
      }}
    >
      <div>
        <h2 id="slot-end-title">{done === 9 ? "A full card!" : `${done} of 9 squares`}</h2>
        <div className="slot-stamps" aria-hidden="true">
          {ticked.map((t, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a square never moves
            <i key={i} className={t ? "slot-stamp done" : "slot-stamp"} />
          ))}
        </div>
        <p className="slot-total">
          <b>{coins}</b> coins
        </p>
        {jackpot > 0 && (
          <p className="slot-won">And a jackpot of {jackpot.toLocaleString("en")} coins</p>
        )}
        <p>
          {end.record && records.cards > 1 ? "Your best card so far" : `Your best: ${records.best}`}
        </p>
        {end.fresh.length > 0 && (
          <p className="slot-fresh">
            New in your book:{" "}
            {end.fresh.length > 3
              ? `${end.fresh.length} tasks`
              : end.fresh.map((t) => tasks[t]?.says).join(", ")}
          </p>
        )}
        <button type="button" className="btn primary block" onClick={next}>
          Another card
        </button>
      </div>
    </dialog>
  );
}
