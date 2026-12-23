/**
 * Lists of numbers that grow while a map is made. A normal array takes two to four times the memory
 * of the numbers in it, and on a very big island that is what a phone runs out of.
 */
type Numbers = Float32Array | Uint32Array | Uint8Array;

export class Grow<T extends Numbers> {
  length = 0;
  constructor(private data: T) {}

  push(...values: number[]) {
    const end = this.length + values.length;
    if (end > this.data.length) {
      const Kind = this.data.constructor as new (size: number) => T;
      // Half as big again: twice would waste up to half of it.
      const bigger = new Kind(Math.max(end, Math.ceil(this.data.length * 1.5)));
      bigger.set(this.data);
      this.data = bigger;
    }
    for (const v of values) this.data[this.length++] = v;
  }

  /** The numbers in an array of just the right size. The list is empty after this. */
  take(): T {
    const all = this.data.slice(0, this.length) as T;
    this.data = this.data.slice(0, 0) as T;
    this.length = 0;
    return all;
  }
}

export const floats = () => new Grow(new Float32Array(256));
export const words = () => new Grow(new Uint32Array(64));
export const bytes = () => new Grow(new Uint8Array(256));
