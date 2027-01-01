/** The army on the small map: its carriers, and the soldiers who are after somebody. */
import { isSoldier } from "../../play/army";
import { ofArmy } from "../../play/policecars";
import { ARMED } from "../lawcolours";
import { busy, lawAt } from "../lawmark";
import type { MarkPart } from "../markpart";

export const army = {
  id: "army",
  spots: ({ town, flow, loose }) => [
    // One that a player drives, or that stands there empty, is no danger.
    ...loose
      .filter((c) => ofArmy(c.vehicle.name) && c.damage < 100 && town.crewed(c))
      .map((c) => lawAt(c, ARMED)),
    ...flow.bodies.filter((b) => ofArmy(b.vehicle?.name)).map((b) => lawAt(b, ARMED)),
    ...flow.people.walkers
      .filter((w) => isSoldier(w.kind.name) && busy(w))
      .map((w) => lawAt(w, ARMED)),
  ],
  small: { shows: "near" },
} satisfies MarkPart;
