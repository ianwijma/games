"use client";
import { useEffect, useState } from "react";
import { Signs } from "./Card";
import { useKind } from "./kind";
import type { Hud } from "./play";

/** Milliseconds that it says how you win it. */
const SAYS = 6000;

/** What is in the jackpot, above the drums. A tap says how you win it. */
export function Pot({ hud }: { hud: Hud }) {
  const { jackpot } = useKind().machine;
  const [open, setOpen] = useState(false);
  const { busy, advice, records } = hud;
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setOpen(false), SAYS);
    return () => clearTimeout(timer);
  }, [open]);
  // The drums are what matters when they turn.
  useEffect(() => {
    if (busy) setOpen(false);
  }, [busy]);
  if (!jackpot) return null;
  const pot = records.pot.toLocaleString("en");
  const asked = advice && "aim" in advice && advice.aim === "jackpot";
  return (
    <>
      <button
        type="button"
        className={asked ? "slot-pot asked" : "slot-pot"}
        aria-expanded={open}
        aria-label={`Jackpot: ${pot} coins. How do you win it?`}
        onClick={() => setOpen(!open)}
      >
        Jackpot {/* Another key is another element, so it jumps with every pull. */}
        <b key={pot}>{pot}</b>
      </button>
      {open && (
        <p className="slot-pot-why" role="status">
          <Signs shows={jackpot.shows} />
          <b>{jackpot.says} on the line</b> take all of it. Every pull puts {jackpot.grows} in.
        </p>
      )}
    </>
  );
}
