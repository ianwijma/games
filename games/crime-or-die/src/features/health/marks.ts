/** Where the hospitals are, on the big map. One you can go into has its own name, and the pin is at its door. */
import type { Pin } from "../../draw/bigmap";
import type { MarkPart } from "../../draw/markpart";
import { civicDoor } from "../../shops/civic";

export const hospitals = {
  id: "hospitals",
  spots: (world) => {
    const open = world.hospitals;
    return world.flow.city.islands.flatMap((i, island) =>
      i.places.flatMap((p): Pin[] => {
        if (p.kind !== "hospital") return [];
        const own = open.find((u) => u.house.island === island && u.house.index === p.building);
        const [x, y] = own ? civicDoor(own) : [p.x, p.y];
        const name = own?.title.name ?? "Hospital";
        return [{ x, y, colour: [255, 255, 255], kind: "ring", name }];
      }),
    );
  },
  big: { shows: "still" },
} satisfies MarkPart;
