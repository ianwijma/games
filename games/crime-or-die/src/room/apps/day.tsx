/** Today, on the phone: the day and its quota. Only in a game that has those. */
import { APP_ICONS } from "../../designer/phone";
import type { RoomApp } from "../apppart";
import { Today } from "../today";

export const today: RoomApp = {
  ...{ id: "today", name: "Today", colour: "#ffc76a", icon: APP_ICONS.today },
  there: ({ run }) => run !== null,
  // The quota is there, or others want to end the day and wait for this one.
  news: ({ buzz }) => (buzz.news ? 1 : 0),
  Screen: ({ run, page, me, here, act, buzz }) =>
    run && (
      <Today
        {...{ run, page, me, here }}
        say={(on) => act({ type: "ready", on })}
        read={buzz.read}
      />
    ),
};
