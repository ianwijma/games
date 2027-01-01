/** The helicopter of the police or the army, on the small map. */
import { ARMED, LAW } from "../lawcolours";
import { lawAt } from "../lawmark";
import type { MarkPart } from "../markpart";

export const helicopter = {
  id: "helicopter",
  spots: ({ town }) => (town.flying ? [lawAt(town.flying, town.flying.army ? ARMED : LAW)] : []),
  small: { shows: "near" },
} satisfies MarkPart;
