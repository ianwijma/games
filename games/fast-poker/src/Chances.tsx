"use client";
import { countOdds, type OddsQuestion, oddsQuestion, type PokerView } from "@games/cards/poker";
import { createRandom } from "@games/game";
import { useEffect, useState } from "react";
import type { Hud } from "./play";
import { CHANCES, useSwitch } from "./Switches";

/**
 * How often you win, as in the tutorial, for who wants to see it. In hundreds, by seat: only yours, and those of the
 * others when all cards lie open. `null` when it is off or when there is nothing to say.
 */
export function useChances(
  table: PokerView,
  seat: number,
  hud: Hud | null,
): Partial<Record<number, number>> | null {
  const on = useSwitch(CHANCES);
  const question = on && hud ? oddsQuestion(table, seat, hud) : null;
  const text = question ? JSON.stringify(question) : null;
  const [found, setFound] = useState<{ hand: number; often: Record<number, number> } | null>(null);
  useEffect(() => {
    if (text === null) return;
    const asked = JSON.parse(text) as OddsQuestion;
    const { hand } = asked;
    return countOdds(asked, seat, createRandom(hand), (often) => setFound({ hand, often }));
  }, [text, seat]);
  // Until the new ones are there, those of a moment ago stay: a line that jumps to nothing and back is worse.
  return question && found?.hand === question.hand ? found.often : null;
}
