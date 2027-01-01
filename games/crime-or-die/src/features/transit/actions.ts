/** Getting on and off what drives by a timetable, and down to its platform. It has two places in the list. */
import type { ActionOf, ActionPart } from "../../play/actionpart";
import type { World } from "../../play/world";

const rides = (me: World) => {
  const lines = me.choices();
  return { lines, boards: me.boards() !== null };
};
const ride = ({ lines }: ReturnType<typeof rides>): ActionOf<"out" | "tram"> | null => {
  const [line] = lines;
  if (!line) return null;
  const off = line.label === "Get off";
  const says = { label: line.label, short: off ? "Get off" : "Get on" };
  const more = lines.length > 1 && { more: lines };
  const sign = off ? "out" : "tram";
  return { place: "transit", sign, ...says, key: "use", act: line.act, ...more };
};

/** They want that more than what they can get into: see `World.boards`. */
export const boards: ActionPart<"out" | "tram"> = (_, look) => {
  const now = look.once(rides);
  return now.boards ? ride(now) : null;
};
/** Everywhere else a car goes first. */
export const boardsLater: ActionPart<"out" | "tram"> = (_, look) => {
  const now = look.once(rides);
  return now.boards ? null : ride(now);
};
