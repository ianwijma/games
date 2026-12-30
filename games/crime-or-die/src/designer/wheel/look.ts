/**
 * What the money wheel of a casino looks like, at night and in big pixels: a worn one with iron pegs in a back room, and one with brass on
 * purple velvet where people dress up for it. What is on every wedge, and how that is painted, is here too.
 */
import type { Material, Colour as Paint, Part } from "@games/stage";
import { AROUND, DEEP, narrow, type UprightLook } from "@games/wheels/upright";
import type { WheelTableView } from "../../casino/table";
import type { WheelWay } from "../../casino/wheel";
import { COLOURS, RING } from "../../casino/wheelcolours";
import { timesOn } from "../../casino/wheelstay";
import { BRASS, casinoLook, WOOD } from "../cardlook";

/** A bit finer than a card table: there is much more to read on it. */
const FINER = 0.75;
const IRON: Material = { kind: "metal", colour: "#aab2c4", dark: "#3b4058" };
const PINE: Material = { kind: "wood", colour: "#8f6a44", dark: "#4b3421" };
/** The wall behind it, the wood, and what the pegs are made of. */
const STYLE: Readonly<Record<WheelWay, readonly [wall: Material, wood: Material, pegs: Material]>> =
  {
    colours: [{ kind: "felt", colour: "#24463a", dark: "#142a24" }, PINE, IRON],
    stay: [{ kind: "felt", colour: "#3f2660", dark: "#251638" }, WOOD, BRASS],
  };
const box = (from: Part["from"], to: Part["to"], material: Material, round = 0.8): Part => ({
  ...{ from, to, round, material },
});

export function wheelLook(way: WheelWay, chips: readonly number[], pixel: number): UprightLook {
  const { room, light, pixels } = casinoLook(chips, pixel * FINER);
  const [wall, wood, pegs] = STYLE[way];
  return {
    ...{ room, ...(pixels && { pixels }), view: { tilt: 3, wide: 0.24 } },
    light: { ...light, from: [-0.45, 0.75, 1], strength: 0.88, around: 0.5, soft: 3 },
    rim: wood as UprightLook["rim"],
    hub: wood as UprightLook["hub"],
    metal: pegs as UprightLook["metal"],
    leather: { colour: "#6b3a1e", edge: "#b06a35" },
    glow: "#fff0a8",
    parts: [
      box([-500, -500, -60], [500, 500, -48], wall, 0),
      box([-7, -72, -12], [7, 64, -6], { ...wood, along: "y" }),
      box([-34, -78, -20], [34, -71, 12], wood),
      // What holds the leather.
      box([-6, 61.6, -12], [6, 67, 7.6], wood),
      box([-2.6, 58.6, 2.4], [2.6, 62.4, 7.4], pegs, 0.4),
    ],
  };
}

const [CREAM, INK] = ["#fff6e2", "#2b1c05"] as const;
/** The five colours, and what is written on them. */
export const PAINTS: readonly (readonly [Paint, Paint])[] = [
  ["#f1e4c8", "#2b211a"],
  ["#1f8a55", CREAM],
  ["#2f6fc0", CREAM],
  ["#8a3f9f", CREAM],
  ["#ffc22e", INK],
];
/** Their signs, in a square of 24: a colour is never the only thing that tells them apart. */
export const SIGNS: readonly string[] = [
  "M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 1 0 0-19zM12 6a6 6 0 1 1 0 12 6 6 0 1 1 0-12zM10 8h4v8h-4z",
  "M12 11a4 4 0 1 1 4.500-6A4 4 0 1 1 13 12a4 4 0 1 1-.5 6L13 22h-2l.5-4a4 4 0 1 1-.5-6 4 4 0 1 1-3.500-7A4 4 0 0 1 12 11z",
  "M12 2a2 2 0 0 1 2 2c3 1 4.500 3.500 4.500 7v4l2 3h-17l2-3v-4c0-3.500 1.500-6 4.500-7a2 2 0 0 1 2-2zM9.500 19h5a2.500 2.500 0 0 1-5 0z",
  "M12 1.500l3.200 6.800 7.300.9-5.400 5 1.400 7.300L12 17.900l-6.500 3.600 1.400-7.300-5.400-5 7.300-.9z",
  "M2 7l5 4 5-8 5 8 5-4-2 12H4z",
];
const RED = ["#c5322b", "#ffffff"] as const;

/** What is on one wedge. */
export interface Wedge {
  text: string;
  /** One of `SIGNS`, below the text. */
  sign?: number;
  colour: Paint;
  ink: Paint;
}
/** So much money where there is hardly any room: $110, $1.2K, $12K. */
export function shortly(much: number): string {
  const whole = Math.floor(much + 1e-6);
  if (whole < 1000) return `$${whole}`;
  const thousands = Math.floor(whole / 100) / 10;
  return `$${thousands < 10 ? thousands : Math.floor(thousands)}K`;
}
/** So many times as much, with one figure behind the point when it has one. */
export const timesShort = (times: number): string =>
  `×${times < 9.95 ? Number(times.toFixed(1)) : Math.round(times)}`;

const COLOUR_FACE: readonly Wedge[] = RING.map((c) => {
  const [colour, ink] = PAINTS[c] as (typeof PAINTS)[number];
  return { text: `×${COLOURS[c].times}`, sign: c, colour, ink };
});
/** `money`: what they have on it. Then it says what that becomes, and otherwise how many times as much. */
const stayFace = (wedges: readonly number[], money: number): Wedge[] =>
  wedges.map((w, k) => {
    if (w === 0) return { text: "✕", colour: RED[0], ink: RED[1] };
    // By what it was in the beginning: so each of them keeps its colour while it grows.
    const kind = w >= 2.5 ? 4 : w >= 2 ? 2 : w >= 1.5 ? 1 : 0;
    const [colour, ink] = PAINTS[kind] as (typeof PAINTS)[number];
    const times = timesOn(wedges, k);
    return { text: money > 0 ? shortly(money * times) : timesShort(times), colour, ink };
  });
export const faceOf = (view: WheelTableView, money: number): readonly Wedge[] =>
  view.way === "stay" ? stayFace(view.wedges, money) : COLOUR_FACE;

/** Big letters without feet: in big pixels nothing else can be read. */
const LETTERS = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
/** Paints all of it as one long strip around the wheel, see `UprightFace`. */
export function paintFace(
  ctx: CanvasRenderingContext2D,
  wedges: readonly Wedge[],
  pegs: readonly number[],
): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const top = -DEEP / 2;
  for (const [k, { text, sign, colour, ink }] of wedges.entries()) {
    const from = (pegs[k] ?? 0) * AROUND;
    const wide = (pegs[k + 1] ?? 1) * AROUND - from;
    const x = from - AROUND / 2;
    ctx.fillStyle = colour;
    ctx.fillRect(x - 0.05, top, wide + 0.1, DEEP);
    ctx.fillStyle = "#1b1724";
    ctx.fillRect(x - 0.35, top, 0.7, DEEP);
    ctx.fillStyle = ink;
    /** Closer to the hub everything is pressed together, so it is painted wider. */
    const at = (deep: number, paint: (press: number) => void) => {
      ctx.save();
      ctx.translate(x + wide / 2, top + deep);
      paint(narrow(deep));
      ctx.restore();
    };
    at(6.4, (press) => {
      // Small letters cannot be measured well, so they are written ten times as big.
      ctx.font = `900 80px ${LETTERS}`;
      const fits = Math.min(0.1, (wide * press * 0.88) / ctx.measureText(text).width);
      ctx.scale(fits / press, 0.1);
      ctx.fillText(text, 0, 0);
    });
    const path = sign === undefined ? null : SIGNS[sign];
    if (path) {
      at(16, (press) => {
        ctx.scale(0.28 / press, 0.28);
        ctx.translate(-12, -12);
        ctx.fill(new Path2D(path));
      });
    }
  }
}
