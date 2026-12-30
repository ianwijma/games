/**
 * The weapon wheel: eight big slices, one for every group (rows 415 and 416), as the owner picked it from drawings. A slice
 * shows what they used last of that group. The dots say how many of it they have, and the middle what they point at. With
 * keys this is the whole wheel: hold Q, or tap it. With a thumb it opens from the action wheel (`actionwheel.tsx`).
 */
import { type RefObject, useEffect, useImperativeHandle, useRef, useState } from "react";
import { armOf, type Gear, NONE, numberOfArm } from "../people/arms";
import type { Fight } from "../play/fight";
import { GROUPS, groupOf, nextOf, nextOfAll, type Only, ownIn, pickOf } from "../play/groups";
import { MIDDLE, placeAt, SLIDE, wayOf } from "./flick";
import { ArmIcon } from "./hit";
import { Key, usePad } from "./ownkeys";
import { Dots, tapped } from "./wheel";

/** Pixels from the middle to where a slice begins and ends, and to its picture. All around the wheel is so big. */
const [INNER, OUTER, PICTURE] = [60, 154, 108] as const;
const SIZE = 316;
/** The edge of one slice as a path, with `x, y` as the middle of the wheel. */
function edge(n: number, x: number, y: number): string {
  const [half, way] = [Math.PI / GROUPS.length, wayOf(n, GROUPS.length)];
  // A bit less than all of it, so there is some air between two of them.
  const at = (r: number, side: 1 | -1) => {
    const turn = way + side * (half - 2 / r);
    return `${(x + Math.cos(turn) * r).toFixed(1)} ${(y + Math.sin(turn) * r).toFixed(1)}`;
  };
  const out = `M${at(INNER, -1)}L${at(OUTER, -1)}A${OUTER} ${OUTER} 0 0 1 ${at(OUTER, 1)}`;
  return `${out}L${at(INNER, 1)}A${INNER} ${INNER} 0 0 0 ${at(INNER, -1)}Z`;
}
const SLICES = GROUPS.map((group, n) => {
  const way = wayOf(n, GROUPS.length);
  const translate = `${(Math.cos(way) * PICTURE).toFixed(1)}px ${(Math.sin(way) * PICTURE).toFixed(1)}px`;
  const clipPath = `path("${edge(n, SIZE / 2, SIZE / 2)}")`;
  return { group, translate, clipPath, line: edge(n, 0, 0) };
});
const LOCK = (
  <svg className="cod-guns-lock" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 11V8a5 5 0 0 1 10 0v3h1.5v10h-13V11zm2.4 0h5.2V8a2.6 2.6 0 0 0-5.2 0z" />
  </svg>
);
/** In the middle of the wheel, for who woke up in there. */
const NOT_HERE = "Only outside";
/** Milliseconds that it stays after a tap on a slice, so they can tap it again for the next one. */
export const STAYS = 1100;

export interface Weapons {
  armed: number;
  gear: Gear;
  /** What they used last of every group. */
  last: readonly number[];
  only: Only;
}
export const weaponsOf = ({ armed, gear, last, only }: Fight): Weapons => ({
  ...{ armed, gear, last, only },
});
/** What a slice gives them now. For the group of what is in their hands that is this one, or `again` the next one. */
export function armIn(slice: number, weapons: Weapons, again = false): number | null {
  const { armed, gear, last, only } = weapons;
  if (groupOf(armed) !== slice || !ownIn(slice, gear, only).includes(armed)) {
    return pickOf(slice, gear, last, only);
  }
  return again ? nextOf(armed, gear, only) : armed;
}

export function GunWheel({
  weapons,
  on,
  again = false,
  keys = false,
  ring,
  choose,
  close,
}: {
  weapons: Weapons;
  /** The slice they point at. Null: what is in their hands. */
  on: number | null;
  /** Letting go of the slice that is in their hands already gives them the next one. */
  again?: boolean;
  keys?: boolean;
  ring: RefObject<HTMLFieldSetElement | null>;
  choose: (slice: number) => void;
  /** It waits until they tap something: then the middle closes it. */
  close?: (() => void) | undefined;
}) {
  const { armed, gear, only } = weapons;
  const lit = on ?? groupOf(armed);
  const armAt = (n: number) => armIn(n, weapons, again && n === on);
  const shown = armAt(lit);
  const own = ownIn(lit, gear, only);
  const { label, gun } = armOf(shown ?? 0);
  const middle =
    only === "fists" || only === "cannon" ? (
      <strong>{only === "fists" ? NOT_HERE : "Not in a tank"}</strong>
    ) : shown === null ? (
      <>
        <strong>{GROUPS[lit]?.label}</strong>
        <small>{only === "guns" ? "Not in a car" : "None yet"}</small>
      </>
    ) : (
      <>
        <strong>{label}</strong>
        {gun && <small>{gear[shown] ?? 0} left</small>}
        {own.length > 1 && (
          <small>
            ‹ {own.indexOf(shown) + 1} of {own.length} ›
          </small>
        )}
      </>
    );
  return (
    <fieldset className="cod-wheel cod-guns" ref={ring} aria-label="Weapons">
      <svg viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`} aria-hidden="true">
        {SLICES.map(({ group, line }, n) => (
          <path
            key={group.id}
            d={line}
            data-on={n === lit || undefined}
            data-off={armAt(n) === null || undefined}
          />
        ))}
      </svg>
      {SLICES.map(({ group, translate, clipPath }, n) => {
        const arm = armAt(n);
        const all = ownIn(n, gear, only);
        // Without one: a picture of the first of its kind.
        const kind = arm ?? numberOfArm(group.arms[0] ?? "fists");
        const { id, gun: shoots, label: name } = armOf(kind);
        const left = arm !== null && shoots ? (gear[arm] ?? NONE) : null;
        const none = `${group.label}, ${only ? "not here" : "none yet"}`;
        return (
          <button
            key={group.id}
            type="button"
            disabled={arm === null}
            data-group={group.id}
            aria-pressed={n === groupOf(armed)}
            aria-label={arm === null ? none : left === null ? name : `${name}, ${left} left`}
            style={{ clipPath }}
            {...tapped(() => choose(n))}
          >
            <span style={{ translate }}>
              {all.length > 1 && (
                <i>
                  {all.map((a) => (
                    <i key={a} data-on={a === arm || undefined} />
                  ))}
                </i>
              )}
              <ArmIcon id={id} />
              <small>
                {keys && <kbd>{n + 1}</kbd>}
                {arm === null ? LOCK : left !== null && <b>{left}</b>}
              </small>
            </span>
          </button>
        );
      })}
      {close ? (
        <button type="button" className="cod-guns-middle" aria-label="Close" {...tapped(close)}>
          {middle}
        </button>
      ) : (
        <div className="cod-guns-middle" aria-hidden="true">
          {middle}
        </div>
      )}
    </fieldset>
  );
}

/** Milliseconds: a key that is up again sooner was a tap. */
const TAP = 350;
/** Pixels of the mouse wheel for the next one, and milliseconds before one more. A touchpad sends a lot of tiny steps. */
const [NOTCH, PAUSE] = [40, 110] as const;
/** The key of the wheel, for who listens to the keyboard. */
export interface WheelKey {
  press: () => void;
  /** `next`: a tap gives them the next weapon. Otherwise it leaves the wheel open. */
  release: (next?: boolean) => void;
  /** With the stick of a controller, in radians. It stays with the last slice when they let go of the stick. */
  point: (way: number) => void;
  /** They turn the wheel of the mouse, so many pixels. False: this is not open, so it is not for this. */
  turn: (pixels: number) => boolean;
}

/** The same one, for who has a keyboard. */
export function WeaponWheel({
  weapons,
  take,
  swap,
  handle,
}: {
  weapons: Weapons;
  take: (number: number) => void;
  /** They pick a group: see `Fight.swap`. */
  swap: (group: number) => void;
  /** Its key goes down, and up again. */
  handle: RefObject<WheelKey | null>;
}) {
  /** Open while the key is down, or until they choose. */
  const [open, setOpen] = useState<"key" | "stays" | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const ring = useRef<HTMLFieldSetElement>(null);
  /** Since when the key is down, and where the mouse was when it moved first after that. */
  const key = useRef<{ at: number; x: number; y: number } | null>(null);
  const turned = useRef({ sum: 0, at: 0 });
  const away = useRef(0);
  const { armed, gear, only } = weapons;
  const pad = usePad();
  const go = (next: "key" | "stays" | null) => {
    clearTimeout(away.current);
    setOpen(next);
    setPick(null);
  };
  useEffect(() => () => clearTimeout(away.current), []);

  // Hold it, point the mouse at a slice and let go. A tap leaves it open, and another one closes it.
  useImperativeHandle(handle, () => ({
    press() {
      key.current = open === null ? { at: performance.now(), x: Number.NaN, y: 0 } : null;
      go(open === null ? "key" : null);
    },
    point(way) {
      if (open === "key") setPick(placeAt(Math.cos(way), Math.sin(way), GROUPS.length));
    },
    release(next = false) {
      const { current: k } = key;
      key.current = null;
      if (!k || open !== "key") return;
      const arm = pick === null ? null : armIn(pick, weapons);
      if (arm !== null) take(arm);
      // Whoever turned the wheel of the mouse has what they want.
      const tap = pick === null && k.at > turned.current.at && performance.now() - k.at < TAP;
      if (tap && next) take(nextOfAll(armed, gear, only));
      go(tap && !next ? "stays" : null);
    },
    turn(pixels) {
      if (open === null) return false;
      const { current: t } = turned;
      const now = performance.now();
      t.sum = Math.sign(pixels) === Math.sign(t.sum) ? t.sum + pixels : pixels;
      if (Math.abs(t.sum) < NOTCH || now - t.at < PAUSE) return true;
      const arm = armIn(pick ?? groupOf(armed), weapons);
      if (arm !== null) take(nextOf(arm, gear, only, t.sum > 0 ? 1 : -1));
      Object.assign(t, { sum: 0, at: now });
      return true;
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
      setPick(Math.hypot(dx, dy) < MIDDLE ? null : placeAt(dx, dy, GROUPS.length));
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [open]);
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

  return (
    <>
      <button
        type="button"
        className="cod-play-wheel"
        aria-label="Weapons"
        aria-expanded={open !== null}
        {...tapped(() => go(open === null ? "stays" : null))}
      >
        <Dots />
        <Key does="arms" />
      </button>
      {open !== null && (
        <>
          <button
            type="button"
            className="cod-wheel-away"
            aria-label="Close the weapons"
            {...tapped(() => go(null))}
          />
          <GunWheel
            {...{ weapons, on: pick, ring }}
            keys={pad === null}
            choose={(n) => {
              swap(n);
              if (open !== "stays") return;
              clearTimeout(away.current);
              away.current = window.setTimeout(() => go(null), STAYS);
            }}
            close={open === "stays" ? () => go(null) : undefined}
          />
        </>
      )}
    </>
  );
}
