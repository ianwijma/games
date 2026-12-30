import { soundStore, useSound } from "@games/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Action, View } from "./game";
import { createPlay, type Hud, type Play } from "./play";

const NOTHING = () => () => {};

/**
 * The picture of the race in a page: `root` is for all of it, and `track` for the picture. It fits between `.tc-top` and
 * `.tc-bar`, whatever the screen and however high they are.
 */
export function useTrack(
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
    does(action: Action): Promise<unknown>;
  },
) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ view, ...how });
  latest.current = { view, ...how };

  useEffect(() => {
    const box = track.current;
    if (!box || away) return;
    let made: Play | null = null;
    try {
      made = createPlay(box, {
        ...{ seat, alone, calm: matchMedia("(prefers-reduced-motion: reduce)").matches },
        serverNow: () => latest.current.serverNow(),
        names: () => latest.current.names,
        send: (action) => latest.current.does(action),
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
      play.resize(width, height, { top: high(".tc-top") + 20, bottom: high(".tc-bar") });
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".tc-top"), el.querySelector(".tc-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  return { root, track, play, hud, failed };
}
