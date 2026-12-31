/**
 * What is on the screen while somebody plays, one part for each thing. **Written by hand, in the order in which it is on the page:** a
 * screen reader reads it in that order, and what comes later lies on top. Nothing adds itself when its file loads.
 *
 * It begins empty. What is not in here yet, `play.tsx` still draws by itself. It walks this list inside of `.cod-play`, behind the
 * signs with departures and before the buttons at the bottom. The first to move in are the parts of `play.tsx` itself.
 *
 * **What only a room has does not belong in here,** such as the line of a boat race: `Board.tsx` draws that beside `.cod-play` and not
 * in it. For those there is `room/lines.ts`.
 */
import type { ComponentType } from "react";
import type { CityView } from "../draw/index";
import type { World } from "../play/world";
import type { Seen } from "./seen";

/** What every part gets. It is drawn again after every look at the game. */
export interface HudNow {
  /** What the screen saw when it looked last. */
  seen: Seen;
  /** Whoever plays, to do something with. What it says comes from `seen`. */
  world: World;
  view: CityView;
  /** They play with their fingers. Otherwise a button says which key does the same. */
  fingers: boolean;
}

export interface HudPart {
  /** Its name in the list, for React. */
  id: string;
  Show: ComponentType<HudNow>;
}

export const HUD: readonly HudPart[] = [];
