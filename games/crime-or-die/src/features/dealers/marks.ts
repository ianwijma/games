/**
 * On the maps: who buys cars, in the city and in the harbour, and boats at a pier. And the cars that somebody wants today.
 *
 * `dealers.all` has the yards of the harbour first, then the chop shops, and then the piers. These three stand behind each other in the same
 * order in `BIG`.
 */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { CHOP, type Mark, PRICE } from "../../draw/minimap";
import { labelOf } from "../../play/models";
import type { Pad } from "../../play/pads";
import { AROUND } from "../../play/wished";
import type { World } from "../../play/world";

const buyers = (world: World, kind: Mark["kind"], which: (what: Pad["what"]) => boolean): Pin[] =>
  world.dealers.all
    .filter((p) => which(p.what))
    .map(({ x, y, name }) => ({ x, y, colour: CHOP, kind, name }));

/** In the harbour. The small map leaves these out. */
export const yards = {
  id: "yards",
  spots: (world) => buyers(world, "chop", (what) => what !== "chop" && what !== "dock"),
  big: { shows: "still" },
} satisfies MarkPart;

export const chops = {
  id: "chop shops",
  spots: (world) => buyers(world, "chop", (what) => what === "chop"),
  // On foot there is nothing to sell.
  small: {
    ...{ shows: "closest", free: true, once: true },
    when: (now) => now.drives && !now.afloat,
  },
  big: { shows: "still" },
} satisfies MarkPart;

export const docks = {
  id: "docks",
  spots: (world) => buyers(world, "ship", (what) => what === "dock"),
  small: {
    ...{ shows: "closest", free: true, once: true },
    when: (now) => now.drives && now.afloat,
  },
  big: { shows: "still" },
} satisfies MarkPart;

/** The middle of the circle each of them is in. */
export const wanted = {
  id: "wanted",
  spots: (world) =>
    world.wanted.map(({ x, y, name }): Pin => {
      return { x, y, colour: PRICE, kind: "chop", name: `Wanted: ${labelOf(name)}` };
    }),
  big: { shows: "all", round: AROUND },
} satisfies MarkPart;
