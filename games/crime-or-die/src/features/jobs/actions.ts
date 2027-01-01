/** What somebody can do for a job of the group, and where one begins. */
import type { ActionPart, HoldPart } from "../../play/actionpart";
import { jobCan } from "../../play/jobcan";

export const lifts: ActionPart<"sack"> = (me, look) => {
  const can = look.once(jobCan);
  if (can !== "take" && can !== "load") return null;
  const says =
    can === "take"
      ? { label: "Take a sack", short: "Take" }
      : { label: `Put it in the ${me.job?.into ?? "car"}`, short: "Load" };
  return { place: "pick up", sign: "sack", ...says, key: "use", act: () => me.handles() };
};

export const putsDown: ActionPart<"put"> = (me, look) => {
  if (look.once(jobCan) !== "put") return null;
  const own = { label: "Put the sack down", short: "Put down", rare: true };
  return { place: "put down", sign: "put", ...own, key: "drop", act: () => me.handles() };
};

export const talks: ActionPart<"talk"> = (me) => {
  const offers = me.offers();
  if (!offers) return null;
  const label = offers === "board" ? "Look at the jobs" : `Talk to ${offers.name}`;
  const says = { label, short: offers === "board" ? "Jobs" : "Talk", key: "use" } as const;
  return { place: "machine", sign: "talk", ...says, act: () => me.talks() };
};

/** At a door that they have to force that key does that. */
export const works: HoldPart = (_, look) => look.once(jobCan) === "work";
