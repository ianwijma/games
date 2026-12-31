/** Wanted, on the phone: the cars that somebody wants today. */
import { APP_ICONS } from "../../designer/phone";
import { NOTHING_WANTED } from "../../play/wanted";
import type { RoomApp } from "../apppart";
import { WantedCars } from "../wanted";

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
