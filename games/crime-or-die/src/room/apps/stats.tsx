/** Stats, on the phone: everything they did, and their last lives. */
import { lazy, Suspense } from "react";
import { APP_ICONS } from "../../designer/phone";
import type { RoomApp } from "../apppart";

/** Only loads when somebody opens it (row 414). */
const YourStats = lazy(() => import("../stats").then((m) => ({ default: m.YourStats })));

export const stats: RoomApp = {
  ...{ id: "stats", name: "Stats", colour: "#e8dcc0", icon: APP_ICONS.stats },
  Screen: ({ page }) => (
    <Suspense fallback={<p className="cod-app-note">One moment</p>}>
      <YourStats page={page} />
    </Suspense>
  ),
};
