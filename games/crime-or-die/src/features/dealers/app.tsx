/** Wanted, on the phone: the cars that somebody wants today. */
import { APP_ICONS } from "../../designer/phone";
import type { RoomApp } from "../../room/apppart";
import { WantedCars } from "./app-cards";
import { NOTHING_WANTED } from "./rules-wanted";

export const wanted: RoomApp = {
  ...{ id: "wanted", name: "Wanted", colour: "#8fe09a", icon: APP_ICONS.wanted },
  Screen: ({ head, run, page, lead }) => (
    <WantedCars
      {...{ page, lead }}
      wanted={head?.wanted ?? NOTHING_WANTED}
      better={run?.ups.cars ?? 0}
    />
  ),
};
