/** The map of the city, on the phone. */
import type { AppPart, OwnNow } from "../apppart";
import { CityMap } from "../citymap";
import { APP_ICONS } from "../phone";
import { jumpTo } from "./cheats";

export const map: AppPart<OwnNow> = {
  ...{ id: "map", name: "Map", colour: "#f0c33c", icon: APP_ICONS.map, wide: true },
  Screen: ({ world, squares, leads, close }) => (
    <CityMap {...{ world, squares, leads }} more={(spot) => jumpTo(world, spot, close)} />
  ),
};
