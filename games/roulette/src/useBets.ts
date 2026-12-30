import { useCallback, useEffect, useRef, useState } from "react";
import { type Action, PLACES, roomOf, type Stake, total, type View } from "./game";
import { chipsOf, smallest } from "./money";

/** Milliseconds after the last tap in which the others hear of it. With twenty of you every tap would be too much. */
const QUIET = 350;

/** What every tap put down, one after the other. After a reload nobody knows them: then it is one for each chip. */
const unstack = (bets: readonly Stake[], least: number): Stake[] =>
  bets.flatMap(([field, much]) => chipsOf(much, least).map((one): Stake => [field, one]));
export function stack(taps: readonly Stake[]): Stake[] {
  const much = new Map<number, number>();
  for (const [field, one] of taps) much.set(field, (much.get(field) ?? 0) + one);
  return [...much];
}
/** The same bets again, as far as the money goes. */
export function afford(bets: readonly Stake[], room: number): Stake[] {
  let left = room;
  return bets.flatMap(([field, much]): Stake[] => {
    const one = Math.min(much, left);
    left -= one;
    return one > 0 ? [[field, one]] : [];
  });
}

/**
 * Your money on the cloth. It lies there at once, and the table hears of it a moment later. For every round it
 * begins with what the table has: nothing, or after a reload what you put down before.
 */
export function useBets(view: View, seat: number, act: (action: Action) => Promise<boolean>) {
  const { round, phase } = view;
  const [own, setOwn] = useState<{ round: number; taps: Stake[]; ready: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const there = view.bets[seat] ?? [];
  const least = smallest(view.config);
  const now =
    own?.round === round
      ? own
      : { round, taps: unstack(there, least), ready: view.ready[seat] ?? false };
  const open = phase === "bet" && seat >= 0;
  const room = seat < 0 ? 0 : roomOf(view, seat);

  const latest = useRef(now);
  latest.current = now;
  const send = useCallback(() => {
    clearTimeout(timer.current);
    const { round, taps, ready } = latest.current;
    // Refused: then it is too late, and the table shows what counts.
    void act({ type: "bets", round, bets: stack(taps), ready });
  }, [act]);
  // The round is over before the last taps were sent: they do not count any more.
  // biome-ignore lint/correctness/useExhaustiveDependencies: for every new round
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
    left: room - total(bets),
    /** So much more on a field, or what is left when that is less. False: there is nothing left, or no place. */
    put(field: number, much: number): boolean {
      const { taps } = latest.current;
      const all = stack(taps);
      const one = Math.min(much, room - total(all));
      const full = all.length >= PLACES && !all.some(([f]) => f === field);
      if (!open || one <= 0 || full) return false;
      change([...taps, [field, one]]);
      return true;
    },
    back: () => change(latest.current.taps.slice(0, -1)),
    again: () => change(unstack(afford(view.before[seat] ?? [], room), least)),
    go: () => change(latest.current.taps, true),
  };
}
