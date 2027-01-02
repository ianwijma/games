/**
 * For a worker: what goes along with every part of a city to a page that draws it, so the page has nothing to work out itself. See
 * `CityView.adds`, that takes it in, and `room/cityworker.ts`, that sends it.
 */
import { Assembly } from "../map/generate";
import { type Harbours, harboursOf, withQuays } from "../map/quays";
import type { City, Step, Terrain, Widths } from "../map/types";
import type { Bounds } from "./gl";
import { type List, listsOf, roundCoasts, type Told } from "./viewlists";

/** What goes along with one part. */
export interface Given {
  /** All lists of it for the graphics card. Without these the page makes them. */
  lists?: List[];
  /** With the last part: what is added to the finished city. */
  harbours?: Harbours;
}

/** The same list in memory of its own, so it can be given away. Many of them lie in memory that the next one is written over. */
const alone = (l: List): List => ({ ...l, data: l.data.slice() });

/** Follows a city part by part. It needs all of them, in their order, and what is in them has to stay until the last one. */
export class Lister implements Told {
  terrain: Terrain = { x: 0, y: 0, cell: 1, wide: 0, high: 0, up: new Float32Array(0) };
  widths: Widths = [];
  pavement = 0;
  readonly steps: Step[] = [];
  bounds: Bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  city: City | null = null;
  private readonly parts = new Assembly();

  /** `lists`: false is for who only wants the harbours. `known`: the harbours of this city, when somebody has them already. */
  constructor(
    private readonly lists = true,
    private readonly known?: Harbours,
  ) {}

  add(step: Step): Given {
    const whole = this.parts.add(step);
    this.city = whole && withQuays(whole, this.known);
    // A rough coast goes when the exact one is there, as in `CityView.clear`.
    if (step.type === "coast") this.steps.length = 0;
    this.steps.push(step);
    if (step.type === "coast") {
      const { terrain, widths, pavement, coasts } = step;
      Object.assign(this, { terrain, widths, pavement, bounds: roundCoasts(coasts) });
    }
    const harbours = this.city && harboursOf(this.city);
    return {
      ...(this.lists && { lists: Array.from(listsOf(step, this), alone) }),
      ...(harbours && { harbours }),
    };
  }
}

/** The memory of all that, to hand over without a copy. */
export const memoryIn = ({ lists = [] }: Given): ArrayBuffer[] => lists.map((l) => l.data.buffer);
