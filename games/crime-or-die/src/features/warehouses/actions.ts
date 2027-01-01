/** What somebody can do in a warehouse, and in a yard with supplies. */
import type { ActionPart } from "../../play/actionpart";
import { jobCan } from "../../play/jobcan";

export const loads: ActionPart<"sack"> = (me, look) => {
  // Whoever has something to do for a job here is not asked for anything else.
  const stock = look.once(jobCan) === "none" ? me.stockHere() : null;
  if (!stock) return null;
  const says = { label: stock.label, short: "Load", key: "use" } as const;
  return { place: "pick up", sign: "sack", ...says, act: () => me.loadsUp() };
};

export const opensGate: ActionPart<"gate"> = (me) => {
  if (!me.gateHere()) return null;
  const own = { label: "Open the big door", short: "Open", key: "use" } as const;
  return { place: "machine", sign: "gate", ...own, act: () => me.openGate() };
};
