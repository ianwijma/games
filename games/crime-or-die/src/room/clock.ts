/** The clock of a city: how long a tick is, and which hour and which weather it is at a moment. */
import { hash, hashText } from "../map/num";
import { numberOf, type Settings } from "../map/settings";
import { weatherAt } from "../sky/weather";
import { withWind } from "../sky/wind";

/** Seconds of one step of the runtime. */
export const TICK = 1 / 30;
/** Who roams free has no morning. So many seconds after they did everything on a list there is a new one. */
export const NEW_LIST = 60;

/** The hour of the day at a moment, the same on every device. `later`: hours that a cheat put the clock ahead. */
export function hourAt(settings: Settings, time: number, later = 0): number {
  const day = numberOf(settings, "day-length");
  const start = numberOf(settings, "time-of-day") + later;
  return (day > 0 ? start + (time * 24) / (day * 60) : start) % 24;
}
/** Seconds on the clock of a city when it is this late there for the first time. */
export function momentAt(settings: Settings, hour: number): number {
  const day = numberOf(settings, "day-length") * 60;
  const later = (hour - numberOf(settings, "time-of-day") + 48) % 24;
  return day > 0 ? (later / 24) * day : 0;
}
/**
 * The weather at a moment, thrown with the same dice as the sky on the screen (`draw/weather.ts`). `sky`: the kind
 * that a cheat asked for.
 */
export function weatherIn(settings: Settings, time: number, sky: string | null = null, later = 0) {
  const seed = hash(hashText(String(settings.seed)), 9, 0, 0);
  const strength = numberOf(settings, "weather-strength") / 100;
  const plain = weatherAt(sky ?? String(settings.weather), seed, time, strength);
  return withWind(plain, hourAt(settings, time, later), seed, time);
}
