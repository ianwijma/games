/**
 * What the information board at a stop says: which lines call here, their stops in order, where you
 * can change, and the exits. The page shows it when you tap a stop; the game can use it as it is.
 */
import { facing } from "./transit/paths";
import type { System, Transit, TransitLine, TransitStop } from "./types";

export interface BoardStop {
  /** A place in `Transit.stops`, or -1 for the next island. */
  stop: number;
  name: string;
  /** Other lines you can take there, as places in `Transit.lines`. */
  change: number[];
}
export interface BoardLine {
  /** A place in `Transit.lines`. */
  line: number;
  system: System;
  name: string;
  /** From end to end, and which of them is this one. */
  stops: BoardStop[];
  here: number;
}
export interface Board {
  name: string;
  /** Every stop with this name: a tram in front of a station belongs to it. */
  stops: number[];
  lines: BoardLine[];
  exits: {
    exit: string;
    leads: string;
    system: System;
    x: number;
    y: number;
    /** Only for trains to these ends of the line. Empty when you get to all of them. */
    towards: string[];
  }[];
}

/** What a passenger calls a line. */
export function titleOf({ system, name, to }: TransitLine): string {
  // There is one railway, and the sign says where each train goes.
  if (system === "train") return "Train";
  if (to !== undefined) return system === "bus" ? `Bus to ${to}` : `Line to ${to}`;
  return system === "bus" ? `Bus ${name}` : name;
}

/** Fast lines first. */
const ORDER: System[] = ["train", "metro", "express", "tram", "bus"];

export function boardOf(t: Transit, stop: number): Board {
  const { name } = t.stops[stop] as TransitStop;
  const stops = [...t.stops.keys()].filter((n) => t.stops[n]?.name === name);
  /** Per name: the lines that call there. */
  const calls = new Map<string, number[]>();
  t.lines.forEach((line, l) => {
    for (const n of line.stops) {
      const at = (t.stops[n] as TransitStop).name;
      const list = calls.get(at) ?? [];
      if (!list.includes(l)) list.push(l);
      calls.set(at, list);
    }
  });
  const lines = (calls.get(name) ?? [])
    .map((l): BoardLine => {
      const line = t.lines[l] as TransitLine;
      const list = line.stops.map((n): BoardStop => {
        const own = (t.stops[n] as TransitStop).name;
        return { stop: n, name: own, change: (calls.get(own) ?? []).filter((o) => o !== l) };
      });
      if (line.to !== undefined) list.push({ stop: -1, name: line.to, change: [] });
      const here = line.stops.findIndex((n) => stops.includes(n));
      return { line: l, system: line.system, name: titleOf(line), stops: list, here };
    })
    .sort((a, b) => ORDER.indexOf(a.system) - ORDER.indexOf(b.system) || a.line - b.line);
  const exits = t.kerbs
    .filter((k) => k.exit !== "" && stops.includes(k.stop))
    .map(({ exit, leads, system, x, y, serves, stop: own }) => {
      const ends = serves === 0 ? [] : t.lines.filter((l) => l.stops.includes(own));
      const towards = ends.map((l) => {
        const on = serves * facing(l, t.stops[own] as TransitStop) > 0;
        if (on && l.to !== undefined) return l.to;
        const last = l.stops[on ? l.stops.length - 1 : 0] as number;
        return (t.stops[last] as TransitStop).name;
      });
      return {
        exit,
        leads,
        system,
        x,
        y,
        towards: [...new Set(towards)].filter((n) => n !== name),
      };
    })
    .sort(
      (a, b) => ORDER.indexOf(a.system) - ORDER.indexOf(b.system) || (a.exit < b.exit ? -1 : 1),
    );
  return { name, stops, lines, exits };
}
