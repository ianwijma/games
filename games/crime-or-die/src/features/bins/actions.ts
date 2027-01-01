/** Hiding in a bin. */
import type { ActionPart } from "../../play/actionpart";

export const hides: ActionPart<"hatch"> = (me) => {
  if (!me.hideout.here()) return null;
  const says = { label: "Hide in the bin", short: "Hide", key: "use" } as const;
  const act = () => void me.hideout.climbsIn();
  return { place: "machine", sign: "hatch", ...says, act };
};

/** From in there they can do nothing else. */
export const climbsOut: ActionPart<"out"> = (me) => {
  if (!me.binned) return null;
  const says = { label: "Climb out of the bin", short: "Climb out", key: "use" } as const;
  return { place: "machine", sign: "out", ...says, act: () => void me.hideout.climbsOut() };
};
