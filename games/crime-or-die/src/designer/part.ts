/** What a part of the screen gets while somebody plays. Only types, and it knows none of the parts: the list of them is in `hudparts.ts`. */
import type { ComponentType } from "react";
import type { CityView } from "../draw/index";
import type { World } from "../play/world";
import type { Input } from "./input";
import type { Seen } from "./seen";

/** What every part gets. It is drawn again after every look at the game. */
export interface HudNow {
  /** What the screen saw when it looked last. */
  seen: Seen;
  /** Whoever plays: to do something with, and for what only one feature knows, in `world.town.systems`. What more parts share is in `seen`. */
  world: World;
  view: CityView;
  /** They play with their fingers. Otherwise a button says which key does the same. */
  fingers: boolean;
  /** What they hold down and point at. The same object every time. */
  input: Input;
}

export interface HudPart {
  /** Its name in the list, for React. */
  id: string;
  Show: ComponentType<HudNow>;
}
