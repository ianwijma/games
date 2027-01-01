/** Hit List, on the phone: three jobs of their own. */
import { APP_ICONS } from "../../designer/phone";
import type { RoomApp } from "../../room/apppart";
import { YourHits } from "./app-cards";

export const hitList: RoomApp = {
  ...{ id: "hits", name: "Hit List", colour: "#ff8b7c", icon: APP_ICONS.hits },
  Screen: ({ head, run, me, page, lead }) => (
    <YourHits {...{ page, lead }} hits={head?.hits[me ?? ""]?.hits ?? []} days={run !== null} />
  ),
};
