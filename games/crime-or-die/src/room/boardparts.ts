/**
 * What is on the screen of a room besides the game itself, one part for each thing. **Written by hand, in the order in which it is on the
 * page:** a screen reader reads it in that order, and what comes later lies on top. Nothing adds itself when its file loads. What a part is
 * and gets: `boardpart.ts`. A feature has its own in `hud.tsx` of its folder, or in `hud.ts` when it has only words.
 *
 * There are three lists, for three places. `Board.tsx` walks them:
 *
 * - `BESIDE` stands on the map beside the game, and only when that is on the screen. What a group does together is a line at the top: those
 *   have a list of their own, `lines.ts`.
 * - `NEWS` stands on the map too, whatever else is on the screen. What only says something when it happens is here as well: it shows nothing
 *   of its own, so where it stands does not matter.
 * - `OVER` lies over all of it.
 *
 * **What is not in here:** that the city is being made or cannot be made, and that the round is over. Those are of the room and not of a
 * feature, and lie on top of everything.
 *
 * It loads style sheets, so `Board.tsx` has to import this one below its others.
 */
import { bank } from "../features/banks/hud";
import { wish } from "../features/dealers/hud";
import { hits } from "../features/hitlist/hud";
import { till } from "../features/holdups/hud";
import { call, talk } from "../features/jobs/hud";
import type { BoardPart, Says } from "./boardpart";

// The sheets of the day load behind those of the hit list and the jobs, and before that of a boat race. So it has a row of its own.

import { message, morning, nightLine, notices, report, saves } from "../features/day/hud";

// And what loads behind it.

import { friendlyFire } from "./boardparts/friendly";
import { lines } from "./boardparts/lines";
import { older } from "./boardparts/older";

export const BESIDE: readonly BoardPart[] = [lines, message, call, nightLine];
export const NEWS: readonly BoardPart[] = [
  // Each on a line of its own, so two features that come at the same time do not change the same one.
  notices,
  friendlyFire,
  older,
  bank,
  wish,
  till,
  hits,
];
export const OVER: readonly BoardPart[] = [saves, report, talk, morning];

/** What all these parts say of an event, by its name. */
export const saysOf = (parts: readonly BoardPart[]): Says =>
  Object.assign({}, ...parts.map((part) => part.says));
