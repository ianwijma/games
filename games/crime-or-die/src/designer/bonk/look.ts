/**
 * Every hammer game in the city has paint, a hammer and hats of its own, in the big pixels of the game. They only change how it looks
 * and sounds: none of them is better. Pure.
 */
import {
  type BonkLook,
  type Dress,
  HAMMERS,
  HATS,
  type HammerId,
  type HatId,
  hammerOf,
  NAME,
  PAINT,
} from "@games/bonk";

type Paint = `#${string}`;
/** As on the other machines: big and wide, because everything is painted in big pixels. */
const LETTERS = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
const named =
  (ink: Paint, under: Paint): BonkLook["name"] =>
  (ctx) => {
    ctx.font = `900 7px ${LETTERS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    for (const [colour, off] of [
      [under, 0.5],
      [ink, 0],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.fillText("BONK A COP", off, 2.4 + off, NAME.width - 2);
    }
  };
const plain = (colour: Paint) => ({ kind: "plain", colour }) as const;

interface Own {
  room: Paint;
  deck: Paint;
  side: Paint;
  trim: Paint;
  plate: Paint;
  bulb: readonly [on: Paint, off: Paint];
  power: readonly [on: Paint, off: Paint];
  name: readonly [ink: Paint, under: Paint];
  uniform?: Paint;
  top?: BonkLook["top"];
}
const LINE: Paint = "#150f26";
const look = ({
  room,
  deck,
  side,
  trim,
  plate,
  bulb,
  power,
  name,
  uniform,
  top,
}: Own): BonkLook => ({
  room,
  light: {
    ...{ from: [-26, 74, 44], sun: "#ffd9b4", strength: 0.98, sky: "#cfc6ee", ground: "#54406a" },
    ...{ around: 0.6, soft: 4 },
  },
  view: { tilt: [44, 54], wide: 0.33 },
  pixels: { size: 2, steps: 10, line: LINE },
  ...{ deck: plain(deck), side: plain(side), trim: plain(trim), plate: plain(plate) },
  ...{ bulb, power, name: named(...name), ...(top && { top }) },
  paint: { ...PAINT, ...(uniform && { uniform }) },
});

export const LOOKS: readonly BonkLook[] = [
  // As they stand in the room: yellow, with a blue board.
  look({
    ...{ room: "#241a36", deck: "#e2b04c", side: "#33509a", trim: "#8f2f3a", plate: "#17101f" },
    ...{ bulb: ["#ffe08a", "#5a4630"], power: ["#ff5a4a", "#4a1f2a"] },
    name: ["#ffcf4a", "#b3432f"],
  }),
  // The street outside, after dark.
  look({
    ...{ room: "#1c1430", deck: "#77709c", side: "#4a4378", trim: "#b04e86", plate: "#1f1838" },
    ...{ bulb: ["#ffd98a", "#3a2d58"], power: ["#ff4f86", "#2a2145"] },
    ...{ name: ["#ff8ac0", "#4b83d6"], uniform: "#4a74c8" },
  }),
  look({
    ...{ room: "#141c30", deck: "#c0c9d8", side: "#24427e", trim: "#eef2f8", plate: "#eef2f8" },
    ...{ bulb: ["#8fd0ff", "#2b4070"], power: ["#ff4a3d", "#4a2230"] },
    ...{ name: ["#24427e", "#a9b8d4"], uniform: "#4a78d8", top: "sirens" },
  }),
  look({
    ...{ room: "#17101f", deck: "#7a64a0", side: "#43344e", trim: "#63994a", plate: "#1d1524" },
    ...{ bulb: ["#ffb347", "#54321f"], power: ["#ff8a2e", "#4a2a1a"] },
    ...{ name: ["#ff9a3c", "#4f8a3a"], top: "pumpkins" },
  }),
  look({
    ...{ room: "#3a1230", deck: "#ffe9d6", side: "#e0669a", trim: "#6b3d28", plate: "#6b3d28" },
    ...{ bulb: ["#fff3b0", "#a34f72"], power: ["#43d1b4", "#7a3a58"] },
    ...{ name: ["#ffe3ee", "#3f2015"], top: "candy" },
  }),
];

const pick = <T>(all: readonly T[], n: number): T => all[n % all.length] as T;
const HAMMER_IDS = Object.keys(HAMMERS) as HammerId[];
const HAT_IDS = Object.keys(HATS) as HatId[];

export const looksOf = (own: number): BonkLook => pick(LOOKS, own);
/** Half of them have their own cap on: they are still the police. */
export function dressOf(own: number): { hammer: HammerId; hat: HatId } {
  const n = Math.floor(own / LOOKS.length);
  return { hammer: pick(HAMMER_IDS, n), hat: n % 2 === 0 ? "cap" : pick(HAT_IDS, n * 5 + own) };
}
export const wornBy = (own: number): Dress => {
  const { hammer, hat } = dressOf(own);
  return { hammer: hammerOf(hammer), hat };
};
