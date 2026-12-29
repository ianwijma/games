/** The machine as boxes: the wood and brass of the site's table, standing up. */
import type {
  Colour,
  DrumSet,
  Material,
  Part,
  Point,
  Sign as Print,
  SlotLook,
  SlotSize,
} from "@games/wheels/slots";
import { paintSign } from "./signs";
import { DRUMS, PLACES, type Sign, STRIPS } from "./tasks";

/** Its felt, wood and brass (`packages/react/src/table.css`). */
const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5c391f" };
const POST: Material = { kind: "wood", colour: "#7a4e2c", dark: "#442a17", along: "y" };
const BRASS: Material = { kind: "metal", colour: "#e9b550", dark: "#8f6315" };
const FELT: Material = { kind: "felt", colour: "#1f6b4a", dark: "#154a34" };
const DARK: Material = { kind: "plain", colour: "#241610" };
const GLASS: Material = { kind: "glass", colour: "#f3ead8" };
const [ON, OFF]: [Colour, Colour] = ["#ffd873", "#6b4a1c"];
const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

export const DRUM_SET: DrumSet = {
  ...{ drums: DRUMS, places: PLACES },
  ...{ wide: 3.2, high: 3.2, gap: 0.36 },
};

/** The lamps: beside the line, along the top, and one under every drum. */
export const LINE_LAMP = 0;
export const BULBS = 11;
export const bulb = (i: number) => 1 + i;
export const holdLamp = (drum: number) => 1 + BULBS + drum;
export const LAMP_COUNT = 1 + BULBS + DRUMS;

/** From the window up: the row with bulbs, and then the board with the name. */
const ROW = 2.3;
const NAME = 3.4;

function cabinet(s: SlotSize, name: boolean): Part[] {
  const { halfWidth: w, halfHeight: h, tray, radius } = s;
  const out = w + 1.1;
  const back = -radius - 3;
  const lamp = (n: number, from: Point, to: Point, round: number): Part => ({
    ...{ from, to, round },
    material: { kind: "lamp", colour: ON, dark: OFF, lamp: n },
  });
  const top = h + ROW;
  const board: Part[] = [
    {
      from: [-out + 1, top - 0.6, back],
      to: [out - 1, top + NAME, -0.5],
      round: 1,
      material: WOOD,
    },
    {
      from: [-6.6, top + 0.35, -0.8],
      to: [6.6, top + NAME - 0.45, -0.1],
      round: 0.3,
      material: BRASS,
    },
  ];
  return [
    { from: [-out, h, back], to: [out, top, 0], round: 0.5, material: WOOD },
    { from: [-out, tray.floor - 0.8, back], to: [out, -h, 0], round: 0.5, material: WOOD },
    { from: [-out, -h - 0.5, back], to: [-w, h + 0.5, 0.05], round: 0.4, material: POST },
    { from: [w, -h - 0.5, back], to: [out, h + 0.5, 0.05], round: 0.4, material: POST },
    { from: [-w, -h, back], to: [w, h, back + 0.5], round: 0, material: DARK },
    ...(name ? board : []),
    // The brass around the window, and the glass in it.
    {
      from: [-w - 0.1, h - 0.18, -0.4],
      to: [w + 0.1, h + 0.22, 0.28],
      round: 0.18,
      material: BRASS,
    },
    {
      from: [-w - 0.1, -h - 0.22, -0.4],
      to: [w + 0.1, -h + 0.18, 0.28],
      round: 0.18,
      material: BRASS,
    },
    { from: [-w, -h, -0.32], to: [w, h, -0.26], round: 0, material: GLASS },
    ...Array.from({ length: s.drums - 1 }, (_, i): Part => {
      const x = (s.drumX(i) + s.drumX(i + 1)) / 2;
      return {
        from: [x - s.gap / 2, -h, -3],
        to: [x + s.gap / 2, h, -0.45],
        ...{ round: 0.1, material: DARK },
      };
    }),
    ...[-1, 1].map((side) => {
      const x = side * (w + 0.55);
      return lamp(LINE_LAMP, [x - 0.32, -0.32, -0.2], [x + 0.32, 0.32, 0.4], 0.32);
    }),
    ...Array.from({ length: BULBS }, (_, i) => {
      const x = (i / (BULBS - 1) - 0.5) * 2 * (w - 0.3);
      return lamp(bulb(i), [x - 0.44, h + 0.78, -0.3], [x + 0.44, h + 1.66, 0.45], 0.44);
    }),
    ...Array.from({ length: s.drums }, (_, i) => {
      const x = s.drumX(i);
      const half = s.wide * 0.34;
      return lamp(holdLamp(i), [x - half, -h - 0.98, -0.2], [x + half, -h - 0.52, 0.25], 0.2);
    }),
    // Where the coins come out, and the tray: brass, with felt on its floor.
    { from: [-2.7, -h - 3.05, -0.5], to: [2.7, -h - 1.4, 0.06], round: 0.3, material: DARK },
    { from: [-3, -h - 1.5, -0.2], to: [3, -h - 1.12, 0.6], round: 0.18, material: BRASS },
    { from: [-w, tray.floor - 0.5, -0.2], to: [w, tray.floor, 6.4], round: 0.1, material: FELT },
    {
      from: [-w - 0.1, tray.floor - 0.6, 6],
      to: [w + 0.1, tray.floor + 1.1, 6.6],
      round: 0.3,
      material: BRASS,
    },
    ...[-1, 1].map((side): Part => {
      const x = side * w;
      return {
        from: [x - 0.3, tray.floor - 0.6, -0.2],
        to: [x + 0.3, tray.floor + 1.6, 6.6],
        ...{ round: 0.3, material: BRASS },
      };
    }),
  ];
}

const prints = (s: SlotSize): Record<string, Print> => ({
  name: {
    at: [0, s.halfHeight + ROW + NAME / 2 - 0.05, -0.08],
    ...{ width: 13, height: 2.4, faces: "front", sharp: 40 },
    paint: (ctx) => {
      ctx.fillStyle = "#3a2a10";
      ctx.font = `800 1.75px ${DISPLAY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("Slot machine", 0, 0.52);
    },
  },
});

/** `name`: with the board that says what it is. On a low screen the drums need that room. */
export function siteLook({ name }: { name: boolean }): SlotLook {
  return {
    parts: (s) => cabinet(s, name),
    signs: (s) => (name ? prints(s) : ({} as Record<string, Print>)),
    top: name ? ROW + NAME + 0.1 : ROW + 0.1,
    paper: {
      colour: "#f7f0e1",
      paint(ctx, drum, place) {
        const { wide, high } = DRUM_SET;
        ctx.fillStyle = "rgb(80 60 40 / 0.22)";
        ctx.fillRect(-wide / 2, high / 2 - 0.02, wide, 0.04);
        const size = Math.min(wide, high) * 0.94;
        ctx.scale(size, size);
        paintSign(ctx, (STRIPS[drum] as readonly Sign[])[place] as Sign);
      },
    },
    ...{ lamp: "#fff0ce", hold: "#ffb93d" },
    lever: {
      rod: { kind: "metal", colour: "#e9b550", dark: "#8f6315" },
      ball: { kind: "plain", colour: "#b8322a" },
    },
    coin: { kind: "metal", colour: "#f2c55c", dark: "#8a5a14" },
    room: "#1a1411",
    light: {
      ...{ from: [-14, 34, 40], sun: "#fff0da", strength: 0.76 },
      ...{ sky: "#fff4e4", ground: "#75655a", around: 0.5, soft: 1.6 },
    },
    view: { tilt: 9, wide: 0.27 },
  };
}
