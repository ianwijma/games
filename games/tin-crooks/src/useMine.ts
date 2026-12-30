import { KEYS, springsOf } from "@games/race";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Action, MOST_WOUND, type View } from "./game";

/** Milliseconds after the last tap in which the others hear of it. With twenty of you every tap would be too much. */
const QUIET = 350;

interface Mine {
  round: number;
  who: number | null;
  /** How many turns you gave your key before the start. */
  turns: number;
  ready: boolean;
}

/**
 * Who you choose before a race, and how far you wind it. It is there at once, and the room hears of it a moment later. For
 * every race it begins with what the room has: nothing, or after a reload what you chose before.
 */
export function useMine(view: View, seat: number, act: (action: Action) => Promise<boolean>) {
  const { round, phase, config } = view;
  const [own, setOwn] = useState<Mine | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const now: Mine =
    own?.round === round
      ? own
      : {
          round,
          who: view.tickets[seat]?.who ?? null,
          turns: view.wound[seat] ?? 0,
          ready: (seat >= 0 && view.ready[seat]) || false,
        };
  const open = phase === "bet" && seat >= 0;
  const latest = useRef(now);
  latest.current = now;

  const send = useCallback(() => {
    clearTimeout(timer.current);
    const { round, who, turns, ready } = latest.current;
    if (who !== null) void act({ type: "pick", round, who, turns, ready });
  }, [act]);
  // The race began before the last taps were sent: they do not count any more.
  // biome-ignore lint/correctness/useExhaustiveDependencies: for every new race
  useEffect(() => () => clearTimeout(timer.current), [round, phase]);

  const change = (more: Partial<Mine>, soon = false) => {
    if (!open) return;
    latest.current = { ...latest.current, ...more };
    setOwn(latest.current);
    clearTimeout(timer.current);
    if (soon) timer.current = setTimeout(send, QUIET);
    else send();
  };

  /** What friends who have the same crook put in the same spring. */
  const others = view.tickets.reduce(
    (sum, ticket, s) =>
      s !== seat && view.chairs[s]?.player !== null && ticket !== null && ticket.who === now.who
        ? sum + (view.wound[s] ?? 0)
        : sum,
    0,
  );
  const limit =
    config.mode === "key" && now.who !== null
      ? (springsOf(view.springs)[now.who]?.limit ?? KEYS.limit[1])
      : KEYS.limit[1];
  const all = others + now.turns;
  return {
    ...now,
    /** All the turns that are in your spring, and whether that was too many. */
    ...{ all, broke: all > limit },
    pick: (who: number) => {
      if (who === latest.current.who) return change({ ready: false });
      change({ who, turns: 0, ready: false });
    },
    /** One turn of the key. False: it cannot be wound any more. */
    wind(): boolean {
      const { turns, who } = latest.current;
      if (!open || who === null || others + turns > limit || turns >= MOST_WOUND) return false;
      change({ turns: turns + 1, ready: false }, true);
      return true;
    },
    go: () => change({ ready: true }),
  };
}
