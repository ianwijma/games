/** What somebody can do with a bag of cash. */
import type { ActionPart } from "../../play/actionpart";

export const picksUp: ActionPart<"bag"> = (me) => {
  if (!me.bagHere()) return null;
  const says = { label: "Pick up the bag", short: "Pick up" };
  return { place: "pick up", sign: "bag", ...says, key: "use", act: () => me.pickUp() };
};

/** From a friend who is down. */
export const robs: ActionPart<"rob"> = (me) => {
  const friend = me.purse();
  if (!friend) return null;
  const own = { label: `Take ${friend.name}'s cash`, short: "Take cash", rare: true };
  return { place: "friend", sign: "rob", ...own, key: "rob", act: () => me.rob() };
};

export const drops: ActionPart<"put"> = (me) => {
  if (!me.canPutDown()) return null;
  const own = { label: "Drop your bag", short: "Drop bag", rare: true };
  return { place: "put down", sign: "put", ...own, key: "drop", act: () => me.putDown() };
};
