/** Where everything is at this moment, as circles: a car is a row of three, a tram a long row. */

const [CELL, MASK] = [5, 16_383];
/** Further apart in height than this, in metres, they are on two roads above each other. */
const LEVEL = 2.8;

export class Crowd<T> {
  private readonly head = new Int32Array(MASK + 1).fill(-1);
  private next: number[] = [];
  private x: number[] = [];
  private y: number[] = [];
  private r: number[] = [];
  private h: number[] = [];
  private who: T[] = [];
  private count = 0;

  clear() {
    this.head.fill(-1);
    this.count = 0;
    this.who.length = 0;
  }

  private key(i: number, j: number): number {
    return (Math.imul(i, 73_856_093) ^ Math.imul(j, 19_349_663)) & MASK;
  }

  /** `h`: metres above the street. */
  add(x: number, y: number, r: number, who: T, h = 0) {
    const key = this.key(Math.floor(x / CELL), Math.floor(y / CELL));
    const n = this.count++;
    this.next[n] = this.head[key] as number;
    this.x[n] = x;
    this.y[n] = y;
    this.r[n] = r;
    this.h[n] = h;
    this.who[n] = who;
    this.head[key] = n;
  }

  /** Somebody who touches this circle, except the ones you leave out. */
  hit(x: number, y: number, r: number, skip: (who: T) => boolean, h = 0): T | null {
    // No circle is bigger than 1.4 m.
    const far = r + 1.4;
    const [i0, i1] = [Math.floor((x - far) / CELL), Math.floor((x + far) / CELL)];
    const [j0, j1] = [Math.floor((y - far) / CELL), Math.floor((y + far) / CELL)];
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        for (let n = this.head[this.key(i, j)] as number; n >= 0; n = this.next[n] as number) {
          // One level above the other nobody touches.
          if (Math.abs((this.h[n] as number) - h) > LEVEL) continue;
          const [dx, dy] = [(this.x[n] as number) - x, (this.y[n] as number) - y];
          const reach = (this.r[n] as number) + r;
          if (dx * dx + dy * dy < reach * reach && !skip(this.who[n] as T)) {
            return this.who[n] as T;
          }
        }
      }
    }
    return null;
  }
}
