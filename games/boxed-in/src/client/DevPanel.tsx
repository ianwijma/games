"use client";
/**
 * Dev cheats (rooms made with the "Dev cheats" setting only): a few small buttons on the left edge,
 * out of the way of the sticks and the bottom sheet. Works while alive, knocked out, in the bets and
 * in the rush. The rules refuse each one in a production build.
 */
import type { CheatId } from "../rules/types";

const CHEATS: { id: CheatId; label: string }[] = [
  { id: "ko", label: "KO me" },
  { id: "heal", label: "Heal" },
  { id: "thin", label: "Leave 2 bots" },
  { id: "win", label: "My bot wins" },
];

export function DevPanel({ onCheat }: { onCheat(id: CheatId): void }) {
  return (
    <div className="bx-dev">
      {CHEATS.map((c) => (
        <button key={c.id} type="button" className="bx-dev-btn" onClick={() => onCheat(c.id)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}
