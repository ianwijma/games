"use client";
/**
 * Connection note and end of round (plan C8). The note sits over the last frame, which stays on the
 * canvas; it is gone as soon as `view.overlay` clears. The result is the shared GameOver slip with
 * the placements, you highlighted, plus a Leave button for everyone.
 */
import type { PlayerId, SessionPlayer } from "@games/game";
import { GameOver } from "@games/react";
import type { ConnectionOverlay, RealtimeResult } from "@games/realtime";
import { useState } from "react";
import { isBotId } from "../rules/bot/names";
import { TICK_RATE } from "../rules/types";
import { NameWithBadge } from "./Bet";
import { nameFor } from "./bots";

const NOTES: Record<Exclude<ConnectionOverlay, null>, string> = {
  waiting: "Waiting…",
  "switching-host": "Switching host…",
  reconnecting: "Reconnecting…",
};

export function ConnectionNote({ overlay }: { overlay: ConnectionOverlay }) {
  if (!overlay) return null;
  return (
    <div className="bx-note bx-conn" role="status" aria-live="polite">
      {NOTES[overlay]}
    </div>
  );
}

/** The headline for a finished round. */
export function headline(
  result: RealtimeResult | null,
  me: PlayerId | null,
  nameOf: (id: PlayerId) => string,
  /** You backed the winning bot. */
  backedWinner = false,
): string {
  if (!result || result.winner === null) return "Round over";
  if (result.winner === me) return "You won!";
  if (isBotId(result.winner)) {
    return backedWinner ? "Your bot won!" : `${nameOf(result.winner)} (bot) wins`;
  }
  return `${nameOf(result.winner)} wins`;
}

type Stats = Record<string, number> | undefined;

/** Seconds survived as m:ss. */
export function survivalText(ticks: number): string {
  const s = Math.floor(Math.max(0, ticks) / TICK_RATE);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const count = (key: string) => (s: Stats) => (typeof s?.[key] === "number" ? String(s[key]) : "-");

/** The results columns, in order: header, class, and the cell text for one seat's stats. */
const STAT_COLUMNS: { head: string; cls: string; show(s: Stats): string }[] = [
  { head: "KO", cls: "ko", show: count("kos") },
  { head: "AST", cls: "ast", show: count("assists") },
  { head: "DMG", cls: "dmg", show: count("dealt") },
  {
    head: "TIME",
    cls: "time",
    show: (s) => (typeof s?.alive === "number" ? survivalText(s.alive) : "-"),
  },
];

export function ResultSlip({
  result,
  me,
  players,
  isOwner,
  backers = [],
  backedWinner = false,
  backToLobby,
  leave,
}: {
  result: RealtimeResult | null;
  me: PlayerId | null;
  players: SessionPlayer[];
  isOwner: boolean;
  /** Ids of the people who backed the winning bot (they count as winners too). */
  backers?: readonly PlayerId[];
  /** You are one of them. */
  backedWinner?: boolean;
  backToLobby(): Promise<void>;
  leave(): Promise<void>;
}) {
  const [leaving, setLeaving] = useState(false);
  // Bots are not lobby players: their names come from their ids.
  const nameOf = (id: PlayerId) => nameFor(id, players).name;
  const winner = result?.winner ?? null;
  const hasStats = result?.stats !== undefined;
  return (
    <div className="bx-result">
      <GameOver
        headline={headline(result, me, nameOf, backedWinner)}
        players={players}
        isOwner={isOwner}
        backToLobby={backToLobby}
      >
        {winner !== null && isBotId(winner) && (
          <p className="bx-backers">
            <b>Winner:</b> <NameWithBadge name={nameOf(winner)} bot />
          </p>
        )}
        {backers.length > 0 && (
          <p className="bx-backers">
            <b>Backed by:</b> {backers.map((id) => (id === me ? "you" : nameOf(id))).join(", ")}
          </p>
        )}
        {result && result.placements.length > 0 && (
          <ol className={`bx-places${hasStats ? " has-stats" : ""}`} aria-label="Placements">
            {hasStats && (
              // Inside the list, stuck to its top, so the columns line up with the rows even when
              // a scrollbar takes some width.
              <li className="bx-stats-head" aria-hidden="true">
                <span className="bx-place" />
                <span className="bx-place-name" />
                {STAT_COLUMNS.map((c) => (
                  <span key={c.head} className={`bx-stat ${c.cls}`}>
                    {c.head}
                  </span>
                ))}
              </li>
            )}
            {result.placements.map((id, i) => {
              const stats = result.stats?.[id];
              return (
                <li key={id} className={id === me ? "me" : undefined}>
                  <span className="bx-place">{i + 1}</span>
                  <span className="bx-place-name">
                    <NameWithBadge name={nameOf(id)} bot={isBotId(id)} />
                  </span>
                  {id === me && <span className="bx-you">you</span>}
                  {backers.includes(id) && (
                    <span className="bx-you">{hasStats ? "backed" : "backed the winner"}</span>
                  )}
                  {hasStats &&
                    STAT_COLUMNS.map((c) => (
                      <span key={c.head} className={`bx-stat ${c.cls}`}>
                        {c.show(stats)}
                      </span>
                    ))}
                </li>
              );
            })}
          </ol>
        )}
      </GameOver>
      <button
        type="button"
        className="btn bx-leave-all"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          leave()
            .catch(() => {})
            .finally(() => setLeaving(false));
        }}
      >
        Leave
      </button>
    </div>
  );
}
