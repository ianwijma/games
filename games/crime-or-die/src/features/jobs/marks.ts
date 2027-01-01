/** Jobs for the whole group on the maps: who has one, and what it is about for whoever is in the crew. */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { LIGHT } from "../../draw/ring";
import { KINDS } from "./draw";

/** Whoever has a job you run into: only the big map says where all of them are. */
export const givers = {
  id: "givers",
  spots: (world) =>
    world.givers.map(({ x, y, name }): Pin => ({ x, y, colour: LIGHT, kind: "talk", name })),
  small: { shows: "near", free: true },
  big: { shows: "all" },
} satisfies MarkPart;

export const job = {
  id: "job",
  spots: (world) =>
    (world.job?.marks ?? []).map(([what, x, y]): Pin => {
      const { kind, name } = KINDS[what];
      return { x, y, colour: LIGHT, kind, name };
    }),
  small: { shows: "all" },
  big: { shows: "all" },
} satisfies MarkPart;
