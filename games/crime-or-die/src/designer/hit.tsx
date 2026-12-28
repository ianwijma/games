/**
 * The button to hit, shoot and throw with, which is an aim stick too (rows 147 and 337). What a thumb on it means is in
 * `thumb.ts`.
 */
import type { ReactElement } from "react";
import { useEffect, useRef } from "react";
import { type Arm, type ArmId, isThrown } from "../play/arms";
import { FAR, type Thumb } from "./thumb";

const RED = "#c8322c";

const ICONS: Record<ArmId, ReactElement> = {
  fists: (
    <path d="M5 9.5a2 2 0 0 1 3.4-1.4 2 2 0 0 1 3.5-.4 2 2 0 0 1 3.5.4A2 2 0 0 1 19 9.6V14c0 3.4-2.4 6-6.4 6H11c-3.6 0-6-2.3-6-5.6zM8.4 8.8v3.6m3.5-4v4m3.5-3.6v3.6M5 13.6h6.4a1.7 1.7 0 0 1 0 3.4H9.8" />
  ),
  bat: (
    <path d="m4.4 21.6-2-2 7-8.2 7-8.2a3 3 0 0 1 4.4 4.4l-8.2 7zM3 18.4l2.6 2.6M7.6 13l3.4 3.4" />
  ),
  pistol: <path d="M3 6.5h17a1 1 0 0 1 1 1v4h-9l-1 2.6H9.2L7.8 20H3.4l1.8-8.5H3zM12 11.5v2.6" />,
  smg: (
    <path d="M2 7h14V5.4h1.6V7H22v2.4h-4.2V12h-3.4l.9 7.6h-3.2L10.8 12H8.6l-1.2 5H4l1.4-5H2zM17.8 9.4H9" />
  ),
  shotgun: (
    <path d="M22.4 7.6H9.4L7.6 8.8 1.6 13.4 3 17.2l6-3.8h3V15h6v-2.6h4.4zM12 13.4v-2.6h10" />
  ),
  molotov: (
    <path d="M10 10V7h4v3c2.2 1 3 2.4 3 4.4V21a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-6.6c0-2 .8-3.4 3-4.4zM12 6.4C9.8 5 10.8 3 12 1.4c1.2 1.6 2.2 3.6 0 5zM7 16h10" />
  ),
  grenade: (
    <path d="M9.4 7.6V4.8h4v2.8M13.4 5.4h3.2l2.6 5M7 10.4c1-1.8 2.6-2.8 4.4-2.8 3.4 0 6 3 6 7.2S14.800 22 11.400 22s-6-3-6-7.200c0-1.600.6-3.200 1.600-4.400zM5.600 14.800h11.600M11.400 7.600V22" />
  ),
  rocket: (
    <path d="M1.6 9.6 4 8h12l1.6-1.4c2.4 0 4 1.4 5 3.9-1 2.5-2.6 3.9-5 3.9L16 13H4l-2.4-1.6zM8 13h3l1 5H9zM16 8v5" />
  ),
  flamer: (
    <path d="M1.8 9H13V7.6h2V9c2.6-.4 4.6-2 7.4-1.4-1.2 1-1 1.6 0 2.6-1.4.2-1.6 1-.8 2.4-2.8.2-4.4-.8-6.6-1h-2V13H9l-1 5H5l1-5H1.8zM10 13v4h3v-4" />
  ),
  // A lot of barrels, a handle on top and a box with a belt below it.
  minigun: (
    <path d="M9 6.6h13.400v1.800H9zm0 2.400h13.400v1.800H9zm0 2.400h13.400v1.800H9zM18.400 6v7.800M1.600 6.400H9V14H1.600zM3 6.400V3.200h5.400v3.200M4 14h6v6.600H4zM4 16.400h6" />
  ),
  // Short and fat, with a drum.
  launcher: (
    <>
      <path d="M14 7h8.400v5H14zM1.600 8H7.400v3.400L5 17H1.600zM12.600 13.400l1 5.200h-3l-1-5.200" />
      <circle cx="11" cy="9.800" r="4.600" />
      <path d="M11 7.600v.1M8.900 9.800H9M13 9.800h.1M11 12v.1" />
    </>
  ),
  revolver: (
    <path d="M2 7.500h5l1-1.500h5.500l.5 1.200H22.400v3H14l-.8 2H9.800L8 20H3.400l1.800-8.200H2zM8.200 7.500h5M8.200 10h5" />
  ),
  rifle: (
    <path d="M1.400 9h5l1.200-1.400h9V6H18v1.600h4.600v1.800H17v2h-3.400l1.600 6.200h-3L10.400 12H9l-1 4.400H5.400l1-4.400-5 2.600z" />
  ),
  // Long, with a scope on top and two feet.
  sniper: (
    <path d="M1.400 11.600 7 9.800h7.400v-.4h8.400v1.800H15v1.600H9l-.9 3.600H5.600l.6-3-4.800 2.200zM7.600 5.400h7v2.400h-7zM9.400 7.800v2M13 7.800v2M18 11.200l-1.600 5M18 11.200l1.600 5" />
  ),
  fireworks: (
    <path d="M12 1.600c1.600 1.400 2.600 3 2.600 5V15H9.400V6.600c0-2 1-3.600 2.600-5zM9.400 10.600 6.600 13.600V17l2.800-2M14.600 10.600l2.800 3V17l-2.800-2M9.400 7.400h5.200M12 15v7.400M4 3.400l.6 1.600 1.600.6-1.600.6L4 7.800l-.6-1.600L1.800 5.600 3.400 5zM20 3.400l.6 1.600 1.600.6-1.600.6-.6 1.600-.6-1.600-1.600-.6 1.600-.6z" />
  ),
  // The head of a bear, with a cross for its other eye.
  teddy: (
    <>
      <path d="M7.600 6.200A3.200 3.200 0 1 0 4 10.600a8.600 8.600 0 1 0 16 0 3.200 3.200 0 1 0-3.600-4.400 8.600 8.600 0 0 0-8.800 0z" />
      <path d="M9 11.400v.1M14 10.200l2.400 2.400M16.400 10.200 14 12.600M12 15.400v1.600M9.600 18c1.400 1 3.400 1 4.800 0" />
    </>
  ),
  // A tank from the side.
  cannon: (
    <path d="M1.600 14.500h17.400l2.400 2.400-2.400 3.100H4L1.600 16.900zM5 14.500l1-5h7.400l1.800 5M13.800 10.800h9M4.800 17.200h.1M8.600 17.200h.1M12.400 17.200h.1M16.200 17.200h.1" />
  ),
};
export function ArmIcon({ id }: { id: ArmId }) {
  return (
    <svg className="cod-arm" viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[id]}
    </svg>
  );
}

/** `small`: beside the handbrake, for who drives (row 148). */
export function HitButton({
  arm,
  idle,
  thumb,
  small = false,
  turn = null,
}: {
  arm: Arm;
  idle: boolean;
  thumb: Thumb;
  small?: boolean;
  /** Through their own eyes they shoot where they look, so the thumb on the button turns their head instead. */
  turn?: ((dx: number, dy: number) => void) | null;
}) {
  const knob = useRef<HTMLElement>(null);
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  const show = (dx: number, dy: number) => {
    const k = Math.min(1, FAR / Math.max(1, Math.hypot(dx, dy)));
    if (knob.current) knob.current.style.translate = `${dx * k}px ${dy * k}px`;
  };
  const stop = () => {
    from.current = null;
    show(0, 0);
  };
  // The button goes away under the thumb, because they got into a car or fell over.
  useEffect(() => () => thumb.cancel(), [thumb]);
  return (
    <button
      type="button"
      className="cod-play-main cod-play-hit"
      data-idle={idle || undefined}
      data-small={small || undefined}
      style={{ background: RED }}
      onPointerDown={(e) => {
        // A second finger on it changes nothing.
        if (from.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        // A gun waits for where the thumb goes, but not when they shoot where they look.
        const gun = turn ? "hits" : "shoots";
        const grip = isThrown(arm.gun) ? "throws" : arm.gun ? gun : "hits";
        thumb.press(e.clientX, e.clientY, performance.now(), grip);
      }}
      onPointerMove={(e) => {
        const { current: f } = from;
        if (f?.id !== e.pointerId) return;
        if (turn) {
          turn(e.clientX - f.x, e.clientY - f.y);
          [f.x, f.y] = [e.clientX, e.clientY];
          return;
        }
        thumb.move(e.clientX, e.clientY);
        show(e.clientX - f.x, e.clientY - f.y);
      }}
      onPointerUp={(e) => {
        if (from.current?.id !== e.pointerId) return;
        thumb.lift(performance.now());
        stop();
      }}
      onPointerCancel={(e) => {
        if (from.current?.id !== e.pointerId) return;
        thumb.cancel();
        stop();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <i ref={knob} aria-hidden="true" />
      <ArmIcon id={arm.id} />
      <span>{arm.verb}</span>
    </button>
  );
}
