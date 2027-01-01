/**
 * What the ferry says to who travels with it (rows 493 to 495): the sign at its landings, for who drives there too, and the one on
 * board. You get on by walking or driving up its ramp, so there is nothing to press. No screen.
 */
import { APRON } from "../../map/quays/ferries";
import type { Departure } from "../../traffic/departures";
import { type Ferries, type FerryLine, LIVERY, type Sailing } from "../../traffic/ferries";
import type { Board } from "./types";

/** Metres from the front of a landing where its sign says something: on the concrete, and on the way to it. */
const [WIDE, DEEP] = [36, APRON + 45] as const;

/** "20 s", "2 min". */
const inWords = (seconds: number): string =>
  seconds < 90 ? `${Math.max(1, Math.ceil(seconds))} s` : `${Math.round(seconds / 60)} min`;

/** Which landing somebody is at, on its concrete or right before it, and of which line. */
export function landingAt(
  { lines }: Ferries,
  x: number,
  y: number,
): { line: FerryLine; end: 0 | 1 } | null {
  for (const line of lines) {
    for (const [n, l] of line.ferry.landings.entries()) {
      const [ex, ey] = [x - l.x, y - l.y];
      const [out, aside] = [ex * l.dx + ey * l.dy, ex * -l.dy + ey * l.dx];
      const isHere = Math.abs(aside) < WIDE && out < 2 && out > -DEEP;
      if (isHere) return { line, end: n === 0 ? 0 : 1 };
    }
  }
  return null;
}

/** What the sign says there. `on`: the one they are on, at sea or before it leaves. */
export function ferrySign(
  ferries: Ferries,
  islands: readonly { name: string }[],
  now: number,
  { x, y }: { x: number; y: number },
  on: Sailing | null,
): Board | null {
  const at = on ? { line: ferries.lineOf(on.n), end: on.to } : landingAt(ferries, x, y);
  if (!at) return null;
  const { line, end: n } = at;
  const { ends, takes } = line;
  const nameOf = (k: number) => islands[ends[k]?.island ?? -1]?.name ?? "";
  const own = { title: "Ferry", system: "ferry", colour: LIVERY } as const;
  const say = (name: string, more: Omit<Departure, keyof typeof own>): Board => {
    return { name, list: [{ ...own, ...more }] };
  };
  if (on) {
    const there = on.at === null ? on.left : on.left + takes;
    const via = on.at === null ? [] : [`Leaves in ${inWords(on.left)}`];
    return say("On board", { towards: nameOf(n), in: there, after: there, via });
  }
  const { here, seconds, after } = line.next(n, now);
  const { name } = ends[n];
  const { many, missing } = line;
  // They do not know who took it either.
  if (missing >= many) return { name, list: [] };
  const gone = missing > 0 ? `${missing} of ${many} ferries missing` : null;
  const often = gone ?? `Sails every ${inWords(line.every)}`;
  const times = { in: here ? 0 : seconds, after };
  const via = [here ? `Leaves in ${inWords(seconds)}` : often];
  return say(name, { towards: nameOf(1 - n), ...times, via });
}
