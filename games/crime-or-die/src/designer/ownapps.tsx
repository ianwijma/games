/**
 * The apps that are on every phone, and in a test version the cheats. **Written by hand, in the order of the tiles.** Nothing adds itself
 * when its file loads. What an app is and gets is in `apppart.ts`, and they are in `apps/`, a file for each. What needs a room is in the
 * other list: `room/apps.tsx`. A feature has its own in `app.tsx` of its folder.
 *
 * It loads style sheets, so `play.tsx` has to import this one below `hudtop.tsx`.
 */

// It stands here until it is in its folder: that sorts before all others, and the order in which files load stays as it is then.
import { transit } from "../features/transit/app";

import type { AppPart, CheatNow, OwnNow } from "./apppart";
import { cheats, sounds, teleport } from "./apps/cheats";
import { map } from "./apps/map";
import { navigate } from "./apps/navigate";
import { radio } from "./apps/radio";

/** These come first, before what a room has. */
export const OWN_APPS: readonly AppPart<OwnNow>[] = [map, navigate, transit, radio];

/** These come last. In a release none of them is there. */
export const CHEAT_APPS: readonly AppPart<CheatNow>[] = [cheats, teleport, sounds];
