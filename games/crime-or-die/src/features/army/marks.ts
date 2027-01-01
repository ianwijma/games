/** The army on the small map: its carriers, and the soldiers who are after somebody. */
import { ARMED } from "../../draw/lawcolours";
import { busy, lawAt } from "../../draw/lawmark";
import type { MarkPart } from "../../draw/markpart";
import { isSoldier } from "../../play/army";
import { isOurs } from "./rules";

export const army = {
  id: "army",
  spots: ({ town, flow, loose }) => [
    // One that a player drives, or that stands there empty, is no danger.
    ...loose
      .filter((c) => isOurs(c.vehicle.name) && c.damage < 100 && town.crewed(c))
      .map((c) => lawAt(c, ARMED)),
    ...flow.bodies.filter((b) => isOurs(b.vehicle?.name)).map((b) => lawAt(b, ARMED)),
    ...flow.people.walkers
      .filter((w) => isSoldier(w.kind.name) && busy(w))
      .map((w) => lawAt(w, ARMED)),
  ],
  small: { shows: "near" },
} satisfies MarkPart;
