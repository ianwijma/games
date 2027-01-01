/**
 * What an app on the phone is. Only types, and it knows none of the apps. There are two lists of them, and an app is in one of the two:
 *
 * - `ownapps.tsx`, for what is on every phone, also on that of the map maker's page. Those get an `OwnNow`.
 * - `room/apps.tsx`, for what needs a room. Those get a `RoomNow`: see `room/apppart.ts`.
 *
 * The order of the whole phone is made in `play.tsx`: the first list, then the second one, and the cheats of a test version.
 */
import type { ComponentType, ReactElement } from "react";
import type { Squares } from "../draw/squares";
import type { Goal } from "../play/goal";
import type { World } from "../play/world";
import type { Input } from "./input";
import type { Leads, Says } from "./navigate";
import type { Seen } from "./seen";

/** What the phone does for the app that is open. */
export interface Hands {
  /** Puts the phone away. */
  close: () => void;
  /** Goes to another app. */
  open: (id: string) => void;
  /** Shows them the way to a spot, and puts the phone away. */
  lead: (goal: Goal) => void;
}

/** `Now`: what all apps of its list get. It is asked every time that the screen is drawn, so `there` and `news` only look. */
export interface AppPart<Now> {
  /** A key with the same name in `play/keys.ts` opens it. */
  id: string;
  name: string;
  /** Of its tile, and what is drawn on it in 24 by 24. */
  colour: string;
  icon: ReactElement;
  /** It needs room: on a wide screen the phone is on its side for it. */
  wide?: true;
  /** It is a screen of this other app: it has no tile, and from there they go back to that one. */
  under?: string;
  /** Without this it is on every phone of its list. */
  there?: (now: Now) => boolean;
  /** How many new things there are in it. The phone says so before anybody takes it out. */
  news?: (now: Now) => number;
  /** What it says under the minimap while it leads them. Of all apps one has this: `play.tsx` hands it to `useGuide`. */
  says?: Says;
  /** Made once, and never inside a function: another one at every picture would lose what they typed, and where they scrolled to. */
  Screen: ComponentType<Now & Hands>;
}

/** What an app gets that needs no room. */
export interface OwnNow {
  world: World;
  /** The streets, for a map. */
  squares: Squares;
  /** What leads them somewhere. */
  leads: Leads;
  /** What the screen saw when it looked last. Null before the first time. */
  seen: Seen | null;
  input: Input;
}
/** The cheats are there before there is anything to draw a map with. */
export type CheatNow = Pick<OwnNow, "world" | "seen">;
