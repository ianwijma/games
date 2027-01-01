/** The container ships on the big map: those that sail their round, and those somebody is close to. */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { HULL } from "../../draw/minimap";

export const ships = {
  id: "container ships",
  spots: ({ flow, town }) =>
    [...flow.rounds.ships(flow.time), ...town.systems.ships.all.map((v) => v.car)].map(
      ({ x, y }): Pin => {
        return { x, y, colour: HULL, kind: "ship", name: "Container ship" };
      },
    ),
  big: { shows: "view" },
} satisfies MarkPart;
