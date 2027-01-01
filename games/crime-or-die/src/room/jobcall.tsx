/**
 * Where a job sends somebody next (feedback 320): the phone says so by itself, with a button that sets a waypoint there, and the same
 * stands at the top of Odd Jobs. Which place that is follows from `play/jobplace.ts`.
 */
import { useCallback, useEffect, useState } from "react";
import { APP_ICONS } from "../designer/phone";
import type { Goal } from "../play/goal";
import { JobCalls, placeOf } from "../play/jobplace";
import { farText } from "../play/placewords";
import type { World } from "../play/world";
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

/** Milliseconds between two looks at how far it is. */
const BEAT = 400;
/** Where it is now, and how far that is. Looks again a few times a second. */
function useNext(world: World, name: string): { goal: Goal; far: string } | null {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), BEAT);
    return () => clearInterval(timer);
  }, []);
  const place = placeOf(world);
  if (!place) return null;
  const { what, x, y } = place;
  const { hero } = world;
  return { goal: { name, x, y, job: what }, far: farText(Math.hypot(x - hero.x, y - hero.y)) };
}

/** The name of the job, and what there is to do now. */
interface ToDo {
  world: World;
  title: string;
  says: string;
  read: () => void;
}
/** The message itself, below the clock. */
export function JobCallCard({ world, title, says, read }: ToDo) {
  const next = useNext(world, title);
  if (!next) return null;
  return (
    <aside className="cod-buzzes" aria-label="A message on your phone">
      <header>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {APP_ICONS.jobs}
        </svg>
        <b>Odd Jobs</b>
        <small>{next.far}</small>
      </header>
      <p>
        <strong role="status">{says}</strong>
        <span>{title}</span>
      </p>
      <footer>
        <button
          type="button"
          data-does="yes"
          onClick={() => {
            world.mark?.(next.goal);
            read();
          }}
        >
          Set a waypoint
        </button>
        <button type="button" data-does="away" onClick={read}>
          Not now
        </button>
      </footer>
    </aside>
  );
}

/** At the top of Odd Jobs: the same, for as long as they are not there. */
export function NextPlace({
  world,
  title,
  says,
  read,
  lead,
}: ToDo & { lead: (goal: Goal) => void }) {
  const next = useNext(world, title);
  const [set, setSet] = useState(false);
  // They look at it now.
  useEffect(read, [read]);
  if (!next) return null;
  return (
    <section className="cod-job-next" aria-label="Where to go next">
      <p>
        <small>Where to go next, {next.far}</small>
        <b>{says}</b>
      </p>
      <div>
        <button
          type="button"
          aria-pressed={set}
          onClick={() => {
            world.mark?.(next.goal);
            setSet(true);
          }}
        >
          {set ? "It is on your map" : "Set a waypoint"}
        </button>
        <button type="button" data-quiet onClick={() => lead(next.goal)}>
          Navigate
        </button>
      </div>
    </section>
  );
}
