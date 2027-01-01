/**
 * Where somebody has to go now for their job, and how far that is: the message on their phone, and the same at the top of Odd Jobs. When that
 * message comes up is in `room/jobcall.tsx`.
 */
import { useEffect, useState } from "react";
import type { Goal } from "../../play/goal";
import { placeOf } from "../../play/jobplace";
import { farText } from "../../play/placewords";
import type { World } from "../../play/world";
import { oddJobsIcon } from "./icons-app";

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
          {oddJobsIcon}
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
