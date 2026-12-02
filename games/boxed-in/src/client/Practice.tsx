"use client";
/**
 * The first-time tutorial: a solo practice round on the real Board (see practice.ts for the engine
 * and coach.ts for the steps). The lobby shows it full screen under its own status pill; the coach
 * is a paper slip under the top HUD, away from the thumbs. `onClose` is "Skip", "Back to lobby"
 * and the HUD's Leave.
 */
import type { SessionPlayer } from "@games/game";
import { useEffect, useMemo, useRef, useState } from "react";
import { Board } from "../Board";
import { advance, copyOf, INITIAL, isEnd, stepOf, TOTAL } from "./coach";
import { createPractice, DUMMY, PRACTICE_CONFIG, YOU } from "./practice";
import "./boxed-in.css";
import "./practice.css";

const PLAYERS: SessionPlayer[] = [
  { id: YOU, name: "You", ready: true, connected: true, isOwner: true, isYou: true },
  { id: DUMMY, name: "Cardboard", ready: true, connected: true, isOwner: false, isYou: false },
];

export function Practice({ onClose }: { onClose(): void }) {
  const [engine] = useState(() => createPractice());
  const [view, setView] = useState(() => engine.view());
  const [coach, setCoach] = useState(INITIAL);
  const coachRef = useRef(INITIAL);
  const [touch, setTouch] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const offView = engine.subscribe(() => setView(engine.view()));
    const offTick = engine.onTick((prev, next, events) => {
      const was = coachRef.current;
      const now = advance(was, prev, next, events);
      coachRef.current = now;
      if (now.index !== was.index) {
        engine.enter(stepOf(now).id);
        setCoach(now);
      }
    });
    engine.start();
    return () => {
      offView();
      offTick();
      engine.stop();
    };
  }, [engine]);

  // The same two ways Board tells touch from desktop: a coarse pointer, or any touch on the layer.
  useEffect(() => {
    if (window.matchMedia?.("(pointer: coarse)").matches) setTouch(true);
  }, []);

  const leave = useMemo(
    () => () => {
      closeRef.current();
      return Promise.resolve();
    },
    [],
  );
  const step = stepOf(coach);
  const end = isEnd(coach);

  return (
    <div
      className="bx-practice"
      data-step={step.id}
      data-coach={step.highlight}
      onPointerDownCapture={(e) => {
        if (e.pointerType !== "mouse") setTouch(true);
      }}
    >
      <Board
        handle={engine.handle}
        view={view}
        me={YOU}
        players={PLAYERS}
        config={PRACTICE_CONFIG}
        phase="playing"
        isOwner
        backToLobby={leave}
        leave={leave}
        serverNow={() => performance.now()}
      />
      <div className="bx-coach" role="status" aria-live="polite">
        <div className="bx-coach-body">
          <p className="bx-coach-text">{copyOf(coach, touch)}</p>
          {!end && (
            <p className="bx-coach-dots">
              {coach.index + 1}/{TOTAL}
            </p>
          )}
        </div>
        {end ? (
          <button type="button" className="btn primary" onClick={onClose}>
            Back to lobby
          </button>
        ) : (
          <button type="button" className="btn" onClick={onClose}>
            Skip
          </button>
        )}
      </div>
    </div>
  );
}
