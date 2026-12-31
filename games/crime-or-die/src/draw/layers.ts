/**
 * What a file that draws something alive gets: the layers to draw in, and the light. `Life` in `life.ts` is all of it. That one calls
 * most of those files, so they name this and not the class.
 */
import type { Sea } from "../play/sea";
import type { Flow } from "../traffic/flow";
import type { Solids } from "./solids";

type Box = Parameters<Solids["box"]>;

/** What each of these is for stands with `Life`. */
export interface Layers {
  readonly solids: Solids;
  readonly above: Solids;
  readonly dark: number;
  readonly calm: boolean;
  readonly sea: Sea | null;
  layer(flow: Flow | null, x: number, y: number, h: number): Solids;
  roomAt(flow: Flow, x: number, y: number, h: number): Solids;
  line(
    flow: Flow,
    from: { x: number; y: number; h: number; dir: number },
  ): {
    at: (a: number) => Solids;
    box: (along: Box[0], ...more: [Box[1], Box[2], Box[3], Box[4]?, Box[5]?]) => void;
  };
  floor(x: number, y: number): number;
  glow(
    x: number,
    y: number,
    wide: number,
    light: [r: number, g: number, b: number, much: number],
    h?: number,
  ): void;
  beams(
    x: number,
    y: number,
    dx: number,
    dy: number,
    long: number,
    braking: boolean,
    h?: number,
  ): void;
}
