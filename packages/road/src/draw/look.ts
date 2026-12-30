import type { Colour, Point } from "@games/stage";

/** How a road looks. The rules know nothing of it, so every game may have its own. */
export interface RoadLook {
  sky: {
    high: Colour;
    low: Colour;
    /** At the end of the road, and how big: 0.1 is a big one. */
    sun?: { colour: Colour; size: number };
    stars?: boolean;
    /** In stripes, as an old game draws a sky. */
    bands?: number;
  };
  /** What everything goes over into, and at how many metres nothing else is left. */
  fog: { colour: Colour; far: number };
  light: {
    from: Point;
    sun: Colour;
    strength: number;
    above: Colour;
    below: Colour;
    around: number;
  };
  road: { asphalt: Colour; line: Colour; edge: Colour; ground: Colour; stripe: Colour };
  /** The light of the lamps along the road, and of your own headlights. 0 is day. */
  night: number;
  lamp: Colour;
  /** The traffic. */
  cars: { paints: readonly Colour[]; glass: Colour; tyre: Colour; wheel?: Colour };
  /** What stands along the road. */
  side: "none" | "plain" | "city" | "trees" | "table" | "desert" | "snow";
  walls?: readonly Colour[];
  /** Flakes in the air. */
  snows?: boolean;
  /** How round everything is: 1 is a toy, 0 a box. */
  round: number;
  /** Chunky pixels: how big, in CSS pixels, how many steps a colour has, and dark lines around things. */
  pixels?: { size: number; steps: number; line?: Colour };
}

/** The models of `cars.ts`, and those of `odd.ts`. */
export type Body =
  | ("wedge" | "taxi" | "bubble" | "pizza" | "pickup" | "beach" | "muscle" | "oldtimer" | "rally")
  | ("buggy" | "borrowed" | "fire" | "hotrod" | "kart" | "tractor" | "racer" | "monster")
  | ("ladybird" | "bathtub" | "cheese" | "sleigh" | "shark" | "toy" | "sofa" | "train" | "dice")
  | ("ufo" | "cat" | "rocket" | "sidecar");
/** A car that you can drive. */
export interface CarLook {
  body: Body;
  paint: Colour;
  second: Colour;
  /** It gives a bit of light. */
  shines?: boolean;
}

/** A street at dusk. */
export const DUSK: RoadLook = {
  sky: {
    ...{ high: "#2c1d4e", low: "#c1567a", bands: 7 },
    sun: { colour: "#ffe9a0", size: 0.085 },
  },
  fog: { colour: "#a34a78", far: 270 },
  light: {
    ...{ from: [0.15, 0.6, -1], sun: "#ff9a6a", strength: 0.5 },
    ...{ above: "#8a6fd0", below: "#3a2650", around: 0.62 },
  },
  road: {
    ...{ asphalt: "#43385f", line: "#f3e6ff", edge: "#ffb45e" },
    ...{ ground: "#574a78", stripe: "#4d416d" },
  },
  night: 0.75,
  lamp: "#ffd98a",
  cars: {
    ...{ glass: "#231a35", tyre: "#150f22" },
    paints: ["#e0503f", "#4b83d6", "#f2c53d", "#d9deec", "#5fb56b", "#c07be0"],
  },
  side: "city",
  walls: ["#4a2a78", "#7a3d3a", "#2f5560", "#2f3f86", "#7a2f4e", "#5c3a7a"],
  round: 0.15,
  pixels: { size: 3.6, steps: 14, line: "#120b20" },
};

/** A motorway at night: you see lights, and what they shine on. */
export const NIGHT: RoadLook = {
  sky: { high: "#05081a", low: "#1d2a58", stars: true, bands: 9 },
  fog: { colour: "#141f42", far: 300 },
  light: {
    ...{ from: [0.3, 1, 0.4], sun: "#7f9dff", strength: 0.24 },
    ...{ above: "#7d96e0", below: "#1f294d", around: 0.5 },
  },
  road: {
    ...{ asphalt: "#3a4263", line: "#ffffff", edge: "#a9c4ff" },
    ...{ ground: "#18223f", stripe: "#131b34" },
  },
  night: 1,
  lamp: "#ffb866",
  cars: {
    ...{ glass: "#0d1220", tyre: "#080b14" },
    paints: ["#5a76c0", "#a05080", "#3f8f90", "#a8b0c8", "#6a58b8", "#b8864a"],
  },
  side: "plain",
  round: 0.15,
  pixels: { size: 3.6, steps: 16, line: "#04060e" },
};

/** A road through the hills on a clear day. */
export const DAY: RoadLook = {
  sky: { high: "#3f8fe0", low: "#cfeaff", bands: 8 },
  fog: { colour: "#cfe6f5", far: 330 },
  light: {
    ...{ from: [-0.5, 1, 0.55], sun: "#fff4dc", strength: 0.75 },
    ...{ above: "#dfeaff", below: "#8f8a80", around: 0.5 },
  },
  road: {
    ...{ asphalt: "#6b7078", line: "#ffffff", edge: "#ffffff" },
    ...{ ground: "#7fbf5a", stripe: "#74b351" },
  },
  night: 0,
  lamp: "#ffffff",
  cars: {
    ...{ glass: "#26323f", tyre: "#22252a", wheel: "#c9d1d9" },
    paints: ["#f4f6f8", "#2f7fd6", "#ffc93c", "#38b28a", "#8b6fd6", "#39424e"],
  },
  side: "trees",
  round: 0.4,
  pixels: { size: 3.6, steps: 14, line: "#26303c" },
};

/** Orange sand, flat mountains, cacti, and a dinosaur now and then. */
export const DESERT: RoadLook = {
  sky: {
    ...{ high: "#2f9fc0", low: "#ffd7a1", bands: 8 },
    sun: { colour: "#fff3c9", size: 0.075 },
  },
  fog: { colour: "#f3bd8c", far: 330 },
  light: {
    ...{ from: [0.45, 0.8, 0.35], sun: "#fff0d0", strength: 0.75 },
    ...{ above: "#ffe9d2", below: "#a8664a", around: 0.52 },
  },
  road: {
    ...{ asphalt: "#6b5a62", line: "#fff3d6", edge: "#ffd25a" },
    ...{ ground: "#dd9557", stripe: "#d0854a" },
  },
  night: 0,
  lamp: "#fff1c9",
  cars: {
    ...{ glass: "#2b2a3a", tyre: "#241d24", wheel: "#d9cdbd" },
    paints: ["#f4efe4", "#2c8fb0", "#c8372d", "#4b9a63", "#6a4f9a", "#3b4252"],
  },
  side: "desert",
  round: 0.3,
  pixels: { size: 3.6, steps: 14, line: "#3a2028" },
};

/** Over the mountains in the snow, early in the morning: the lamps are still on. */
export const SNOW: RoadLook = {
  sky: {
    ...{ high: "#5f8fcf", low: "#ffdcd6", bands: 8 },
    sun: { colour: "#fff1dc", size: 0.05 },
  },
  fog: { colour: "#d5def0", far: 290 },
  light: {
    ...{ from: [0.5, 0.7, 0.3], sun: "#ffe3c8", strength: 0.42 },
    ...{ above: "#cfdcff", below: "#7f90b8", around: 0.6 },
  },
  road: {
    ...{ asphalt: "#4c5670", line: "#ffffff", edge: "#ff9d3b" },
    ...{ ground: "#e6eefb", stripe: "#d3def2" },
  },
  night: 0.32,
  lamp: "#ffcf86",
  cars: {
    ...{ glass: "#1f2838", tyre: "#1a1e2a", wheel: "#9fb0c8" },
    paints: ["#d8372f", "#2566c4", "#f0b429", "#2f8f63", "#7a4bb0", "#343c50"],
  },
  side: "snow",
  snows: true,
  round: 0.3,
  pixels: { size: 3.6, steps: 14, line: "#25304a" },
};

/** Toy cars on the wood of a table, with chips, dice and cards along the road. */
export const TABLE: RoadLook = {
  sky: { high: "#24160c", low: "#8a5a30", bands: 8 },
  fog: { colour: "#7a5130", far: 290 },
  light: {
    ...{ from: [-0.35, 1, 0.6], sun: "#ffe6bd", strength: 1.05 },
    ...{ above: "#fff2de", below: "#7a5636", around: 0.52 },
  },
  road: {
    ...{ asphalt: "#6b4a31", line: "#fbeecf", edge: "#e6b450" },
    ...{ ground: "#2a8059", stripe: "#25744f" },
  },
  night: 0.12,
  lamp: "#ffdf9c",
  cars: {
    ...{ glass: "#4b2d18", tyre: "#2a1a10", wheel: "#d9b27a" },
    paints: ["#e3bd84", "#c98f52", "#3f7fa6", "#e6d3a8", "#7c9b4c", "#a9683a"],
  },
  side: "table",
  round: 0.8,
  pixels: { size: 3.6, steps: 14, line: "#1f120a" },
};
