/**
 * Where somebody in the crew of a job has to go now, as one place (feedback 320). A job points at more than that: two boats to pick
 * from, what lies on the ground, rivals. No screen.
 */
import type { JobSight, SPOTS } from "./jobsight";
import type { World } from "./world";

type What = (typeof SPOTS)[number];
export interface JobPlace {
  what: What;
  x: number;
  y: number;
}
/** What goes first when it points at several kinds: what they are after, how they get at it, and then where it is. */
const FIRST: readonly What[] = ["goal", "door", "ship", "place", "prize", "drop", "loot"];

/** Whoever has something with them brings that away first. */
const brings = ({ carries, loaded }: Pick<JobSight, "carries" | "loaded">) => carries || loaded > 0;

/** The closest one of the kind that counts now. Null: they are in no job, or that has no place now. */
export function placeOf({ job, hero }: Pick<World, "job" | "hero">): JobPlace | null {
  if (!job) return null;
  const { marks } = job;
  const has = (what: What) => marks.some(([w]) => w === what);
  const what = brings(job) && has("drop") ? "drop" : FIRST.find(has);
  let [best, least] = [null as JobPlace | null, Number.POSITIVE_INFINITY];
  for (const [w, x, y] of marks) {
    const far = Math.hypot(x - hero.x, y - hero.y);
    if (w === what && far < least) [best, least] = [{ what: w, x, y }, far];
  }
  return best;
}

/** Metres that a place jumps before it is another one, and from how far away on somebody has to hear of it. */
const [JUMPS, FAR] = [120, 60] as const;
/**
 * Says when there is another place to go to. A van that drives on is still the same place: only a jump counts, or another kind of
 * place. Whoever stands there already hears nothing.
 */
export class JobCalls {
  private last: JobPlace | null = null;
  /** Goes up with every new place, so every one of them is a message of its own. */
  number = 0;
  /** Where they have to go, when they did not get there yet. */
  place: JobPlace | null = null;

  look(world: Pick<World, "job" | "hero">) {
    const next = placeOf(world);
    const { last } = this;
    this.last = next;
    if (!next) {
      this.place = null;
      return;
    }
    const far = Math.hypot(next.x - world.hero.x, next.y - world.hero.y);
    const other = last?.what !== next.what || Math.hypot(next.x - last.x, next.y - last.y) > JUMPS;
    if (other) {
      if (far > FAR) this.number++;
      this.place = far > FAR ? next : null;
    } else if (this.place) this.place = far > FAR / 2 ? next : null;
  }
}
