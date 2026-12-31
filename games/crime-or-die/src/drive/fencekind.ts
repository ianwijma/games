/** What a fence, a wall or a piece of glass is like for a car, and for somebody on foot. */

export interface FenceKind {
  name:
    | ("picket" | "hedge" | "thick" | "boards" | "wire" | "barbed" | "railing")
    // What a building is made of, and what stands in it: see `shops/pieces.ts`.
    | ("wall" | "glass" | "metal");
  high: number;
  /** Metres to each side of its middle. */
  half: number;
  /** A car goes through from this many metres per second. A heavy one from half of that. */
  breaks: number;
  /** Only something heavy gets through. */
  heavy?: boolean;
  /** What is left of the speed. */
  keeps: number;
  /** Seconds to get over it on foot. 0: nobody can. */
  climb: number;
  /** It cuts whoever climbs it. */
  sharp?: boolean;
  /** No bat breaks it. */
  solid?: boolean;
}
