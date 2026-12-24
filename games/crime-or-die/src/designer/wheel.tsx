/**
 * What is in your hands, and the wheel to take something else (row 142): press the button, swipe up and on to
 * the weapon, and lift your thumb. A tap leaves the wheel open, so it also works without swiping. A swipe to the
 * right takes the last one again. As drawn in `mockups/screen-weapon-wheel.webp`.
 */
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { ARMS, armOf, type Gear, NONE } from "../play/arms";
import { ArmIcon } from "./hit";

/** Pixels before it counts as a swipe, and from the middle of the wheel to where a weapon begins. */
const [SWIPE, MIDDLE] = [16, 34];
/** Pixels from the middle of the wheel to the middle of a weapon. */
const ROUND = 112;
const wayOf = (n: number) => (n / ARMS.length) * Math.PI * 2 - Math.PI / 2;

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

export function WeaponWheel({
  armed,
  gear,
  keys,
  guns = false,
  take,
  last,
}: {
  armed: number;
  gear: Gear;
  keys: boolean;
  /** Only what shoots: they sit in a car. */
  guns?: boolean;
  take: (number: number) => void;
  last: () => void;
}) {
  /** Open while the thumb is down, or until they choose. */
  const [open, setOpen] = useState<"held" | "stays" | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const ring = useRef<HTMLFieldSetElement>(null);
  const from = useRef<{ id: number; x: number; y: number; swiped: boolean } | null>(null);
  const has = (n: number) => (gear[n] ?? NONE) >= 0;
  const works = (n: number) => has(n) && (!guns || armOf(n).gun !== undefined);

  useEffect(() => {
    if (open !== "stays") return;
    const close = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      e.stopPropagation();
      setOpen(null);
    };
    // Before the keys of the game, where this one stops playing.
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  }, [open]);

  /** The weapon a thumb points at. In the middle: none. */
  const under = (e: PointerEvent): number | null => {
    const r = ring.current?.getBoundingClientRect();
    if (!r) return null;
    const [dx, dy] = [e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)];
    const far = Math.hypot(dx, dy);
    // On the way up from the button it is still outside.
    if (far < MIDDLE || far > ROUND + 44) return null;
    const turn = Math.PI * 2;
    const part = (((Math.atan2(dy, dx) - wayOf(0)) % turn) + turn) % turn;
    const n = Math.round((part / turn) * ARMS.length) % ARMS.length;
    return works(n) ? n : null;
  };
  const end = () => {
    from.current = null;
    setPick(null);
  };
  const shown = pick ?? armed;
  return (
    <>
      <button
        type="button"
        className="cod-play-wheel"
        aria-label="Weapons"
        aria-expanded={open !== null}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false };
        }}
        onPointerMove={(e) => {
          const { current: f } = from;
          if (f?.id !== e.pointerId) return;
          const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
          if (Math.hypot(dx, dy) > SWIPE) f.swiped = true;
          if (dy < -SWIPE && open !== "held") setOpen("held");
          if (open === "held") setPick(under(e));
        }}
        onPointerUp={(e) => {
          const { current: f } = from;
          if (f?.id !== e.pointerId) return;
          const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
          if (open === "held") {
            const n = under(e);
            if (n !== null) take(n);
            setOpen(null);
          } else if (f.swiped && dx > Math.abs(dy)) last();
          end();
        }}
        onPointerCancel={() => {
          setOpen(null);
          end();
        }}
        // Also with a keyboard or a switch, which send no pointer at all.
        onClick={() => setOpen((now) => (now === null ? "stays" : null))}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {ARMS.map((a, n) => {
            const [x, y] = [12 + Math.cos(wayOf(n)) * 7.5, 12 + Math.sin(wayOf(n)) * 7.5];
            return <circle key={a.id} cx={x.toFixed(2)} cy={y.toFixed(2)} r="1.7" />;
          })}
        </svg>
        {keys && <kbd>Q</kbd>}
      </button>
      {open === "stays" && (
        <button
          type="button"
          className="cod-wheel-away"
          aria-label="Close the weapons"
          onClick={() => setOpen(null)}
        />
      )}
      {open !== null && (
        <fieldset className="cod-wheel" ref={ring} aria-label="Weapons">
          <strong aria-hidden="true">{armOf(shown).label}</strong>
          {ARMS.map((a, n) => {
            const own = has(n);
            const left = a.gun && own ? (gear[n] ?? 0) : null;
            return (
              <button
                key={a.id}
                type="button"
                disabled={!works(n)}
                data-on={n === shown || undefined}
                aria-label={
                  works(n) ? a.label : `${a.label}, ${own ? "not in a car" : "not yours yet"}`
                }
                style={{
                  translate: `${(Math.cos(wayOf(n)) * ROUND).toFixed(1)}px ${(Math.sin(wayOf(n)) * ROUND).toFixed(1)}px`,
                }}
                onClick={() => {
                  take(n);
                  setOpen(null);
                }}
              >
                <ArmIcon id={a.id} />
                {!own && (
                  <svg className="cod-lock" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 11V8a5 5 0 0 1 10 0v3h1.5v10h-13V11zm2.4 0h5.2V8a2.6 2.6 0 0 0-5.2 0z" />
                  </svg>
                )}
                {left !== null && <b>{left}</b>}
                <small>
                  {keys && <kbd>{n + 1}</kbd>}
                  {a.label}
                </small>
              </button>
            );
          })}
        </fieldset>
      )}
    </>
  );
}
