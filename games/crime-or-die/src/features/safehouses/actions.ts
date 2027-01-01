/** What somebody can do at a safehouse: its door at the water. */
import type { ActionPart } from "../../play/actionpart";

export const usesWaterDoor: ActionPart<"hatch"> = (me) => {
  const hatch = me.waterDoor();
  if (!hatch) return null;
  const says = me.inside
    ? { label: "Down to the water", short: "To the water" }
    : { label: `Into ${hatch.unit.title.name}`, short: "Safehouse" };
  const own = { place: "transit", sign: "hatch", ...says, key: "use" } as const;
  return { ...own, act: () => me.usesWaterDoor() };
};
