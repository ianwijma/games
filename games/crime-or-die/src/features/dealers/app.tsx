/** Wanted, on the phone: the cars that somebody wants today. */
import type { RoomApp } from "../../room/apppart";
import { WantedCars } from "./app-cards";
import { NOTHING_WANTED } from "./rules-wanted";

/** A car in the corners of a frame. */
const icon = (
  <path
    fillRule="evenodd"
    d="M1.500 1.500h6v2.500H4v3.500H1.500zM16.500 1.500h6v6H20V4h-3.500zM1.500 16.500H4V20h3.500v2.500h-6zM20 16.500h2.500v6h-6V20H20zM8 7h8l1.700 4a1.800 1.800 0 0 1 1.300 1.700V17h-2.500v-1.500h-9V17H5v-4.300A1.800 1.800 0 0 1 6.300 11zm1.200 1.800-.9 2.200h7.400l-.9-2.200z"
  />
);

export const wanted: RoomApp = {
  ...{ id: "wanted", name: "Wanted", colour: "#8fe09a", icon },
  Screen: ({ head, run, page, lead }) => (
    <WantedCars
      {...{ page, lead }}
      wanted={head?.wanted ?? NOTHING_WANTED}
      better={run?.ups.cars ?? 0}
    />
  ),
};
