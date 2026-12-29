"use client";
import type { PokerView } from "@games/cards/poker";
import { CardBack, soundStore, useSound } from "@games/react";
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPlay, type Hud, type Play } from "./play";
import { svgPaint } from "./svg-paint";

const NOTHING = () => () => {};

export interface Table {
  play: Play | null;
  hud: Hud | null;
  failed: boolean;
  root: RefObject<HTMLDivElement | null>;
  /** The picture itself, for in the root. */
  picture: ReactNode;
  /** Keeps an element at its place on the table: `pot`, `told`, or `name` with a seat. */
  label(id: string): (el: HTMLElement | null) => void;
}

/**
 * A poker table on the page, for the game and for the hands that explain it. The picture lies under all
 * that `root` has in it, and fits between its `.fp-top` and its `.fp-bar`.
 */
export function useTable(
  view: PokerView,
  {
    own,
    slow,
    lift,
    alone,
  }: {
    /** Your seat, or -1. */
    own: number;
    /** Whom the computer plays. */
    slow: readonly number[];
    lift: boolean;
    alone: boolean;
  },
): Table {
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ view, slow });
  latest.current = { view, slow };
  const many = view.seats.length;

  useEffect(() => {
    const into = box.current;
    const card = back.current?.querySelector("svg");
    if (!into || !card) return;
    let gone = false;
    let made: Play | null = null;
    // A canvas of its own for every start: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    into.append(canvas);
    void svgPaint(card, 63, 88)
      .then((cardBack) => {
        if (gone) return;
        made = createPlay(canvas, {
          ...{ cardBack, own, lift, alone, seats: Array.from({ length: many }, (_, k) => k) },
          calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
        });
        made.sound.on = soundStore.get();
        made.see(latest.current.view, latest.current.slow, true);
        setPlay(made);
      })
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
  }, [own, lift, alone, many]);

  // Before this is on the screen, or the buttons are ahead of the table for one picture.
  useLayoutEffect(() => play?.see(view, latest.current.slow), [play, view]);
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
  useEffect(() => {
    const el = root.current;
    if (!el || !play) return;
    const place = () => {
      const picture = box.current?.getBoundingClientRect();
      if (!picture || picture.width === 0 || picture.height === 0) return;
      const { width, height, top, bottom, right } = picture;
      const edge = (name: string) => el.querySelector(name)?.getBoundingClientRect();
      const bar = edge(".fp-bar");
      play.resize(width, height, {
        top: (edge(".fp-top")?.bottom ?? top) - top,
        // On a low screen the buttons stand beside the table, and not on it.
        bottom: bar && bar.left < right - 1 ? bottom - bar.top : 0,
      });
    };
    place();
    const watch = new ResizeObserver(place);
    for (const one of [el, el.querySelector(".fp-top"), el.querySelector(".fp-bar")]) {
      if (one) watch.observe(one);
    }
    return () => watch.disconnect();
  }, [play]);

  // On a computer the space bar is a finger that holds your cards.
  useEffect(() => {
    if (!play) return;
    const mine = (e: KeyboardEvent) =>
      e.code === "Space" &&
      !(e.target as HTMLElement | null)?.closest("input, textarea, dialog, button, summary");
    const down = (e: KeyboardEvent) => {
      if (!mine(e)) return;
      e.preventDefault();
      if (!e.repeat) play.press(0);
    };
    const up = (e: KeyboardEvent) => e.code === "Space" && play.release();
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
    };
  }, [play]);

  const point = (e: PointerEvent) =>
    e.clientY - (e.currentTarget as HTMLElement).getBoundingClientRect().top;
  const picture = (
    <>
      <div
        className="fp-table"
        ref={box}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          play?.sound.tap();
          play?.press(point(e));
        }}
        onPointerMove={(e) => play?.drag(point(e))}
        onPointerUp={() => play?.release()}
        onPointerCancel={() => play?.release()}
      />
      {/* The card back of the site, as the picture for the cards on the table. */}
      <div ref={back} hidden>
        <CardBack width={504} height={704} />
      </div>
    </>
  );
  return {
    ...{ play, hud, failed, root, picture },
    label: (id) => (el) => play?.label(id, el),
  };
}

/** Somebody at the other side of the table: who they are, and what they did or have. */
export function Name({
  refer,
  name,
  under,
  did,
  owes = 0,
  chance,
  you = false,
  crowded,
  children,
}: {
  refer(el: HTMLElement | null): void;
  name: string;
  under: string;
  did: string;
  /** What the bank lent them. */
  owes?: number;
  /** How often they win, in hundreds: a line that is as long. Only where all cards lie open. */
  chance?: number;
  /** This is about yourself. */
  you?: boolean;
  /** Many of them stand beside each other. */
  crowded: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className="fp-name"
      ref={refer}
      data-crowded={crowded || undefined}
      data-you={you || undefined}
    >
      <p data-did={did || undefined}>
        <b>{name}</b>
        <span>{under}</span>
        {owes > 0 && <i>owes {owes.toLocaleString("en")}</i>}
        {chance !== undefined && <em style={{ "--part": chance / 100 } as CSSProperties} />}
      </p>
      {children}
    </div>
  );
}
