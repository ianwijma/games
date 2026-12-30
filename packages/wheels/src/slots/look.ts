/** Any machine as boxes: a cabinet around its drums, with lamps, a lever and a tray, in the style of its kind. */
import type { Part, Point, Sign as Print, StageLook } from "@games/stage";
import type { Machine, Sign } from "./card/machine";
import type { SlotLook } from "./draw";
import type { Kind, Style } from "./kind";
import type { DrumSet, SlotSize } from "./size";

const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

const [WIDE, HIGH] = [3.2, 3.2];
export const drumSetOf = (m: Machine): DrumSet => ({
  ...{ drums: m.strips.length, places: (m.strips[0] as readonly Sign[]).length },
  ...{ wide: WIDE, high: HIGH, gap: 0.36 },
});

/** The lamps: beside the line, along the top, and one under every drum. */
export const LINE_LAMP = 0;
export const BULBS = 11;
export const bulb = (i: number) => 1 + i;
export const holdLamp = (drum: number) => 1 + BULBS + drum;
export const lampCount = (m: Machine) => 1 + BULBS + m.strips.length;

/** From the window up: the row with bulbs, and then the board with the name. */
const ROW = 2.3;
const NAME = 3.4;

function cabinet(s: SlotSize, style: Style, name: boolean): Part[] {
  const { halfWidth: w, halfHeight: h, tray, radius } = s;
  const { body, posts, metal, dark, glass, lamps } = style;
  const out = w + 1.1;
  const back = -radius - 3;
  const lamp = (n: number, from: Point, to: Point, round: number): Part => ({
    ...{ from, to, round },
    material: { kind: "lamp", colour: lamps[0], dark: lamps[1], lamp: n },
  });
  const box = (from: Point, to: Point, round: number, material: Part["material"]): Part => ({
    ...{ from, to, round, material },
  });
  const top = h + ROW;
  const floor = tray.floor;
  return [
    box([-out, h, back], [out, top, 0], 0.5, body),
    box([-out, floor - 0.8, back], [out, -h, 0], 0.5, body),
    box([-out, -h - 0.5, back], [-w, h + 0.5, 0.05], 0.4, posts),
    box([w, -h - 0.5, back], [out, h + 0.5, 0.05], 0.4, posts),
    box([-w, -h, back], [w, h, back + 0.5], 0, dark),
    ...(name
      ? [
          box([-out + 1, top - 0.6, back], [out - 1, top + NAME, -0.5], 1, body),
          box([-6.6, top + 0.35, -0.8], [6.6, top + NAME - 0.45, -0.1], 0.3, metal),
        ]
      : []),
    // The metal around the window, and the glass in it.
    box([-w - 0.1, h - 0.18, -0.4], [w + 0.1, h + 0.22, 0.28], 0.18, metal),
    box([-w - 0.1, -h - 0.22, -0.4], [w + 0.1, -h + 0.18, 0.28], 0.18, metal),
    box([-w, -h, -0.32], [w, h, -0.26], 0, glass),
    ...Array.from({ length: s.drums - 1 }, (_, i) => {
      const x = (s.drumX(i) + s.drumX(i + 1)) / 2;
      return box([x - s.gap / 2, -h, -3], [x + s.gap / 2, h, -0.45], 0.1, dark);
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
      const [x, half] = [s.drumX(i), s.wide * 0.34];
      return lamp(holdLamp(i), [x - half, -h - 0.98, -0.2], [x + half, -h - 0.52, 0.25], 0.2);
    }),
    // Where the coins come out, and the tray.
    box([-2.7, -h - 3.05, -0.5], [2.7, -h - 1.4, 0.06], 0.3, dark),
    box([-3, -h - 1.5, -0.2], [3, -h - 1.12, 0.6], 0.18, metal),
    box([-w, floor - 0.5, -0.2], [w, floor, 6.4], 0.1, style.tray),
    box([-w - 0.1, floor - 0.6, 6], [w + 0.1, floor + 1.1, 6.6], 0.3, metal),
    ...[-1, 1].map((side) => {
      const x = side * w;
      return box([x - 0.3, floor - 0.6, -0.2], [x + 0.3, floor + 1.6, 6.6], 0.3, metal);
    }),
  ];
}

const prints = (s: SlotSize, { title, style }: Kind): Record<string, Print> => ({
  name: {
    at: [0, s.halfHeight + ROW + NAME / 2 - 0.05, -0.08],
    ...{ width: 13, height: 2.4, faces: "front", sharp: 40 },
    paint: (ctx) => {
      ctx.fillStyle = style.ink;
      ctx.font = `800 1.75px ${DISPLAY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(title, 0, 0.52, 12);
    },
  },
});

export interface LookOptions {
  /** With the board that says what it is. On a low screen the drums need that room. */
  name: boolean;
  /** Only the drums and what is above them: the tray falls off the picture. For a machine in a small panel. */
  low?: boolean;
  /** Big pixels, for a game that draws like that. */
  pixels?: StageLook["pixels"];
}
export function lookOf(kind: Kind, { name, low = false, pixels }: LookOptions): SlotLook {
  const { style, machine } = kind;
  return {
    ...{ low, ...(pixels && { pixels }) },
    parts: (s) => cabinet(s, style, name),
    signs: (s) => (name ? prints(s, kind) : ({} as Record<string, Print>)),
    top: name ? ROW + NAME + 0.1 : ROW + 0.1,
    paper: {
      colour: style.paper,
      paint(ctx, drum, place) {
        ctx.fillStyle = "rgb(80 60 40 / 0.22)";
        ctx.fillRect(-WIDE / 2, HIGH / 2 - 0.02, WIDE, 0.04);
        const size = Math.min(WIDE, HIGH) * 0.94;
        ctx.scale(size, size);
        kind.paint(ctx, (machine.strips[drum] as readonly Sign[])[place] as Sign);
      },
    },
    ...{ lamp: style.behind, hold: style.held, lever: style.lever, coin: style.coin },
    ...{ room: style.room, light: style.light },
    view: { tilt: 9, wide: 0.27 },
  };
}
