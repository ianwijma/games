/**
 * Step 5c: trams, elevated trains, the metro and buses. All but the metro run over the main roads.
 * The numbers come from docs/crime-or-die/research/22 and 23, the rules from map.md section 7.
 *
 * Each system has a file in `transit/`. What they share while their lines are laid is a `Planner`, and every function there gets it first.
 */
import { along } from "./along";
import { layEnds } from "./lineends";
import { EXPRESS_HIGH } from "./overstation";
import type { Settings } from "./settings";
import { depthOf, railsOf, STATION_LOOKS, stationAt } from "./stations";
import { layBuses } from "./transit/buses";
import { type Input, timetable } from "./transit/input";
import { layMetro } from "./transit/metro";
import { nameStops } from "./transit/names";
import { layOverground } from "./transit/overground";
import { lengthOf } from "./transit/paths";
import { Planner } from "./transit/planner";
import { layRailway } from "./transit/train";
import type { Transit, TransitLine, TransitStop } from "./types";

/** An island where nothing runs. */
export const noTransit = (settings: Settings): Transit => ({
  lines: [],
  stops: [],
  kerbs: [],
  stations: [],
  every: timetable(settings),
});

export function layTransit(o: Input): Transit {
  const none = noTransit(o.settings);
  // An islet is a few minutes on foot from end to end.
  if (o.plan.theme >= 0 || o.net.edges.length === 0) return none;
  return run(new Planner(o));
}

function run(planner: Planner): Transit {
  const { systems } = planner;
  const every = timetable(planner.o.settings);
  if (planner.hub < 0) return { lines: [], stops: [], kerbs: [], stations: [], every };
  // The elevated railway takes the widest roads first. Trams stay out from under it.
  if (systems.includes("express")) layOverground(planner, "express", "express-stop-gap", 0.5);
  if (systems.includes("tram")) layOverground(planner, "tram", "tram-stop-gap", 0.45);
  if (systems.includes("metro")) layMetro(planner);
  layBuses(planner);
  // Last, so that the other lines are the same with and without it.
  if (planner.o.rails) layRailway(planner, planner.o.rails);
  const { lines, stops, stations } = planner;
  // Where another tram runs on past the end of a line, there are no buffers.
  for (const s of stations) {
    if (s.plan === "end" && lines.filter((l) => l.stops.includes(s.stop)).length > 1) {
      s.plan = (stops[s.stop] as TransitStop).half < 12 ? "thin" : "boulevard";
      s.things = s.things.filter((t) => t.kind !== "buffer");
    }
  }
  nameStops(stops, planner.beside, planner.o, planner.gate() >= 0 ? planner.o.airport : null);
  paint(planner);
  const transit = { lines, stops, kerbs: planner.beside, stations, every };
  lines.forEach((line, n) => {
    if (line.system === "bus" || line.system === "train") return;
    const halts = line.stops.flatMap((stop) => {
      const station = stationAt(transit, stop, n);
      return station ? [{ at: along(line.path, station.x, station.y), station }] : [];
    });
    const high = { metro: depthOf(line), express: EXPRESS_HIGH, tram: 0 }[line.system];
    const long = lengthOf(line.path);
    line.rails = railsOf(line.path, long, halts, line.system, high, planner.o.terrain);
  });
  const stationsOf = (n: number) =>
    (lines[n] as TransitLine).stops.flatMap((stop) => stationAt(transit, stop, n) ?? []);
  layEnds(lines, stationsOf, planner.o.blocks, planner.o.terrain);
  return transit;
}

/** Gives every station its colours and materials. None looks like the one before it. */
function paint(planner: Planner) {
  const { art } = planner;
  const { plan, middle } = planner.o;
  for (const system of ["metro", "express", "tram", "train"] as const) {
    const looks: readonly string[] = STATION_LOOKS[system];
    const own = planner.stations.filter((s) => planner.stops[s.stop]?.system === system);
    if (system === "tram") {
      // All stops of an island are of one make, as in a real city.
      const look = art.int(looks.length);
      for (const s of own) s.look = look;
      continue;
    }
    const deck = looks.map((_, n) => n);
    for (let k = deck.length - 1; k > 0; k--) {
      const o = art.int(k + 1);
      [deck[k], deck[o]] = [deck[o] as number, deck[k] as number];
    }
    const apart = (a: { x: number; y: number }, x: number, y: number) =>
      (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y);
    // The oldest and proudest one lies in the middle of the main island.
    const palace = looks.indexOf("palace");
    if (palace >= 0 && plan.index === 0) deck.splice(0, 0, ...deck.splice(deck.indexOf(palace), 1));
    own.sort((a, b) => apart(a, ...middle) - apart(b, ...middle));
    own.forEach((s, n) => {
      // The one that is used furthest away, or not at all.
      let most = -1;
      for (const look of deck) {
        let near = Infinity;
        for (const o of own.slice(0, n))
          if (o.look === look) near = Math.min(near, apart(o, s.x, s.y));
        if (near > most) [most, s.look] = [near, look];
      }
    });
  }
}
