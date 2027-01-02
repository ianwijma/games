/**
 * Something big as squares that stay, one at most made in every picture, so a phone never waits for it. Seen from further away a square is
 * bigger and has less in it. `squares.ts` has the city like this, and `landsquares.ts` every land beside it.
 */

/** Pixels along one side of a square, and metres along it from the closest by. Every next level is twice as wide. */
export const [PIXELS, CLOSEST, LEVELS] = [256, 128, 8];
/**
 * So many squares stay, and every one that was used in the last pictures. A whole screen of the big map takes twenty to sixty on a phone, and
 * more on a big screen. The small map uses the same ones, so they both count.
 */
const [KEEP, RECENT] = [64, 30];

/** The part of the map a square shows, and how many pixels a metre is in it. */
export interface Part {
  x0: number;
  y0: number;
  side: number;
  sharp: number;
}
/** Which square that is: of this level, so many squares from the middle. */
export interface At {
  level: number;
  i: number;
  j: number;
}
/** What is on the canvas: the corner of it on the map, how many pixels it is, and `k`, the pixels for every metre. */
export interface Look {
  left: number;
  top: number;
  wide: number;
  high: number;
  k: number;
}

export class Tiles {
  /** The one that was used last is at the end. `used`: in which picture that was. */
  private readonly kept = new Map<string, { square: HTMLCanvasElement; used: number }>();
  private pictures = 0;
  constructor(
    private readonly make: (part: Part, at: At) => HTMLCanvasElement,
    /** Whether there is anything at all in that square. */
    private readonly has: (side: number, i: number, j: number) => boolean = () => true,
  ) {}

  /** Paints them. `made`: whether this picture made one already, then it makes no other. `missing`: the next picture has more. */
  paint(
    c: CanvasRenderingContext2D,
    look: Look,
    isBusy = false,
  ): { made: boolean; missing: boolean } {
    const { left, top, k } = look;
    this.pictures++;
    // The first level that is sharp enough. A bit less than that nobody sees.
    let level = 0;
    while (level < LEVELS - 1 && PIXELS / (CLOSEST * 2 ** (level + 1)) > k * 0.8) level++;
    const side = CLOSEST * 2 ** level;
    // First a rough one of the whole view, so there is never an empty spot while the sharp ones are made.
    let [made, missing] = [this.rough(level, look, isBusy) || isBusy, false];
    for (let i = Math.floor(left / side); i * side < left + look.wide / k; i++) {
      for (let j = Math.floor(top / side); j * side < top + look.high / k; j++) {
        if (!this.has(side, i, j)) continue;
        // Whole pixels, or a line of sea shows between two squares.
        const [x, y] = [Math.round((i * side - left) * k), Math.round((j * side - top) * k)];
        const [x1, y1] = [
          Math.round(((i + 1) * side - left) * k),
          Math.round(((j + 1) * side - top) * k),
        ];
        let square = this.find(`${level} ${i} ${j}`);
        if (!square && !made) {
          made = true;
          square = this.keep({ level, i, j });
        }
        if (square) c.drawImage(square, x, y, x1 - x, y1 - y);
        else {
          missing = true;
          this.blurred(c, { level, i, j }, [x, y, x1 - x, y1 - y]);
        }
      }
    }
    return { made, missing };
  }
  /** Makes one square of a few levels further away that this view still needs, unless this picture `isBusy`. True when it made one. */
  private rough(level: number, { left, top, wide, high, k }: Look, isBusy: boolean): boolean {
    const up = Math.min(LEVELS - 1, level + 3);
    if (up === level) return false;
    const side = CLOSEST * 2 ** up;
    for (let i = Math.floor(left / side); i * side < left + wide / k; i++) {
      for (let j = Math.floor(top / side); j * side < top + high / k; j++) {
        if (this.find(`${up} ${i} ${j}`) || isBusy || !this.has(side, i, j)) continue;
        this.keep({ level: up, i, j });
        return true;
      }
    }
    return false;
  }
  /** That square, when it is there. It is used now, so it goes behind all others. */
  private find(key: string): HTMLCanvasElement | null {
    const own = this.kept.get(key);
    if (!own) return null;
    this.kept.delete(key);
    this.kept.set(key, own);
    own.used = this.pictures;
    return own.square;
  }
  private keep({ level, i, j }: At): HTMLCanvasElement {
    const side = CLOSEST * 2 ** level;
    const part = { x0: i * side, y0: j * side, side, sharp: PIXELS / side };
    const square = this.make(part, { level, i, j });
    this.kept.set(`${level} ${i} ${j}`, { square, used: this.pictures });
    for (const [oldest, { used }] of this.kept) {
      // One that is on a screen never goes for another: then that one is missing in the next picture, and the map would never be done.
      if (this.kept.size <= KEEP || used > this.pictures - RECENT) break;
      this.kept.delete(oldest);
    }
    return square;
  }
  /** Until a square is there: the same spot out of one from further away. */
  private blurred(
    c: CanvasRenderingContext2D,
    { level, i, j }: At,
    [x, y, wide, high]: readonly [number, number, number, number],
  ) {
    for (let up = 1; level + up < LEVELS; up++) {
      const times = 2 ** up;
      const [a, b] = [Math.floor(i / times), Math.floor(j / times)];
      const square = this.find(`${level + up} ${a} ${b}`);
      if (!square) continue;
      const size = PIXELS / times;
      const [sx, sy] = [(i - a * times) * size, (j - b * times) * size];
      c.drawImage(square, sx, sy, size, size, x, y, wide, high);
      return;
    }
  }
}

/** An empty square to draw on, in metres of the map. Null: this browser has no more canvases to give, and the square stays empty. */
export function sheetOf({ x0, y0, sharp }: Part): {
  el: HTMLCanvasElement;
  c: CanvasRenderingContext2D | null;
} {
  const el = document.createElement("canvas");
  [el.width, el.height] = [PIXELS, PIXELS];
  const c = el.getContext("2d");
  c?.setTransform(sharp, 0, 0, sharp, -x0 * sharp, -y0 * sharp);
  return { el, c };
}
