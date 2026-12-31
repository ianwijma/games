/** Navigate, on the phone: the way along the streets. */
import type { AppPart, OwnNow } from "../apppart";
import { Navigate } from "../navigate";
import { APP_ICONS } from "../phone";

export const navigate: AppPart<OwnNow> = {
  ...{ id: "navigate", name: "Navigate", colour: "#ff5cc8", icon: APP_ICONS.navigate },
  Screen: ({ world, leads, close, open }) => (
    <Navigate {...{ world, leads, close }} openMap={() => open("map")} />
  ),
};
