/** What is in your hands, and a wheel with things to choose. The one with all weapons is in `gunwheel.tsx`. */
import type { MouseEvent, PointerEvent, ReactElement, RefObject } from "react";
import { armOf } from "../people/arms";
import { MANY, roundOf, wayOf } from "./flick";
import { ArmIcon } from "./hit";

/** What they hold, with its bullets. `loads`: how far the next shell of a cannon is in it, from 0 to 1. */
export function Ammo({
  armed,
  left,
  clicks,
  loads = null,
}: {
  armed: number;
  left: number | null;
  clicks: number;
  loads?: number | null;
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
      {loads !== null && (
        <span className="cod-ammo-loads" data-ready={loads >= 1 || undefined}>
          <i style={{ scale: `${loads} 1` }} />
        </span>
      )}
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
  /** They cannot choose it now. */
  off?: boolean;
}

/**
 * A finger that taps while another one steers gives no click on an iPhone. So for a finger letting go is enough, and it gives
 * no click after that: `mappad.tsx` stops the touch.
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
  ring,
  choose,
  close,
}: {
  name: string;
  places: readonly (Place | null)[];
  /** The one they point at. */
  on: number | null;
  /** In the middle. */
  says: string;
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
            aria-label={p.label}
            style={{ translate }}
            {...tapped(() => choose(n))}
          >
            {p.icon}
            <small>{p.short}</small>
          </button>
        );
      })}
    </fieldset>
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
