/**
 * The plan of a wild land of any size: coast, rivers, towns, the roads and the railway between them, and hills. All that is too big for one piece.
 * **It is made on a net with the same number of cells for every land,** so a continent takes about as long as an island.
 *
 * The order says who gives way: water lies where the rain wants it, towns look for a good spot beside it, roads go from town to town, and hills
 * only stand where there is room left. All places count from the middle of the land.
 */
import type { Land } from "../land";
import { coastOf } from "../landform/coast";
import { netOf } from "../landform/net";
import { riversOf } from "../landform/rivers";
import { hillsOf } from "./hills";
import { farFrom, sitesOf } from "./towns";
import type { WildPlan } from "./types";
import { settle } from "./ways";

/** Metres between the edge of the net and how far the land reaches. So there is open sea behind its shallow water, for the smallest one too. */
const EDGE = 60;

export function planOf({ seed, reach }: Pick<Land, "seed" | "reach">): WildPlan {
  const { coast, shores } = coastOf(seed, netOf((reach - EDGE) * 2));
  const rivers = riversOf(seed, coast);
  const fromSea = farFrom((c) => coast.land[c] !== 1);
  let sites = sitesOf(seed, coast, rivers, fromSea);
  for (;;) {
    const made = settle(seed, coast, rivers, sites, fromSea);
    // A town that no road can come to is no town. Without it the others can have other roads, so those are made again.
    const kept = sites.filter((_, n) => made.towns[n]?.gates.some((g) => g.kind === "road"));
    if (kept.length === sites.length) {
      return { coast, rivers, shores, ...made, hills: hillsOf(seed, { coast, rivers }, sites) };
    }
    sites = kept;
  }
}
