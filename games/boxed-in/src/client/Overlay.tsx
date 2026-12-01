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
): string {
  if (!result || result.winner === null) return "Round over";
  return result.winner === me ? "You won!" : `${nameOf(result.winner)} wins`;
}

export function ResultSlip({
  result,
  me,
  players,
  isOwner,
  backToLobby,
  leave,
}: {
  result: RealtimeResult | null;
  me: PlayerId | null;
  players: SessionPlayer[];
  isOwner: boolean;
  backToLobby(): Promise<void>;
  leave(): Promise<void>;
}) {
  const [leaving, setLeaving] = useState(false);
  const nameOf = (id: PlayerId) => players.find((p) => p.id === id)?.name ?? "Player";
  return (
    <div className="bx-result">
      <GameOver
        headline={headline(result, me, nameOf)}
        players={players}
        isOwner={isOwner}
        backToLobby={backToLobby}
      >
        {result && result.placements.length > 0 && (
          <ol className="bx-places" aria-label="Placements">
            {result.placements.map((id, i) => (
              <li key={id} className={id === me ? "me" : undefined}>
                <span className="bx-place">{i + 1}</span>
                <span className="bx-place-name">{nameOf(id)}</span>
                {id === me && <span className="bx-you">you</span>}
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
