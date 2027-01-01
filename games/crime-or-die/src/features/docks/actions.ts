/** Into the cab of a crane, and down again. */
import type { ActionPart } from "../../play/actionpart";

export const worksCrane: ActionPart<"crane"> = (me) => {
  const crane = me.crane();
  if (!crane) return null;
  const says = { label: `Work the ${crane.label}`, short: "Crane", key: "use" } as const;
  return { place: "machine", sign: "crane", ...says, act: () => me.workCrane() };
};

export const climbsDown: ActionPart<"down"> = (me) => {
  if (!me.machines.run) return null;
  const says = { label: "Climb down", short: "Climb down" };
  return { place: "machine", sign: "down", ...says, key: "use", act: () => me.leave() };
};
