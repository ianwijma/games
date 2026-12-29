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
  cars: { mine: Colour; paints: readonly Colour[]; glass: Colour; tyre: Colour; wheel?: Colour };
  /** What stands along the road. */
  side: "none" | "plain" | "city" | "trees" | "table";
  walls?: readonly Colour[];
  /** How round everything is: 1 is a toy, 0 a box. */
  round: number;
  /** Chunky pixels: how big, in CSS pixels, how many steps a colour has, and dark lines around things. */
  pixels?: { size: number; steps: number; line?: Colour };
}

const day = {
  ...{ from: [-0.5, 1, 0.55] as Point, sun: "#fff4dc" as Colour, strength: 0.75 },
  ...{ above: "#dfeaff" as Colour, below: "#8f8a80" as Colour, around: 0.5 },
};

/** Only shapes: to judge how it drives and not how it looks. */
export const GREY: RoadLook = {
  sky: { high: "#20242a", low: "#59616b" },
  fog: { colour: "#59616b", far: 250 },
  light: { ...day, sun: "#ffffff", above: "#ffffff", below: "#6d747c" },
  road: {
    ...{ asphalt: "#33383f", line: "#cfd5db", edge: "#aab2ba" },
    ...{ ground: "#4a5159", stripe: "#434a52" },
  },
  night: 0,
  lamp: "#ffffff",
  cars: {
    ...{ mine: "#e0ab45", glass: "#23282e", tyre: "#17191c" },
    paints: ["#c9ced4", "#a7aeb6", "#8d959e", "#dfe3e7"],
  },
  side: "plain",
  round: 0.5,
};

/** A street at dusk in big pixels. */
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
    ...{ mine: "#ff8a2b", glass: "#231a35", tyre: "#150f22" },
    paints: ["#e0503f", "#4b83d6", "#f2c53d", "#d9deec", "#5fb56b", "#c07be0"],
  },
  side: "city",
  walls: ["#4a2a78", "#7a3d3a", "#2f5560", "#2f3f86", "#7a2f4e", "#5c3a7a"],
  round: 0.15,
  pixels: { size: 3.6, steps: 14, line: "#120b20" },
};

/** Toy cars of wood on the felt of the table, with chips, dice and cards along the road. */
export const TABLE: RoadLook = {
  sky: { high: "#24160c", low: "#8a5a30" },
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
    ...{ mine: "#d6492f", glass: "#4b2d18", tyre: "#2a1a10", wheel: "#d9b27a" },
    paints: ["#e3bd84", "#c98f52", "#3f7fa6", "#e6d3a8", "#7c9b4c", "#a9683a"],
  },
  side: "table",
  round: 1,
};

/** A road through the hills on a clear day. */
export const DAY: RoadLook = {
  sky: { high: "#3f8fe0", low: "#cfeaff" },
  fog: { colour: "#cfe6f5", far: 330 },
  light: { ...day },
  road: {
    ...{ asphalt: "#6b7078", line: "#ffffff", edge: "#ffffff" },
    ...{ ground: "#7fbf5a", stripe: "#74b351" },
  },
  night: 0,
  lamp: "#ffffff",
  cars: {
    ...{ mine: "#ff5a36", glass: "#26323f", tyre: "#22252a", wheel: "#c9d1d9" },
    paints: ["#f4f6f8", "#2f7fd6", "#ffc93c", "#38b28a", "#8b6fd6", "#39424e"],
  },
  side: "trees",
  round: 0.8,
};

/** A motorway at night: you see lights, and what they shine on. */
export const NIGHT: RoadLook = {
  sky: { high: "#04060d", low: "#101a33", stars: true },
  fog: { colour: "#0b1226", far: 300 },
  light: {
    ...{ from: [0.3, 1, 0.4], sun: "#7f9dff", strength: 0.22 },
    ...{ above: "#6d86d0", below: "#1a2342", around: 0.42 },
  },
  road: {
    ...{ asphalt: "#343b54", line: "#ffffff", edge: "#a9c4ff" },
    ...{ ground: "#141c33", stripe: "#10172b" },
  },
  night: 1,
  lamp: "#ffb866",
  cars: {
    ...{ mine: "#d8e2ff", glass: "#0a0d16", tyre: "#05070c" },
    paints: ["#3a4a78", "#5a3550", "#2f5a5f", "#6a6f80", "#403a70", "#7a5a3a"],
  },
  side: "plain",
  round: 0.5,
};
