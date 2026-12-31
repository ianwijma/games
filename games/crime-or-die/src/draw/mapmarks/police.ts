/**
 * The police on the maps. Everybody of them that whoever plays can see close by is only on the small map, and so are the spikes on the road.
 * The order between them, with the army and the helicopter, is in `mapmarks.ts`.
 */
import type { Pin } from "../bigmap";
import { AMBER, LAW } from "../law";
import type { MarkPart } from "../markpart";
import type { Colour } from "../solids";

export const lawAt = (o: { x: number; y: number }, colour: Colour = LAW): Pin => {
  return { x: o.x, y: o.y, colour, kind: "law" };
};
/** They are after somebody. */
export const busy = (w: { state: string }) => w.state === "work" || w.state === "fight";

export const sirens = {
  id: "sirens",
  spots: ({ town, loose }) => loose.filter((c) => town.hasSiren(c)).map((c) => lawAt(c)),
  small: { shows: "near" },
} satisfies MarkPart;

export const patrols = {
  id: "patrols",
  spots: ({ flow }) =>
    flow.bodies
      .filter((b) => b.vehicle?.name.startsWith("patrol") && b.stop !== null)
      .map((b) => lawAt(b)),
  small: { shows: "near" },
} satisfies MarkPart;

export const officers = {
  id: "officers",
  spots: ({ flow }) =>
    flow.people.walkers
      .filter((w) => ["officer", "agent"].includes(w.kind.name) && busy(w))
      .map((w) => lawAt(w)),
  small: { shows: "near" },
} satisfies MarkPart;

export const spikes = {
  id: "spikes",
  spots: ({ town }) =>
    town.strips
      .filter((o) => o.out)
      .map(({ x, y }): Pin => ({ x, y, colour: AMBER, kind: "spikes" })),
  small: { shows: "near" },
} satisfies MarkPart;

/** The bridges they closed, wherever those are: whoever flees wants to know before they get there. */
export const shut = {
  id: "shut",
  spots: ({ town }) =>
    town.closed.map(({ x, y }): Pin => {
      return { x, y, colour: [232, 62, 58], kind: "shut", name: "Closed by the police" };
    }),
  small: { shows: "all" },
  big: { shows: "all" },
} satisfies MarkPart;
