"use client";
/**
 * The lobby of a room that continues a saved world (2B, d123): each seat and the character it
 * plays, from `Config.picks`. Seats without a pick get a new character. The owner changes a seat's
 * character here; everyone else reads it. The device that played a character last is only a hint.
 */
import { useId } from "react";
import { suggestFor } from "../characters";
import type { Character, Config, Pick } from "../types";
import { itemsText } from "./Join";

/** A seat in the lobby. `device` is the peer's `meta.device` when the shell knows it. */
export interface LobbySeat {
  id: string;
  name: string;
  device?: string | undefined;
  isOwner?: boolean;
}

/**
 * What the owner's own seat starts on (d331): the character this device played last, or the only
 * one there is. Null once the seat has a pick ("New character" included), or when there is no
 * good guess. Guests are only hinted.
 */
export function ownerDefault(
  seats: readonly LobbySeat[],
  saved: readonly Character[],
  picks: NonNullable<Config["picks"]>,
): { seat: string; pick: Pick } | null {
  const seat = seats.find((s) => s.isOwner);
  if (!seat || picks[seat.id]) return null;
  const c = suggestFor(saved, seat.device) ?? (saved.length === 1 ? (saved[0]?.id ?? null) : null);
  if (c === null || Object.values(picks).some((p) => p.c === c)) return null;
  return { seat: seat.id, pick: { c, device: seat.device ?? "" } };
}

export function LobbyCharacters({
  seats,
  saved,
  picks,
  disabled,
  onChange,
}: {
  seats: readonly LobbySeat[];
  /** The characters of the saved world (`lobbyOfSave`: the played ones too). */
  saved: readonly Character[];
  picks: NonNullable<Config["picks"]>;
  disabled: boolean;
  onChange(picks: Record<string, Pick>): void;
}) {
  const id = useId();
  const byId = new Map(saved.map((c) => [c.id, c]));
  const taken = (except: string): Set<string | null> =>
    new Set(
      Object.entries(picks)
        .filter(([seat]) => seat !== except)
        .map(([, p]) => p.c),
    );

  const set = (seat: LobbySeat, character: string | null): void => {
    const next: Record<string, Pick> = {};
    for (const [key, p] of Object.entries(picks)) if (key !== seat.id) next[key] = p;
    // The owner's "New character" is kept as a pick, so the default does not come back over it.
    if (character !== null || seat.isOwner) {
      next[seat.id] = { c: character, device: seat.device ?? "" };
    }
    onChange(next);
  };

  return (
    <div className="mod-lobby-chars">
      <h3>Characters</h3>
      <ul className="mod-lobby-list">
        {seats.map((seat) => {
          const current = picks[seat.id]?.c ?? null;
          const others = taken(seat.id);
          const hint = picks[seat.id] ? null : suggestFor(saved, seat.device);
          const hinted = hint !== null && !others.has(hint) ? byId.get(hint) : undefined;
          return (
            <li key={seat.id} className="mod-lobby-seat" data-seat={seat.id}>
              <label htmlFor={`${id}-${seat.id}`} className="mod-lobby-name">
                {seat.name}
              </label>
              <select
                id={`${id}-${seat.id}`}
                className="mod-lobby-select"
                data-control
                disabled={disabled}
                value={current !== null && byId.has(current) ? current : ""}
                onChange={(e) => set(seat, e.target.value === "" ? null : e.target.value)}
              >
                <option value="">New character</option>
                {saved.map((c) => (
                  <option key={c.id} value={c.id} disabled={others.has(c.id)}>
                    {c.name} ({itemsText(c)})
                  </option>
                ))}
              </select>
              {hinted && !disabled && (
                <button
                  type="button"
                  className="btn mod-lobby-hint"
                  data-control
                  onClick={() => set(seat, hinted.id)}
                >
                  Play as {hinted.name} (last on this device)
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
