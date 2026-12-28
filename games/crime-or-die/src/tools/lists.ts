/** What the cheats can choose from, for the phone, the panel of the test tools and the owner's device. */
import { seatsIn, VEHICLES } from "../drive/vehicles";

export const MOST_CASH = 100_000;
/** Everything somebody can sit in, by name. */
export const CARS = VEHICLES.filter((v) => seatsIn(v) > 0).sort((a, b) =>
  a.label < b.label ? -1 : 1,
);
/** The same kinds as the setting "weather" of the map. */
export const SKIES = [
  { value: "clear", label: "Clear" },
  { value: "cloudy", label: "Cloudy" },
  { value: "drizzle", label: "Drizzle" },
  { value: "rain", label: "Rain" },
  { value: "storm", label: "Thunderstorm" },
  { value: "light-fog", label: "Light fog" },
  { value: "fog", label: "Fog" },
  { value: "dense-fog", label: "Dense fog" },
  { value: "snow", label: "Snow" },
  { value: "changing", label: "Changes every few minutes" },
] as const;
/** Seconds left of a day with a quota. The first is just before everybody hears that it is almost over. */
export const LEFTS = [
  { value: "130", label: "2:10 left" },
  { value: "15", label: "15 seconds left" },
] as const;
export const HOURS = [
  { value: "8", label: "Morning, 8:00" },
  { value: "13", label: "Afternoon, 13:00" },
  { value: "19", label: "Evening, 19:00" },
  { value: "23", label: "Night, 23:00" },
  { value: "3", label: "Late at night, 3:00" },
] as const;
