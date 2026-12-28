/**
 * Signs with words you can read from straight above. They lie on awnings, canopies and roofs, because of a
 * wall you hardly see anything. All words are on one sheet, so a whole street of neon is one call.
 */
import { BANK_SIGNS } from "../shops/bank";
import { DEN_SIGNS } from "../shops/den";
import { HOSPITAL_PLANS } from "../shops/hospitalplans";
import { HOTEL_SIGNS } from "../shops/hotel";
import { SHOP_KINDS } from "../shops/kinds";
import { ownSign } from "../shops/names";
import { STATION_PLANS } from "../shops/stationplans";
import { WAREHOUSE_SIGNS } from "../shops/warehouse";
import type { Packer } from "./gl";
import type { Colour } from "./solids";

/** Letters five high, as rows from top to bottom. */
const FONT: Record<string, string> = {
  A: ".##. #..# #### #..# #..#",
  B: "###. #..# ###. #..# ###.",
  C: ".### #... #... #... .###",
  D: "###. #..# #..# #..# ###.",
  E: "#### #... ###. #... ####",
  F: "#### #... ###. #... #...",
  G: ".### #... #.## #..# .###",
  H: "#..# #..# #### #..# #..#",
  I: "# # # # #",
  J: "..## ...# ...# #..# .##.",
  K: "#..# #.#. ##.. #.#. #..#",
  L: "#... #... #... #... ####",
  M: "#...# ##.## #.#.# #...# #...#",
  N: "#..# ##.# #.## #..# #..#",
  O: ".##. #..# #..# #..# .##.",
  P: "###. #..# ###. #... #...",
  Q: ".##. #..# #..# #.## .###",
  R: "###. #..# ###. #.#. #..#",
  S: ".### #... .##. ...# ###.",
  T: "### .#. .#. .#. .#.",
  U: "#..# #..# #..# #..# .##.",
  Ü: "#..# .... #..# #..# .##.",
  V: "#..# #..# #..# .##. .##.",
  W: "#...# #...# #.#.# ##.## #...#",
  X: "#..# #..# .##. #..# #..#",
  Y: "#.# #.# .#. .#. .#.",
  Z: "#### ..#. .#.. #... ####",
  "0": ".##. #..# #..# #..# .##.",
  "1": ".# ## .# .# .#",
  "2": "###. ...# .##. #... ####",
  "4": "#..# #..# #### ...# ...#",
  "5": "#### #... ###. ...# ###.",
  "7": "#### ...# ..#. .#.. .#..",
  "3": "###. ...# .##. ...# ###.",
  Å: ".##. .... .##. #### #..#",
  c: "... .## #.. #.. .##",
  "'": "# # . . .",
  ".": ". . . . #",
  "-": "... ... ### ... ...",
  "&": ".#.. #.#. .#.. #.#. .#.#",
  "!": "# # # . #",
  " ": ".. .. .. .. ..",
};
/** Pictures of nine high, for blades and pylons. */
const ICONS = {
  star: "....#.... ....#.... ...###... ######### .#######. ..#####.. ..#####.. .##...##. .#.....#.",
  glass:
    "#########.. .#.....#... ..#...#.... ...#.#..... ....#...... ....#...... ....#...... ....#...... ..#####....",
  note: "...###### ...#....# ...#....# ...#....# ...#....# .###..### ####.#### ####.#### .##...##.",
  arrow:
    "....#.... ...###... ..#####.. .#######. ####.#### ...###... ...###... ...###... ...###...",
} as const;
export type Icon = keyof typeof ICONS;

/** Words that are on roofs and canopies, besides those of the shops. */
export const WORDS = [
  "HOTEL",
  "CINEMA",
  "CASINO",
  "CLUB",
  "BAR",
  "KARAOKE",
  "THEATRE",
  "MUSIC",
  "GAMES",
  "OPEN",
  "24H",
  "FOOD",
  "PARKING",
  "NEWS",
  "BOWLING",
  "MOTEL",
  "CASH",
  "LOTTO",
  "JAZZ",
  "EATS",
  "BEER",
  "ART",
  "FLOWERS",
  "TYRES",
  "MALL",
  "SLEEP",
  "BANK",
] as const;
export type Word = (typeof WORDS)[number];

/** Every word and picture on the sheet, and where. In pixels, with an edge of one round it. */
interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  rows: string[];
}
const [WIDE, HIGH] = [512, 512];
/** Whether the font has every letter of a word. */
export const canWrite = (word: string): boolean => [...word].every((c) => c in FONT);
const CELLS = new Map<string, Cell>();
/** Whether a word is on the sheet. One that is not stays off every sign, without a word about it. */
export const onSheet = (word: string): boolean => CELLS.has(word);

/** A word as five rows of dots: `#` where one burns. */
export const dotsOf = (word: string): string[] => rowsOf(word);

function rowsOf(word: string): string[] {
  const letters = [...word].map((c) => (FONT[c] ?? FONT[" "] ?? "").split(" "));
  return Array.from({ length: 5 }, (_, r) => letters.map((l) => l[r] ?? "").join("."));
}
{
  let [x, y] = [0, 0];
  const put = (name: string, rows: string[]) => {
    const w = Math.max(...rows.map((r) => r.length)) + 2;
    const h = rows.length + 2;
    if (x + w > WIDE) [x, y] = [0, y + 12];
    CELLS.set(name, { x, y, w, h, rows });
    x += w + 1;
  };
  const shops = SHOP_KINDS.flatMap((k) => [k.sign, ...(k.family?.owners ?? []).map(ownSign)]);
  const civic = [...STATION_PLANS, ...HOSPITAL_PLANS].map((p) => p.sign);
  const doors = [...HOTEL_SIGNS, ...BANK_SIGNS, ...civic, ...WAREHOUSE_SIGNS, ...DEN_SIGNS];
  for (const word of new Set([...shops, ...doors, ...WORDS])) put(word, rowsOf(word));
  for (const [name, rows] of Object.entries(ICONS)) put(`:${name}`, rows.split(" "));
  if (y + 12 > HIGH) throw new Error("The sheet with signs is full");
}

/** Red holds the letters, green the edge of light round them. */
export function signSheet(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDE;
  canvas.height = HIGH;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("No 2D canvas");
  for (const { x, y, rows } of CELLS.values()) {
    const dots = rows.flatMap((r, j) => [...r].flatMap((ch, i) => (ch === "#" ? [[i, j]] : [])));
    c.fillStyle = "#00ff00";
    for (const [i, j] of dots) c.fillRect(x + (i as number), y + (j as number), 3, 3);
    c.fillStyle = "#ff0000";
    for (const [i, j] of dots) c.fillRect(x + 1 + (i as number), y + 1 + (j as number), 1, 1);
  }
  return canvas;
}

export const SIGN_BYTES = 52;

/**
 * One word lying flat. `(dx, dy)` runs along the wall it belongs to. It is turned so you always read it
 * from left to right, or downwards. Gives back how wide it became.
 */
export function putSign(
  out: Packer,
  name: string,
  x: number,
  y: number,
  [dx, dy]: readonly [number, number],
  z: number,
  /** Metres of one dot, and the most room there is along and across. */
  dot: number,
  room: readonly [number, number],
  colour: Colour,
  /** 0 burns steadily, up to 1 it flickers in its own way. */
  mood = 0,
): number {
  const cell = CELLS.get(name);
  if (!cell) return 0;
  const size = Math.min(dot, room[0] / cell.w, room[1] / cell.h);
  const back = Math.abs(dx) > 0.3 ? dx < 0 : dy < 0;
  const [ux, uy] = back ? [-dx, -dy] : [dx, dy];
  out.f(x, y, ux, uy, cell.w * size, cell.h * size, z, mood);
  out.f(cell.x / WIDE, cell.y / HIGH, (cell.x + cell.w) / WIDE, (cell.y + cell.h) / HIGH);
  out.b(colour[0], colour[1], colour[2], 255);
  return cell.w * size;
}

export const SIGN_VERTEX = (common: string) => `${common}
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPos;     // x, y, reading direction
layout(location=2) in vec4 iSize;    // width, height, metres up, mood
layout(location=3) in vec4 iPart;    // its place on the sheet
layout(location=4) in vec4 iLook;    // colour
uniform float uClock;
out vec2 vUv;
flat out vec4 vLook;
float throw_(float n) { return fract(sin(n * 78.233) * 43758.5453); }
void main() {
  vec2 l = aCorner * iSize.xy;
  vec2 p = iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z);
  vUv = mix(iPart.xy, iPart.zw, aCorner + 0.5);
  // Most burn steadily. Some breathe, some have a bad contact.
  float m = iSize.w, own = fract(iPos.x * 0.371 + iPos.y * 0.713);
  float bright = 1.0;
  if (m > 0.95) {
    float t = uClock * 0.17 + own * 9.0;
    float f = fract(t) * 5.9;
    bright = f < 0.5 && throw_(floor(uClock * 7.0) + own) < 0.5 ? 0.25 : 1.0;
  } else if (m > 0.8) bright = 0.72 + 0.28 * sin(uClock * 2.1 + own * 6.0);
  vLook = vec4(iLook.rgb / 255.0, bright);
  float base = land(iPos.xy).x + iSize.z * uTall;
  bool away = hidden(iPos.xy, iSize.z) || elsewhere(overhead(iPos.xy, iPos.zw, iSize.xy * 0.5, base));
  gl_Position = away ? vec4(2.0, 2.0, 2.0, 1.0) : lift(p, base - uGround);
  if (uFirst > 0.0 && !away) {
    // Flat on its awning nobody on the street can read it. So it stands up there, and reads from left to right
    // on whichever side they are.
    vec2 way = dot(uEye.xy - iPos.xy, vec2(-iPos.w, iPos.z)) < 0.0 ? -iPos.zw : iPos.zw;
    gl_Position = lift(iPos.xy + way * l.x, base - uGround + iSize.y * (0.5 - aCorner.y));
  }
}`;

export const SIGN_FRAGMENT = (light: string) => `${light}
uniform sampler2D uSigns;
in vec2 vUv;
flat in vec4 vLook;
flat in float vVeil;
out vec4 colour;
void main() {
  vec4 t = texture(uSigns, vUv);
  if (t.r + t.g < 0.5) discard;
  bool core = t.r > 0.5;
  // Off or by day it is paint. In the dark the letters are nearly white, with their colour round them.
  vec3 paint = (core ? vLook.rgb : vLook.rgb * 0.22) * uTint * 0.85;
  vec3 neon = core ? mix(vLook.rgb, vec3(1.0), 0.55) * 1.05 : vLook.rgb * 0.55;
  vec3 c = mix(paint, neon, clamp(0.25 + uDark, 0.0, 1.0) * vLook.a);
  colour = vec4(mix(c, uFogColour, fogAt() * 0.6) * uDim, 1.0 - 0.8 * vVeil);
}`;
