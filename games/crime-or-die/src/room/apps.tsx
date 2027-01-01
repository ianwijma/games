/**
 * The apps on the phone that need a room, such as the chat and the settings. **Written by hand, in the order of the tiles.** Nothing adds
 * itself when its file loads. What an app is stands in `designer/apppart.ts` and what these get in `apppart.ts`, and they are in `apps/`, a
 * file for each. What is on every phone is in the other list: `designer/ownapps.tsx`. A feature has its own in `app.tsx` of its folder.
 *
 * And the way out, below all apps.
 */
import type { Quit } from "../designer/phone";
// Its own row: in the folder of the jobs it comes first too, and then its sheet stands here already.

import { oddJobs } from "../features/jobs/app";

// The others.

import type { Props, RoomApp } from "./apppart";
import { chat } from "./apps/chat";
import { today } from "./apps/day";
import { wanted } from "./apps/dealers";
import { feedback } from "./apps/feedback";
import { hitList } from "./apps/hitlist";
import { behindSettings, settings } from "./apps/settings";
import { stats } from "./apps/stats";
import { team } from "./apps/team";

export const ROOM_APPS: readonly RoomApp[] = [
  today,
  oddJobs,
  hitList,
  wanted,
  stats,
  team,
  chat,
  settings,
  feedback,
  ...behindSettings,
];

/** The way out, below all apps (feedback 238). Whoever owns the game has the save, and leaving writes it. */
export const quitOf = ({ isOwner, leave }: Pick<Props, "isOwner" | "leave">): Quit => ({
  name: isOwner ? "Save and quit" : "Quit",
  act: async () => {
    await leave();
  },
});
