import { soundStore, useSound } from "@games/react";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { unitOf } from "./config";
import type { Action, Bet, Side, View } from "./game";
import { createPlay, type Hud, type Play } from "./play";
import { svgPaint } from "./svg-paint";

const NOTHING = () => () => {};

/** Your money on a side, before the cards come. It lies there before the table has heard of it. */
function useBet(view: View, own: number, does: (action: Action) => Promise<boolean>) {
  const [mine, setMine] = useState<{ round: number; side: Side; much: number } | null>(null);
  const { round, phase } = view;
  const known = view.squeeze.bets[own] ?? null;
  const open = view.config.mode === "squeeze" && phase === "bet" && own >= 0;
  const now = mine?.round === round ? mine : null;
  const side = now?.side ?? known?.side ?? 0;
  const much = now?.much ?? known?.much ?? 0;
  const has = view.money[own] ?? 0;
  const ready = open && view.ready[own] === true;
  const puts = (next: { side: Side; much: number }, done = false) => {
    setMine({ round, ...next });
    return does({ type: "bet", round, ...next, ready: done });
  };
  return {
    ...{ open, side, much, ready, left: has - much },
    /** A chip on this side. All your money goes to the side that you tap last. False: you have no more. */
    put(on: Side, chip: number): boolean {
      if (!open) return false;
      const more = Math.min(chip, has - much);
      if (on === side && more <= 0) return false;
      void puts({ side: on, much: much > 0 && on !== side ? much : much + more });
      return true;
    },
    back: () => puts({ side, much: 0 }),
    go: () => puts({ side, much }, true),
    unit: unitOf(view.config),
  };
}

/** The picture, made again for another seat or another way to play. */
function usePlay(own: number, view: View, does: (action: Action) => Promise<boolean>) {
  const box = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ view, does });
  latest.current = { view, does };
  const { mode } = view.config;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another table is another picture
  useEffect(() => {
    const card = back.current?.querySelector("svg");
    if (!box.current || !hand.current || !card) return;
    let [made, gone]: [Play | null, boolean] = [null, false];
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const [table, big] = [document.createElement("canvas"), document.createElement("canvas")];
    box.current.append(table);
    hand.current.append(big);
    void svgPaint(card, 63, 88)
      .then((cardBack) => {
        if (gone) return;
        made = createPlay(
          { table, hand: big },
          {
            ...{ own, cardBack, view: latest.current.view },
            calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
            does: (action) => latest.current.does(action),
          },
        );
        made.sound.on = soundStore.get();
        setPlay(made);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      made?.dispose();
      table.remove();
      big.remove();
      setPlay(null);
    };
  }, [own, mode]);
  return { box, hand, back, play, failed };
}

export interface TableNow {
  root: RefObject<HTMLDivElement | null>;
  box: RefObject<HTMLDivElement | null>;
  hand: RefObject<HTMLDivElement | null>;
  back: RefObject<HTMLDivElement | null>;
  play: Play | null;
  hud: Hud | null;
  failed: boolean;
  bet: ReturnType<typeof useBet>;
  does(action: Action): Promise<boolean>;
  /** What the page may show: what its cards have shown. */
  seen: View;
  /** The host is further than what the page shows, so a button is about something that is over. */
  behind: boolean;
}
/** The table on this page: the picture, your money, and what there is to see now. For the game and for its lessons. */
export function useTable(
  real: View,
  own: number,
  does: (action: Action) => Promise<boolean>,
): TableNow {
  const bet = useBet(real, own, does);
  const { open, side, much } = bet;
  const view = useMemo((): View => {
    if (!open) return real;
    const mine: Bet | null = much > 0 ? { side, much, more: null, took: null } : null;
    const bets = real.squeeze.bets.map((b, s) => (s === own ? mine : b));
    return { ...real, squeeze: { ...real.squeeze, bets } };
  }, [real, own, open, side, much]);

  const root = useRef<HTMLDivElement>(null);
  const { box, hand, back, play, failed } = usePlay(own, view, does);
  // Before this is on the screen, or the buttons are ahead of the table for one picture.
  useLayoutEffect(() => play?.see(view), [play, view]);
  const hud: Hud | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  const [sound] = useSound();
  useEffect(() => {
    if (play) play.sound.on = sound;
  }, [play, sound]);

  // The table fits between the bars, whatever the screen and however high they are.
  const place = useCallback(() => {
    const el = root.current;
    if (!el || !play) return;
    const { clientWidth, clientHeight } = el;
    if (clientWidth === 0 || clientHeight === 0) return;
    const high = (name: string) => el.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
    play.resize(clientWidth, clientHeight, { top: high(".bc-top"), bottom: high(".bc-bar") });
  }, [play]);
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".bc-top"), el.querySelector(".bc-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play, place]);

  const seen = hud?.view ?? view;
  const behind = seen.step !== real.step;
  return { root, box, hand, back, play, hud, failed, bet, does, seen, behind };
}
