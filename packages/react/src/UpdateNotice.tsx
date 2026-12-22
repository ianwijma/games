"use client";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import {
  createNoticeController,
  type Notice,
  noticeText,
  noticeTitle,
  swipeOutcome,
} from "./update-notice";

/** Pixels the finger must move before a touch counts as a swipe rather than a tap on the button. */
const SLOP = 6;

/** The notice as drawn: a toast at the top. `lift` is how far a swipe has pulled it up (<= 0). */
export function UpdateNoticeView({
  minutes,
  onDismiss,
  onMove,
  lift = 0,
  dragging = false,
  ...handlers
}: {
  minutes: number;
  onDismiss(): void;
  /** The owner of a world (2B): the offer to move it to the new version. */
  onMove?: (() => void) | undefined;
  lift?: number;
  dragging?: boolean;
  onPointerDown?(e: PointerEvent<HTMLElement>): void;
  onPointerMove?(e: PointerEvent<HTMLElement>): void;
  onPointerUp?(e: PointerEvent<HTMLElement>): void;
  onPointerCancel?(e: PointerEvent<HTMLElement>): void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`toast update-notice${dragging ? " dragging" : ""}`}
      style={lift === 0 ? undefined : { transform: `translateY(${lift}px)` }}
      {...handlers}
    >
      <div className="flex-1">
        <strong className="block">{noticeTitle()}</strong>
        <span>{noticeText(minutes)}</span>
      </div>
      {onMove && (
        <button type="button" className="btn small primary" onClick={onMove}>
          Continue in new version
        </button>
      )}
      <button type="button" className="btn small" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}

/**
 * Tells the player when the relay will close the room for an update. Mounted once by the shell, over
 * whatever board is showing. `serverNow` is the relay's clock, `drainAt` the closing time on it.
 */
export function UpdateNotice({
  drainAt,
  serverNow,
  onMove,
}: {
  drainAt: number | null;
  serverNow(): number;
  /** The owner of a world: the notice offers "Continue in new version". */
  onMove?: (() => void) | undefined;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const controller = useRef<ReturnType<typeof createNoticeController> | null>(null);
  const drainRef = useRef(drainAt);
  drainRef.current = drainAt;

  useEffect(() => {
    const c = createNoticeController(
      {
        now: serverNow,
        setTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      },
      setNotice,
    );
    controller.current = c;
    c.setDrain(drainRef.current);
    const onVisible = () => {
      if (document.visibilityState === "visible") c.wake();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      c.dispose();
      controller.current = null;
    };
  }, [serverNow]);

  useEffect(() => {
    controller.current?.setDrain(drainAt);
  }, [drainAt]);

  const [lift, setLift] = useState(0);
  const [dragging, setDragging] = useState(false);
  const touch = useRef<{ id: number; y: number; at: number; moved: boolean } | null>(null);
  // A new notice starts where it belongs, whatever the last swipe left behind.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on every new notice
  useEffect(() => {
    setLift(0);
    setDragging(false);
    touch.current = null;
  }, [notice?.id]);

  if (notice === null) return null;

  const end = (e: PointerEvent<HTMLElement>) => {
    const t = touch.current;
    touch.current = null;
    if (!t || t.id !== e.pointerId) return;
    setDragging(false);
    if (!t.moved) return;
    const dy = e.clientY - t.y;
    if (e.type === "pointerup" && swipeOutcome(dy, e.timeStamp - t.at) === "dismiss") {
      controller.current?.dismiss();
    } else setLift(0);
  };

  return (
    <UpdateNoticeView
      key={notice.id}
      minutes={notice.minutes}
      onMove={onMove}
      lift={lift}
      dragging={dragging}
      onDismiss={() => controller.current?.dismiss()}
      onPointerDown={(e) => {
        touch.current = { id: e.pointerId, y: e.clientY, at: e.timeStamp, moved: false };
      }}
      onPointerMove={(e) => {
        const t = touch.current;
        if (!t || t.id !== e.pointerId) return;
        const dy = e.clientY - t.y;
        if (!t.moved) {
          if (Math.abs(dy) < SLOP) return;
          t.moved = true;
          setDragging(true);
          // Keep the gesture even when the finger leaves the toast; a plain tap never gets here.
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
        setLift(Math.min(0, dy));
      }}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}
