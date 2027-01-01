/** What the marks of the police, the army and the helicopter on the small map have in common. */
import type { Pin } from "./bigmap";
import { LAW } from "./lawcolours";
import type { Colour } from "./solids";

export const lawAt = (o: { x: number; y: number }, colour: Colour = LAW): Pin => {
  return { x: o.x, y: o.y, colour, kind: "law" };
};
/** They are after somebody. */
export const busy = (w: { state: string }) => w.state === "work" || w.state === "fight";
