/** A line of trams, trains or buses with its timetable, and the round of a bus that also drives on another island. */
import type { Rgb as Colour } from "../drive/vehicles";
import type { TransitLine } from "../map/types";
import type { Service as StreetLine } from "./flow";
import type { Leg } from "./routes";

/** What it does from one moment on: stand at a stop, or ride to the next one. */
export interface Phase {
  /** Seconds since the start of its round. */
  time: number;
  leg: number;
  from: number;
  to: number;
  /** Half a ride: to the middle of the sea at full speed, or from there. */
  half?: "to" | "from";
}

/** It comes in at a stop: a place in `TransitLine.stops`, going there or back, and where on which leg. */
export interface Call {
  time: number;
  stop: number;
  way: 1 | -1;
  leg: number;
  at: number;
}

/** What one drives in a round, and when. */
export interface Plan {
  line: TransitLine;
  legs: Leg[];
  phases: Phase[];
  /** When it comes in at every stop, in seconds since the start of its round. */
  calls: Call[];
  /** Seconds it drives here. */
  own: number;
}
/** One line with its timetable. */
export interface Service extends Plan {
  /** A place in the list of islands, and in `Transit.lines` there. */
  island: number;
  index: number;
  colour: Colour;
  /** Seconds until it is back where it was. Longer when it goes to the next island in between. */
  round: number;
  /** When in that round the part on this island starts. */
  begin: number;
  /** The other half of a line to another island. The same trains or buses drive there. */
  other?: Service;
  /** For a bus: both halves as the traffic knows them, by the number of the first one. */
  whole?: { id: number; round: Round };
  count: number;
  /** From 0 to 1: how far the first one is on its way to where the next one starts. */
  start: number;
  /** On which floor you see it. See `map/floors.ts`. */
  floor: number;
  /** Where its line ends, for who follows it. */
  towards: string;
  ground: (x: number, y: number) => number;
}

const rest = (a: number, b: number): number => ((a % b) + b) % b;

/** Where one is: on which half of the line, and how many metres along the way it drives there. */
export interface OnHalf {
  half: Service;
  at: number;
}

/**
 * Both halves as one round. It begins at the first stop of the first half, where the bus sets off for the other island,
 * so the seam lies where it stands still.
 */
export class Round {
  /** Where on the way of the first half it begins, and when in its round. */
  private readonly origin: number;
  private readonly since: number;
  private readonly long: readonly [number, number];

  constructor(
    private readonly a: Service,
    private readonly b: Service,
  ) {
    const call = a.calls.find((c) => c.way === 1);
    [this.origin, this.since] = [call?.at ?? 0, call?.time ?? 0];
    this.long = [a, b].map((s) => s.legs[0]?.route.long ?? 0) as unknown as [number, number];
  }
  private get whole(): number {
    return this.long[0] + this.long[1];
  }
  /** Metres along the whole round. */
  private on(half: Service, at: number): number {
    const first = this.long[0] - this.origin;
    if (half === this.b) return first + at;
    return at >= this.origin - 1e-6 ? at - this.origin : first + this.long[1] + at;
  }
  /** The other way round. */
  off(along: number): OnHalf {
    const u = rest(along, this.whole);
    const first = this.long[0] - this.origin;
    if (u < first) return { half: this.a, at: u + this.origin };
    if (u < first + this.long[1]) return { half: this.b, at: u - first };
    return { half: this.a, at: u - first - this.long[1] };
  }

  /** What it does all the way round. The two halves of a ride over the bridge are one ride. */
  private phases(): StreetLine["phases"] {
    const { a, b, since } = this;
    const { round } = a;
    const metres = (p: Phase | undefined) => (p ? p.to - p.from : 0);
    const put = (s: Service, other: Service) =>
      s.phases.flatMap((p) => {
        // That one is the end of the ride from the other side.
        if (p.half === "from") return [];
        const from = this.on(s, p.from);
        const more = p.half === "to" ? metres(other.phases.find((o) => o.half === "from")) : 0;
        const time = rest(s.begin + p.time - since, round);
        return [{ time, leg: 0, from, to: from + metres(p) + more }];
      });
    return [...put(a, b), ...put(b, a)].sort((p, q) => p.time - q.time);
  }

  /** The line as the traffic wants it. `place` says where one is by the timetable. */
  street(
    own: Pick<StreetLine, "id" | "kind" | "long" | "wide">,
    timeOf: StreetLine["timeOf"],
    place: (number: number, now: number) => OnHalf | null,
  ): StreetLine {
    const { a } = this;
    const spot = (along: number) => {
      const { half, at } = this.off(along);
      return half.legs[0]?.route.spot(at) ?? [0, 0, 0];
    };
    return {
      ...own,
      colour: a.colour as [number, number, number],
      count: a.count,
      round: a.round,
      legs: [{ long: this.whole, ring: true, spot }],
      phases: this.phases(),
      timeOf: (number, now) => rest(timeOf(number, now) - this.since, a.round),
      place: (number, now) => {
        const on = place(number, now);
        return on && { leg: 0, at: this.on(on.half, on.at) };
      },
    };
  }
}
