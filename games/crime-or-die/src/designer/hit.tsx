/**
 * The button to hit and shoot with, which is an aim stick too (row 147). With fists or a bat it hits as long as
 * it is held, and pushing it a way aims. With a gun pushing only aims, past the ring it shoots, and a tap is one
 * shot at whoever is in front of you.
 */
import type { ReactElement } from "react";
import { useRef } from "react";
import type { Arm, ArmId } from "../play/arms";

/** Pixels the thumb has to move before it aims, how far the knob goes along, and from where a gun shoots. */
const [AIMS, FAR, RING] = [14, 62, 52];
/** Milliseconds: longer than this on the button of a gun is not a tap. */
const TAP = 260;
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
  rocket: (
    <path d="M1.6 9.6 4 8h12l1.6-1.4c2.4 0 4 1.4 5 3.9-1 2.5-2.6 3.9-5 3.9L16 13H4l-2.4-1.6zM8 13h3l1 5H9zM16 8v5" />
  ),
  flamer: (
    <path d="M1.8 9H13V7.6h2V9c2.6-.4 4.6-2 7.4-1.4-1.2 1-1 1.6 0 2.6-1.4.2-1.6 1-.8 2.4-2.8.2-4.4-.8-6.6-1h-2V13H9l-1 5H5l1-5H1.8zM10 13v4h3v-4" />
  ),
};
export function ArmIcon({ id }: { id: ArmId }) {
  return (
    <svg className="cod-arm" viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[id]}
    </svg>
  );
}

/** What the thumb or the mouse wants now. The world asks for it in every step. */
export interface Strike {
  held: boolean;
  /** Which way, in radians, or null: whatever is in front of them. */
  aim: number | null;
  /** They pressed it. Also when it was too short to be seen as held. */
  tapped: boolean;
}

/** `small`: beside the handbrake, for who drives (row 148). */
export function HitButton({
  arm,
  idle,
  strike,
  small = false,
  turn = null,
}: {
  arm: Arm;
  idle: boolean;
  strike: Strike;
  small?: boolean;
  /** Through their own eyes they shoot where they look, so the thumb on the button turns their head instead. */
  turn?: ((dx: number, dy: number) => void) | null;
}) {
  const knob = useRef<HTMLElement>(null);
  const from = useRef<{ id: number; x: number; y: number; at: number; aimed: boolean } | null>(
    null,
  );
  const gun = arm.gun !== undefined;
  const show = (dx: number, dy: number) => {
    const k = Math.min(1, FAR / Math.max(1, Math.hypot(dx, dy)));
    if (knob.current) knob.current.style.translate = `${dx * k}px ${dy * k}px`;
  };
  const stop = () => {
    from.current = null;
    Object.assign(strike, { held: false, aim: null });
    show(0, 0);
  };
  return (
    <button
      type="button"
      className="cod-play-main cod-play-hit"
      data-idle={idle || undefined}
      data-small={small || undefined}
      style={{ background: RED }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = performance.now();
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at, aimed: false };
        // A gun waits for where the thumb goes.
        const now = !gun || turn !== null;
        Object.assign(strike, { held: now, tapped: now, aim: null });
      }}
      onPointerMove={(e) => {
        const { current: f } = from;
        if (f?.id !== e.pointerId) return;
        const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
        if (turn) {
          turn(dx, dy);
          Object.assign(f, { x: e.clientX, y: e.clientY, aimed: true });
          return;
        }
        const far = Math.hypot(dx, dy);
        if (far > AIMS) {
          strike.aim = Math.atan2(dy, dx);
          f.aimed = true;
        }
        if (gun) strike.held = far > RING;
        show(dx, dy);
      }}
      onPointerUp={(e) => {
        const { current: f } = from;
        const quick = f?.id === e.pointerId && !f.aimed && performance.now() - f.at < TAP;
        stop();
        if (gun && quick && !turn) strike.tapped = true;
      }}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <i ref={knob} aria-hidden="true" />
      <ArmIcon id={arm.id} />
      <span>{arm.verb}</span>
    </button>
  );
}
