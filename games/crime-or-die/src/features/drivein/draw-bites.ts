/** What you see in a hole that somebody drove into the front of a house or an office: see `play/bites.ts`. */
import { type Colour, PATTERN, type Solids } from "../../draw/solids";
import { hashText } from "../../map/num";
import type { Bite } from "../../play/bites";

const FLOORS: readonly Colour[] = [
  [122, 88, 64],
  [96, 92, 104],
  [134, 104, 82],
  [88, 104, 100],
];
const PAPERS: readonly Colour[] = [
  [150, 118, 96],
  [116, 124, 142],
  [142, 128, 104],
  [128, 104, 116],
];
const STONES: readonly Colour[] = [
  [168, 160, 156],
  [132, 124, 124],
  [150, 112, 78],
  [196, 188, 180],
];
const SHEETS: readonly Colour[] = [
  [62, 108, 160],
  [168, 74, 70],
  [92, 132, 88],
  [196, 160, 84],
];
const pick = <T>(list: readonly T[], roll: number): T =>
  list[Math.floor(roll * list.length * 0.999)] as T;

/** The name of its front, and whether the hole on each side of it is there too: on -1 and on 1, across the way in. */
function besides({ key }: Bite, gone: ReadonlySet<string>) {
  const cut = key.lastIndexOf(":") + 1;
  const [front, number] = [key.slice(0, cut), Number(key.slice(cut))];
  // Whoever looks in sees the numbers go up from the right to the left.
  return { front, on: (side: number) => gone.has(`${front}${number - side}`) };
}
/** Metres that a hole goes on into the one beside it, so nothing of the ragged edge of the roof is left in between. */
const JOINS = 0.6;
/** What to cut out of the building: a bit more towards the next hole. */
export function cutOf(b: Bite, gone: ReadonlySet<string>): Bite {
  const { on } = besides(b, gone);
  const [left, right] = [on(-1) ? JOINS : 0, on(1) ? JOINS : 0];
  const off = (right - left) / 2;
  const [x, y] = [b.x - Math.sin(b.dir) * off, b.y + Math.cos(b.dir) * off];
  return { ...b, x, y, wide: b.wide + left + right };
}

/** `gone`: everything in the city that is broken, by name. Two holes beside each other are one room. */
export function drawBite(s: Solids, b: Bite, gone: ReadonlySet<string>) {
  const roll = (seed: number) => (k: number) => {
    const v = Math.sin(seed + k * 37.7) * 43758.5;
    return v - Math.floor(v);
  };
  const dice = roll(Math.abs(b.x * 12.9 + b.y * 78.2));
  const { front, on } = besides(b, gone);
  const room = roll(hashText(front) % 9973);
  const [c, d] = [Math.cos(b.dir), Math.sin(b.dir)];
  const [deep, wide] = [b.long / 2, b.wide / 2];
  const o = s.at(b.x, b.y, c, d);
  o.box([-deep, deep], [-wide, wide], [0, 0.05], pick(FLOORS, room(1)), PATTERN.planks);
  // The wall at the back, and what is left of the rooms on both sides. They end below the roof.
  const [paper, high] = [pick(PAPERS, room(2)), b.walls - 0.1];
  const dark: Colour = [paper[0] * 0.72, paper[1] * 0.72, paper[2] * 0.72];
  o.box([deep - 0.05, deep + 0.15], [-wide - 0.1, wide + 0.1], [0, high], paper);
  for (const side of [-1, 1]) {
    if (on(side)) continue;
    const at = side * (wide + 0.06);
    o.box([-deep + 0.1, deep], [at - 0.09, at + 0.09], [0, high], dark);
  }
  if (b.through) {
    // Somebody lives here: a bed against the wall, or a table. Not in the middle of a room of two holes.
    const side = on(1) !== on(-1) ? (on(1) ? -1 : 1) : dice(3) < 0.5 ? -1 : 1;
    if (dice(4) < 0.6) {
      const at = side * (wide - 0.6);
      o.box([deep - 2.1, deep - 0.15], [at - 0.5, at + 0.5], [0.05, 0.5], [96, 78, 66]);
      o.box([deep - 2.05, deep - 0.6], [at - 0.45, at + 0.45], [0.5, 0.62], pick(SHEETS, dice(5)));
      o.box([deep - 0.55, deep - 0.2], [at - 0.35, at + 0.35], [0.5, 0.68], [236, 232, 224]);
    } else {
      const at = side * (wide - 0.75);
      o.box([deep - 1.2, deep - 0.4], [at - 0.5, at + 0.5], [0.05, 0.72], [150, 112, 78]);
      o.box([deep - 1.0, deep - 0.6], [at - 0.25, at + 0.25], [0.72, 1.05], [48, 48, 58]);
    }
  }
  // Stones and wood, most of them where the wall was and some out on the pavement.
  for (let k = 0; k < 26; k++) {
    const out = k < 16 ? dice(k + 10) * 1.3 - 0.5 : -dice(k + 10) * 2.4;
    const [a, across] = [-deep + out, (dice(k + 40) - 0.5) * (b.wide + 1)];
    const turn = b.dir + dice(k + 70) * Math.PI;
    const [l, w] = [0.09 + dice(k + 100) * 0.2, 0.06 + dice(k + 130) * 0.13];
    const [x, y] = [b.x + c * a - d * across, b.y + d * a + c * across];
    const top = 0.09 + dice(k + 160) * 0.24;
    s.at(x, y, Math.cos(turn), Math.sin(turn)).box(
      [-l, l],
      [-w, w],
      [0.02, top],
      pick(STONES, dice(k + 190)),
    );
  }
}
