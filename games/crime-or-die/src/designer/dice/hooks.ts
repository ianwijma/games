/** What the tables with two and with three dice need alike on the screen. */
import type { Colour } from "@games/stage";
import { type Engine, loadEngine } from "@games/tumble";
import { useEffect, useState } from "react";
import type { Mate } from "../casinoparts";
import { ANSWERS } from "../roulette/useTaps";

export const hexOf = ([r, g, b]: Mate["colour"]): Colour =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** The dice, loaded once for as long as they sit here. */
export function useEngine() {
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    loadEngine().then(
      (made) => !gone && setEngine(made),
      (error: unknown) => {
        console.error(error);
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  return { engine, failed, fails: () => setFailed(true) };
}

/** True for a moment: they tapped it, and the owner's device did not answer yet. `open`: it still asks for it. */
export function useWent(open: boolean) {
  const [went, setWent] = useState(false);
  useEffect(() => {
    if (!went) return;
    if (!open) return setWent(false);
    const timer = setTimeout(() => setWent(false), ANSWERS);
    return () => clearTimeout(timer);
  }, [went, open]);
  return [went, setWent] as const;
}
