"use client";
import { createAim } from "@games/tumble/cans";
import { useEffect, useRef, useState } from "react";
import type { Play } from "./play";
import { AimTip } from "./Tips";

/** CSS pixels for one press on an arrow. */
const STEP = 12;
const ARROWS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  ...{ ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] },
};

/** Where you aim: see `createAim`. The arrows move it too, and the space bar throws. */
export function Ring({
  play,
  shelf,
  active,
  hint,
}: {
  play: Pick<Play, "fire" | "middle">;
  /** Another number: a shelf was begun, and the ring starts in the middle again. */
  shelf: number;
  /** There is something to throw, and it is not over. */
  active: boolean;
  /** Somebody who never played is told what to do, beside the ring. */
  hint: boolean;
}) {
  const area = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const live = useRef(active);
  live.current = active;

  // biome-ignore lint/correctness/useExhaustiveDependencies: another shelf is another middle
  useEffect(() => {
    if (!area.current || !ring.current) return;
    const aim = createAim(area.current, ring.current, {
      ...{ middle: play.middle, fire: play.fire, live: () => live.current, held: setHeld },
    });
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !live.current) return;
      if (e.target instanceof Element && e.target.closest("dialog, input, textarea")) return;
      const by = ARROWS[e.key];
      if (by) {
        e.preventDefault();
        aim.push(...by);
      } else if (e.key === " " && !e.repeat) {
        // On another button the space bar presses that one.
        if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
        e.preventDefault();
        aim.fire();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      aim.stop();
    };
  }, [play, shelf]);

  return (
    <div className="unc-touch" ref={area}>
      <div className={`unc-ring${held ? " held" : ""}`} ref={ring} hidden={!active}>
        {hint && <AimTip />}
      </div>
    </div>
  );
}
