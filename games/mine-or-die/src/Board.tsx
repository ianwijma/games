"use client";
/**
 * A minimal stub: a full-screen element. Part C (slice 1A, client) replaces it with the canvas
 * renderer, the input module and the inventory UI.
 */
import type { RealtimeBoardProps } from "@games/realtime";
import type { Action, Config, Controls, Event, Snapshot, State } from "./types";

export type BoardProps = RealtimeBoardProps<State, Controls, Action, Config, Snapshot, Event>;

export function Board(_props: BoardProps) {
  return (
    <div
      role="application"
      aria-label="Mine or Die"
      style={{ position: "fixed", inset: 0, background: "#1a1512", color: "#f2efe6" }}
    >
      Mine or Die
    </div>
  );
}
