/** The board in a safehouse that says how the day went. */
import type { ActionPart } from "../../play/actionpart";

export const reads: ActionPart<"report"> = (me) => {
  if (!me.canRead()) return null;
  const says = { label: "See how the day went", short: "The day", key: "use" } as const;
  return { place: "machine", sign: "report", ...says, act: () => me.reads() };
};
