/** What the parts of the map maker's page hand to each other. Only types: who keeps it, and when it changes, is in `studio.tsx`. */
import type { Camera } from "../draw/index";
import type { Level } from "../level/index";
import type { Preset } from "../map/presets";

/** The map that is on the screen. */
export interface Info {
  code: string;
  ms: number;
  islands: number;
  buildings: number;
}
/** What stays of a level next to its map. */
export type Opened = Omit<Level, "city" | "code">;
/** What is being made, and how far it is. */
export interface Busy {
  text: string;
  part: number;
}
/** A map that may be too big for this device, waiting for a yes. */
export interface Heavy {
  warning: string;
  button: string;
  go: () => void;
  /** When the question is gone, also after a yes: lets go of what waited for the answer. */
  no?: () => void;
}
/** The presets as the page shows them. */
export interface Chosen {
  /** The built-in ones, and then their own. */
  all: Preset[];
  mine: Preset[];
  /** The one these settings started from, and whether it is one of their own. */
  current: Preset | undefined;
  own: boolean;
  /** They changed something since. */
  altered: boolean;
  /** What it is called now. */
  title: string;
}
/** Which panel lies over the map, on a phone. On a big screen two of them are always there. */
export type Panel = "map" | "look" | "file" | null;
/** Which pop-up asks something. */
export type Asked = "save" | "rename" | "delete" | "level" | null;

/** The speed test while it runs: where it flies, and where they were. */
export interface TestFlight {
  start: number;
  frames: number[];
  all: Camera;
  street: Camera;
  back: Camera;
}
