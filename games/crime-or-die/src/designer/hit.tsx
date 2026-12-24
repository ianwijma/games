/**
 * The button to hit with, which is an aim stick too (row 147): a tap hits whoever is in front of you, holding it
 * goes on, and pushing it a way aims. Beside it a small one to take something else in your hands.
 */
import type { ReactElement } from "react";
import { useRef } from "react";
import type { Arm } from "../play/arms";

/** Pixels the thumb has to move before it aims, and how far the knob goes along. */
const [AIMS, FAR] = [14, 44];
const RED = "#c8322c";

const ICONS: Record<Arm["id"], ReactElement> = {
  fists: (
    <path d="M5 9.5a2 2 0 0 1 3.4-1.4 2 2 0 0 1 3.5-.4 2 2 0 0 1 3.5.4A2 2 0 0 1 19 9.6V14c0 3.4-2.4 6-6.4 6H11c-3.6 0-6-2.3-6-5.6zM8.4 8.8v3.6m3.5-4v4m3.5-3.6v3.6M5 13.6h6.4a1.7 1.7 0 0 1 0 3.4H9.8" />
  ),
  bat: (
    <path d="m4.4 21.6-2-2 7-8.2 7-8.2a3 3 0 0 1 4.4 4.4l-8.2 7zM3 18.4l2.6 2.6M7.6 13l3.4 3.4" />
  ),
};
export function ArmIcon({ id }: { id: Arm["id"] }) {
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

export function HitButton({ arm, idle, strike }: { arm: Arm; idle: boolean; strike: Strike }) {
  const knob = useRef<HTMLElement>(null);
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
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
      style={{ background: RED }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        Object.assign(strike, { held: true, tapped: true, aim: null });
      }}
      onPointerMove={(e) => {
        const { current: f } = from;
        if (f?.id !== e.pointerId) return;
        const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
        if (Math.hypot(dx, dy) > AIMS) strike.aim = Math.atan2(dy, dx);
        show(dx, dy);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <i ref={knob} aria-hidden="true" />
      <ArmIcon id={arm.id} />
      <span>{arm.verb}</span>
    </button>
  );
}
