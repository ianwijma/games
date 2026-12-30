import { soundStore, useSound } from "@games/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Action, View } from "./game";
import { createPlay, type Hud, type Play } from "./play";

const NOTHING = () => () => {};

/** Whether this page may take the wheel now. */
export function mayTake(view: View, seat: number): boolean {
  const { stay, hand, owns, phase } = view;
  if (seat < 0) return false;
  if (owns) {
    const own = owns[seat];
    return !!own && !own.over && !own.offers && (!own.roll || own.brought !== null);
  }
  if (phase !== "swing") return false;
  if (stay) return stay.who === seat && (stay.on[seat] ?? false);
  return hand ? !hand.rolls[seat] : true;
}

/**
 * The wheel in a page: `root` is for all of it, and `holder` for the picture. It fits between `.mw-top` and `.mw-bar`,
 * whatever the screen and however high they are.
 */
export function useWheel(
  view: View,
  {
    seat,
    alone = false,
    away = false,
    ...how
  }: {
    seat: number;
    alone?: boolean;
    /** There is something else over it: then it is not made, and makes no sound. */
    away?: boolean;
    names: readonly string[];
    serverNow(): number;
    send(action: Action): Promise<unknown>;
  },
) {
  const root = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ view, ...how });
  latest.current = { view, ...how };

  useEffect(() => {
    const box = holder.current;
    if (!box || away) return;
    let made: Play | null = null;
    try {
      made = createPlay(box, {
        ...{ seat, alone, calm: matchMedia("(prefers-reduced-motion: reduce)").matches },
        serverNow: () => latest.current.serverNow(),
        names: () => latest.current.names,
        send: (action) => latest.current.send(action),
      });
      made.sound.on = soundStore.get();
      made.see(latest.current.view);
      setPlay(made);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    return () => {
      made?.dispose();
      setPlay(null);
    };
  }, [seat, alone, away]);

  useEffect(() => play?.see(view), [play, view]);
  const hud: Hud | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  const [sound] = useSound();
  useEffect(() => {
    if (play) play.sound.on = sound;
  }, [play, sound]);

  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const place = () => {
      const { clientWidth: width, clientHeight: height } = el;
      if (width === 0 || height === 0) return;
      const high = (name: string) => el.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
      play.resize(width, height, { top: high(".mw-top"), bottom: high(".mw-bar") });
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".mw-top"), el.querySelector(".mw-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  return { root, holder, play, hud, failed };
}
