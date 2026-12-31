/** Transit, on the phone: which tram, train or bus to take. */
import type { AppPart, OwnNow } from "../apppart";
import { APP_ICONS } from "../phone";
import { TransitApp } from "../transit";

export const transit: AppPart<OwnNow> = {
  ...{ id: "transit", name: "Transit", colour: "#ff9f43", icon: APP_ICONS.transit },
  Screen: ({ world, leads, open }) => (
    <TransitApp {...{ world, leads }} openMap={() => open("map")} />
  ),
};
