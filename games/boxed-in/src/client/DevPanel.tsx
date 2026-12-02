"use client";
/**
 * Dev cheats (rooms made with the "Dev cheats" setting only): one small "Dev" button under the
 * health bar that opens a menu over the screen, so a cheat is never hit by accident while playing.
 * Works while alive, knocked out, in the bets and in the rush. The rules refuse each one in a
 * production build.
 */
import { useState } from "react";
import type { CheatId } from "../rules/types";

const CHEATS: { id: CheatId; label: string }[] = [
  { id: "ko", label: "KO me" },
  { id: "heal", label: "Heal" },
  { id: "thin", label: "Leave 2 bots" },
  { id: "win", label: "My bot wins" },
];

export function DevPanel({ onCheat }: { onCheat(id: CheatId): void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="bx-dev-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Dev
      </button>
      {open && (
        <div className="bx-dev-back">
          <div className="bx-dev-menu" role="dialog" aria-label="Dev cheats">
            <strong className="bx-dev-title">Dev cheats</strong>
            {CHEATS.map((c) => (
              <button
                key={c.id}
                type="button"
                className="bx-dev-btn"
                onClick={() => {
                  setOpen(false);
                  onCheat(c.id);
                }}
              >
                {c.label}
              </button>
            ))}
            <button
              type="button"
              className="bx-dev-btn bx-dev-close"
              onClick={() => setOpen(false)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
