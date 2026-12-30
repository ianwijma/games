/** The machine itself: a picture that moves and sounds, as big as its place in the panel. */
import { soundStore } from "@games/react";
import {
  createSlotShow,
  fruitKind,
  grandKind,
  heistKind,
  type Kind,
  type ShowGame,
  type SlotShow,
  streetKind,
} from "@games/wheels/slots";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { Level } from "../../casino/house";
import { detailOf } from "../../draw/detail";
import { useComfort } from "../comfort";
import { loudNow } from "../loud";

/** From a back room to a grand casino. */
export const KINDS: Readonly<Record<Level, Kind>> = {
  ...{ 0: fruitKind, 1: streetKind, 2: heistKind, 3: grandKind },
};
/** How big one of its pixels is, in those of the page, and how many steps a colour has. */
const PIXELS = { size: 2, steps: 24 } as const;

/**
 * `game`: asked anew every time, so it may change with every render. `placed`: goes up when the machine has another place on
 * the page. Null as show: not there yet, or this browser cannot draw it (`failed`).
 */
export function useShow(
  box: RefObject<HTMLElement | null>,
  level: Level,
  start: { at: readonly number[]; held: readonly boolean[] },
  game: ShowGame,
): { show: SlotShow | null; failed: boolean; placed: number } {
  const [show, setShow] = useState<SlotShow | null>(null);
  const [failed, setFailed] = useState(false);
  const [placed, setPlaced] = useState(0);
  const latest = useRef({ start, game });
  latest.current = { start, game };
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(useComfort().detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const now = () => latest.current.game;
    let made: SlotShow | null = null;
    try {
      made = createSlotShow(
        canvas,
        KINDS[level],
        {
          open: () => now().open(),
          pulled: () => now().pulled(),
          rest: () => now().rest(),
        },
        {
          ...{ ...latest.current.start, name: false, low: true, calm: () => calm.matches },
          ...{ pixels: { ...PIXELS, size: PIXELS.size * pixel }, volume: 0.75 * loudNow().all },
        },
      );
    } catch (error) {
      console.error(error);
      return setFailed(true);
    }
    const own = made;
    place.prepend(canvas);
    const size = () => {
      own.resize(place.clientWidth, place.clientHeight);
      setPlaced((n) => n + 1);
    };
    const watch = new ResizeObserver(size);
    watch.observe(place);
    size();
    const loud = () => {
      own.sound.on = soundStore.get();
    };
    loud();
    const hush = soundStore.subscribe(loud);
    const touch = () => own.sound.tap();
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    // They touched something to sit down here.
    touch();
    setShow(own);
    return () => {
      hush();
      watch.disconnect();
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      own.dispose();
      canvas.remove();
      setShow(null);
    };
  }, [box, level, pixel]);
  return { show, failed, placed };
}
