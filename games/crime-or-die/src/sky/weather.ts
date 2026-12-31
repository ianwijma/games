/**
 * The weather: what falls, how wet or white the ground is, and how thick the fog. It follows from the seed
 * and the clock, so everybody who plays together sees the same without sending anything. The numbers come
 * from docs/crime-or-die/research/33-weather.md.
 */
import { hash, unit } from "../map/num";

export interface Weather {
  /** Everything from 0 to 1. Clouds take the colour out of the light and the shadows away. */
  clouds: number;
  /** How much falls, as rain or as snow. */
  rain: number;
  snow: number;
  /** How wet the ground is, how full the puddles are, and how white it lies. */
  wet: number;
  puddles: number;
  cover: number;
  /** How thick the fog is: a third is light, two thirds medium, 1 dense. */
  fog: number;
  /** Metres per second, to the right and down. */
  wind: [number, number];
  /** The same without gusts, for the waves. Not given: they follow the wind itself. See `wind.ts`. */
  swell?: [number, number];
  thunder: number;
}

const make = (o: Partial<Weather>): Weather => ({
  clouds: 0,
  rain: 0,
  snow: 0,
  wet: 0,
  puddles: 0,
  cover: 0,
  fog: 0,
  wind: [1.6, 0.8],
  thunder: 0,
  ...o,
});

/** Every kind of weather, as it is after it has gone on for a while. */
export const WEATHERS = {
  clear: make({}),
  cloudy: make({ clouds: 0.75, wind: [2.2, 1] }),
  drizzle: make({ clouds: 0.8, rain: 0.25, wet: 0.6, wind: [1.8, 1] }),
  rain: make({ clouds: 0.9, rain: 0.65, wet: 1, puddles: 0.6, wind: [2.8, 1.4] }),
  storm: make({ clouds: 1, rain: 1, wet: 1, puddles: 1, wind: [6, 3], thunder: 1 }),
  "light-fog": make({ clouds: 0.45, fog: 0.34, wet: 0.15, wind: [1, 0.4] }),
  fog: make({ clouds: 0.7, fog: 0.67, wet: 0.25, wind: [1, 0.4] }),
  "dense-fog": make({ clouds: 0.85, fog: 1, wet: 0.3, wind: [0.8, 0.3] }),
  snow: make({ clouds: 0.7, snow: 0.7, cover: 1, wind: [1.4, 0.7] }),
} satisfies Record<string, Weather>;
export type WeatherName = keyof typeof WEATHERS;

/** How often each comes in weather that changes. It never snows on an island with palm trees. */
const OFTEN: Partial<Record<WeatherName, number>> = {
  clear: 5,
  cloudy: 3,
  drizzle: 1.2,
  rain: 1.4,
  storm: 0.5,
  "light-fog": 0.8,
  fog: 0.6,
  "dense-fog": 0.25,
};
/** Seconds one kind lasts, and how long it takes to turn into the next one. */
const [LASTS, TURNS] = [150, 40];

function chosen(seed: number, n: number): WeatherName {
  // It always begins with a clear sky.
  if (n < 1) return "clear";
  const list = Object.entries(OFTEN) as [WeatherName, number][];
  let left = unit(hash(seed, 70, n, 0)) * list.reduce((sum, [, w]) => sum + w, 0);
  for (const [name, w] of list) {
    left -= w;
    if (left <= 0) return name;
  }
  return "clear";
}

const soft = (t: number) => t * t * (3 - 2 * t);
/** `dry`: how far the ground is, when it takes longer to dry than the sky takes to clear. */
export function blend(a: Weather, b: Weather, t: number, dry = t): Weather {
  const mix = (p: number, q: number, u = t) => p + (q - p) * u;
  // The ground gets wet after the rain begins, and dries long after it stops.
  const late = (p: number, q: number) => mix(p, q, q > p ? t * t : dry);
  return {
    clouds: mix(a.clouds, b.clouds),
    rain: mix(a.rain, b.rain),
    snow: mix(a.snow, b.snow),
    wet: late(a.wet, b.wet),
    puddles: late(a.puddles, b.puddles),
    cover: late(a.cover, b.cover),
    fog: mix(a.fog, b.fog),
    wind: [mix(a.wind[0], b.wind[0]), mix(a.wind[1], b.wind[1])],
    thunder: mix(a.thunder, b.thunder),
  };
}

/** The weather of a moment. `strength` from 0 to 1 makes all of it less, for who does not like it. */
export function weatherAt(name: string, seed: number, seconds: number, strength = 1): Weather {
  let own: Weather;
  if (name === "changing") {
    const n = Math.floor(seconds / LASTS);
    const t = Math.min(1, (seconds - n * LASTS) / TURNS);
    const dry = Math.min(1, (seconds - n * LASTS) / (LASTS * 0.9));
    own = blend(WEATHERS[chosen(seed, n - 1)], WEATHERS[chosen(seed, n)], soft(t), soft(dry));
  } else own = WEATHERS[name as WeatherName] ?? WEATHERS.clear;
  return strength >= 1 ? own : blend(WEATHERS.clear, own, Math.max(0, strength));
}
/** Over every page until its first picture is made. */
export const clearSky = (): Weather => weatherAt("clear", 0, 0);

/** How much grip it leaves on the road. */
export const gripOf = (w: Weather): number =>
  1 - 0.15 * Math.min(1, w.wet * 0.7 + w.puddles * 0.3) - 0.35 * w.cover;

/**
 * How bright a flash of lightning is now, from 0 to 1. One soft flash at a time, never two within eight
 * seconds, and none at all for who does not want them.
 */
export function flashAt(w: Weather, seed: number, seconds: number): number {
  if (w.thunder < 0.3) return 0;
  const n = Math.floor(seconds / 9);
  if (unit(hash(seed, 71, n, 0)) > 0.75) return 0;
  const t = seconds - n * 9 - unit(hash(seed, 72, n, 0)) * 0.9;
  return t < 0 || t > 0.45 ? 0 : (1 - t / 0.45) ** 2 * w.thunder;
}

export interface Fog {
  /** How much you lose close by and far away, and from how many metres to how many. */
  least: number;
  most: number;
  from: number;
  to: number;
  /** Metres high. What sticks out is clear. */
  top: number;
}
const FOGS: [Fog, Fog, Fog, Fog] = [
  { least: 0, most: 0, from: 40, to: 90, top: 12 },
  { least: 0.08, most: 0.25, from: 40, to: 90, top: 15 },
  { least: 0.12, most: 0.6, from: 22, to: 50, top: 20 },
  { least: 0.15, most: 0.88, from: 12, to: 28, top: 30 },
];
/** The fog for a thickness from 0 to 1. The clear circle grows with speed, so you can still react. */
export function fogOf(thick: number, speed = 0): Fog {
  const at = Math.min(2.999, Math.max(0, thick * 3));
  const i = Math.floor(at);
  const [a, b] = [FOGS[i] as Fog, FOGS[i + 1] as Fog];
  const mix = (k: keyof Fog) => a[k] + (b[k] - a[k]) * (at - i);
  return {
    least: mix("least"),
    most: mix("most"),
    from: mix("from") + speed,
    to: mix("to") + speed,
    top: mix("top"),
  };
}
