/**
 * When the phone says by itself where a job sends somebody next (feedback 320). The message and the top of Odd Jobs, which say the same, are
 * in `app-next.tsx` of the jobs. Which place that is follows from `play/jobplace.ts`. It is in here because the whole board asks it.
 */
import { useCallback, useEffect, useState } from "react";
import { JobCalls } from "../play/jobplace";
import type { RoomPage } from "./page";

/** Milliseconds between two looks, and that the message stays without an answer. */
const [LOOK, STAYS] = [400, 16_000];

export interface JobCall {
  /** They have to go somewhere, and are not there yet. */
  goes: boolean;
  /** The message is still on the screen. */
  rings: boolean;
  /** They saw it. */
  read: () => void;
}

/** `page` is null as long as there is nothing to play. */
export function useJobCall(page: RoomPage | null): JobCall {
  const [now, setNow] = useState({ goes: false, number: 0 });
  /** The last message that is gone from the screen. */
  const [gone, setGone] = useState(0);
  useEffect(() => {
    if (!page) return;
    const calls = new JobCalls();
    const timer = setInterval(() => {
      if (!page.world) return;
      calls.look(page.world);
      // Where it is moves on with a van. The whole screen does not have to know that.
      const next = { goes: calls.place !== null, number: calls.number };
      setNow((old) => (old.goes === next.goes && old.number === next.number ? old : next));
    }, LOOK);
    return () => {
      clearInterval(timer);
      setNow({ goes: false, number: 0 });
      setGone(0);
    };
  }, [page]);
  const { goes, number } = now;
  const rings = goes && number > gone;
  useEffect(() => {
    if (!rings) return;
    const timer = setTimeout(() => setGone(number), STAYS);
    return () => clearTimeout(timer);
  }, [rings, number]);
  const read = useCallback(() => setGone(number), [number]);
  return { goes, rings, read };
}
