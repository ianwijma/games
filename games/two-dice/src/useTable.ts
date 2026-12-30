import { soundStore, useSound } from "@games/react";
import { type Engine, loadEngine } from "@games/tumble";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Action, View } from "./game";
import { createPlay, type Hud, type Play } from "./play";
import { useBets } from "./useBets";

const NOTHING = () => () => {};

/** The table with its dice, made again for another seat. */
function usePlay(own: number, view: View) {
  const box = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(view);
  latest.current = view;
  const seats = view.chairs.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another table is another picture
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
  }, [own, seats]);
  return { box, play, failed };
}

/** The table on this page: the picture, your chips, and what there is to see now. For the game and for its lessons. */
export function useTable(real: View, own: number, does: (action: Action) => Promise<boolean>) {
  const mine = useBets(real, own, does);
  const tapsKey = mine.taps.join();
  // Your own chips lie there before the table has heard of them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tapsKey` is all there is in `mine.bets`
  const view = useMemo((): View => {
    if (real.phase !== "bet" || own < 0) return real;
    return { ...real, bets: real.bets.map((b, s) => (s === own ? mine.bets : b)) };
  }, [real, own, tapsKey]);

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

  // The cloth fits between the bars, whatever the screen and however high they are.
  const [width, setWidth] = useState(360);
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const place = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth === 0 || clientHeight === 0) return;
      const high = (name: string) => el.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
      play.resize(clientWidth, clientHeight, { top: high(".td-top"), bottom: high(".td-bar") });
      setWidth(clientWidth);
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".td-top"), el.querySelector(".td-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  return {
    ...{ root, box, play, failed, hud, width, mine, does },
    /** What the page may show: while dice fly it is how it was before them. */
    seen: hud?.view ?? view,
  };
}
export type TableNow = ReturnType<typeof useTable>;
