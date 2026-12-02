"use client";
/**
 * Bots on the screen (names and bets). `BotBadge` marks a bot wherever a name shows. `BetPanel` is
 * the bottom sheet a knocked-out person sees while only bots are left: tap a bot to back it, tap
 * another to change, until the countdown ends or everybody has picked. `RushChip` is what follows.
 */
import { useEffect, useState } from "react";
import { TICK_RATE } from "../rules/types";

/** The "BOT" pill, in the table look. Always next to a bot's name, never alone. */
export function BotBadge() {
  return (
    <span className="bx-bot" title="Bot">
      BOT
    </span>
  );
}

/** A name, with the BOT pill when it is a bot's. */
export function NameWithBadge({ name, bot }: { name: string; bot: boolean }) {
  return (
    <>
      <span className="bx-nm">{name}</span>
      {bot && <BotBadge />}
    </>
  );
}

export interface BetBot {
  seat: number;
  name: string;
  hp: number;
  /** This bot's maximum health (bots may differ from people in tutorial rounds). */
  maxHp: number;
  /** How many people back it. */
  backers: number;
}

/** Counts down to `until` (a tick) 30 times a second, from the board's estimate of the tick now. */
function Countdown({ until, getTick }: { until: number; getTick(): number }) {
  const [ticks, setTicks] = useState(() => Math.max(0, until - getTick()));
  useEffect(() => {
    const id = setInterval(() => setTicks(Math.max(0, until - getTick())), 1000 / TICK_RATE);
    return () => clearInterval(id);
  }, [until, getTick]);
  const total = 10 * TICK_RATE;
  const pct = Math.min(100, (ticks / total) * 100);
  return (
    <>
      <b className="bx-bet-secs" aria-hidden="true">
        {Math.ceil(ticks / TICK_RATE)}s
      </b>
      <div
        className="bx-bet-bar"
        role="progressbar"
        aria-label="Time to back a bot"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={Math.ceil(ticks / TICK_RATE)}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
    </>
  );
}

export function BetPanel({
  bots,
  mine,
  mineName,
  until,
  getTick,
  onPick,
}: {
  bots: readonly BetBot[];
  /** The bot seat you back, -1 for none. */
  mine: number;
  mineName: string | null;
  until: number;
  getTick(): number;
  onPick(seat: number): void;
}) {
  return (
    <section className="bx-bet" aria-label="Back a bot">
      <div className="bx-bet-head">
        <b>Only bots are left. Back one to win!</b>
        <Countdown until={until} getTick={getTick} />
      </div>
      <p className="bx-bet-sub" role="status">
        {mine >= 0 && mineName ? (
          <>
            You backed <b>{mineName}</b> · tap another to change
          </>
        ) : (
          "Tap a bot to back it."
        )}
      </p>
      {/* biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics when list-style is none */}
      <ul className="bx-bet-list" role="list">
        {bots.map((b) => {
          const pct = Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100));
          return (
            <li key={b.seat}>
              <button
                type="button"
                className={`bx-bet-bot${b.seat === mine ? " mine" : ""}`}
                aria-pressed={b.seat === mine}
                onClick={() => onPick(b.seat)}
              >
                <span className="bx-bet-name">
                  <NameWithBadge name={b.name} bot />
                </span>
                <span className="bx-bar bx-bet-hp" aria-hidden="true">
                  <span
                    className={`bx-fill${pct <= 30 ? " low" : ""}`}
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="bx-bet-meta">
                  {b.seat === mine ? "✓ Your pick" : ""}
                  {b.backers > 0 ? `${b.seat === mine ? " · " : ""}${b.backers} backing` : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** After the bets close: the lid is closing fast, and who you back. */
export function RushChip({ backing }: { backing: string | null }) {
  return (
    <div className="bx-note bx-rush" role="status">
      <span className="bx-rush-title">
        <b>Rush!</b> Lid slamming shut
      </span>
      {backing && (
        <span className="bx-rush-pick">
          <span>You backed</span>
          <NameWithBadge name={backing} bot />
        </span>
      )}
    </div>
  );
}
