/** Hit List, on the phone: three jobs of their own. */
import type { RoomApp } from "../../room/apppart";
import { YourHits } from "./app-cards";
import "./app.css";

/** A crosshair, as on the maps. */
const icon = (
  <path
    fillRule="evenodd"
    d="M10.700 1h2.600v3.100a8 8 0 0 1 6.600 6.600H23v2.600h-3.100a8 8 0 0 1-6.600 6.600V23h-2.600v-3.100a8 8 0 0 1-6.600-6.600H1v-2.600h3.100a8 8 0 0 1 6.600-6.600zM12 6.600a5.400 5.400 0 1 0 0 10.800 5.400 5.400 0 0 0 0-10.800zm0 3.200a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400z"
  />
);

export const hitList: RoomApp = {
  ...{ id: "hits", name: "Hit List", colour: "#ff8b7c", icon },
  Screen: ({ head, run, me, page, lead }) => (
    <YourHits {...{ page, lead }} hits={head?.hits[me ?? ""]?.hits ?? []} days={run !== null} />
  ),
};
