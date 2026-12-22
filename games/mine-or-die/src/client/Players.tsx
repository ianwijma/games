"use client";
/**
 * The players sheet (2B, d36, d123): the owner's list of seats and the character each plays, and
 * the characters no seat plays (their items stay out of reach). A seat can be given another free
 * character, or a new one. A modal in the game's dark skin, like the world settings.
 */
import { useEffect, useRef, useState } from "react";
import { charactersIn } from "../characters";
import { worldFull } from "../limit";
import { M } from "../messages";
import type { State } from "../types";
import { useSheetGuard } from "./guard";
import { itemsText } from "./Join";

export function PlayersSheet({
  game,
  onAssign,
  onClose,
}: {
  game: State;
  /** Sends `assign`; answers the refusal text, or null once the rules accepted it. */
  onAssign(player: string, character: string | null): Promise<string | null>;
  onClose(): void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useSheetGuard(ref);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.open) return;
    // jsdom and very old browsers have no showModal: the dialog is then just shown.
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
  }, []);

  const rows = charactersIn(game);
  const seated = rows.filter((r) => r.seat !== null);
  // A character a waiting joiner's pick holds cannot be given to a seat (`assign` refuses it).
  const held = new Set(Object.values(game.picks).map((p) => p.c));
  const free = rows.filter((r) => r.seat === null);
  const canNew = !worldFull(game, game.seats, [], 1);

  const assign = async (player: string, character: string | null): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const why = await onAssign(player, character);
    setBusy(false);
    if (why !== null) setError(why);
    else setOpen(null);
  };

  return (
    <dialog
      ref={ref}
      className="mod-dialog"
      data-control
      aria-labelledby="mod-players-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.code === "Escape") {
          e.preventDefault();
          onClose();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="mod-dialog-box">
        <header className="mod-dialog-head">
          <h2 id="mod-players-title">Players</h2>
          <button
            type="button"
            className="mod-dialog-x"
            data-control
            aria-label="Close"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <div className="mod-dialog-body" data-scroll="y">
          <section className="mod-section">
            <h3>Seats</h3>
            <ul className="mod-players" aria-label="Seats">
              {seated.map((r) => {
                const seat = r.seat as string;
                const options = free.filter((c) => !held.has(c.id));
                const expanded = open === seat;
                return (
                  <li key={seat} className="mod-player" data-seat={seat}>
                    <div className="mod-player-head">
                      <span className="mod-player-text">
                        <span className="mod-player-name">{game.names[seat] ?? seat}</span>
                        <span className="mod-player-char">plays {r.name}</span>
                      </span>
                      <button
                        type="button"
                        className="mod-jbtn"
                        data-control
                        aria-expanded={expanded}
                        disabled={busy}
                        onClick={() => {
                          setError(null);
                          setOpen(expanded ? null : seat);
                        }}
                      >
                        Change
                      </button>
                    </div>
                    {expanded && (
                      <ul className="mod-pick-list" aria-label={`Characters for ${seat}`}>
                        {options.map((c) => (
                          <li key={c.id}>
                            <button
                              type="button"
                              className="mod-jbtn mod-pick"
                              data-control
                              disabled={busy}
                              onClick={() => void assign(seat, c.id)}
                            >
                              <span className="mod-pick-name">{c.name}</span>
                              <span className="mod-pick-items">{itemsText(c)}</span>
                            </button>
                          </li>
                        ))}
                        <li>
                          <button
                            type="button"
                            className="mod-jbtn mod-pick"
                            data-control
                            disabled={busy || !canNew}
                            onClick={() => void assign(seat, null)}
                          >
                            <span className="mod-pick-name">New character</span>
                            {!canNew && <span className="mod-pick-items">{M.full}</span>}
                          </button>
                        </li>
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="mod-section">
            <h3>Unassigned characters</h3>
            {free.length === 0 ? (
              <p className="mod-caption">None. Everyone has a character.</p>
            ) : (
              <ul className="mod-players" aria-label="Unassigned characters">
                {free.map((c) => (
                  <li key={c.id} className="mod-player" data-character={c.id}>
                    <span className="mod-player-text">
                      <span className="mod-player-name">{c.name}</span>
                      <span className="mod-player-char">{itemsText(c)}, out of reach</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {error !== null && (
            <p className="mod-players-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="mod-dialog-foot">
          <button type="button" className="mod-cancelbtn" data-control onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </dialog>
  );
}
