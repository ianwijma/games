/** The wheel on this page: the picture, what your thumb does with it, and what there is to see by now. */
import { soundStore } from "@games/react";
import {
  createWheelPlay,
  type WheelHud,
  type WheelPlay,
  type WheelShot,
  type WheelTune,
} from "@games/wheels/upright";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { View } from "../../casino/gameview";
import type { WheelTableView } from "../../casino/table";
import { FEEL, handOf } from "../../casino/wheel";
import { detailOf } from "../../draw/detail";
import type { CasinoProps } from "../casinoparts";
import { useComfort } from "../comfort";
import { loudNow } from "../loud";
import { faceOf, paintFace, type Wedge, wheelLook } from "./look";

export type Table = WheelTableView & View;
const NOTHING = () => () => {};
/** So many pixels stay free around the wheel. */
const EDGE = 4;
/** Only the upper part of it, or what stands on a wedge is too small to read: as wide as the picture, with the leather at the top. */
const WHOLE: WheelShot = { zoom: 1.5, y: 66 };
/** In a picture as low as this one a swipe is short, and it has to count: see `flick` in `createWheelPlay`. */
const FLICK = 2.2;
/** The last ticks, from close by. */
const CLOSE: WheelShot = { zoom: 2.6, y: 57 };

/** How much there is on it: chips that somebody puts down can be heard. */
const chipsOn = (t: WheelTableView): number =>
  t.phase !== "bet"
    ? 0
    : t.way === "stay"
      ? [t, ...t.others].reduce((sum, { pot }) => sum + pot, 0)
      : [t.mine, ...t.others.map((o) => o.bets)].flat().reduce((sum, [, much]) => sum + much, 0);
/** What it did for them. */
function tuneOf(t: WheelTableView, was: WheelTableView): WheelTune | null {
  if (t.round !== was.round && t.won > t.bet) return t.won >= t.bet * 3 ? "big" : "good";
  if (t.way === "stay" && was.way === "stay") {
    if (t.phase === "told" && was.phase !== "told" && was.pot > 0 && t.gain < 0) return "bad";
    if (t.run > was.run) return "put";
  }
  return chipsOn(t) > chipsOn(was) ? "chip" : null;
}

/** Made again for another place at it, and for other pixels. `below`: the name of what lies over the lower part of the picture. */
export function useWheel<T extends Table>(
  table: T,
  { throwDice, below }: Pick<CasinoProps, "throwDice"> & { below: string },
) {
  const { seat, way, chips } = table;
  const { detail } = useComfort();
  const latest = useRef({ table, throwDice });
  latest.current = { table, throwDice };
  const box = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<WheelPlay<T> | null>(null);
  const [failed, setFailed] = useState(false);
  const values = chips.join();
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    /** When the last swing was let go, on the clock of this page: the first message of it says so. */
    let began = { id: 0, at: 0 };
    const atOf = (id: number, since: number) => {
      if (began.id !== id) began = { id, at: performance.now() - since * 1000 };
      return began.at;
    };
    /** What they had on it. On red it is gone at once, and then the wedges still say what it could have been. */
    let had = 0;
    let made: WheelPlay<T> | null = null;
    try {
      made = createWheelPlay<T, Wedge>(place, {
        ...{ seat, calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches },
        look: wheelLook(way, values.split(",").map(Number), pixel),
        ...{ feel: () => FEEL, flick: FLICK },
        read: ({ hangs, roll, phase, way: how }) => ({
          ...{ hangs, over: phase !== "turns", shows: how === "stay" && phase === "choose" },
          roll: roll && { ...roll, at: atOf(roll.id, roll.since) },
          dark: phase === "bet" || phase === "swing",
        }),
        faces(view) {
          const pot = view.way === "stay" ? view.pot : 0;
          if (pot > 0 || view.phase !== "told") had = pot;
          return faceOf(view, had);
        },
        paint: paintFace,
        now: () => performance.now(),
        swings(speed, from) {
          const { table: now, throwDice: throws } = latest.current;
          throws(now.n + 1, handOf(speed, from));
          return Promise.resolve();
        },
        ...{ tune: tuneOf, shot: () => WHOLE, close: CLOSE, volume: 0.8 * loudNow().all },
      });
    } catch (error) {
      console.error(error);
      setFailed(true);
      return;
    }
    const now = made;
    now.see(latest.current.table);
    const loud = () => {
      now.sound.on = soundStore.get();
    };
    loud();
    const hush = soundStore.subscribe(loud);
    const touch = () => now.sound.tap();
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    // They touched something to stand here.
    touch();
    const size = () => {
      const low = place.parentElement?.querySelector<HTMLElement>(below)?.offsetHeight ?? 0;
      now.resize(place.clientWidth, place.clientHeight, {
        top: EDGE,
        bottom: low > 0 ? low + EDGE * 2 : 0,
      });
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(place);
    setPlay(now);
    return () => {
      hush();
      watch.disconnect();
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      now.dispose();
      setPlay(null);
    };
  }, [seat, way, values, pixel, below]);
  useEffect(() => play?.see(table), [play, table]);
  const hud: WheelHud<T> | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  return {
    ...{ box, play, hud, failed },
    /** What the page may show: while it turns it is how it was before that. */
    seen: hud?.view ?? table,
    /** Nothing turns, so there can be something to do. */
    still: hud !== null && !hud.turns && !failed,
  };
}
export type WheelNow = ReturnType<typeof useWheel<Table>>;
