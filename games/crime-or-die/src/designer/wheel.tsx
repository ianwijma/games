/**
 * What is in your hands, a wheel with things to choose, and the one with all weapons, as drawn in
 * `mockups/screen-weapon-wheel.webp`. With keys the weapons are the whole wheel: hold Q, or tap it. With a thumb they open
 * from the action wheel (`actionwheel.tsx`).
 */
import {
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { ARMS, armOf, type Gear, NONE } from "../play/arms";
import { keyOf, MANY, MIDDLE, placeAt, roundOf, SLIDE, wayOf } from "./flick";
import { ArmIcon } from "./hit";

/** Milliseconds: a key that is up again sooner was a tap. */
const TAP = 350;
/** The key of the wheel, for who listens to the keyboard. */
export interface WheelKey {
  press: () => void;
  release: () => void;
}

/** What they hold, with its bullets. */
export function Ammo({
  armed,
  left,
  clicks,
}: {
  armed: number;
  left: number | null;
  clicks: number;
}) {
  const { id, label } = armOf(armed);
  return (
    <output
      className="cod-ammo"
      // Another key shakes it again: they pull the trigger and nothing comes out.
      key={clicks}
      data-empty={left === 0 || undefined}
      data-click={clicks > 0 || undefined}
      aria-label={left === null ? label : `${label}, ${left} bullets`}
    >
      <ArmIcon id={id} />
      {left !== null && <b>{left}</b>}
    </output>
  );
}

/** One place on a wheel. */
export interface Place {
  key: string;
  icon: ReactElement;
  /** In the middle of the wheel while they point at it, and below its picture. */
  label: string;
  short: string;
  /** For a screen reader, when that needs more words. */
  aria?: string;
  /** They cannot choose it now. */
  off?: boolean;
  /** In the corner of it: how many bullets it has, or a lock. */
  corner?: ReactElement | null;
}

/**
 * A finger that taps while another one steers gives no click on an iPhone. So for a finger letting go is enough, and it gives
 * no click after that: `play.tsx` stops the touch.
 */
export const tapped = (act: () => void) => ({
  onPointerUp: (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "touch") return;
    const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
    const { clientX: x, clientY: y } = e;
    if (x >= left && x <= right && y >= top && y <= bottom) act();
  },
  onClick: (e: MouseEvent) => {
    if ((e.nativeEvent as globalThis.PointerEvent).pointerType !== "touch") act();
  },
});

/** Places round a middle, the first one at the top. Null: nothing there now, only a dot. */
export function Ring({
  name,
  places,
  on,
  says,
  keys = false,
  ring,
  choose,
  close,
}: {
  name: string;
  places: readonly (Place | null)[];
  /** The one they point at, or have in their hands. */
  on: number | null;
  /** In the middle. */
  says: string;
  keys?: boolean;
  ring: RefObject<HTMLFieldSetElement | null>;
  choose: (n: number) => void;
  /** It waits until they tap something: then the middle closes it. */
  close?: (() => void) | undefined;
}) {
  const many = places.length > MANY || undefined;
  const round = roundOf(places.length);
  return (
    <fieldset className="cod-wheel" data-many={many} ref={ring} aria-label={name}>
      {close ? (
        <button type="button" className="cod-wheel-close" aria-label="Close" {...tapped(close)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      ) : (
        <strong aria-hidden="true">{says}</strong>
      )}
      {places.map((p, n) => {
        const way = wayOf(n, places.length);
        const [x, y] = [Math.cos(way) * round, Math.sin(way) * round];
        const translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        // biome-ignore lint/suspicious/noArrayIndexKey: a place on the wheel is its number.
        if (!p) return <i key={n} className="cod-wheel-dot" style={{ translate }} />;
        return (
          <button
            key={p.key}
            type="button"
            disabled={p.off}
            data-on={n === on || undefined}
            aria-label={p.aria ?? p.label}
            style={{ translate }}
            {...tapped(() => choose(n))}
          >
            {p.icon}
            {p.corner}
            <small>
              {keys && keyOf(n) && <kbd>{keyOf(n)}</kbd>}
              {p.short}
            </small>
          </button>
        );
      })}
    </fieldset>
  );
}

const LOCK = (
  <svg className="cod-lock" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 11V8a5 5 0 0 1 10 0v3h1.5v10h-13V11zm2.4 0h5.2V8a2.6 2.6 0 0 0-5.2 0z" />
  </svg>
);
/**
 * What of all they have they can use now. "guns": only what shoots, because they sit in a car. "fists": nothing else, because
 * they woke up in here and are not outside yet.
 */
export type Only = "guns" | "fists" | null;
/** In the middle of the wheel, for who woke up in there. */
export const NOT_HERE = "Only outside";
/** Every weapon there is. */
export function weaponsIn(gear: Gear, only: Only): Place[] {
  return ARMS.map((a, n) => {
    const own = (gear[n] ?? NONE) >= 0;
    const off = !own || (only === "guns" && a.gun === undefined) || (only === "fists" && n > 0);
    const why = !own ? "not yours yet" : only === "guns" ? "not in a car" : "only outside";
    return {
      ...{ key: a.id, icon: <ArmIcon id={a.id} />, label: a.label, short: a.label, off },
      aria: off ? `${a.label}, ${why}` : a.label,
      corner: !own ? LOCK : a.gun ? <b>{gear[n] ?? 0}</b> : null,
    };
  });
}

/** The wheel with weapons, for who has a keyboard. */
export function WeaponWheel({
  armed,
  gear,
  only,
  take,
  handle,
}: {
  armed: number;
  gear: Gear;
  only: Only;
  take: (number: number) => void;
  /** Its key goes down, and up again. */
  handle: RefObject<WheelKey | null>;
}) {
  /** Open while the key is down, or until they choose. */
  const [open, setOpen] = useState<"key" | "stays" | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const ring = useRef<HTMLFieldSetElement>(null);
  /** Since when the key is down, and where the mouse was when it moved first after that. */
  const key = useRef<{ at: number; x: number; y: number } | null>(null);
  const places = weaponsIn(gear, only);

  // Hold it, point the mouse at a weapon and let go. A tap leaves it open, and another one closes it.
  useImperativeHandle(handle, () => ({
    press() {
      setPick(null);
      key.current = open === null ? { at: performance.now(), x: Number.NaN, y: 0 } : null;
      setOpen(open === null ? "key" : null);
    },
    release() {
      const { current: k } = key;
      key.current = null;
      if (!k || open !== "key") return;
      if (pick !== null) take(pick);
      const tap = pick === null && performance.now() - k.at < TAP;
      setOpen(tap ? "stays" : null);
      setPick(null);
    },
  }));
  useEffect(() => {
    if (open !== "key") return;
    const move = (e: globalThis.PointerEvent) => {
      const { current: k } = key;
      const r = ring.current?.getBoundingClientRect();
      if (!k || !r) return;
      if (Number.isNaN(k.x)) [k.x, k.y] = [e.clientX, e.clientY];
      // A hand that rests on the mouse does not choose.
      if (Math.hypot(e.clientX - k.x, e.clientY - k.y) <= SLIDE) return;
      const [dx, dy] = [e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)];
      const n = Math.hypot(dx, dy) < MIDDLE ? null : placeAt(dx, dy, places.length);
      setPick(n !== null && !places[n]?.off ? n : null);
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  });
  useEffect(() => {
    if (open === null) return;
    const close = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      e.stopPropagation();
      setOpen(null);
    };
    // Before the keys of the game, where this one stops playing.
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  }, [open]);

  const shown = pick ?? armed;
  return (
    <>
      <button
        type="button"
        className="cod-play-wheel"
        aria-label="Weapons"
        aria-expanded={open !== null}
        {...tapped(() => setOpen((now) => (now === null ? "stays" : null)))}
      >
        <Dots />
        <kbd>Q</kbd>
      </button>
      {open !== null && (
        <>
          <button
            type="button"
            className="cod-wheel-away"
            aria-label="Close the weapons"
            {...tapped(() => setOpen(null))}
          />
          <Ring
            {...{ name: "Weapons", places, on: shown, keys: true, ring }}
            says={only === "fists" ? NOT_HERE : armOf(shown).label}
            choose={(n) => {
              take(n);
              setOpen(null);
            }}
          />
        </>
      )}
    </>
  );
}

const DOTS = Array.from({ length: 8 }, (_, n) => wayOf(n, 8));
/** The picture of a wheel. */
export const Dots = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {DOTS.map((way) => {
      const [x, y] = [12 + Math.cos(way) * 7.5, 12 + Math.sin(way) * 7.5];
      return <circle key={way} cx={x.toFixed(2)} cy={y.toFixed(2)} r="1.7" />;
    })}
  </svg>
);
