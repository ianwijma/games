/** What others may know of the docks: what the page of somebody says of their crane or their forklift. */

/** The crane somebody works or the forklift they drive, and what they lifted with it. */
export interface Rig {
  /** The key of the crane. Empty: it is a forklift, or the big grabber of the harbour. */
  crane: string;
  /** Where the hook hangs: on the crane, and on the map. */
  turn: number;
  out: number;
  high: number;
  x: number;
  y: number;
  load: {
    ref: string;
    x: number;
    y: number;
    h: number;
    dir: number;
    vx: number;
    vy: number;
  } | null;
}
