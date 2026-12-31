/** The dome on this page: the picture, what your thumb does with it, and what there is to see by now. */
import { TUNES, type Tune } from "@games/cards";
import { soundStore } from "@games/react";
import { createDomePlay, type DomeHud, type DomePlay, LOST } from "@games/tumble/dome";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HOLD, KEEP, LIFT, SHAKE, timed } from "../../casino/dome";
import type { View } from "../../casino/gameview";
import type { DomeTableView } from "../../casino/table";
import { detailOf } from "../../draw/detail";
import type { CasinoProps } from "../casinoparts";
import { useComfort } from "../comfort";
import { useEngine } from "../dice/hooks";
import { loudNow } from "../loud";
import { CLOSE, domeLook, FRONT, KIND, WHOLE } from "./look";

export type Table = DomeTableView & View;
const NOTHING = () => () => {};
/** So many pixels stay free around the dome. */
const EDGE = 4;

/** What it did for them. */
function tuneOf(t: DomeTableView, was: DomeTableView): Tune | null {
  if (t.round !== was.round && t.won > 0) {
    if (t.won <= t.bet) return null;
    return t.won >= t.bet * 3 ? TUNES.natural : TUNES.won;
  }
  if (t.way === "liar") {
    if (!t.verdict || (was.way === "liar" && was.verdict) || !t.plays) return null;
    if (t.verdict.loser === t.seat) return LOST;
    return t.said?.seat === t.seat || t.judge === t.seat ? TUNES.natural : null;
  }
  if (t.way === "streak" && was.way === "streak" && t.run > was.run) return TUNES.won;
  return t.pot === 0 && was.way !== "liar" && was.pot > 0 && t.gain < 0 ? LOST : null;
}

/** Made again for another chair, and for other pixels. */
export function useDome<T extends Table>(table: T, bet: CasinoProps["bet"]) {
  const { seat, way, chips } = table;
  const { detail } = useComfort();
  const { engine, failed, fails } = useEngine();
  const latest = useRef({ table, bet, fails });
  latest.current = { table, bet, fails };
  const box = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<DomePlay<T> | null>(null);
  const values = chips.join();
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place || !engine) return;
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    let made: DomePlay<T> | null = null;
    try {
      made = createDomePlay<T>(canvas, engine, {
        ...{ own: seat, below: 0, volume: 0.8 * loudNow().all, tune: tuneOf },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        kind: () => KIND[way],
        look: domeLook(way, values.split(",").map(Number), pixel),
        shots: { whole: WHOLE, close: CLOSE, front: FRONT },
      });
    } catch (error) {
      console.error(error);
      return latest.current.fails();
    }
    const now = made;
    place.append(canvas);
    now.see(latest.current.table);
    // It is about what this page shows, not about what comes after it.
    const says = (what: number) => latest.current.bet(timed(what, now.hud.view), 0);
    now.hands({
      shake: (keep) => says(keep ? KEEP : SHAKE),
      hold: () => says(HOLD),
      lift: () => says(LIFT),
    });
    const loud = () => {
      now.sound.on = soundStore.get();
    };
    loud();
    const hush = soundStore.subscribe(loud);
    const touch = () => now.sound.tap();
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    // They touched something to sit down here.
    touch();
    setPlay(now);
    return () => {
      hush();
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      now.dispose();
      canvas.remove();
      setPlay(null);
    };
  }, [engine, seat, way, values, pixel]);
  useEffect(() => play?.see(table), [play, table]);

  // The dome fits between what stands above and below it, and that comes and goes with what there is to do.
  const was = useRef("");
  const fits = () => {
    const { current: place } = box;
    if (!play || !place?.parentElement) return;
    const high = (name: string) =>
      place.parentElement?.querySelector<HTMLElement>(name)?.offsetHeight ?? 0;
    const [wide, tall] = [place.clientWidth, place.clientHeight];
    const bars = { top: high(".cod-dome-top") + EDGE, bottom: high(".cod-dome-low") + EDGE };
    const key = [wide, tall, bars.top, bars.bottom].join();
    if (key === was.current) return;
    was.current = key;
    play.resize(wide, tall, bars);
  };
  const again = useRef(fits);
  again.current = fits;
  useEffect(() => again.current());
  useEffect(() => {
    const { current: place } = box;
    was.current = "";
    if (!play || !place) return;
    const watch = new ResizeObserver(() => again.current());
    watch.observe(place);
    return () => watch.disconnect();
  }, [play]);

  const hud: DomeHud<T> | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  return {
    ...{ box, play, hud, failed },
    /** What the page may show: while the dome moves it is how it was before that. */
    seen: hud?.view ?? table,
    /** Nothing moves, so there can be something to do. */
    still: hud !== null && !hud.busy && !failed,
  };
}
export type DomeNow = ReturnType<typeof useDome<Table>>;
