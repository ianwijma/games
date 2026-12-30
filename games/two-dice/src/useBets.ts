import { useCallback, useEffect, useRef, useState } from "react";
import { type Action, type Stake, total, type View } from "./game";
import { isOpen, smallest, unitOf } from "./odds";

/** Milliseconds after the last tap in which the others hear of it. With twenty of you every tap would be too much. */
const QUIET = 350;
/** Not a chip, but everything that you have left. */
export const ALL = Number.MAX_SAFE_INTEGER;
/** The chips that you can choose from, with so much to bet. */
export const chipsAt = (each: number): number[] => [1, 2, 5, 10].map((n) => n * smallest(each));

/** All taps on a field together. */
export function stack(taps: readonly Stake[]): Stake[] {
  const much = new Map<number, number>();
  for (const [field, one] of taps) much.set(field, (much.get(field) ?? 0) + one);
  return [...much];
}
/** What this chip puts down on a field, or what fits when there is less left. 0: not even the smallest. */
export function putsDown(field: number, chip: number, left: number, view: View): number {
  const { point, config } = view;
  if (point === null || !isOpen(field, point)) return 0;
  const least = unitOf(field, point, smallest(config.each));
  const wants = chip === ALL ? left : unitOf(field, point, chip);
  return Math.floor(Math.min(wants, left) / least) * least;
}
/** The same dollars again. On the 7 a chip is not as much for every number, so there it is what comes closest below. */
export function sameAgain(before: readonly Stake[], view: View): Stake[] {
  const { point, config } = view;
  let left = config.each;
  return before.flatMap(([field, much]): Stake[] => {
    if (point === null || !isOpen(field, point)) return [];
    const least = unitOf(field, point, smallest(config.each));
    const wants = Math.max(least, Math.floor(much / least) * least);
    const one = Math.floor(Math.min(wants, left) / least) * least;
    left -= one;
    return one > 0 ? [[field, one]] : [];
  });
}

/**
 * Your money on the cloth. It lies there at once, and the table hears of it a moment later. For every number it
 * begins with what the table has: nothing, or after a reload what you put down before.
 */
export function useBets(view: View, seat: number, act: (action: Action) => Promise<boolean>) {
  const { round, phase, config } = view;
  const [own, setOwn] = useState<{ round: number; taps: Stake[]; ready: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const now =
    own?.round === round
      ? own
      : { round, taps: view.bets[seat] ?? [], ready: view.ready[seat] ?? false };
  const open = phase === "bet" && seat >= 0;

  const latest = useRef(now);
  latest.current = now;
  const send = useCallback(() => {
    clearTimeout(timer.current);
    const { round, taps, ready } = latest.current;
    // Refused: then it is too late, and the table shows what counts.
    void act({ type: "bets", round, bets: stack(taps), ready });
  }, [act]);
  // The bets closed before the last taps were sent: they do not count any more.
  // biome-ignore lint/correctness/useExhaustiveDependencies: for every new number
  useEffect(() => () => clearTimeout(timer.current), [round, phase]);

  const change = (taps: Stake[], ready = false) => {
    if (!open) return;
    latest.current = { round, taps, ready };
    setOwn(latest.current);
    clearTimeout(timer.current);
    if (ready) send();
    else timer.current = setTimeout(send, QUIET);
  };
  const bets = stack(now.taps);
  return {
    taps: now.taps,
    bets,
    ready: now.ready,
    /** What you can still put down. */
    left: config.each - total(bets),
    /** A chip on a field. False: there is nothing left for it, or it is closed. */
    put(field: number, chip: number): boolean {
      const { taps } = latest.current;
      const one = putsDown(field, chip, config.each - total(taps), view);
      if (!open || one <= 0) return false;
      change([...taps, [field, one]]);
      return true;
    },
    back: () => change(latest.current.taps.slice(0, -1)),
    again: () => change(sameAgain(view.before[seat] ?? [], view)),
    go: () => change(latest.current.taps, true),
  };
}
