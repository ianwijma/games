/**
 * Cars with a way of their own: one with a siren, a lorry that turns in at a gate, somebody who drives off from where they stood.
 */
import { colourOf, type Rgb, type Vehicle, vehicleOf } from "../drive/vehicles";
import { Body, type Piece } from "./body";
import { topOf } from "./filling";
import type { Lane } from "./lanes";
import type { Line } from "./line";
import type { Route } from "./rescue";
import type { Flow } from "./flow";



  /** Sends something with a siren along a way of its own. */
  export function dispatch(flow: Flow, name: string, { lane, s, turns, stop }: Route): Body {
    const vehicle = vehicleOf(name);
    const b = new Body(-1e9 - ++flow.sent, "car", vehicle.long, vehicle.wide, 0.5);
    b.vehicle = vehicle;
    b.colour = colourOf(vehicle, 0.5);
    b.pieces = [{ line: lane.line, start: 0, skip: 0, lane }];
    [b.s, b.was, b.v, b.top] = [s, s, 9, 17];
    for (const turn of turns) flow.append(b, turn);
    b.stop = (b.pieces[b.pieces.length - 1] as Piece).start + stop;
    flow.extend(b);
    flow.bodies.push(b);
    flow.put(b);
    return b;
  }

  /**
   * Sends a car off its lane, `at` metres along it, over a way of its own, and back on at `back`. Says where
   * on its way that begins, or null when it is not in that lane or is there too soon.
   */
  export function detour(flow: Flow, b: Body, lane: Lane, at: number, way: Line, back: number): number | null {
    const i = b.pieces.findIndex(
      (p, k) => p.start <= b.s && b.s < (b.pieces[k + 1]?.start ?? Infinity),
    );
    const own = b.pieces[i];
    if (own?.lane !== lane) return null;
    const start = own.start + at - own.skip;
    if (start - b.s < b.long / 2 + 22) return null;
    b.pieces.length = i + 1;
    b.pieces.push({ line: way, start, skip: 0 });
    b.pieces.push({ line: lane.line, start: start + way.long, skip: back, lane });
    for (const c of b.crossings) flow.junctions.leave(b, c);
    b.crossings = [];
    flow.extend(b);
    return start;
  }
  /** The same, but it does not come back: at the end of that way something else happens to it. */
  export function turnOff(flow: Flow, b: Body, lane: Lane, at: number, way: Line): number | null {
    // It can still be before the junction where it comes into that lane.
    const i = b.pieces.findIndex(
      (p) => p.lane === lane && p.start + at - p.skip - b.s >= b.long / 2 + 22,
    );
    const own = b.pieces[i];
    if (!own) return null;
    const start = own.start + at - own.skip;
    b.pieces.length = i + 1;
    b.pieces.push({ line: way, start, skip: 0 });
    for (const c of b.crossings) if (c.from >= start) flow.junctions.leave(b, c);
    b.crossings = b.crossings.filter((c) => c.from < start);
    return start;
  }
  /** A car that stood somewhere joins the traffic: over a way of its own, `s` metres along it, and then into a lane at `back`. */
  export function joins(flow: Flow, 
    { vehicle, colour, dice }: { vehicle: Vehicle; colour: Rgb; dice: number },
    /** A lane: then it is there already. */
    way: Line | Lane,
    s: number,
    then: { lane: Lane; back: number } | null,
  ): Body {
    const b = new Body(-1e9 - ++flow.sent, "car", vehicle.long, Math.min(vehicle.wide, 2.6), dice);
    [b.vehicle, b.colour, b.s, b.was] = [vehicle, colour, s, s];
    b.top = topOf(flow, vehicle, 4, dice);
    if ("line" in way) {
      b.pieces = [{ line: way.line, start: 0, skip: 0, lane: way }];
      flow.extend(b);
    } else b.pieces = [{ line: way, start: 0, skip: 0 }];
    if (then && !("line" in way)) {
      const { lane, back } = then;
      b.pieces.push({ line: lane.line, start: way.long, skip: back, lane });
      flow.extend(b);
    }
    flow.bodies.push(b);
    flow.put(b);
    return b;
  }
