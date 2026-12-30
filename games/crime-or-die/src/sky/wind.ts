/**
 * Which way the wind goes, and how hard (rows 478 to 482): it turns slowly over the day, as a sea breeze does, further in the rain and
 * in a storm, and swings a bit all the time. It follows from the hour, the seconds and the seed, so everybody who plays together has
 * the same wind and nothing goes over the wire. The numbers come from docs/crime-or-die/research/55-wind-that-turns.md. No screen.
 */
import { hash, unit } from "../map/index";
import type { Weather } from "./weather";

const DEGREE = Math.PI / 180;
/** By the hour: how many degrees further round it comes, and which part of its strength is left. Fifty degrees in all. */
const DAY: readonly (readonly [hour: number, turned: number, much: number])[] = [
  [1, 0, 0.65],
  [4, -15, 0.6],
  [8, -25, 0.7],
  [11, -12, 0.9],
  [14, 5, 1.15],
  [16, 15, 1.2],
  [18, 22, 1],
  [20, 25, 0.8],
  [22, 18, 0.7],
];
/** Degrees that rain turns it further, and a storm on top of that. */
const [RAINS, STORMS] = [10, 20] as const;
/** Degrees that one city differs from another one at most, to both sides. */
const OWN = 8;
/** Degrees that it swings to and fro and seconds that this takes, and how much harder a gust is. */
const [SWINGS, SWING, GUST] = [5, 120, 0.25] as const;

/** What the clock makes of it: soft from one line of `DAY` into the next, also around midnight. */
function ofDay(hour: number): [turned: number, much: number] {
  const h = ((hour % 24) + 24) % 24;
  const next = DAY.findIndex(([at]) => at > h);
  const [b, a] = [DAY[next < 0 ? 0 : next], DAY[next <= 0 ? DAY.length - 1 : next - 1]];
  if (!a || !b) return [0, 1];
  const long = (b[0] - a[0] + 24) % 24;
  const t = ((h - a[0] + 24) % 24) / long;
  const soft = t * t * (3 - 2 * t);
  return [a[1] + (b[1] - a[1]) * soft, a[2] + (b[2] - a[2]) * soft];
}

const turned = ([x, y]: readonly [number, number], by: number, much: number): [number, number] => {
  const [c, s] = [Math.cos(by) * much, Math.sin(by) * much];
  return [x * c - y * s, x * s + y * c];
};

/** The same weather, with the wind of this moment in it. `seconds`: on the clock of the city. */
export function withWind(w: Weather, hour: number, seed: number, seconds: number): Weather {
  const [round, much] = ofDay(hour);
  const own = (unit(hash(seed, 73, 0, 0)) - 0.5) * 2 * OWN;
  const further = RAINS * Math.min(1, w.rain * 1.4) + STORMS * w.thunder;
  const steady = (round + own + further) * DEGREE;
  // A storm blows as hard at night.
  const strong = much + (1 - much) * w.thunder;
  const swing = SWINGS * DEGREE * Math.sin((seconds * Math.PI * 2) / SWING + seed);
  const gust = Math.max(0, Math.sin(seconds * 0.71) * Math.sin(seconds * 0.23 + 2)) * GUST;
  return {
    ...w,
    wind: turned(w.wind, steady + swing, strong * (1 + gust)),
    // The sea does not follow every gust.
    swell: turned(w.wind, steady, strong),
  };
}

/** Named after where it comes from, as people do. First what blows to the right of the map, and then on clockwise. */
const FROM = [
  ...["west", "north-west", "north", "north-east"],
  ...["east", "south-east", "south", "south-west"],
];
export function windText([x, y]: readonly [number, number]): string {
  const way = Math.round(Math.atan2(y, x) / (Math.PI / 4));
  return FROM[(way + 8) % 8] ?? "west";
}
/** And how hard it blows, in words. Metres per second. */
export const blowText = ([x, y]: readonly [number, number]): string => {
  const v = Math.hypot(x, y);
  return v < 1.2 ? "Hardly any" : v < 2.4 ? "Light" : v < 4.5 ? "Strong" : "A storm";
};
