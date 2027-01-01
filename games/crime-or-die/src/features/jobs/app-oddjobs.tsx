/** Odd Jobs, the app on the phone: which jobs there are and what they pay, and where theirs sends them next. */
import { useBeat } from "../../designer/beat";
import type { Goal } from "../../play/goal";
import { farText } from "../../play/placewords";
import type { JobCall } from "../../room/jobcall";
import type { RoomPage } from "../../room/page";
import { Cards, type Deck, toDo } from "./app-cards";
import { NextPlace } from "./app-next";
import type { JobId } from "./types";

/** The app: which jobs there are and what they pay. It does not begin one, but it shows the way to where they do (row 402). */
export function OddJobs({
  page,
  lead,
  call,
  ...deck
}: Deck & { page: RoomPage | null; lead: (goal: Goal) => void; call: JobCall }) {
  useBeat();
  const world = page?.world ?? null;
  const says = toDo(deck.jobs, world?.job ?? null, deck.me, deck.name);
  const foot = (id: JobId) => {
    const who = world?.givers.find((g) => g.id === id);
    if (!world || !who) return null;
    const { x, y } = world.hero;
    const far = farText(Math.hypot(who.x - x, who.y - y));
    return (
      <>
        <p>
          <strong>{who.name}</strong> has it, {who.where}, {far} away. Or look at the table in a
          safehouse.
        </p>
        <div>
          <button type="button" onClick={() => lead({ x: who.x, y: who.y, name: who.name })}>
            Show me the way
          </button>
        </div>
      </>
    );
  };
  return (
    <>
      {world && says && call.goes && (
        // Another thing to do is another one, so its button starts again.
        <NextPlace key={says.says} {...{ world, lead, read: call.read, ...says }} />
      )}
      <Cards {...deck} begins={false} foot={foot} sight={world?.job ?? null} />
    </>
  );
}
