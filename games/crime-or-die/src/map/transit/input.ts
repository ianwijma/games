/** What an island gives its transit, and which systems it has. */
import type { Point } from "../extras";
import { Rng } from "../num";
import type { Plan } from "../plan";
import type { PolySet } from "../poly";
import { numberOf, type Settings } from "../settings";
import type { RailInput } from "../trainstation";
import type { Bridge, District, Network, System, Terrain, Widths } from "../types";

/** How often each mix comes up in a hundred: on the main island, and on the others. */
const MIXES: [systems: System[], hub: number, other: number][] = [
  [[], 0, 12],
  [["tram"], 6, 22],
  [["express"], 4, 12],
  [["metro"], 6, 17],
  [["tram", "express"], 17, 10],
  [["tram", "metro"], 24, 13],
  [["express", "metro"], 14, 8],
  [["tram", "express", "metro"], 29, 6],
];

/**
 * Which systems an island has. Not every island has everything: a small one often has one, or only
 * buses, which run everywhere.
 */
export function systemsOf(settings: Settings, seed: number, plan: Plan): System[] {
  const mix = String(settings["transit-mix"]);
  if (mix === "none" || plan.theme >= 0) return [];
  if (mix !== "mixed" && mix !== "one-mix") return mix.split("-and-") as System[];
  const hub = plan.index === 0 || mix === "one-mix";
  let roll = new Rng(seed, 90, mix === "one-mix" ? 0 : plan.index).next() * 100;
  for (const [systems, often, other] of MIXES) {
    roll -= hub ? often : other;
    if (roll < 0) return systems;
  }
  return ["tram"];
}

export interface Input {
  settings: Settings;
  plan: Plan;
  /** All islands, for the lines that go on to the next one. */
  plans: Plan[];
  net: Network;
  districts: District[];
  /** Per block: its district, or -1. */
  blockDistrict: ArrayLike<number>;
  blocks: PolySet;
  bridges: Bridge[];
  widths: Widths;
  terrain: Terrain;
  /** On the finished map: the middle of the island, the airport and the bus station. */
  middle: Point;
  airport: Point | null;
  station: Point | null;
  /** The cutting of the railway, when this island has one. */
  rails: RailInput | null;
  seed: number;
}

/** Seconds between two vehicles of a line. In the settings that is in minutes. */
export const timetable = (settings: Settings): Record<System, number> => {
  const of = (system: System) => numberOf(settings, `${system}-every`) * 60;
  return {
    ...{ tram: of("tram"), express: of("express"), metro: of("metro"), bus: of("bus") },
    train: of("train"),
  };
};
