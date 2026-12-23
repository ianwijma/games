"use client";
import type { SessionPlayer } from "@games/game";
import type { CSSProperties } from "react";
import { seatLayout } from "./lobby";
import type { LobbyHooks, LobbySlotProps } from "./types";

/**
 * The lobby's players panel: a card per seated player and one card for all open seats. A game adds
 * to it through `lobby.seatSlot` and `lobby.panelExtra`; `slot` is null until the settings are known.
 */
export function LobbyPlayers<C>({
  players,
  maxPlayers,
  lobby,
  openSeat,
  status,
  slot,
}: {
  players: readonly SessionPlayer[];
  maxPlayers: number;
  lobby: LobbyHooks<C> | undefined;
  openSeat: { label: string; hint?: string } | null;
  /** The lobby's status line: an open seat's hint is not said twice. */
  status: string;
  slot: LobbySlotProps<C> | null;
}) {
  const { total, open, compact } = seatLayout(maxPlayers, players.length, lobby);
  const SeatSlot = lobby?.seatSlot;
  const PanelExtra = lobby?.panelExtra;
  return (
    <section className="printed lobby-players">
      <div className="lobby-players-head">
        <h2 className="felt-label">Players</h2>
        <span className="lobby-count">
          {players.length} of {total}
        </span>
      </div>
      <ul
        className={`seat-cards${compact ? " compact" : ""}`}
        // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics when list-style is none
        role="list"
        aria-label="Players"
      >
        {players.map((p, i) => (
          <li key={p.id} className="seat-card" data-seat={p.id}>
            <div
              className={`token${p.connected ? "" : " away"}`}
              style={{ "--c": `var(--p${(i % 4) + 1})` } as CSSProperties}
              aria-hidden="true"
            >
              {Array.from(p.name)[0]?.toUpperCase() ?? "?"}
            </div>
            <span
              className="sr-only"
              role="img"
              aria-label={p.connected ? "connected" : "disconnected"}
            />
            <span className="seat-name">
              <span className="name" title={p.name}>
                {p.name}
              </span>
              {p.isYou && <span className="you"> · you</span>}
            </span>
            {p.isOwner ? (
              <span className="seat-state host">{p.connected ? "Host" : "Host · away"}</span>
            ) : (
              <span className={`seat-state${p.connected && p.ready ? "" : " wait"}`}>
                {!p.connected ? "Away" : p.ready ? "✓ Ready" : "Not ready"}
              </span>
            )}
            {SeatSlot && slot && (
              <div className="seat-slot">
                <SeatSlot {...slot} seat={slot.seats[i] ?? { id: p.id, name: p.name }} />
              </div>
            )}
          </li>
        ))}
        {open > 0 && (
          <li className="seat-card open">
            <div className={`token ${openSeat ? "filler" : "empty"}`} aria-hidden="true">
              {openSeat ? "\u{1F916}" : "+"}
            </div>
            <span className="seat-name">
              {openSeat ? `${openSeat.label} × ${open}` : `${open} open`}
            </span>
          </li>
        )}
      </ul>
      {PanelExtra && slot && (
        <div className="lobby-extra">
          <PanelExtra {...slot} />
        </div>
      )}
      {openSeat?.hint && open > 0 && openSeat.hint !== status && (
        <p className="muted lobby-hint">{openSeat.hint}</p>
      )}
    </section>
  );
}
