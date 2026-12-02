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
          <ol className="bx-places" aria-label="Placements">
            {result.placements.map((id, i) => (
              <li key={id} className={id === me ? "me" : undefined}>
                <span className="bx-place">{i + 1}</span>
                <span className="bx-place-name">
                  <NameWithBadge name={nameOf(id)} bot={isBotId(id)} />
                </span>
                {id === me && <span className="bx-you">you</span>}
                {backers.includes(id) && <span className="bx-you">backed the winner</span>}
              </li>
            ))}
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
