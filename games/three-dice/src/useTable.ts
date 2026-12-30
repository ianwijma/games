import { soundStore, useSound } from "@games/react";
import { type Engine, loadEngine } from "@games/tumble";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Action, View } from "./game";
import { createPlay, type Hud, type Play } from "./play";

const NOTHING = () => () => {};

/** The table with its dome, made again for another seat. */
function usePlay(own: number, view: View) {
  const box = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(view);
  latest.current = view;
  useEffect(() => {
    let [made, gone]: [Play | null, boolean] = [null, false];
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    const begin = (engine: Engine) => {
      if (gone || !box.current) return;
      box.current.append(canvas);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      made = createPlay(canvas, engine, { own, calm });
      made.sound.on = soundStore.get();
      made.see(latest.current);
      setPlay(made);
    };
    loadEngine()
      .then(begin)
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      made?.dispose();
      canvas.remove();
      setPlay(null);
    };
  }, [own]);
  return { box, play, failed };
}

/** The table on this page: the picture, and what there is to see now. For the game and for its lessons. */
export function useTable(view: View, own: number, does: (action: Action) => Promise<boolean>) {
  const root = useRef<HTMLDivElement>(null);
  const { box, play, failed } = usePlay(own, view);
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

  // The dome fits between the bars, whatever the screen and however high they are.
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const fits = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth === 0 || clientHeight === 0) return;
      const high = (name: string) => el.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
      const bars = { top: high(".dm-top"), bottom: high(".dm-bar") };
      // The big number stands right above what you can do.
      el.style.setProperty("--low", `${bars.bottom}px`);
      play.resize(clientWidth, clientHeight, bars);
    };
    fits();
    const watch = new ResizeObserver(fits);
    for (const one of [el, el.querySelector(".dm-top"), el.querySelector(".dm-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  return {
    ...{ root, box, play, failed, hud, does },
    /** What the page may show: while the dome moves it is how it was before that. */
    seen: hud?.view ?? view,
  };
}
export type TableNow = ReturnType<typeof useTable>;
