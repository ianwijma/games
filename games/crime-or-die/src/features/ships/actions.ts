/** What somebody can do with what fell off a container ship. */
import type { ActionPart } from "../../play/actionpart";

export const pullsOpen: ActionPart<"sack"> = (me) => {
  if (!me.floating()) return null;
  const own = { label: "Pull the container open", short: "Open it", key: "use" } as const;
  return { place: "pick up", sign: "sack", ...own, act: () => me.pullsOpen() };
};
