/** The settings that change nothing on the map: how you look at it, and where. */
import { LINE_FLOORS } from "../linefloors";
import { num, type Setting } from "./kinds";

/** Everything that decides how you LOOK at the map. Applies at once. */
export const LOOK_SETTINGS: Setting[] = [
  { kind: "toggle", group: "Show", name: "show-buildings", label: "Buildings", value: true },
  { kind: "toggle", group: "Show", name: "show-things", label: "Street things", value: true },
  {
    kind: "toggle",
    group: "Show",
    name: "show-cars",
    label: "Cars",
    value: true,
    hint: "Those that drive, and those that are parked",
  },
  num("Life", "traffic", "Traffic", 25, [0, 60], [0, 200], 1, {
    hint: "Cars for every kilometre of street, on both sides together. Main roads get more. 10 is quiet, 40 is busy",
  }),
  num("Life", "walkers", "People who walk", 55, [0, 150], [0, 400], 5, {
    hint: "For every kilometre of pavement downtown. Other zones have fewer",
  }),
  {
    kind: "toggle",
    group: "Show",
    name: "show-people",
    label: "People",
    value: true,
    hint: "Those who walk, and those who stand somewhere",
  },
  { kind: "toggle", group: "Show", name: "show-shadows", label: "Shadows", value: true },
  { kind: "toggle", group: "Show", name: "show-markings", label: "Road lines", value: true },
  { kind: "toggle", group: "Show", name: "show-names", label: "Names", value: true },
  {
    kind: "toggle",
    group: "Show",
    name: "show-places",
    label: "Icons of places",
    value: true,
    hint: "Banks, safehouses, hospitals, police, stores and jumps",
  },
  {
    kind: "toggle",
    group: "Show",
    name: "show-transit",
    label: "Transit lines",
    value: false,
    hint: "Trams, elevated trains, metro and buses as coloured lines",
  },
  {
    kind: "choice",
    group: "Show",
    name: "show-level",
    label: "Look at",
    value: "all",
    hint: "Takes off everything above it. The arrows on the map do the same, line by line",
    options: [
      { value: "all", label: "Everything, with the roofs on" },
      { value: "trains", label: "The elevated platforms" },
      { value: "halls", label: "The halls above the street" },
      { value: "street", label: "The street, with nothing above it" },
      { value: "metro", label: "The halls of the metro" },
    ],
    more: { pattern: LINE_FLOORS, example: "metro-1", label: "One metro line" },
  },
  { kind: "toggle", group: "Show", name: "show-zones", label: "Zone colours", value: false },
  num("Light", "time-of-day", "Time of day", 19.5, [0, 24], [0, 24], 0.25, { unit: "h" }),
  num("Light", "day-length", "A whole day takes", 24, [0, 60], [0, 1440], 1, {
    unit: "min",
    hint: "At 0 the clock stands still",
  }),
  {
    kind: "choice",
    group: "Weather",
    name: "weather",
    label: "Weather",
    value: "changing",
    hint: "Changing weather begins clear, and follows from the seed",
    options: [
      { value: "changing", label: "Changes every few minutes" },
      { value: "clear", label: "Clear" },
      { value: "cloudy", label: "Cloudy" },
      { value: "drizzle", label: "Drizzle" },
      { value: "rain", label: "Rain" },
      { value: "storm", label: "Thunderstorm" },
      { value: "light-fog", label: "Light fog" },
      { value: "fog", label: "Fog" },
      { value: "dense-fog", label: "Dense fog" },
      { value: "snow", label: "Snow" },
    ],
  },
  num("Weather", "weather-strength", "How much of it", 100, [0, 100], [0, 100], 5, { unit: "%" }),
  { kind: "toggle", group: "Weather", name: "lightning", label: "Lightning flashes", value: true },
  num("Light", "lamp-glow", "Lamp glow", 70, [0, 100], [0, 400], 1, { unit: "%" }),
  num("Light", "lit-windows", "Lit windows", 38, [0, 100], [0, 100], 1, { unit: "%" }),
  num("Light", "brightness", "Brightness", 100, [40, 200], [5, 800], 1, { unit: "%" }),
  num("Camera", "play-distance", "Distance while you play", 100, [60, 200], [30, 400], 5, {
    unit: "%",
    hint: "How far the camera hangs above you when you walk and drive",
  }),
  num("Camera", "building-lean", "Buildings lean out", 45, [0, 100], [0, 100], 1, { unit: "%" }),
  num("Camera", "building-height", "Stretch buildings", 100, [0, 200], [0, 2000], 1, { unit: "%" }),
  num("Camera", "pixel-size", "Pixel size up close", 2, [0.5, 6], [0.25, 40], 0.5, { unit: "px" }),
  num("Camera", "detail-distance", "See small things from", 700, [100, 2000], [0, 12_000], 50, {
    unit: "m",
    hint: "Higher shows cars and trees from further away, and is slower",
  }),
];

/** Where you look. In the link too, so a shared link opens on the same spot. */
export const VIEW_SETTINGS: Setting[] = [
  num("View", "view-x", "View x", 0, [-1e4, 1e4], [-1e7, 1e7], 1),
  num("View", "view-y", "View y", 0, [-1e4, 1e4], [-1e7, 1e7], 1),
  num("View", "view-height", "View height", 0, [0, 2e4], [0, 1e7], 1, {
    hint: "Metres from the top to the bottom of the screen. 0 shows the whole map",
  }),
];
