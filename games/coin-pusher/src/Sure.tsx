"use client";
import { useEffect, useRef } from "react";
import { RACK_SIZE } from "./game";
import type { Way } from "./quota";

/** Your table stays for days, so nobody may throw it away by accident. */
export function Sure({ way, onKeep, onNew }: { way: Way; onKeep(): void; onNew(): void }) {
  const keep = useRef<HTMLButtonElement>(null);
  // Whoever presses Enter without looking keeps the table.
  useEffect(() => keep.current?.focus(), []);
  return (
    <>
      <h2>Start a new game?</h2>
      <p>
        This table goes, with your chips, your cards and the jackpot. You begin again with{" "}
        {RACK_SIZE} chips{way === "quota" && ", in round 1"}.
      </p>
      <button ref={keep} type="button" className="btn primary block" onClick={onKeep}>
        Keep my table
      </button>
      <button type="button" className="btn danger block" onClick={onNew}>
        Yes, start a new game
      </button>
    </>
  );
}
