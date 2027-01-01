/** The helicopter of the police or the army, on the small map. */
import { ARMED, LAW } from "../../draw/lawcolours";
import { lawAt } from "../../draw/lawmark";
import type { MarkPart } from "../../draw/markpart";

export const helicopter = {
  id: "helicopter",
  spots({ town }) {
    const { flying } = town.systems.helicopters;
    return flying ? [lawAt(flying, flying.army ? ARMED : LAW)] : [];
  },
  small: { shows: "near" },
} satisfies MarkPart;
