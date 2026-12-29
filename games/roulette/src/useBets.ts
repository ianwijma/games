import { useCallback, useEffect, useRef, useState } from "react";
import { type Action, CHIPS, type Stake, type View } from "./game";

/** Milliseconds after the last tap in which the others hear of it. With twenty of you every tap would be too much. */
const QUIET = 350;

/** One chip after the other, as they lie there. The last one of the same field counts as the last tap. */
const unstack = (bets: readonly Stake[]): number[] =>
  bets.flatMap(([field, chips]) => Array.from({ length: chips }, () => field));
export function stack(chips: readonly number[]): Stake[] {
  const much = new Map<number, number>();
  for (const field of chips) much.set(field, (much.get(field) ?? 0) + 1);
  return [...much];
}

/**
 * Your chips on the cloth. They lie there at once, and the table hears of them a moment later. For every round it
 * begins with what the table has: nothing, or after a reload what you put down before.
 */
export function useBets(view: View, seat: number, act: (action: Action) => Promise<boolean>) {
  const { round, phase } = view;
  const [own, setOwn] = useState<{ round: number; chips: number[]; ready: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const there = view.bets[seat] ?? [];
  const now =
    own?.round === round ? own : { round, chips: unstack(there), ready: view.ready[seat] ?? false };
  const open = phase === "bet" && seat >= 0;

  const latest = useRef(now);
  latest.current = now;
  const send = useCallback(() => {
    clearTimeout(timer.current);
    const { round, chips, ready } = latest.current;
    // Refused: then it is too late, and the table shows what counts.
    void act({ type: "bets", round, bets: stack(chips), ready });
  }, [act]);
  // The round is over before the last taps were sent: they do not count any more.
  // biome-ignore lint/correctness/useExhaustiveDependencies: for every new round
  useEffect(() => () => clearTimeout(timer.current), [round, phase]);

  const change = (chips: number[], ready = false) => {
    if (!open) return;
    latest.current = { round, chips, ready };
    setOwn(latest.current);
    clearTimeout(timer.current);
    if (ready) send();
    else timer.current = setTimeout(send, QUIET);
  };
  return {
    chips: now.chips,
    bets: stack(now.chips),
    ready: now.ready,
    /** False: you have no chips left. */
    put(field: number): boolean {
      const { chips } = latest.current;
      if (!open || chips.length >= CHIPS) return false;
      change([...chips, field]);
      return true;
    },
    back: () => change(latest.current.chips.slice(0, -1)),
    again: () => change(unstack(view.before[seat] ?? [])),
    go: () => change(latest.current.chips, true),
  };
}
