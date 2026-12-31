/** The map itself, for fingers and a mouse: a thumb stick wherever a finger comes down, two that zoom, and a mouse that aims. */
import { type PointerEvent, type RefObject, useEffect } from "react";
import type { CityView } from "../draw/index";
import type { Input } from "./input";
import { FULL } from "./pad";

/** Milliseconds they go on looking at the mouse after a blow. */
const LOOKS = 500;

export function MapPad({
  view,
  input: { pad, stick, knob, thumb, mouse: m },
  setFingers,
}: {
  view: CityView;
  input: Input;
  /** They play with their fingers now, or not. */
  setFingers: (fingers: boolean) => void;
}) {
  /** Shows the stick where the thumb went down. */
  const show = () => {
    const t = pad.stick;
    const [box, dot] = [stick.current, knob.current];
    if (!box || !dot) return;
    box.hidden = t === null;
    if (!t) return;
    const area = box.parentElement?.getBoundingClientRect();
    box.style.translate = `${t.x - (area?.left ?? 0)}px ${t.y - (area?.top ?? 0)}px`;
    const far = Math.max(1, Math.hypot(t.dx, t.dy) / FULL);
    dot.style.translate = `${t.dx / far}px ${t.dy / far}px`;
  };
  /** The mouse is here, and its button is down or not. */
  const aimAt = (e: PointerEvent, down: boolean) => {
    const area = e.currentTarget.getBoundingClientRect();
    // For a moment after a blow they still look that way.
    if (down || m.down) m.until = performance.now() + LOOKS;
    Object.assign(m, { x: e.clientX - area.left, y: e.clientY - area.top, here: true, down });
  };
  const end = (id: number) => {
    m.down = false;
    pad.lift(id);
    show();
  };
  return (
    <div
      className="cod-play-pad"
      onPointerDown={(e) => {
        setFingers(e.pointerType !== "mouse");
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (e.pointerType === "mouse") {
          aimAt(e, true);
          thumb.click();
          return;
        }
        // A finger: whatever mouse there was does not count any more.
        m.here = false;
        pad.press(e.pointerId, e.clientX, e.clientY, performance.now());
        show();
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse") aimAt(e, m.down);
        const closer = pad.move(e.pointerId, e.clientX, e.clientY);
        if (closer !== 1) view.zoomBy(closer);
        show();
      }}
      onPointerUp={(e) => end(e.pointerId)}
      onPointerCancel={(e) => end(e.pointerId)}
    >
      <div className="cod-play-stick" ref={stick} hidden>
        <i ref={knob} />
      </div>
    </div>
  );
}

/** Keeps the browser from doing its own thing with a thumb that stays down somewhere in `whole`. */
export function useOwnTouches(whole: RefObject<HTMLElement | null>) {
  // Safari begins to select text or shows its magnifier when a thumb stays down, whatever the styles say.
  // Only stopping the touch itself helps, and React cannot do that. Buttons and lists keep theirs, but not those for the
  // right thumb: a finger that stays down there seems to end the touch of the other one as well (feedback 194).
  useEffect(() => {
    const el = whole.current;
    if (!el) return;
    const stop = (e: TouchEvent) => {
      const on = e.target as Element;
      const main = on.closest(".cod-play-thumb, .cod-play-held, .cod-wheel") !== null;
      if (on.closest(".cod-phone-back")) return;
      if (e.cancelable && (main || !on.closest("button, select"))) e.preventDefault();
    };
    el.addEventListener("touchstart", stop, { passive: false });
    return () => el.removeEventListener("touchstart", stop);
  }, [whole]);
}
