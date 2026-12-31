/** The helicopter of the police or the army, on the small map. */
import { ARMED, LAW } from "../law";
import type { MarkPart } from "../markpart";
import { lawAt } from "./police";

export const helicopter = {
  id: "helicopter",
  spots: ({ town }) => (town.flying ? [lawAt(town.flying, town.flying.army ? ARMED : LAW)] : []),
  small: { shows: "near" },
} satisfies MarkPart;
